import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { EntryNotes, NotePass, TrackReaction, UserSessionNotes } from '../types'
import { api } from '../api/client'
import { useNotesStore } from './notesStore'
import { mergePasses, newPassId, normalizeEntry, passHasContent } from '../utils/notes'

// Notes are a list of timestamped "passes" (one per listen) merged by id on the
// server, so listens recorded on different devices all survive. The in-progress
// text box is the *draft* for a new pass; Save turns it into a saved pass and
// the box starts fresh for the next listen. Rating, track reactions and the
// picker's note are single values, last-writer-wins by their own timestamp.

type DraftValue = string | Record<string, string>
type HydrationStatus = 'loading' | 'done' | 'error'
type ScalarField = 'rating' | 'reactions' | 'pickerNote'

function draftKey(sessionId: string, entryId: string, field: 'album' | 'tracks') {
  return `${sessionId}:${entryId}:${field}`
}

function entryKey(sessionId: string, entryId: string) {
  return `${sessionId}:${entryId}`
}

interface ListeningState {
  // Draft for the NEXT pass: keyed by `sessionId:entryId:field`
  drafts: Record<string, DraftValue>
  // Id reserved for the draft pass, so a retried save can't create a duplicate
  draftPassIds: Record<string, string>
  // Saved passes (this user's), keyed by `sessionId:entryId`
  passes: Record<string, NotePass[]>
  ratings: Record<string, number>
  reactions: Record<string, Record<string, TrackReaction>>
  pickerNotes: Record<string, string>
  // When each scalar was last edited locally, and which edits haven't synced yet
  stamps: Record<string, Partial<Record<ScalarField, string>>>
  dirty: Record<string, ScalarField[]>

  // Not persisted — recomputed from the server whenever a session is opened.
  hydrationStatus: Record<string, HydrationStatus> // key: sessionId

  isSaving: boolean
  saveError: string | null

  // Getters
  getDraft: (sessionId: string, entryId: string, field: 'album' | 'tracks') => DraftValue
  getPasses: (sessionId: string, entryId: string) => NotePass[]
  getDraftPassId: (sessionId: string, entryId: string) => string | undefined
  getRating: (sessionId: string, entryId: string) => number
  getTrackReactions: (sessionId: string, entryId: string) => Record<string, TrackReaction>
  getPickerNote: (sessionId: string, entryId: string) => string
  getUserSessionNotes: (sessionId: string, entryIds: string[], userId: string, userName: string) => UserSessionNotes

  // Setters
  setDraft: (sessionId: string, entryId: string, field: 'album' | 'tracks', value: DraftValue) => void
  setRating: (sessionId: string, entryId: string, rating: number) => void
  setTrackReaction: (sessionId: string, entryId: string, track: string, reaction: TrackReaction | null) => void
  setPickerNote: (sessionId: string, entryId: string, note: string) => void

  // Save the draft as a new pass (if it has content) plus any unsynced scalars
  saveDraft: (sessionId: string, entryId: string) => Promise<void>
  // Replace the content of an already-saved pass
  editPass: (
    sessionId: string,
    entryId: string,
    passId: string,
    content: { albumNotes: string; trackNotes: Record<string, string> },
  ) => Promise<void>

  // Pull this user's saved notes from DynamoDB into local state so they show
  // up on a fresh device. Merges — never discards local passes or unsynced edits.
  hydrateFromServer: (sessionId: string, userId: string, opts?: { force?: boolean }) => Promise<void>
}

function readDraft(s: ListeningState, sessionId: string, entryId: string) {
  return {
    albumNotes: (s.drafts[draftKey(sessionId, entryId, 'album')] ?? '') as string,
    trackNotes: (s.drafts[draftKey(sessionId, entryId, 'tracks')] ?? {}) as Record<string, string>,
  }
}

function sameDraft(
  a: { albumNotes: string; trackNotes: Record<string, string> },
  b: { albumNotes: string; trackNotes: Record<string, string> },
) {
  if (a.albumNotes !== b.albumNotes) return false
  const ak = Object.keys(a.trackNotes)
  if (ak.length !== Object.keys(b.trackNotes).length) return false
  return ak.every((k) => a.trackNotes[k] === b.trackNotes[k])
}

