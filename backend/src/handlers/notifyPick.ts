import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses'
import { GetCommand } from '@aws-sdk/lib-dynamodb'
import { ddb, TABLE } from '../lib/dynamo'
import { ok, err } from '../lib/cors'
import { withAuth } from '../lib/auth'

const ses = new SESClient({ region: 'us-east-1' })
const FROM_EMAIL = process.env.FROM_EMAIL ?? ''
const CREW_EMAILS = process.env.CREW_EMAILS ?? ''

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

// Emails the whole crew (picker included) when someone confirms an album pick.
// The content is read back from DynamoDB rather than trusted from the client,
// and only the entry's own selector may announce it.
export const handler = withAuth(async (event, caller) => {
  if (!FROM_EMAIL || !CREW_EMAILS) return err('Email not configured', 503)

  let body: { sessionId?: string; entryId?: string }
  try {
    body = JSON.parse(event.body ?? '{}')
  } catch {
    return err('Invalid JSON', 400)
  }
  const { sessionId, entryId } = body
  if (!sessionId || !entryId) return err('Missing sessionId or entryId', 400)

  const result = await ddb.send(
    new GetCommand({ TableName: TABLE, Key: { PK: `SESSION#${sessionId}`, SK: 'METADATA' } }),
  )
  if (!result.Item) return err('Session not found', 404)

  const rawEntries = result.Item.entries
  const entries: Record<string, any>[] = typeof rawEntries === 'string' ? JSON.parse(rawEntries) : (rawEntries ?? [])
  const entry = entries.find((e) => e.id === entryId)
  if (!entry || !entry.artist || !entry.title) return err('Pick not found', 404)
  if (entry.selector !== caller.userName) return err('Not your pick', 403)

  const tracklist: string[] = entry.tracklist ?? []
  const tags: string[] = entry.genre_tags ?? []
  const facts: string[] = entry.fun_facts ?? []
  const link: string =
    entry.external_link?.url ||
    `https://open.spotify.com/search/${encodeURIComponent(`${entry.artist} ${entry.title}`)}`
  const linkLabel = entry.external_link?.url ? entry.external_link.label || 'Open album' : 'Search on Spotify'
  const meta = [entry.year > 0 ? entry.year : '', entry.format && entry.format !== 'Other' ? entry.format : '']
    .filter(Boolean)
    .join(' · ')
  const subject = `DGS ${sessionId}: ${entry.selector} picked ${entry.artist} — ${entry.title}`

  const text = [
    `${entry.selector} picked ${entry.artist} — ${entry.title}`,
    meta,
    tags.length ? `Genres: ${tags.join(', ')}` : '',
    '',
    `${linkLabel}: ${link}`,
    entry.about_band ? `\nAbout the band\n${entry.about_band}` : '',
    entry.about_album ? `\nAbout the album\n${entry.about_album}` : '',
    facts.length ? `\nFun facts\n${facts.map((f) => `- ${f}`).join('\n')}` : '',
    tracklist.length ? `\nTracklist\n${tracklist.map((t, i) => `${i + 1}. ${t}`).join('\n')}` : '',
  ]
    .filter((l) => l !== '')
    .join('\n')

  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;color:#222">
<p style="margin:0;color:#666">${esc(entry.selector)} picked for ${esc(sessionId)}</p>
<h2 style="margin:4px 0">${esc(entry.artist)} — ${esc(entry.title)}</h2>
${meta ? `<p style="margin:0;color:#666">${esc(meta)}</p>` : ''}
${tags.length ? `<p style="margin:4px 0;color:#666">${tags.map(esc).join(' · ')}</p>` : ''}
<p><a href="${esc(link)}" style="background:#1db954;color:#fff;padding:8px 14px;border-radius:20px;text-decoration:none;display:inline-block">${esc(linkLabel)}</a></p>
${entry.about_band ? `<h3>About the band</h3><p>${esc(entry.about_band)}</p>` : ''}
${entry.about_album ? `<h3>About the album</h3><p>${esc(entry.about_album)}</p>` : ''}
${facts.length ? `<h3>Fun facts</h3><ul>${facts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
${tracklist.length ? `<h3>Tracklist</h3><ol>${tracklist.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}
</div>`

  const recipients = CREW_EMAILS.split(',').map((e) => e.trim()).filter(Boolean)
  await ses.send(
    new SendEmailCommand({
      Source: `Drunken Groove Society <${FROM_EMAIL}>`,
      Destination: { ToAddresses: recipients },
      Message: {
        Subject: { Data: subject },
        Body: { Text: { Data: text }, Html: { Data: html } },
      },
    }),
  )

  return ok({ sent: true })
})
