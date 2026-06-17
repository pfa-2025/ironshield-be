import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import cors from 'cors'
import express from 'express'
import multer from 'multer'
import pg from 'pg'
import { config } from './config.js'
import { sendRegistrationConfirmation } from './email.js'
import { schemaSql } from './schema.js'
import { seedEvents } from './seedEvents.js'
import { seedThoughts } from './seedThoughts.js'

const { Pool } = pg

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
const dataDir = path.join(__dirname, '..', 'data')
const adminFilePath = path.join(dataDir, 'admin.json')
const uploadsDir = path.join(__dirname, '..', 'uploads')
const sessionDurationMs = 1000 * 60 * 60 * 12
let databaseReady = false
let databaseErrorMessage = ''

const pool = new Pool(
  config.database.connectionString
    ? {
        connectionString: config.database.connectionString,
        ssl: config.database.ssl ? { rejectUnauthorized: false } : false,
      }
    : {
        host: config.database.host,
        port: config.database.port,
        database: config.database.database,
        user: config.database.user,
        password: config.database.password,
        ssl: config.database.ssl ? { rejectUnauthorized: false } : false,
      },
)

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL error:', error)
})

app.disable('x-powered-by')

const corsOptions = {
  origin(origin, callback) {
    if (!origin || config.allowedOrigins.includes(origin)) {
      callback(null, true)
      return
    }

    callback(new Error('Origin not allowed by CORS'))
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  optionsSuccessStatus: 204,
}

app.use(cors(corsOptions))
app.use('/uploads', express.static(uploadsDir))
app.use(express.json({ limit: '1mb' }))

const storage = multer.diskStorage({
  destination(_request, _file, callback) {
    callback(null, uploadsDir)
  },
  filename(_request, file, callback) {
    const extension = path.extname(file.originalname || '').toLowerCase()
    const safeExtension = ['.jpg', '.jpeg', '.png', '.webp'].includes(extension)
      ? extension
      : '.jpg'
    callback(null, `${Date.now()}-${crypto.randomUUID()}${safeExtension}`)
  },
})

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter(_request, file, callback) {
    if (file.mimetype.startsWith('image/')) {
      callback(null, true)
      return
    }

    callback(new Error('Only image uploads are allowed'))
  },
})

function asyncHandler(handler) {
  return (request, response, next) => {
    Promise.resolve(handler(request, response, next)).catch(next)
  }
}

function safeCompareText(left, right) {
  if (left.length !== right.length) {
    return false
  }

  return crypto.timingSafeEqual(Buffer.from(left), Buffer.from(right))
}

function hashPassword(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (error, derivedKey) => {
      if (error) {
        reject(error)
        return
      }

      resolve(derivedKey.toString('hex'))
    })
  })
}

function slugify(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase()
}

function formatDate(date) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'America/New_York',
  }).format(new Date(date))
}

function formatTimeRange(startsAt, endsAt) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
    timeZoneName: 'short',
  })

  const start = formatter.format(new Date(startsAt))
  const end = formatter.format(new Date(endsAt))
  const endWithoutZone = end.replace(/\s[A-Z]{3,4}$/, '')

  return `${start.replace(/\s([A-Z]{3,4})$/, '')} - ${endWithoutZone} ${end.match(/\s([A-Z]{3,4})$/)?.[1] || 'ET'}`
}