// Takes the server's scalar value when it's newer than ours, or when we have
// nothing. Local edits that haven't synced yet are never overwritten.
function adoptScalars(
  state: Pick<ListeningState, 'ratings' | 'reactions' | 'pickerNotes' | 'stamps' | 'dirty'>,
  key: string,
  server: EntryNotes,
  next: { ratings: ListeningState['ratings']; reactions: ListeningState['reactions']; pickerNotes: ListeningState['pickerNotes']; stamps: ListeningState['stamps'] },
) {
  const dirty = state.dirty[key] ?? []
  const stamp = state.stamps[key] ?? {}
  const newer = (field: ScalarField, serverAt?: string) =>
    !dirty.includes(field) && (serverAt ?? '') > (stamp[field] ?? '')
  const nextStamp = { ...(next.stamps[key] ?? stamp) }

  if (server.rating !== undefined && (newer('rating', server.ratingAt) || !(state.ratings[key] ?? 0) && !dirty.includes('rating'))) {
    next.ratings[key] = server.rating
    nextStamp.rating = server.ratingAt ?? ''
  }
  const localReactions = state.reactions[key]
  if (server.trackReactions && (newer('reactions', server.trackReactionsAt) || (!localReactions || !Object.keys(localReactions).length) && !dirty.includes('reactions'))) {
    next.reactions[key] = server.trackReactions
    nextStamp.reactions = server.trackReactionsAt ?? ''
  }
  if (server.pickerNote !== undefined && (newer('pickerNote', server.pickerNoteAt) || !state.pickerNotes[key] && !dirty.includes('pickerNote'))) {
    next.pickerNotes[key] = server.pickerNote
    nextStamp.pickerNote = server.pickerNoteAt ?? ''
  }
  next.stamps[key] = nextStamp
}

