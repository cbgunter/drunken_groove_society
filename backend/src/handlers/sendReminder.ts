import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses'
import { GetCommand } from '@aws-sdk/lib-dynamodb'
import { ddb, TABLE } from '../lib/dynamo'

// Invoked by EventBridge Scheduler (see template.yaml), not by the HTTP API,
// so there is no caller and no withAuth.
//   monthly  — 1st of the month: ask for picks and meeting availability
//   followup — 8th of the month: nudge whoever still has no pick

const ses = new SESClient({ region: 'us-east-1' })
const FROM_EMAIL = process.env.FROM_EMAIL ?? ''
const CREW_EMAILS = process.env.CREW_EMAILS ?? ''
const APP_URL = process.env.ALLOWED_ORIGIN ?? ''

// Matches DEFAULT_ROSTER in the frontend; CrewEmails is listed in this order.
const ROSTER = ['Corey', 'Doug', 'Mike']

const TIME_ZONE = 'America/New_York'
const FIRST_MONTH = '2027-01'
const MEETING_TIME = '8:00 PM Eastern'

interface Member {
  name: string
  email: string
}

function currentMonth(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit' })
    .formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)!.value
  return `${get('year')}-${get('month')}`
}

// UTC throughout: these are calendar dates, not instants.
function lastFriday(month: string): Date {
  const [year, mon] = month.split('-').map(Number)
  const date = new Date(Date.UTC(year, mon, 0)) // last day of the month
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 2) % 7))
  return date
}

const format = (date: Date, options: Intl.DateTimeFormatOptions) =>
  date.toLocaleDateString('en-US', { ...options, timeZone: 'UTC' })

async function send(to: Member[], replyTo: Member[],subject: string, lines: string[]) {
  await ses.send(
    new SendEmailCommand({
      Source: `Drunken Groove Society <${FROM_EMAIL}>`,
      Destination: { ToAddresses: to.map((m) => m.email) },
      // FROM_EMAIL is a send-only address, so replies go to the crew.
      ReplyToAddresses: replyTo.map((m) => m.email),
      Message: {
        Subject: { Data: subject },
        Body: { Text: { Data: lines.join('\n') } },
      },
    }),
  )
}

export const handler = async (event: { kind: 'monthly' | 'followup' }) => {
  if (!FROM_EMAIL || !CREW_EMAILS) {
    console.warn('Email not configured; no reminder sent')
    return
  }

  const emails = CREW_EMAILS.split(',').map((e) => e.trim())
  if (emails.length !== ROSTER.length) throw new Error('CrewEmails must list one address per roster member')
  const crew: Member[] = ROSTER.map((name, i) => ({ name, email: emails[i] }))

  const month = currentMonth(new Date())
  if (month < FIRST_MONTH) return

  const meeting = lastFriday(month)
  const monthName = format(meeting, { month: 'long', year: 'numeric' })
  const meetingDay = format(meeting, { weekday: 'long', month: 'long', day: 'numeric' })
  const link = `${APP_URL}/?month=${month}`

  const result = await ddb.send(
    new GetCommand({ TableName: TABLE, Key: { PK: `SESSION#${month}`, SK: 'METADATA' } }),
  )
  const session = result.Item
  const rawEntries = session?.entries
  const entries: { selector?: string; artist?: string; title?: string }[] =
    typeof rawEntries === 'string' ? JSON.parse(rawEntries) : (rawEntries ?? [])
  const hasPicked = (name: string) =>
    entries.some((e) => e.selector === name && !!e.artist?.trim() && !!e.title?.trim())

  if (event.kind === 'monthly') {
    await send(
      crew,
      crew,
      `DGS ${monthName}: send in your pick — meeting ${meetingDay}`,
      [
        `It's ${monthName}. Time to submit your album pick:`,
        link,
        '',
        `This month's meeting is ${meetingDay} at ${MEETING_TIME}.`,
        'Please reply all to confirm you can make it.',
      ],
    )
    return
  }

  if (event.kind !== 'followup') throw new Error(`Unknown reminder kind: ${event.kind}`)
  if (session?.skipped || session?.locked) return

  const missing = crew.filter((m) => !hasPicked(m.name))
  if (missing.length === 0) return

  await send(missing, crew,`DGS ${monthName}: your pick is still due`, [
    `${missing.map((m) => m.name).join(' and ')}, we don't have your ${monthName} pick yet.`,
    'Submit it here:',
    link,
  ])
}