function formatDateTimeInput(value) {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return ''
  }

  const pad = (number) => String(number).padStart(2, '0')

  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join('-') + `T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function mapEventRow(row) {
  const registrations = Number(row.registrations_count || 0)
  const capacity = Number(row.capacity)
  const soldOut = registrations >= capacity || row.status === 'sold_out'

  return {
    id: Number(row.id),
    slug: row.slug,
    type: row.type,
    theme: row.theme,
    title: row.title,
    description: row.description,
    details: row.details,
    learnings: Array.isArray(row.learnings) ? row.learnings : [],
    date: formatDate(row.starts_at),
    time: formatTimeRange(row.starts_at, row.ends_at),
    location: row.location,
    registrations,
    capacity,
    spotsRemaining: Math.max(capacity - registrations, 0),
    accentKey: row.accent_key,
    bannerImageUrl: row.banner_image_url || '',
    meetingProvider: row.meeting_provider,
    meetingUrl: row.meeting_url || '',
    status: soldOut ? 'sold_out' : row.status,
    soldOut,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    startsAtInput: formatDateTimeInput(row.starts_at),
    endsAtInput: formatDateTimeInput(row.ends_at),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapRegistrationRow(row) {
  return {
    id: Number(row.id),
    eventId: Number(row.event_id),
    fullName: row.full_name,
    email: row.email,
    phone: row.phone || '',
    notes: row.notes || '',
    status: row.status,
    confirmationEmailStatus: row.confirmation_email_status,
    confirmationEmailSentAt: row.confirmation_email_sent_at,
    createdAt: row.created_at,
  }
}

function mapThoughtRow(row) {
  return {
    id: Number(row.id),
    slug: row.slug,
    category: row.category,
    title: row.title,
    description: row.description,
    publishedAt: row.published_at,
    readTime: row.read_time,
    author: row.author,
    intro: row.intro,
    sections: Array.isArray(row.sections) ? row.sections : [],
    bannerImageUrl: row.banner_image_url || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function validateRegistrationPayload(payload) {
  const fullName = String(payload.fullName || '').trim()
  const email = String(payload.email || '').trim()
  const phone = String(payload.phone || '').trim()
  const notes = String(payload.notes || '').trim()

  if (fullName.length < 2) {
    return { error: 'Full name must be at least 2 characters long' }
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailPattern.test(email)) {
    return { error: 'Enter a valid email address' }
  }

  if (phone.length > 40) {
    return { error: 'Phone number is too long' }
  }

  if (notes.length > 1500) {
    return { error: 'Notes must be 1500 characters or less' }
  }

  return {
    fullName,
    email,
    emailNormalized: normalizeEmail(email),
    phone,
    notes,
  }
}

function validateEventPayload(payload) {
  const title = String(payload.title || '').trim()
  const slug = slugify(payload.slug || title)
  const type = String(payload.type || '').trim()
  const theme = String(payload.theme || '').trim()
  const description = String(payload.description || '').trim()
  const details = String(payload.details || '').trim()
  const location = String(payload.location || '').trim()
  const meetingProvider = String(payload.meetingProvider || '').trim()
  const meetingUrl = String(payload.meetingUrl || '').trim()
  const accentKey = String(payload.accentKey || '').trim()
  const status = String(payload.status || '').trim()
  const capacity = Number(payload.capacity)
  const startsAt = new Date(payload.startsAt)
  const endsAt = new Date(payload.endsAt)
  const learnings = Array.isArray(payload.learnings)
    ? payload.learnings
    : String(payload.learnings || '')
        .split('\n')
        .map((item) => item.trim())
        .filter(Boolean)

  if (!title || !slug || !type || !theme || !description || !details || !location) {
    return { error: 'Fill in all required event fields' }
  }

  if (!['zoom', 'google_meet', 'onsite', 'custom'].includes(meetingProvider)) {
    return { error: 'Select a valid meeting provider' }
  }

  if (!['blue', 'purple', 'green', 'gold'].includes(accentKey)) {
    return { error: 'Select a valid accent style' }
  }

  if (!['active', 'inactive', 'sold_out'].includes(status)) {
    return { error: 'Select a valid event status' }
  }

  if (!Number.isInteger(capacity) || capacity < 1) {
    return { error: 'Capacity must be a whole number greater than 0' }
  }

  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    return { error: 'Provide valid start and end dates' }
  }

  if (endsAt <= startsAt) {
    return { error: 'Event end time must be after the start time' }
  }

  if (meetingProvider !== 'onsite' && !meetingUrl) {
    return { error: 'A Zoom or Meet link is required for virtual events' }
  }

  return {
    slug,
    type,
    theme,
    title,
    description,
    details,
    learnings,
    location,
    meetingProvider,
    meetingUrl,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    capacity,
    accentKey,
    status,
  }
}

async function createAdminRecord(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const passwordHash = await hashPassword(password, salt)

  return {
    username: config.adminUsername,
    passwordHash,
    passwordSalt: salt,
    mustChangePassword: password === config.adminInitialPassword,
    updatedAt: new Date().toISOString(),
  }
}

async function ensureAdminFile() {
  await fs.mkdir(dataDir, { recursive: true })

  try {
    await fs.access(adminFilePath)
  } catch {
    const record = await createAdminRecord(config.adminInitialPassword)
    await fs.writeFile(adminFilePath, JSON.stringify(record, null, 2))
    console.log(
      `Created admin account "${config.adminUsername}" with temporary password "${config.adminInitialPassword}". Change it after first login.`,
    )
  }
}

async function readAdminRecord() {
  const content = await fs.readFile(adminFilePath, 'utf8')
  return JSON.parse(content)
}

async function writeAdminRecord(record) {
  await fs.writeFile(adminFilePath, JSON.stringify(record, null, 2))
}

async function verifyPassword(password, record) {
  const hashed = await hashPassword(password, record.passwordSalt)
  return safeCompareText(hashed, record.passwordHash)
}

function signSession(username) {
  const payload = Buffer.from(
    JSON.stringify({
      sub: username,
      exp: Date.now() + sessionDurationMs,
    }),
  ).toString('base64url')

  const signature = crypto
    .createHmac('sha256', config.adminTokenSecret)
    .update(payload)
    .digest('base64url')

  return `${payload}.${signature}`
}

function verifySessionToken(token) {
  const [payload, signature] = token.split('.')

  if (!payload || !signature) {
    return null
  }

  const expectedSignature = crypto
    .createHmac('sha256', config.adminTokenSecret)
    .update(payload)
    .digest('base64url')

  if (!safeCompareText(signature, expectedSignature)) {
    return null
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))

    if (parsed.exp <= Date.now()) {
      return null
    }

    return parsed
  } catch {
    return null
  }
}

async function requireAdminAuth(request, response, next) {
  const authorizationHeader = request.headers.authorization || ''
  const token = authorizationHeader.startsWith('Bearer ')
    ? authorizationHeader.slice(7)
    : ''

  const payload = verifySessionToken(token)

  if (!payload) {
    response.status(401).json({ message: 'Unauthorized' })
    return
  }

  const record = await readAdminRecord()

  if (payload.sub !== record.username) {
    response.status(401).json({ message: 'Unauthorized' })
    return
  }

  request.admin = {
    username: record.username,
    mustChangePassword: record.mustChangePassword,
  }

  next()
}

async function runQuery(text, params = []) {
  return pool.query(text, params)
}

function uploadSingleImage(request, response) {
  return new Promise((resolve, reject) => {
    upload.single('banner')(request, response, (error) => {
      if (error) {
        reject(error)
        return
      }

      resolve()
    })
  })
}

function requireDatabaseReady(_request, response, next) {
  if (databaseReady) {
    next()
    return
  }

  response.status(503).json({
    message:
      databaseErrorMessage ||
      'Database is unavailable. Check PostgreSQL and backend environment configuration.',
  })
}

async function ensureDatabase() {
  await runQuery(schemaSql)

  const eventCountResult = await runQuery('SELECT COUNT(*)::int AS count FROM events')
  const eventCount = eventCountResult.rows[0]?.count || 0

  if (eventCount === 0) {
    for (const event of seedEvents) {
      await runQuery(
        `
          INSERT INTO events (
            slug,
            type,
            theme,
            title,
            description,
            details,
            learnings,
            location,
            meeting_provider,
            meeting_url,
            starts_at,
            ends_at,
            capacity,
            accent_key,
            status
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12, $13, $14, $15
          )
        `,
        [
          event.slug,
          event.type,
          event.theme,
          event.title,
          event.description,
          event.details,
          JSON.stringify(event.learnings),
          event.location,
          event.meetingProvider,
          event.meetingUrl,
          event.startsAt,
          event.endsAt,
          event.capacity,
          event.accentKey,
          event.status,
        ],
      )
    }
  }

  const thoughtCountResult = await runQuery('SELECT COUNT(*)::int AS count FROM thoughts')
  const thoughtCount = thoughtCountResult.rows[0]?.count || 0

  if (thoughtCount === 0) {
    for (const thought of seedThoughts) {
      await runQuery(
        `
          INSERT INTO thoughts (
            slug,
            category,
            title,
            description,
            published_at,
            read_time,
            author,
            intro,
            sections
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb
          )
        `,
        [
          thought.slug,
          thought.category,
          thought.title,
          thought.description,
          thought.publishedAt,
          thought.readTime,
          thought.author,
          thought.intro,
          JSON.stringify(thought.sections),
        ],
      )
    }
  }
}

async function bootstrapDatabase() {
  try {
    await ensureDatabase()
    databaseReady = true
    databaseErrorMessage = ''
    console.log('PostgreSQL connection ready.')
  } catch (error) {
    databaseReady = false
    databaseErrorMessage =
      'Database is unavailable. Check PostgreSQL and backend environment configuration.'
    console.error('PostgreSQL bootstrap failed:', error.message)
  }
}

function getEventListSql(whereClause = '') {
  return `
    SELECT
      events.*,
      COUNT(event_registrations.id)::int AS registrations_count
    FROM events
    LEFT JOIN event_registrations
      ON event_registrations.event_id = events.id
      AND event_registrations.status = 'registered'
    ${whereClause}
    GROUP BY events.id
    ORDER BY events.starts_at ASC
  `
}

async function getEventBySlug(slug) {
  const result = await runQuery(getEventListSql('WHERE events.slug = $1'), [slug])
  return result.rows[0] ? mapEventRow(result.rows[0]) : null
}

async function getThoughtBySlug(slug) {
  const result = await runQuery(
    `
      SELECT *
      FROM thoughts
      WHERE slug = $1
    `,
    [slug],
  )

  return result.rows[0] ? mapThoughtRow(result.rows[0]) : null
}

app.get('/api/health', asyncHandler(async (_request, response) => {
  response.json({
    ok: true,
    database: databaseReady ? 'connected' : 'unavailable',
    databaseMessage: databaseReady ? '' : databaseErrorMessage,
    mailer: config.smtp.host,
  })
}))

app.get('/api/events', requireDatabaseReady, asyncHandler(async (_request, response) => {
  const result = await runQuery(
    getEventListSql(
      "WHERE events.status IN ('active', 'sold_out') AND events.starts_at >= NOW() - INTERVAL '1 day'",
    ),
  )

  response.json({
    events: result.rows.map((row) => mapEventRow(row)),
  })
}))

app.get('/api/events/:slug', requireDatabaseReady, asyncHandler(async (request, response) => {
  const event = await getEventBySlug(request.params.slug)

  if (!event) {
    response.status(404).json({ message: 'Event not found' })
    return
  }

  response.json({ event })
}))

app.get('/api/thoughts', requireDatabaseReady, asyncHandler(async (_request, response) => {
  const result = await runQuery(
    `
      SELECT *
      FROM thoughts
      ORDER BY created_at DESC
    `,
  )

  response.json({
    thoughts: result.rows.map((row) => mapThoughtRow(row)),
  })
}))

app.get('/api/thoughts/:slug', requireDatabaseReady, asyncHandler(async (request, response) => {
  const thought = await getThoughtBySlug(request.params.slug)

  if (!thought) {
    response.status(404).json({ message: 'Thought not found' })
    return
  }

  response.json({ thought })
}))

app.post('/api/events/:slug/register', requireDatabaseReady, asyncHandler(async (request, response) => {
  const registrationInput = validateRegistrationPayload(request.body || {})

  if (registrationInput.error) {
    response.status(400).json({ message: registrationInput.error })
    return
  }

  const client = await pool.connect()
  let eventForEmail
  let registrationForEmail

  try {
    await client.query('BEGIN')

    const eventResult = await client.query(
      `
        SELECT
          events.*,
          COUNT(event_registrations.id)::int AS registrations_count
        FROM events
        LEFT JOIN event_registrations
          ON event_registrations.event_id = events.id
          AND event_registrations.status = 'registered'
        WHERE events.slug = $1
        GROUP BY events.id
        FOR UPDATE OF events
      `,
      [request.params.slug],
    )

    const eventRow = eventResult.rows[0]

    if (!eventRow) {
      await client.query('ROLLBACK')
      response.status(404).json({ message: 'Event not found' })
      return
    }

    const event = mapEventRow(eventRow)

    if (event.status === 'inactive') {
      await client.query('ROLLBACK')
      response.status(400).json({ message: 'Registration is closed for this event' })
      return
    }

    if (event.soldOut) {
      await client.query('ROLLBACK')
      response.status(409).json({ message: 'This event is already full' })
      return
    }

    const registrationResult = await client.query(
      `
        INSERT INTO event_registrations (
          event_id,
          full_name,
          email,
          email_normalized,
          phone,
          notes,
          source_url
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *
      `,
      [
        event.id,
        registrationInput.fullName,
        registrationInput.email,
        registrationInput.emailNormalized,
        registrationInput.phone || null,
        registrationInput.notes || null,
        String(request.headers.origin || config.publicAppUrl),
      ],
    )

    const registration = mapRegistrationRow(registrationResult.rows[0])

    const countResult = await client.query(
      `
        SELECT COUNT(*)::int AS count
        FROM event_registrations
        WHERE event_id = $1 AND status = 'registered'
      `,
      [event.id],
    )

    const nextCount = countResult.rows[0].count

    if (nextCount >= event.capacity) {
      await client.query(
        `
          UPDATE events
          SET status = 'sold_out', updated_at = NOW()
          WHERE id = $1 AND status = 'active'
        `,
        [event.id],
      )
    }

    await client.query('COMMIT')

    eventForEmail = {
      ...event,
      registrations: nextCount,
      soldOut: nextCount >= event.capacity,
    }
    registrationForEmail = registration
  } catch (error) {
    await client.query('ROLLBACK')

    if (error.code === '23505') {
      response
        .status(409)
        .json({ message: 'This email is already registered for the event' })
      return
    }

    throw error
  } finally {
    client.release()
  }

  let emailDeliveryStatus = 'pending'

  try {
    const eventUrl = `${config.publicAppUrl.replace(/\/$/, '')}/events/${eventForEmail.slug}`
    const emailResult = await sendRegistrationConfirmation({
      registration: registrationForEmail,
      event: eventForEmail,
      eventUrl,
    })

    await runQuery(
      `
        UPDATE event_registrations
        SET confirmation_email_status = 'sent',
            confirmation_email_sent_at = NOW(),
            updated_at = NOW()
        WHERE id = $1
      `,
      [registrationForEmail.id],
    )

    await runQuery(
      `
        INSERT INTO email_logs (
          registration_id,
          recipient_email,
          subject,
          provider,
          status,
          sent_at
        ) VALUES ($1, $2, $3, 'smtp', 'sent', NOW())
      `,
      [registrationForEmail.id, registrationForEmail.email, emailResult.subject],
    )

    emailDeliveryStatus = 'sent'
  } catch (error) {
    await runQuery(
      `
        UPDATE event_registrations
        SET confirmation_email_status = 'failed',
            updated_at = NOW()
        WHERE id = $1
      `,
      [registrationForEmail.id],
    )

    await runQuery(
      `
        INSERT INTO email_logs (
          registration_id,
          recipient_email,
          subject,
          provider,
          status,
          error_message
        ) VALUES ($1, $2, $3, 'smtp', 'failed', $4)
      `,
      [
        registrationForEmail.id,
        registrationForEmail.email,
        `You're registered for ${eventForEmail.title}`,
        error.message,
      ],
    )
  }

  response.status(201).json({
    message:
      emailDeliveryStatus === 'sent'
        ? 'Registration complete. The event access details were sent to the user by email.'
        : 'Registration complete. The user was saved, but email delivery needs attention.',
    registration: registrationForEmail,
    event: eventForEmail,
    emailDeliveryStatus,
  })
}))

