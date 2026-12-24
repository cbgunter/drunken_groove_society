import { create } from 'zustand'
import type { UserSessionNotes } from '../types'
import { api } from '../api/client'

// Everyone's saved notes for the open session (fetched from the API and shared
// by listeningStore.hydrateFromServer and the meeting view). Not persisted.
interface NotesState {
  peerNotes: UserSessionNotes[]
  isFetchingPeers: boolean
  peerFetchError: string | null
  // In-memory cache stamp — resets on page load
  peerNotesFetchedFor: { sessionId: string; at: number } | null

  fetchPeerNotes: (sessionId: string, force?: boolean) => Promise<void>
}

export const useNotesStore = create<NotesState>()((set, get) => ({
  peerNotes: [],
  isFetchingPeers: false,
  peerFetchError: null,
  peerNotesFetchedFor: null,

  fetchPeerNotes: async (sessionId, force = false) => {
    const { peerNotesFetchedFor } = get()
    const FIVE_MIN = 5 * 60 * 1000
    if (
      !force &&
      peerNotesFetchedFor?.sessionId === sessionId &&
      Date.now() - peerNotesFetchedFor.at < FIVE_MIN
    ) return
    set({ isFetchingPeers: true, peerFetchError: null })
    try {
      const data = await api.getNotes(sessionId)
      set({
        peerNotes: data.users,
        isFetchingPeers: false,
        peerNotesFetchedFor: { sessionId, at: Date.now() },
      })
    } catch (e) {
      set({ isFetchingPeers: false, peerFetchError: (e as Error).message })
    }
  },
}))