export const useListeningStore = create<ListeningState>()(
  persist(
    (set, get) => {
      function markDirty(sessionId: string, entryId: string, field: ScalarField) {
        const key = entryKey(sessionId, entryId)
        set((s) => ({
          stamps: { ...s.stamps, [key]: { ...s.stamps[key], [field]: new Date().toISOString() } },
          dirty: { ...s.dirty, [key]: Array.from(new Set([...(s.dirty[key] ?? []), field])) },
        }))
      }

      // Sends a patch, then folds the server's merged copy (which includes what
      // other devices wrote) back into local state.
      async function push(
        sessionId: string,
        entryId: string,
        extraPasses: NotePass[],
        onSaved?: (merged: EntryNotes) => Partial<ListeningState>,
      ) {
        const key = entryKey(sessionId, entryId)
        const s = get()
        const dirtyFields = s.dirty[key] ?? []
        const stamps = s.stamps[key] ?? {}
        const patch: Parameters<typeof api.putNotes>[2] = {}
        if (extraPasses.length) patch.passes = extraPasses
        if (dirtyFields.includes('rating')) {
          patch.rating = s.ratings[key] ?? 0
          patch.ratingAt = stamps.rating ?? ''
        }
        if (dirtyFields.includes('reactions')) {
          patch.trackReactions = s.reactions[key] ?? {}
          patch.trackReactionsAt = stamps.reactions ?? ''
        }
        if (dirtyFields.includes('pickerNote')) {
          patch.pickerNote = s.pickerNotes[key] ?? ''
          patch.pickerNoteAt = stamps.pickerNote ?? ''
        }
        if (!Object.keys(patch).length) return

        set({ isSaving: true, saveError: null })
        try {
          const res = await api.putNotes(sessionId, entryId, patch)
          const merged = normalizeEntry(res.entry)
          set((cur) => {
            // Clear a dirty flag only if it wasn't edited again while saving.
            const curStamps = cur.stamps[key] ?? {}
            const stillDirty = (cur.dirty[key] ?? []).filter((f) => !dirtyFields.includes(f) || curStamps[f] !== stamps[f])
            const next = {
              ratings: { ...cur.ratings },
              reactions: { ...cur.reactions },
              pickerNotes: { ...cur.pickerNotes },
              stamps: { ...cur.stamps },
            }
            adoptScalars({ ...cur, dirty: { ...cur.dirty, [key]: stillDirty } }, key, merged, next)
            return {
              ...next,
              passes: { ...cur.passes, [key]: mergePasses(cur.passes[key] ?? [], merged.passes) },
              dirty: { ...cur.dirty, [key]: stillDirty },
              isSaving: false,
              ...(onSaved?.(merged) ?? {}),
            }
          })
        } catch (err) {
          set({ isSaving: false, saveError: (err as Error).message })
          throw err
        }
      }

      return {
        drafts: {},
        draftPassIds: {},
        passes: {},
        ratings: {},
        reactions: {},
        pickerNotes: {},
        stamps: {},
        dirty: {},
        hydrationStatus: {},
        isSaving: false,
        saveError: null,

        getDraft: (sessionId, entryId, field) =>
          get().drafts[draftKey(sessionId, entryId, field)] ?? (field === 'tracks' ? {} : ''),

        getPasses: (sessionId, entryId) => get().passes[entryKey(sessionId, entryId)] ?? [],

        getDraftPassId: (sessionId, entryId) => get().draftPassIds[entryKey(sessionId, entryId)],

        getRating: (sessionId, entryId) => get().ratings[entryKey(sessionId, entryId)] ?? 0,

        getTrackReactions: (sessionId, entryId) => get().reactions[entryKey(sessionId, entryId)] ?? {},

        getPickerNote: (sessionId, entryId) => get().pickerNotes[entryKey(sessionId, entryId)] ?? '',

        // Everything this user has — saved passes plus the unsaved draft — in
        // the same shape the server returns for other users.
        getUserSessionNotes: (sessionId, entryIds, userId, userName): UserSessionNotes => {
          const s = get()
          const entries: Record<string, EntryNotes> = {}
          for (const entryId of entryIds) {
            const key = entryKey(sessionId, entryId)
            const draft = readDraft(s, sessionId, entryId)
            const now = new Date().toISOString()
            const draftId = s.draftPassIds[key]
            const saved = (s.passes[key] ?? []).filter((p) => p.id !== draftId)
            const passes = passHasContent(draft)
              ? [...saved, { id: draftId ?? 'draft', savedAt: now, updatedAt: now, ...draft }]
              : saved
            entries[entryId] = {
              passes,
              rating: s.ratings[key] ?? 0,
              trackReactions: s.reactions[key],
              pickerNote: s.pickerNotes[key],
            }
          }
          return { userId, userName, entries, updatedAt: new Date().toISOString() }
        },

        setDraft: (sessionId, entryId, field, value) =>
          set((s) => ({
            drafts: { ...s.drafts, [draftKey(sessionId, entryId, field)]: value },
          })),

        setRating: (sessionId, entryId, rating) => {
          const key = entryKey(sessionId, entryId)
          set((s) => ({ ratings: { ...s.ratings, [key]: rating } }))
          markDirty(sessionId, entryId, 'rating')
        },

        setTrackReaction: (sessionId, entryId, track, reaction) => {
          const key = entryKey(sessionId, entryId)
          set((s) => {
            const next = { ...(s.reactions[key] ?? {}) }
            if (reaction === null) delete next[track]
            else next[track] = reaction
            return { reactions: { ...s.reactions, [key]: next } }
          })
          markDirty(sessionId, entryId, 'reactions')
        },

        setPickerNote: (sessionId, entryId, note) => {
          const key = entryKey(sessionId, entryId)
          set((s) => ({ pickerNotes: { ...s.pickerNotes, [key]: note } }))
          markDirty(sessionId, entryId, 'pickerNote')
        },

        saveDraft: async (sessionId, entryId) => {
          const key = entryKey(sessionId, entryId)
          const s = get()
          const draft = readDraft(s, sessionId, entryId)
          const newPasses: NotePass[] = []
          let passId: string | undefined

          if (passHasContent(draft)) {
            passId = s.draftPassIds[key] ?? newPassId()
            if (!s.draftPassIds[key]) set((cur) => ({ draftPassIds: { ...cur.draftPassIds, [key]: passId! } }))
            const now = new Date().toISOString()
            newPasses.push({ id: passId, savedAt: now, updatedAt: now, ...draft })
          }

          await push(sessionId, entryId, newPasses, () => {
            if (!passId) return {}
            // If the user kept typing while the save was in flight, keep that
            // text as a continuation of the same pass rather than dropping it.
            const cur = get()
            if (!sameDraft(readDraft(cur, sessionId, entryId), draft)) return {}
            const drafts = { ...cur.drafts }
            delete drafts[draftKey(sessionId, entryId, 'album')]
            delete drafts[draftKey(sessionId, entryId, 'tracks')]
            const draftPassIds = { ...cur.draftPassIds }
            delete draftPassIds[key]
            return { drafts, draftPassIds }
          })
        },

        editPass: async (sessionId, entryId, passId, content) => {
          const key = entryKey(sessionId, entryId)
          const existing = (get().passes[key] ?? []).find((p) => p.id === passId)
          if (!existing) return
          const updated: NotePass = {
            id: passId,
            savedAt: existing.savedAt,
            updatedAt: new Date().toISOString(),
            ...content,
          }
          await push(sessionId, entryId, [updated])
        },

        hydrateFromServer: async (sessionId, userId, opts) => {
          const currentStatus = get().hydrationStatus[sessionId]
          if (currentStatus === 'loading') return
          if (currentStatus === 'done' && !opts?.force) return

          set((s) => ({ hydrationStatus: { ...s.hydrationStatus, [sessionId]: 'loading' } }))

          // Reuses notesStore's 5-minute cache, so opening the meeting view
          // right after this costs zero extra requests.
          await useNotesStore.getState().fetchPeerNotes(sessionId, opts?.force)
          const { peerNotes, peerFetchError } = useNotesStore.getState()

          if (peerFetchError) {
            set((s) => ({ hydrationStatus: { ...s.hydrationStatus, [sessionId]: 'error' } }))
            return
          }

          const mine = peerNotes.find((u) => u.userId === userId)
          const state = get()
          const next = {
            ratings: { ...state.ratings },
            reactions: { ...state.reactions },
            pickerNotes: { ...state.pickerNotes },
            stamps: { ...state.stamps },
          }
          const nextPasses = { ...state.passes }

          for (const [entryId, raw] of Object.entries(mine?.entries ?? {})) {
            const key = entryKey(sessionId, entryId)
            const server = normalizeEntry(raw)
            nextPasses[key] = mergePasses(state.passes[key] ?? [], server.passes)
            adoptScalars(state, key, server, next)
          }

          set((s) => ({
            ...next,
            passes: nextPasses,
            hydrationStatus: { ...s.hydrationStatus, [sessionId]: 'done' },
          }))
        },
      }
    },
    {
      name: 'dgs-listening',
      version: 1,
      partialize: (s) => ({
        drafts: s.drafts,
        draftPassIds: s.draftPassIds,
        passes: s.passes,
        ratings: s.ratings,
        reactions: s.reactions,
        pickerNotes: s.pickerNotes,
        stamps: s.stamps,
        dirty: s.dirty,
      }),
      // v0 kept one text blob per entry plus a local `histories` list whose
      // newest item was the last save. A draft equal to that save is already on
      // the server (it arrives as a 'legacy' pass), so drop it; anything that
      // differs is unsaved and stays as the draft for a new pass.
      migrate: (persisted, version) => {
        const old = (persisted ?? {}) as Record<string, any>
        if (version >= 1) return old as unknown as ListeningState
        const drafts: Record<string, DraftValue> = { ...(old.drafts ?? {}) }
        const histories: Record<string, any[]> = old.histories ?? {}
        const dirty: Record<string, ScalarField[]> = {}
        const stamps: Record<string, Partial<Record<ScalarField, string>>> = {}
        const now = new Date().toISOString()
        const keys = new Set<string>([
          ...Object.keys(old.ratings ?? {}),
          ...Object.keys(old.reactions ?? {}),
          ...Object.keys(old.pickerNotes ?? {}),
          ...Object.keys(histories),
        ])
        for (const dk of Object.keys(drafts)) keys.add(dk.replace(/:(album|tracks)$/, ''))

        for (const key of keys) {
          const last = histories[key]?.[0]
          const album = (drafts[`${key}:album`] ?? '') as string
          const tracks = (drafts[`${key}:tracks`] ?? {}) as Record<string, string>
          if (last && sameDraft({ albumNotes: album, trackNotes: tracks }, { albumNotes: last.albumNotes ?? '', trackNotes: last.trackNotes ?? {} })) {
            delete drafts[`${key}:album`]
            delete drafts[`${key}:tracks`]
          }
          const fields: ScalarField[] = []
          const rating = old.ratings?.[key] ?? 0
          const reactions = old.reactions?.[key] ?? {}
          const pickerNote = old.pickerNotes?.[key] ?? ''
          if (rating !== (last?.rating ?? 0)) fields.push('rating')
          if (JSON.stringify(reactions) !== JSON.stringify(last?.trackReactions ?? {}) && (Object.keys(reactions).length || last)) fields.push('reactions')
          if (pickerNote !== (last?.pickerNote ?? '')) fields.push('pickerNote')
          if (fields.length) {
            dirty[key] = fields
            stamps[key] = Object.fromEntries(fields.map((f) => [f, now]))
          }
        }

        return {
          drafts,
          draftPassIds: {},
          passes: {},
          ratings: old.ratings ?? {},
          reactions: old.reactions ?? {},
          pickerNotes: old.pickerNotes ?? {},
          stamps,
          dirty,
        } as unknown as ListeningState
      },
    },
  ),
)