app.post('/api/admin/login', asyncHandler(async (request, response) => {
  const { username = '', password = '' } = request.body || {}
  const record = await readAdminRecord()

  if (username !== record.username) {
    response.status(401).json({ message: 'Invalid username or password' })
    return
  }

  const passwordMatches = await verifyPassword(password, record)

  if (!passwordMatches) {
    response.status(401).json({ message: 'Invalid username or password' })
    return
  }

  response.json({
    token: signSession(record.username),
    admin: {
      username: record.username,
      mustChangePassword: record.mustChangePassword,
    },
  })
}))

app.get('/api/admin/session', requireAdminAuth, asyncHandler(async (request, response) => {
  response.json({
    admin: request.admin,
  })
}))

app.post(
  '/api/admin/change-password',
  requireAdminAuth,
  asyncHandler(async (request, response) => {
    const { currentPassword = '', newPassword = '' } = request.body || {}
    const record = await readAdminRecord()

    if (newPassword.length < 8) {
      response
        .status(400)
        .json({ message: 'New password must be at least 8 characters long' })
      return
    }

    const currentPasswordMatches = await verifyPassword(currentPassword, record)

    if (!currentPasswordMatches) {
      response.status(400).json({ message: 'Current password is incorrect' })
      return
    }

    if (currentPassword === newPassword) {
      response
        .status(400)
        .json({ message: 'New password must be different from current password' })
      return
    }

    const nextRecord = await createAdminRecord(newPassword)
    nextRecord.mustChangePassword = false
    nextRecord.username = record.username

    await writeAdminRecord(nextRecord)

    response.json({
      message: 'Password updated successfully',
      admin: {
        username: nextRecord.username,
        mustChangePassword: false,
      },
    })
  }),
)

