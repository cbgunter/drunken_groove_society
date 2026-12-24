import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb'
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb'
import { ddb, TABLE } from '../lib/dynamo'
import { ok, err } from '../lib/cors'
import { withAuth } from '../lib/auth'
import { applyPatch, normalizeEntry, type EntryNotes, type EntryPatch } from '../lib/notes'

const MAX_ATTEMPTS = 5

// Body: { entryId, notes: EntryPatch }. `notes.passes` are upserted by id
// (union with what's stored); rating / trackReactions / pickerNote are
// last-writer-wins by their own `...At` timestamp. Responds with the merged
// entry so the client can adopt what the other devices wrote.
export const handler = withAuth(async (event, caller) => {
  const sessionId = event.pathParameters?.id
  if (!sessionId) return err('Missing session id', 400)
  if ((event.body ?? '').length > 200_000) return err('Payload too large', 413)

  let body: { entryId?: string; notes?: EntryPatch }
  try {
    body = JSON.parse(event.body ?? '{}')
  } catch {
    return err('Invalid JSON', 400)
  }

  // The sort key comes only from the verified JWT — never the body.
  const { entryId, notes } = body
  if (!entryId || typeof entryId !== 'string' || !notes || typeof notes !== 'object') {
    return err('Missing required fields', 400)
  }

  const pk = `SESSION#${sessionId}`
  const sk = `NOTES#${caller.userId}`
  const ttl = Math.floor(Date.now() / 1000) + 5 * 365 * 24 * 60 * 60 // 5 years

  // Read-merge-write guarded by a version counter: if another device wrote
  // between our read and write the condition fails and we re-merge on top of
  // their copy, instead of silently overwriting it.
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const existing = await ddb.send(
      new GetCommand({ TableName: TABLE, Key: { PK: pk, SK: sk }, ConsistentRead: true }),
    )
    const item = existing.Item
    const prevEntries = (item?.entries as Record<string, unknown>) ?? {}
    const prevVersion = typeof item?.version === 'number' ? (item.version as number) : undefined

    const now = new Date().toISOString()
    let merged: EntryNotes
    try {
      merged = applyPatch(normalizeEntry(prevEntries[entryId]), notes, now)
    } catch (e) {
      return err((e as Error).message, 400)
    }

    const condition = !item
      ? { ConditionExpression: 'attribute_not_exists(PK)' }
      : prevVersion === undefined
        ? { ConditionExpression: 'attribute_not_exists(#v)', ExpressionAttributeNames: { '#v': 'version' } }
        : {
            ConditionExpression: '#v = :v',
            ExpressionAttributeNames: { '#v': 'version' },
            ExpressionAttributeValues: { ':v': prevVersion },
          }

    try {
      await ddb.send(
        new PutCommand({
          TableName: TABLE,
          Item: {
            PK: pk,
            SK: sk,
            userId: caller.userId,
            userName: caller.userName || 'Anonymous',
            entries: { ...prevEntries, [entryId]: merged },
            version: (prevVersion ?? 0) + 1,
            updatedAt: now,
            ttl,
          },
          ...condition,
        }),
      )
      return ok({ ok: true, entry: merged })
    } catch (e) {
      if (e instanceof ConditionalCheckFailedException) continue
      throw e
    }
  }

  return err('Notes were being edited from another device — try saving again', 409)
})