app.get('/api/admin/events', requireAdminAuth, requireDatabaseReady, asyncHandler(async (_request, response) => {
  const result = await runQuery(getEventListSql())

  response.json({
    events: result.rows.map((row) => mapEventRow(row)),
  })
}))

app.post(
  '/api/admin/events/:id/banner',
  requireAdminAuth,
  requireDatabaseReady,
  asyncHandler(async (request, response) => {
    await uploadSingleImage(request, response)

    if (!request.file) {
      response.status(400).json({ message: 'Select a banner image to upload' })
      return
    }

    const bannerImageUrl = `/uploads/${request.file.filename}`
    const result = await runQuery(
      `
        UPDATE events
        SET banner_image_url = $1,
            updated_at = NOW()
        WHERE id = $2
        RETURNING *
      `,
      [bannerImageUrl, request.params.id],
    )

    if (!result.rows[0]) {
      response.status(404).json({ message: 'Event not found' })
      return
    }

    const countResult = await runQuery(
      `
        SELECT COUNT(*)::int AS count
        FROM event_registrations
        WHERE event_id = $1 AND status = 'registered'
      `,
      [request.params.id],
    )

    response.json({
      message: 'Event banner uploaded successfully',
      event: mapEventRow({
        ...result.rows[0],
        registrations_count: countResult.rows[0].count,
      }),
    })
  }),
)

app.get(
  '/api/admin/events/:id/registrations',
  requireAdminAuth,
  requireDatabaseReady,
  asyncHandler(async (request, response) => {
    const eventResult = await runQuery('SELECT id, title FROM events WHERE id = $1', [
      request.params.id,
    ])

    if (!eventResult.rows[0]) {
      response.status(404).json({ message: 'Event not found' })
      return
    }

    const registrationsResult = await runQuery(
      `
        SELECT *
        FROM event_registrations
        WHERE event_id = $1
        ORDER BY created_at DESC
      `,
      [request.params.id],
    )

    response.json({
      event: {
        id: Number(eventResult.rows[0].id),
        title: eventResult.rows[0].title,
      },
      registrations: registrationsResult.rows.map((row) => mapRegistrationRow(row)),
    })
  }),
)

app.post('/api/admin/events', requireAdminAuth, requireDatabaseReady, asyncHandler(async (request, response) => {
  const payload = validateEventPayload(request.body || {})

  if (payload.error) {
    response.status(400).json({ message: payload.error })
    return
  }

  try {
    const result = await runQuery(
      `
        INSERT INTO events (
          slug,
          type,
          theme,
          title,
          description,
          details,
          learnings,
          location,
          meeting_provider,
          meeting_url,
          starts_at,
          ends_at,
          capacity,
          accent_key,
          status
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12, $13, $14, $15
        )
        RETURNING *
      `,
      [
        payload.slug,
        payload.type,
        payload.theme,
        payload.title,
        payload.description,
        payload.details,
        JSON.stringify(payload.learnings),
        payload.location,
        payload.meetingProvider,
        payload.meetingUrl || null,
        payload.startsAt,
        payload.endsAt,
        payload.capacity,
        payload.accentKey,
        payload.status,
      ],
    )

    response.status(201).json({
      message: 'Event created successfully',
      event: mapEventRow({
        ...result.rows[0],
        registrations_count: 0,
      }),
    })
  } catch (error) {
    if (error.code === '23505') {
      response.status(409).json({ message: 'An event with this slug already exists' })
      return
    }

    throw error
  }
}))

app.put('/api/admin/events/:id', requireAdminAuth, requireDatabaseReady, asyncHandler(async (request, response) => {
  const payload = validateEventPayload(request.body || {})

  if (payload.error) {
    response.status(400).json({ message: payload.error })
    return
  }

  try {
    const result = await runQuery(
      `
        UPDATE events
        SET
          slug = $1,
          type = $2,
          theme = $3,
          title = $4,
          description = $5,
          details = $6,
          learnings = $7::jsonb,
          location = $8,
          meeting_provider = $9,
          meeting_url = $10,
          starts_at = $11,
          ends_at = $12,
          capacity = $13,
          accent_key = $14,
          status = $15,
          updated_at = NOW()
        WHERE id = $16
        RETURNING *
      `,
      [
        payload.slug,
        payload.type,
        payload.theme,
        payload.title,
        payload.description,
        payload.details,
        JSON.stringify(payload.learnings),
        payload.location,
        payload.meetingProvider,
        payload.meetingUrl || null,
        payload.startsAt,
        payload.endsAt,
        payload.capacity,
        payload.accentKey,
        payload.status,
        request.params.id,
      ],
    )

    if (!result.rows[0]) {
      response.status(404).json({ message: 'Event not found' })
      return
    }

    const countResult = await runQuery(
      `
        SELECT COUNT(*)::int AS count
        FROM event_registrations
        WHERE event_id = $1 AND status = 'registered'
      `,
      [request.params.id],
    )

    response.json({
      message: 'Event updated successfully',
      event: mapEventRow({
        ...result.rows[0],
        registrations_count: countResult.rows[0].count,
      }),
    })
  } catch (error) {
    if (error.code === '23505') {
      response.status(409).json({ message: 'An event with this slug already exists' })
      return
    }

    throw error
  }
}))

app.delete(
  '/api/admin/events/:id',
  requireAdminAuth,
  requireDatabaseReady,
  asyncHandler(async (request, response) => {
    const result = await runQuery('DELETE FROM events WHERE id = $1 RETURNING id', [
      request.params.id,
    ])

    if (!result.rows[0]) {
      response.status(404).json({ message: 'Event not found' })
      return
    }

    response.json({ message: 'Event deleted successfully' })
  }),
)

app.get('/api/admin/thoughts', requireAdminAuth, requireDatabaseReady, asyncHandler(async (_request, response) => {
  const result = await runQuery(
    `
      SELECT *
      FROM thoughts
      ORDER BY created_at DESC
    `,
  )

  response.json({
    thoughts: result.rows.map((row) => mapThoughtRow(row)),
  })
}))

app.post(
  '/api/admin/thoughts/:id/banner',
  requireAdminAuth,
  requireDatabaseReady,
  asyncHandler(async (request, response) => {
    await uploadSingleImage(request, response)

    if (!request.file) {
      response.status(400).json({ message: 'Select a banner image to upload' })
      return
    }

    const bannerImageUrl = `/uploads/${request.file.filename}`
    const result = await runQuery(
      `
        UPDATE thoughts
        SET banner_image_url = $1,
            updated_at = NOW()
        WHERE id = $2
        RETURNING *
      `,
      [bannerImageUrl, request.params.id],
    )

    if (!result.rows[0]) {
      response.status(404).json({ message: 'Thought not found' })
      return
    }

    response.json({
      message: 'Thought banner uploaded successfully',
      thought: mapThoughtRow(result.rows[0]),
    })
  }),
)

app.use((error, _request, response, _next) => {
  if (error.message === 'Origin not allowed by CORS') {
    response.status(403).json({ message: error.message })
    return
  }

  console.error(error)
  response.status(500).json({ message: 'Internal server error' })
})

export async function startServer() {
  await ensureAdminFile()
  await fs.mkdir(uploadsDir, { recursive: true })
  await bootstrapDatabase()

  app.listen(config.port, () => {
    console.log(`IronShield backend running on http://localhost:${config.port}`)
  })
}

if (process.argv[1] === __filename) {
  startServer().catch((error) => {
    console.error('Failed to start IronShield backend:', error)
    process.exit(1)
  })
}

export default app
