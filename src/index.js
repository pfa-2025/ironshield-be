import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import cors from 'cors'
import express from 'express'
import mysql from 'mysql2/promise'
import multer from 'multer'
import { config } from './config.js'
import {
  sendRegistrationConfirmation,
} from './email.js'
import { schemaSql } from './schema.js'
import { seedEvents } from './seedEvents.js'
import { seedThoughts } from './seedThoughts.js'
import {
  cloneDefaultSiteContent,
  defaultSiteContent,
  siteContentKey,
} from './siteContent.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
const uploadsDir = path.join(__dirname, '..', 'uploads')
const privateDocumentsDir = path.join(__dirname, '..', 'private-documents')
const sessionDurationMs = 1000 * 60 * 60 * 12
let databaseReady = false
let databaseErrorMessage = ''

const s3Client =
  config.s3.bucketName && config.s3.region
    ? new S3Client({
        region: config.s3.region,
        ...(config.s3.accessKeyId && config.s3.secretAccessKey
          ? {
              credentials: {
                accessKeyId: config.s3.accessKeyId,
                secretAccessKey: config.s3.secretAccessKey,
              },
            }
          : {}),
      })
    : null

const pool = config.database.connectionString
  ? mysql.createPool(config.database.connectionString)
  : mysql.createPool({
      host: config.database.host,
      port: config.database.port,
      database: config.database.database,
      user: config.database.user,
      password: config.database.password,
      ssl: config.database.ssl ? { rejectUnauthorized: false } : undefined,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      multipleStatements: true,
    })

app.disable('x-powered-by')

function normalizeOrigin(value) {
  return String(value || '').trim().replace(/\/+$/, '')
}

const allowedCorsOrigins = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://ironshieldfinancial.com',
  'https://www.ironshieldfinancial.com',
  'https://ironshield-fe.tjdem.online',
])

function isAllowedCorsOrigin(origin) {
  const normalizedOrigin = normalizeOrigin(origin)

  if (!normalizedOrigin) {
    return true
  }

  if (allowedCorsOrigins.has(normalizedOrigin)) {
    return true
  }

  if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(normalizedOrigin)) {
    return true
  }

  return false
}

const corsOptions = {
  origin(origin, callback) {
    if (isAllowedCorsOrigin(origin)) {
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
app.get('/uploads/:filename', (request, response) => {
  if (!config.s3.bucketName || !config.s3.region) {
    response.status(404).end()
    return
  }

  response.redirect(302, getS3AssetUrl(request.params.filename))
})
app.use(express.json({ limit: '1mb' }))

function createUploadMiddleware({ maxFileSize, allowVideo = false }) {
  return multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxFileSize,
    },
    fileFilter(_request, file, callback) {
      const isImage = file.mimetype.startsWith('image/')
      const isVideo = allowVideo && file.mimetype.startsWith('video/')

      if (isImage || isVideo) {
        callback(null, true)
        return
      }

      callback(
        new Error(
          allowVideo
            ? 'Only image or video uploads are allowed'
            : 'Only image uploads are allowed',
        ),
      )
    },
  })
}

const imageUpload = createUploadMiddleware({
  maxFileSize: 5 * 1024 * 1024,
})

const mediaUpload = createUploadMiddleware({
  maxFileSize: 50 * 1024 * 1024,
  allowVideo: true,
})

const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 100 * 1024 * 1024,
  },
})

function buildUploadFilename(originalname = '', mimetype = '') {
  const extension = path.extname(originalname).toLowerCase()
  const safeExtension = [
    '.jpg',
    '.jpeg',
    '.png',
    '.webp',
    '.mp4',
    '.mov',
    '.webm',
    '.m4v',
  ].includes(extension)
    ? extension
    : mimetype.startsWith('video/')
      ? '.mp4'
      : '.jpg'

  return `${Date.now()}-${crypto.randomUUID()}${safeExtension}`
}

function buildPrivateDocumentFilename(originalname = '') {
  const rawExtension = path.extname(originalname || '').toLowerCase()
  const safeExtension = /^[.a-z0-9_-]{0,20}$/i.test(rawExtension)
    ? rawExtension
    : '.bin'

  return `${Date.now()}-${crypto.randomUUID()}${safeExtension || '.bin'}`
}

function getS3PublicBaseUrl() {
  if (config.s3.publicBaseUrl) {
    return config.s3.publicBaseUrl
  }

  return `https://${config.s3.bucketName}.s3.${config.s3.region}.amazonaws.com`
}

function getS3AssetUrl(filename) {
  return `${getS3PublicBaseUrl()}/${encodeURIComponent(filename)}`
}

async function persistUploadedFile(file) {
  const filename = buildUploadFilename(file.originalname, file.mimetype || '')

  if (s3Client) {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: config.s3.bucketName,
        Key: filename,
        Body: file.buffer,
        ContentType: file.mimetype || 'application/octet-stream',
      }),
    )

    return getS3AssetUrl(filename)
  }

  await fs.mkdir(uploadsDir, { recursive: true })
  await fs.writeFile(path.join(uploadsDir, filename), file.buffer)

  return `/uploads/${filename}`
}

async function persistUploadedImage(file) {
  return persistUploadedFile(file)
}

async function persistPrivateDocument(file) {
  const storedFilename = buildPrivateDocumentFilename(file.originalname || '')

  await fs.mkdir(privateDocumentsDir, { recursive: true })
  await fs.writeFile(path.join(privateDocumentsDir, storedFilename), file.buffer)

  return storedFilename
}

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

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase()
}

function normalizeFolderName(value) {
  const normalized = String(value || '')
    .trim()
    .replace(/\s+/g, ' ')

  return normalized || 'General'
}

function parseJsonValue(value, fallback) {
  if (value === null || value === undefined || value === '') {
    return fallback
  }

  if (typeof value === 'object') {
    return value
  }

  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

function toMySqlSql(text) {
  return text
    .replace(/\$(\d+)/g, '?')
    .replace(/::jsonb/g, '')
}

function normalizeQueryResult(result) {
  if (Array.isArray(result)) {
    return {
      rows: result,
      rowCount: result.length,
      insertId: 0,
      affectedRows: result.length,
    }
  }

  return {
    rows: [],
    rowCount: Number(result.affectedRows || 0),
    insertId: Number(result.insertId || 0),
    affectedRows: Number(result.affectedRows || 0),
  }
}

async function executeQuery(executor, text, params = []) {
  const [result] = await executor.query(toMySqlSql(text), params)
  return normalizeQueryResult(result)
}

function isDuplicateEntryError(error) {
  return error?.code === 'ER_DUP_ENTRY'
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
  const learnings = parseJsonValue(row.learnings, [])

  return {
    id: Number(row.id),
    slug: row.slug,
    type: row.type,
    theme: row.theme,
    title: row.title,
    description: row.description,
    details: row.details,
    learnings: Array.isArray(learnings) ? learnings : [],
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

function mapAppointmentRow(row) {
  return {
    id: Number(row.id),
    fullName: row.full_name,
    email: row.email,
    phone: row.phone || '',
    preferredDate: row.preferred_date,
    preferredTime: row.preferred_time,
    message: row.message || '',
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapFeedbackRow(row) {
  return {
    id: Number(row.id),
    fullName: row.full_name,
    email: row.email,
    phone: row.phone || '',
    message: row.message,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapTestimonialRow(row) {
  return {
    id: Number(row.id),
    fullName: row.full_name,
    email: row.email,
    roleLabel: row.role_label || '',
    quote: row.quote,
    status: row.status,
    approvedAt: row.approved_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapPublicTestimonialRow(row) {
  return {
    id: Number(row.id),
    fullName: row.full_name,
    roleLabel: row.role_label || '',
    quote: row.quote,
    approvedAt: row.approved_at,
  }
}

function mapCalendlyBookingRow(row) {
  return {
    id: Number(row.id),
    fullName: row.full_name,
    email: row.email,
    phone: row.phone || '',
    eventName: row.event_name || 'Calendly booking',
    scheduledStartAt: row.scheduled_start_at,
    scheduledEndAt: row.scheduled_end_at,
    timezone: row.timezone || '',
    location: row.location || '',
    message: row.message || '',
    status: row.status,
    calendlyEventUri: row.calendly_event_uri || '',
    calendlyInviteeUri: row.calendly_invitee_uri || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapAdminDocumentRow(row) {
  return {
    id: Number(row.id),
    folderName: row.folder_name || 'General',
    storedFilename: row.stored_filename,
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes || 0),
    uploadedBy: row.uploaded_by,
    createdAt: row.created_at,
  }
}

function readCalendlyQuestionAnswer(questions, keywords) {
  if (!Array.isArray(questions) || questions.length === 0) {
    return ''
  }

  for (const item of questions) {
    const questionText = String(
      item?.question || item?.label || item?.name || '',
    ).toLowerCase()

    if (!keywords.some((keyword) => questionText.includes(keyword))) {
      continue
    }

    const answer = item?.answer ?? item?.response ?? item?.value ?? item?.answer_text ?? ''
    const normalizedAnswer = String(answer).trim()

    if (normalizedAnswer) {
      return normalizedAnswer
    }
  }

  return ''
}

function extractCalendlyWebhookPayload(body) {
  const payload =
    body && typeof body === 'object' && !Array.isArray(body) && body.payload && typeof body.payload === 'object'
      ? body.payload
      : body

  const rootEvent = String(body?.event || '').toLowerCase()
  const invitee = payload?.invitee && typeof payload.invitee === 'object' ? payload.invitee : {}
  const event = payload?.event && typeof payload.event === 'object' ? payload.event : {}
  const questions = Array.isArray(payload?.questions_and_answers) ? payload.questions_and_answers : []

  const fullName = [
    String(invitee.name || '').trim(),
    [invitee.first_name, invitee.last_name].filter(Boolean).join(' ').trim(),
    String(payload?.name || '').trim(),
    String(payload?.full_name || '').trim(),
  ].find((value) => value)

  const email = String(invitee.email || payload?.email || '').trim()
  const phone = String(
    invitee.phone_number ||
      payload?.phone_number ||
      readCalendlyQuestionAnswer(questions, ['phone', 'mobile', 'telephone', 'contact number']),
  ).trim()
  const message = readCalendlyQuestionAnswer(questions, [
    'message',
    'notes',
    'note',
    'reason',
    'question',
    'how can we help',
    'what would you like to discuss',
  ])

  const scheduledStartAt = String(
    payload?.start_time || payload?.scheduled_event?.start_time || event.start_time || '',
  ).trim()
  const scheduledEndAt = String(
    payload?.end_time || payload?.scheduled_event?.end_time || event.end_time || '',
  ).trim()

  const eventName = [
    String(event.name || '').trim(),
    String(payload?.event_type?.name || '').trim(),
    String(payload?.event_type?.slug || '').trim(),
    String(payload?.event_type?.title || '').trim(),
  ].find((value) => value) || 'Calendly booking'

  const eventUri = String(event.uri || payload?.event_uri || payload?.event || '').trim()
  const inviteeUri = String(invitee.uri || payload?.invitee_uri || '').trim()

  let status = 'scheduled'
  if (rootEvent.includes('cancel')) {
    status = 'canceled'
  } else if (rootEvent.includes('resched')) {
    status = 'rescheduled'
  } else if (rootEvent.includes('complete')) {
    status = 'completed'
  }

  return {
    fullName: fullName || email || 'Calendly invitee',
    email,
    emailNormalized: normalizeEmail(email),
    phone,
    eventName,
    scheduledStartAt,
    scheduledEndAt: scheduledEndAt || null,
    timezone: String(payload?.timezone || payload?.event_timezone || event?.timezone || '').trim(),
    location: String(payload?.location || event?.location || '').trim(),
    message,
    calendlyEventUri: eventUri,
    calendlyInviteeUri: inviteeUri,
    status,
    rawPayload: body,
  }
}

function mapThoughtRow(row) {
  const sections = parseJsonValue(row.sections, [])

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
    sections: Array.isArray(sections) ? sections : [],
    bannerImageUrl: row.banner_image_url || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapSiteContentRow(row) {
  const content = parseJsonValue(row.content_json, cloneDefaultSiteContent())

  return {
    contentKey: row.content_key,
    content: content && typeof content === 'object' ? content : cloneDefaultSiteContent(),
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

  if (!EMAIL_PATTERN.test(email)) {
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

function validateAppointmentPayload(payload) {
  const fullName = String(payload.fullName || '').trim()
  const email = String(payload.email || '').trim()
  const phone = String(payload.phone || '').trim()
  const message = String(payload.message || '').trim()
  const preferredDate = String(payload.preferredDate || '').trim()
  const preferredTime = String(payload.preferredTime || '').trim()

  if (fullName.length < 2) {
    return { error: 'Full name must be at least 2 characters long' }
  }

  if (!EMAIL_PATTERN.test(email)) {
    return { error: 'Enter a valid email address' }
  }

  if (phone.length > 40) {
    return { error: 'Phone number is too long' }
  }

  if (!preferredDate) {
    return { error: 'Select a preferred date' }
  }

  const parsedDate = new Date(preferredDate)
  if (Number.isNaN(parsedDate.getTime())) {
    return { error: 'Select a valid preferred date' }
  }

  if (!preferredTime || preferredTime.length > 80) {
    return { error: 'Select a valid preferred time' }
  }

  if (message.length > 1500) {
    return { error: 'Message must be 1500 characters or less' }
  }

  return {
    fullName,
    email,
    emailNormalized: normalizeEmail(email),
    phone,
    preferredDate: parsedDate.toISOString().slice(0, 10),
    preferredTime,
    message,
  }
}

function validateFeedbackPayload(payload) {
  const fullName = String(payload.fullName || '').trim()
  const email = String(payload.email || '').trim()
  const phone = String(payload.phone || '').trim()
  const message = String(payload.message || '').trim()

  if (fullName.length < 2) {
    return { error: 'Full name must be at least 2 characters long' }
  }

  if (!EMAIL_PATTERN.test(email)) {
    return { error: 'Enter a valid email address' }
  }

  if (phone.length > 40) {
    return { error: 'Phone number is too long' }
  }

  if (message.length < 10) {
    return { error: 'Feedback must be at least 10 characters long' }
  }

  if (message.length > 2000) {
    return { error: 'Feedback must be 2000 characters or less' }
  }

  return {
    fullName,
    email,
    emailNormalized: normalizeEmail(email),
    phone,
    message,
  }
}

function validateTestimonialPayload(payload) {
  const fullName = String(payload.fullName || '').trim()
  const email = String(payload.email || '').trim()
  const roleLabel = String(payload.roleLabel || '').trim()
  const quote = String(payload.quote || '').trim()

  if (fullName.length < 2) {
    return { error: 'Full name must be at least 2 characters long' }
  }

  if (!EMAIL_PATTERN.test(email)) {
    return { error: 'Enter a valid email address' }
  }

  if (roleLabel.length > 120) {
    return { error: 'Role or location must be 120 characters or less' }
  }

  if (quote.length < 20) {
    return { error: 'Testimonial must be at least 20 characters long' }
  }

  if (quote.length > 1200) {
    return { error: 'Testimonial must be 1200 characters or less' }
  }

  return {
    fullName,
    email,
    emailNormalized: normalizeEmail(email),
    roleLabel,
    quote,
  }
}

function validateEventPayload(payload) {
  const defaultEventCapacity = 999999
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
  const hasExplicitCapacity =
    payload.capacity !== undefined &&
    payload.capacity !== null &&
    `${payload.capacity}`.trim() !== ''
  const capacity = hasExplicitCapacity
    ? Number(payload.capacity)
    : defaultEventCapacity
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

  if (hasExplicitCapacity && (!Number.isInteger(capacity) || capacity < 1)) {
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

function validateThoughtPayload(payload) {
  const title = String(payload.title || '').trim()
  const slug = slugify(payload.slug || title)
  const category = String(payload.category || '').trim()
  const description = String(payload.description || '').trim()
  const publishedAt = String(payload.publishedAt || '').trim()
  const readTime = String(payload.readTime || '').trim()
  const author = String(payload.author || '').trim()
  const intro = String(payload.intro || '').trim()
  const sections = Array.isArray(payload.sections)
    ? payload.sections
    : []

  if (
    !title ||
    !slug ||
    !category ||
    !description ||
    !publishedAt ||
    !readTime ||
    !author ||
    !intro
  ) {
    return { error: 'Fill in all required thought fields' }
  }

  if (!sections.length) {
    return { error: 'Add at least one thought section' }
  }

  const normalizedSections = sections
    .map((section) => ({
      title: String(section?.title || '').trim(),
      body: String(section?.body || '').trim(),
    }))
    .filter((section) => section.title && section.body)

  if (!normalizedSections.length || normalizedSections.length !== sections.length) {
    return { error: 'Each thought section needs both a title and body' }
  }

  return {
    slug,
    category,
    title,
    description,
    publishedAt,
    readTime,
    author,
    intro,
    sections: normalizedSections,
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

async function readLegacyAdminFile() {
  try {
    const legacyPath = path.join(__dirname, '..', 'data', 'admin.json')
    const content = await fs.readFile(legacyPath, 'utf8')
    return JSON.parse(content)
  } catch {
    return null
  }
}

async function ensureAdminRecord() {
  const existingResult = await runQuery(
    'SELECT username FROM admin_users WHERE username = $1',
    [config.adminUsername],
  )

  if (existingResult.rows[0]) {
    return
  }

  const legacyRecord = await readLegacyAdminFile()

  const record = legacyRecord
    ? {
        username: config.adminUsername,
        passwordHash: legacyRecord.passwordHash,
        passwordSalt: legacyRecord.passwordSalt,
        mustChangePassword: Boolean(legacyRecord.mustChangePassword),
      }
    : await createAdminRecord(config.adminInitialPassword)

  await runQuery(
    `
      INSERT INTO admin_users (username, password_hash, password_salt, must_change_password)
      VALUES ($1, $2, $3, $4)
    `,
    [
      record.username,
      record.passwordHash,
      record.passwordSalt,
      record.mustChangePassword ? 1 : 0,
    ],
  )

  if (legacyRecord) {
    console.log(`Migrated admin account "${config.adminUsername}" into the database.`)
  } else {
    console.log(
      `Created admin account "${config.adminUsername}" with temporary password "${config.adminInitialPassword}". Change it after first login.`,
    )
  }
}

function mapAdminUserRow(row) {
  return {
    username: row.username,
    passwordHash: row.password_hash,
    passwordSalt: row.password_salt,
    mustChangePassword: Boolean(row.must_change_password),
    updatedAt: row.updated_at,
  }
}

async function readAdminRecord() {
  const result = await runQuery(
    'SELECT * FROM admin_users WHERE username = $1',
    [config.adminUsername],
  )

  if (!result.rows[0]) {
    throw new Error('Admin account not found')
  }

  return mapAdminUserRow(result.rows[0])
}

async function writeAdminRecord(record) {
  await runQuery(
    `
      UPDATE admin_users
      SET password_hash = $1, password_salt = $2, must_change_password = $3
      WHERE username = $4
    `,
    [
      record.passwordHash,
      record.passwordSalt,
      record.mustChangePassword ? 1 : 0,
      record.username,
    ],
  )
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
  return executeQuery(pool, text, params)
}

async function runConnectionQuery(connection, text, params = []) {
  return executeQuery(connection, text, params)
}

async function insertAndFetchRow({
  executor = pool,
  insertSql,
  insertParams = [],
  selectSql,
  selectParams,
}) {
  const insertResult = await executeQuery(executor, insertSql, insertParams)

  if (!insertResult.insertId && !selectParams) {
    return null
  }

  const result = await executeQuery(
    executor,
    selectSql,
    selectParams || [insertResult.insertId],
  )

  return result.rows[0] || null
}

async function updateAndFetchRow({
  executor = pool,
  updateSql,
  updateParams = [],
  selectSql,
  selectParams,
}) {
  const updateResult = await executeQuery(executor, updateSql, updateParams)

  if (!updateResult.rowCount) {
    return null
  }

  const result = await executeQuery(executor, selectSql, selectParams)
  return result.rows[0] || null
}

function uploadSingleImage(request, response) {
  return new Promise((resolve, reject) => {
    imageUpload.single('banner')(request, response, (error) => {
      if (error) {
        reject(error)
        return
      }

      resolve()
    })
  })
}

function uploadSingleMedia(request, response) {
  return new Promise((resolve, reject) => {
    mediaUpload.single('media')(request, response, (error) => {
      if (error) {
        reject(error)
        return
      }

      resolve()
    })
  })
}

function uploadSingleDocument(request, response) {
  return new Promise((resolve, reject) => {
    documentUpload.single('document')(request, response, (error) => {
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
      'Database is unavailable. Check MySQL and backend environment configuration.',
  })
}

async function ensureDatabase() {
  await runQuery(schemaSql)

  const eventCountResult = await runQuery('SELECT COUNT(*) AS count FROM events')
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
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15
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

  const thoughtCountResult = await runQuery('SELECT COUNT(*) AS count FROM thoughts')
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
            $1, $2, $3, $4, $5, $6, $7, $8, $9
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

  const siteContentCountResult = await runQuery(
    'SELECT COUNT(*) AS count FROM site_content WHERE content_key = $1',
    [siteContentKey],
  )

  const siteContentCount = siteContentCountResult.rows[0]?.count || 0

  if (siteContentCount === 0) {
    await runQuery(
      `
        INSERT INTO site_content (content_key, content_json)
        VALUES ($1, $2)
      `,
      [siteContentKey, JSON.stringify(defaultSiteContent)],
    )
  }

  await ensureAdminRecord()
}

async function bootstrapDatabase() {
  try {
    await ensureDatabase()
    databaseReady = true
    databaseErrorMessage = ''
    console.log('MySQL connection ready.')
  } catch (error) {
    databaseReady = false
    databaseErrorMessage =
      'Database is unavailable. Check MySQL and backend environment configuration.'
    console.error('MySQL bootstrap failed:', error.message)
  }
}

function getEventListSql(whereClause = '') {
  return `
    SELECT
      events.*,
      COALESCE(event_registration_counts.registrations_count, 0) AS registrations_count
    FROM events
    LEFT JOIN (
      SELECT
        event_id,
        COUNT(*) AS registrations_count
      FROM event_registrations
      WHERE status = 'registered'
      GROUP BY event_id
    ) AS event_registration_counts
      ON event_registration_counts.event_id = events.id
    ${whereClause}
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
      "WHERE events.status IN ('active', 'sold_out')",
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
      ORDER BY STR_TO_DATE(published_at, '%M %e, %Y') DESC, created_at DESC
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

app.get('/api/site-content', requireDatabaseReady, asyncHandler(async (_request, response) => {
  const result = await runQuery(
    'SELECT * FROM site_content WHERE content_key = $1',
    [siteContentKey],
  )

  const row = result.rows[0]

  response.json({
    content: row ? mapSiteContentRow(row).content : cloneDefaultSiteContent(),
  })
}))

app.get('/api/testimonials', requireDatabaseReady, asyncHandler(async (_request, response) => {
  const result = await runQuery(
    `
      SELECT *
      FROM testimonial_submissions
      WHERE status = 'approved'
      ORDER BY approved_at IS NULL ASC, approved_at DESC, created_at DESC
    `,
  )

  response.json({
    testimonials: result.rows.map((row) => mapPublicTestimonialRow(row)),
  })
}))

app.post('/api/feedback', requireDatabaseReady, asyncHandler(async (request, response) => {
  const feedbackInput = validateFeedbackPayload(request.body || {})

  if (feedbackInput.error) {
    response.status(400).json({ message: feedbackInput.error })
    return
  }

  const feedbackRow = await insertAndFetchRow({
    insertSql: `
      INSERT INTO feedback_messages (
        full_name,
        email,
        email_normalized,
        phone,
        message,
        source_url
      ) VALUES ($1, $2, $3, $4, $5, $6)
    `,
    insertParams: [
      feedbackInput.fullName,
      feedbackInput.email,
      feedbackInput.emailNormalized,
      feedbackInput.phone || null,
      feedbackInput.message,
      String(request.headers.origin || config.publicAppUrl),
    ],
    selectSql: 'SELECT * FROM feedback_messages WHERE id = $1',
  })

  response.status(201).json({
    message: 'Feedback submitted successfully.',
    feedback: mapFeedbackRow(feedbackRow),
  })
}))

app.post('/api/testimonials', requireDatabaseReady, asyncHandler(async (request, response) => {
  const testimonialInput = validateTestimonialPayload(request.body || {})

  if (testimonialInput.error) {
    response.status(400).json({ message: testimonialInput.error })
    return
  }

  const testimonialRow = await insertAndFetchRow({
    insertSql: `
      INSERT INTO testimonial_submissions (
        full_name,
        email,
        email_normalized,
        role_label,
        quote,
        source_url
      ) VALUES ($1, $2, $3, $4, $5, $6)
    `,
    insertParams: [
      testimonialInput.fullName,
      testimonialInput.email,
      testimonialInput.emailNormalized,
      testimonialInput.roleLabel || null,
      testimonialInput.quote,
      String(request.headers.origin || config.publicAppUrl),
    ],
    selectSql: 'SELECT * FROM testimonial_submissions WHERE id = $1',
  })

  response.status(201).json({
    message: 'Testimonial submitted and sent for admin approval.',
    testimonial: mapTestimonialRow(testimonialRow),
  })
}))

app.post('/api/events/:slug/register', requireDatabaseReady, asyncHandler(async (request, response) => {
  const registrationInput = validateRegistrationPayload(request.body || {})

  if (registrationInput.error) {
    response.status(400).json({ message: registrationInput.error })
    return
  }

  const client = await pool.getConnection()
  let eventForEmail
  let registrationForEmail

  try {
    await client.beginTransaction()

    const eventResult = await runConnectionQuery(
      client,
      `
        SELECT
          events.*
        FROM events
        WHERE events.slug = $1
        FOR UPDATE
      `,
      [request.params.slug],
    )

    const eventRow = eventResult.rows[0]

    if (!eventRow) {
      await client.rollback()
      response.status(404).json({ message: 'Event not found' })
      return
    }

    const event = mapEventRow(eventRow)

    const countResult = await runConnectionQuery(
      client,
      `
        SELECT COUNT(*) AS count
        FROM event_registrations
        WHERE event_id = $1 AND status = 'registered'
      `,
      [event.id],
    )

    const currentRegistrations = countResult.rows[0].count
    event.registrations = currentRegistrations
    event.spotsRemaining = Math.max(event.capacity - currentRegistrations, 0)
    event.soldOut = currentRegistrations >= event.capacity || event.status === 'sold_out'

    if (event.status === 'inactive') {
      await client.rollback()
      response.status(400).json({ message: 'Registration is closed for this event' })
      return
    }

    if (event.soldOut) {
      await client.rollback()
      response.status(409).json({ message: 'This event is already full' })
      return
    }

    const registrationRow = await insertAndFetchRow({
      executor: client,
      insertSql: `
        INSERT INTO event_registrations (
          event_id,
          full_name,
          email,
          email_normalized,
          phone,
          notes,
          source_url
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      `,
      insertParams: [
        event.id,
        registrationInput.fullName,
        registrationInput.email,
        registrationInput.emailNormalized,
        registrationInput.phone || null,
        registrationInput.notes || null,
        String(request.headers.origin || config.publicAppUrl),
      ],
      selectSql: 'SELECT * FROM event_registrations WHERE id = $1',
    })

    const registration = mapRegistrationRow(registrationRow)

    const nextCount = currentRegistrations + 1

    if (nextCount >= event.capacity) {
      await runConnectionQuery(
        client,
        `
          UPDATE events
          SET status = 'sold_out', updated_at = NOW()
          WHERE id = $1 AND status = 'active'
        `,
        [event.id],
      )
    }

    await client.commit()

    eventForEmail = {
      ...event,
      registrations: nextCount,
      soldOut: nextCount >= event.capacity,
    }
    registrationForEmail = registration
  } catch (error) {
    await client.rollback()

    if (isDuplicateEntryError(error)) {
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
    emailDeliveryStatus = 'failed'
    console.error('Failed to send registration confirmation email:', error)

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

app.post('/api/appointments', requireDatabaseReady, asyncHandler(async (request, response) => {
  const appointmentInput = validateAppointmentPayload(request.body || {})

  if (appointmentInput.error) {
    response.status(400).json({ message: appointmentInput.error })
    return
  }

  const appointmentRow = await insertAndFetchRow({
    insertSql: `
      INSERT INTO appointment_requests (
        full_name,
        email,
        email_normalized,
        phone,
        preferred_date,
        preferred_time,
        message,
        source_url
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `,
    insertParams: [
      appointmentInput.fullName,
      appointmentInput.email,
      appointmentInput.emailNormalized,
      appointmentInput.phone || null,
      appointmentInput.preferredDate,
      appointmentInput.preferredTime,
      appointmentInput.message || null,
      String(request.headers.origin || config.publicAppUrl),
    ],
    selectSql: 'SELECT * FROM appointment_requests WHERE id = $1',
  })

  response.status(201).json({
    message: 'Appointment request saved successfully.',
    appointment: mapAppointmentRow(appointmentRow),
  })
}))

app.post('/api/webhooks/calendly', requireDatabaseReady, asyncHandler(async (request, response) => {
  const calendlyInput = extractCalendlyWebhookPayload(request.body || {})

  if (!calendlyInput.email) {
    response.status(400).json({ message: 'Calendly webhook is missing an email address' })
    return
  }

  if (!calendlyInput.scheduledStartAt) {
    response.status(400).json({ message: 'Calendly webhook is missing a start time' })
    return
  }

  const bookingRow = await insertAndFetchRow({
    insertSql: `
      INSERT INTO calendly_bookings (
        calendly_event_uri,
        calendly_invitee_uri,
        full_name,
        email,
        email_normalized,
        phone,
        event_name,
        scheduled_start_at,
        scheduled_end_at,
        timezone,
        location,
        message,
        source_url,
        status,
        raw_payload
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
    `,
    insertParams: [
      calendlyInput.calendlyEventUri || null,
      calendlyInput.calendlyInviteeUri || null,
      calendlyInput.fullName,
      calendlyInput.email,
      calendlyInput.emailNormalized,
      calendlyInput.phone || null,
      calendlyInput.eventName,
      calendlyInput.scheduledStartAt,
      calendlyInput.scheduledEndAt,
      calendlyInput.timezone || null,
      calendlyInput.location || null,
      calendlyInput.message || null,
      String(request.headers.origin || config.publicAppUrl),
      calendlyInput.status,
      JSON.stringify(calendlyInput.rawPayload || {}),
    ],
    selectSql: 'SELECT * FROM calendly_bookings WHERE id = $1',
  })

  response.status(201).json({
    message: 'Calendly booking saved successfully.',
    booking: mapCalendlyBookingRow(bookingRow),
  })
}))

app.put(
  '/api/admin/site-content',
  requireAdminAuth,
  requireDatabaseReady,
  asyncHandler(async (request, response) => {
    const content = request.body?.content

    if (!content || typeof content !== 'object' || Array.isArray(content)) {
      response.status(400).json({ message: 'Provide valid site content data' })
      return
    }

    await runQuery(
      `
        INSERT INTO site_content (content_key, content_json, updated_at)
        VALUES ($1, $2, NOW())
        ON DUPLICATE KEY UPDATE
          content_json = VALUES(content_json),
          updated_at = NOW()
      `,
      [siteContentKey, JSON.stringify(content)],
    )

    const result = await runQuery(
      'SELECT * FROM site_content WHERE content_key = $1',
      [siteContentKey],
    )

    response.json({
      message: 'Website content updated successfully',
      content: mapSiteContentRow(result.rows[0]).content,
    })
  }),
)

app.get(
  '/api/admin/feedback',
  requireAdminAuth,
  requireDatabaseReady,
  asyncHandler(async (_request, response) => {
    const result = await runQuery(
      `
        SELECT *
        FROM feedback_messages
        ORDER BY created_at DESC
      `,
    )

    response.json({
      feedback: result.rows.map((row) => mapFeedbackRow(row)),
    })
  }),
)

app.patch(
  '/api/admin/feedback/:id',
  requireAdminAuth,
  requireDatabaseReady,
  asyncHandler(async (request, response) => {
    const feedbackId = Number(request.params.id)
    const status = String(request.body?.status || '').trim().toLowerCase()

    if (!Number.isInteger(feedbackId) || feedbackId <= 0) {
      response.status(400).json({ message: 'Provide a valid feedback record id' })
      return
    }

    if (!['new', 'reviewed', 'archived'].includes(status)) {
      response.status(400).json({ message: 'Provide a valid feedback status' })
      return
    }

    const feedbackRow = await updateAndFetchRow({
      updateSql: `
        UPDATE feedback_messages
        SET status = $2,
            updated_at = NOW()
        WHERE id = $1
      `,
      updateParams: [feedbackId, status],
      selectSql: 'SELECT * FROM feedback_messages WHERE id = $1',
      selectParams: [feedbackId],
    })

    if (!feedbackRow) {
      response.status(404).json({ message: 'Feedback record not found' })
      return
    }

    response.json({
      message: 'Feedback status updated successfully.',
      feedback: mapFeedbackRow(feedbackRow),
    })
  }),
)

app.get(
  '/api/admin/testimonials',
  requireAdminAuth,
  requireDatabaseReady,
  asyncHandler(async (_request, response) => {
    const result = await runQuery(
      `
        SELECT *
        FROM testimonial_submissions
        ORDER BY
          CASE status
            WHEN 'pending' THEN 0
            WHEN 'approved' THEN 1
            ELSE 2
          END,
          created_at DESC
      `,
    )

    response.json({
      testimonials: result.rows.map((row) => mapTestimonialRow(row)),
    })
  }),
)

app.patch(
  '/api/admin/testimonials/:id',
  requireAdminAuth,
  requireDatabaseReady,
  asyncHandler(async (request, response) => {
    const testimonialId = Number(request.params.id)
    const status = String(request.body?.status || '').trim().toLowerCase()

    if (!Number.isInteger(testimonialId) || testimonialId <= 0) {
      response.status(400).json({ message: 'Provide a valid testimonial record id' })
      return
    }

    if (!['pending', 'approved', 'rejected'].includes(status)) {
      response.status(400).json({ message: 'Provide a valid testimonial status' })
      return
    }

    const testimonialRow = await updateAndFetchRow({
      updateSql: `
        UPDATE testimonial_submissions
        SET status = $2,
            approved_at = CASE WHEN $2 = 'approved' THEN NOW() ELSE NULL END,
            updated_at = NOW()
        WHERE id = $1
      `,
      updateParams: [testimonialId, status],
      selectSql: 'SELECT * FROM testimonial_submissions WHERE id = $1',
      selectParams: [testimonialId],
    })

    if (!testimonialRow) {
      response.status(404).json({ message: 'Testimonial record not found' })
      return
    }

    response.json({
      message: 'Testimonial status updated successfully.',
      testimonial: mapTestimonialRow(testimonialRow),
    })
  }),
)

app.post(
  '/api/admin/gallery/media',
  requireAdminAuth,
  asyncHandler(async (request, response) => {
    await uploadSingleMedia(request, response)

    if (!request.file) {
      response.status(400).json({ message: 'Select an image or video file to upload' })
      return
    }

    const url = await persistUploadedFile(request.file)
    const mediaType = request.file.mimetype.startsWith('video/') ? 'video' : 'image'

    response.status(201).json({
      message: 'Gallery media uploaded successfully',
      media: {
        url,
        mediaType,
      },
    })
  }),
)

app.get(
  '/api/admin/storage/documents',
  requireAdminAuth,
  requireDatabaseReady,
  asyncHandler(async (_request, response) => {
    const result = await runQuery(
      `
        SELECT *
        FROM admin_documents
        ORDER BY folder_name ASC, created_at DESC, id DESC
      `,
    )

    const documents = result.rows.map((row) => mapAdminDocumentRow(row))
    const folders = Array.from(
      new Set(documents.map((document) => document.folderName || 'General')),
    )

    response.json({
      documents,
      folders,
    })
  }),
)

app.post(
  '/api/admin/storage/documents',
  requireAdminAuth,
  requireDatabaseReady,
  asyncHandler(async (request, response) => {
    await uploadSingleDocument(request, response)

    if (!request.file) {
      response.status(400).json({ message: 'Select a document to upload' })
      return
    }

    if (!request.file.size) {
      response.status(400).json({ message: 'Uploaded document is empty' })
      return
    }

    const folderName = normalizeFolderName(request.body?.folderName)

    if (folderName.length > 80) {
      response.status(400).json({ message: 'Folder name must be 80 characters or less' })
      return
    }

    const storedFilename = await persistPrivateDocument(request.file)
    const documentRow = await insertAndFetchRow({
      insertSql: `
        INSERT INTO admin_documents (
          folder_name,
          stored_filename,
          original_filename,
          mime_type,
          size_bytes,
          uploaded_by
        ) VALUES ($1, $2, $3, $4, $5, $6)
      `,
      insertParams: [
        folderName,
        storedFilename,
        request.file.originalname || 'document',
        request.file.mimetype || 'application/octet-stream',
        request.file.size || 0,
        request.admin?.username || 'admin',
      ],
      selectSql: 'SELECT * FROM admin_documents WHERE id = $1',
    })

    response.status(201).json({
      message: 'Document uploaded to private storage successfully',
      document: mapAdminDocumentRow(documentRow),
    })
  }),
)

app.get(
  '/api/admin/storage/documents/:id/download',
  requireAdminAuth,
  requireDatabaseReady,
  asyncHandler(async (request, response) => {
    const result = await runQuery(
      'SELECT * FROM admin_documents WHERE id = $1',
      [request.params.id],
    )

    const document = result.rows[0]

    if (!document) {
      response.status(404).json({ message: 'Document not found' })
      return
    }

    const filePath = path.join(privateDocumentsDir, document.stored_filename)

    try {
      await fs.access(filePath)
    } catch {
      response.status(404).json({ message: 'Stored file could not be found' })
      return
    }

    response.setHeader('Content-Type', document.mime_type || 'application/octet-stream')
    response.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(document.original_filename)}`,
    )
    response.sendFile(filePath)
  }),
)

app.delete(
  '/api/admin/storage/documents/:id',
  requireAdminAuth,
  requireDatabaseReady,
  asyncHandler(async (request, response) => {
    const lookupResult = await runQuery(
      'SELECT * FROM admin_documents WHERE id = $1',
      [request.params.id],
    )

    const document = lookupResult.rows[0]

    if (!document) {
      response.status(404).json({ message: 'Document not found' })
      return
    }

    await runQuery('DELETE FROM admin_documents WHERE id = $1', [request.params.id])

    const filePath = path.join(privateDocumentsDir, document.stored_filename)
    await fs.rm(filePath, { force: true })

    response.json({
      message: 'Document removed from private storage successfully',
    })
  }),
)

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

    const bannerImageUrl = await persistUploadedImage(request.file)
    const eventRow = await updateAndFetchRow({
      updateSql: `
        UPDATE events
        SET banner_image_url = $1,
            updated_at = NOW()
        WHERE id = $2
      `,
      updateParams: [bannerImageUrl, request.params.id],
      selectSql: 'SELECT * FROM events WHERE id = $1',
      selectParams: [request.params.id],
    })

    if (!eventRow) {
      response.status(404).json({ message: 'Event not found' })
      return
    }

    const countResult = await runQuery(
      `
        SELECT COUNT(*) AS count
        FROM event_registrations
        WHERE event_id = $1 AND status = 'registered'
      `,
      [request.params.id],
    )

    response.json({
      message: 'Event banner uploaded successfully',
      event: mapEventRow({
        ...eventRow,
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

app.get(
  '/api/admin/users',
  requireAdminAuth,
  requireDatabaseReady,
  asyncHandler(async (_request, response) => {
    const [registrationsResult, appointmentsResult, calendlyBookingsResult] = await Promise.all([
      runQuery(
        `
          SELECT
            event_registrations.*,
            events.title AS event_title,
            events.slug AS event_slug
          FROM event_registrations
          LEFT JOIN events ON events.id = event_registrations.event_id
          ORDER BY event_registrations.created_at DESC
        `,
      ),
      runQuery(
        `
          SELECT *
          FROM appointment_requests
          ORDER BY created_at DESC
        `,
      ),
      runQuery(
        `
          SELECT *
          FROM calendly_bookings
          ORDER BY created_at DESC
        `,
      ),
    ])

    const usersByKey = new Map()

    const ensureUser = ({
      key,
      fullName,
      email,
      phone,
      sourceType,
      createdAt,
    }) => {
      if (!usersByKey.has(key)) {
        usersByKey.set(key, {
          key,
          fullName,
          email,
          phone: phone || '',
          sourceTypes: new Set([sourceType]),
          registrations: [],
          appointments: [],
          calendlyBookings: [],
          firstSeenAt: createdAt,
          lastActivityAt: createdAt,
        })
      }

      const user = usersByKey.get(key)
      user.sourceTypes.add(sourceType)

      if (fullName && (!user.fullName || new Date(createdAt) >= new Date(user.lastActivityAt))) {
        user.fullName = fullName
      }

      if (phone && (!user.phone || new Date(createdAt) >= new Date(user.lastActivityAt))) {
        user.phone = phone
      }

      if (new Date(createdAt) < new Date(user.firstSeenAt)) {
        user.firstSeenAt = createdAt
      }

      if (new Date(createdAt) > new Date(user.lastActivityAt)) {
        user.lastActivityAt = createdAt
      }

      return user
    }

    for (const row of registrationsResult.rows) {
      const key = row.email_normalized || `${row.email}-${row.id}`
      const user = ensureUser({
        key,
        fullName: row.full_name,
        email: row.email,
        phone: row.phone || '',
        sourceType: 'event_registration',
        createdAt: row.created_at,
      })

      user.registrations.push({
        ...mapRegistrationRow(row),
        eventTitle: row.event_title || '',
        eventSlug: row.event_slug || '',
      })
    }

    for (const row of appointmentsResult.rows) {
      const key = row.email_normalized || `${row.email}-${row.id}`
      const user = ensureUser({
        key,
        fullName: row.full_name,
        email: row.email,
        phone: row.phone || '',
        sourceType: 'appointment_request',
        createdAt: row.created_at,
      })

      user.appointments.push(mapAppointmentRow(row))
    }

    for (const row of calendlyBookingsResult.rows) {
      const key = row.email_normalized || `${row.email}-${row.id}`
      const user = ensureUser({
        key,
        fullName: row.full_name,
        email: row.email,
        phone: row.phone || '',
        sourceType: 'calendly_booking',
        createdAt: row.created_at,
      })

      user.calendlyBookings.push(mapCalendlyBookingRow(row))
    }

    const users = Array.from(usersByKey.values())
      .map((user) => ({
        key: user.key,
        fullName: user.fullName,
        email: user.email,
        emailNormalized: user.key,
        phone: user.phone,
        sourceTypes: Array.from(user.sourceTypes),
        registrationCount: user.registrations.length,
        appointmentCount: user.appointments.length,
        calendlyBookingCount: user.calendlyBookings.length,
        firstSeenAt: user.firstSeenAt,
        lastActivityAt: user.lastActivityAt,
        registrations: user.registrations,
        appointments: user.appointments,
        calendlyBookings: user.calendlyBookings,
      }))
      .sort((left, right) => new Date(right.lastActivityAt) - new Date(left.lastActivityAt))

    response.json({
      users,
      summary: {
        totalUsers: users.length,
        registrationUsers: users.filter((user) => user.registrationCount > 0).length,
        appointmentUsers: users.filter((user) => user.appointmentCount > 0).length,
        calendlyBookingUsers: users.filter((user) => user.calendlyBookingCount > 0).length,
        hybridUsers: users.filter(
          (user) => user.registrationCount > 0 && (user.appointmentCount > 0 || user.calendlyBookingCount > 0),
        ).length,
      },
    })
  }),
)

app.delete(
  '/api/admin/users/:emailNormalized',
  requireAdminAuth,
  requireDatabaseReady,
  asyncHandler(async (request, response) => {
    const emailNormalized = normalizeEmail(request.params.emailNormalized)

    if (!emailNormalized) {
      response.status(400).json({ message: 'A valid user email is required' })
      return
    }

    const [registrationsResult, appointmentsResult, calendlyBookingsResult] = await Promise.all([
      runQuery('DELETE FROM event_registrations WHERE email_normalized = $1', [emailNormalized]),
      runQuery('DELETE FROM appointment_requests WHERE email_normalized = $1', [emailNormalized]),
      runQuery('DELETE FROM calendly_bookings WHERE email_normalized = $1', [emailNormalized]),
    ])

    const deletedCount =
      registrationsResult.rowCount + appointmentsResult.rowCount + calendlyBookingsResult.rowCount

    response.json({
      message:
        deletedCount > 0
          ? 'User and associated records deleted successfully.'
          : 'No matching user records were found.',
      deletedCount,
    })
  }),
)

app.get(
  '/api/admin/dashboard',
  requireAdminAuth,
  requireDatabaseReady,
  asyncHandler(async (_request, response) => {
    const [
      appointmentRequestsResult,
      calendlyBookingsResult,
      appointmentsThisWeekResult,
      upcomingEventsResult,
      thoughtsResult,
      usersSummaryResult,
    ] = await Promise.all([
      runQuery('SELECT COUNT(*) AS count FROM appointment_requests'),
      runQuery('SELECT COUNT(*) AS count FROM calendly_bookings'),
      runQuery(
        `
          SELECT COUNT(*) AS count
          FROM (
            SELECT created_at FROM appointment_requests WHERE created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
            UNION ALL
            SELECT created_at FROM calendly_bookings WHERE created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
          ) AS recent_appointments
        `,
      ),
      runQuery(
        `
          SELECT COUNT(*) AS count, MIN(starts_at) AS next_starts_at
          FROM events
          WHERE status = 'active'
            AND starts_at >= NOW()
        `,
      ),
      runQuery(
        `
          SELECT COUNT(*) AS count, MAX(created_at) AS last_created_at
          FROM thoughts
        `,
      ),
      runQuery(
        `
          WITH user_activity AS (
            SELECT email_normalized, created_at FROM event_registrations
            UNION ALL
            SELECT email_normalized, created_at FROM appointment_requests
            UNION ALL
            SELECT email_normalized, created_at FROM calendly_bookings
          ),
          first_seen AS (
            SELECT email_normalized, MIN(created_at) AS first_seen_at
            FROM user_activity
            GROUP BY email_normalized
          )
          SELECT
            COUNT(*) AS total_users,
            SUM(
              CASE
                WHEN first_seen_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) THEN 1
                ELSE 0
              END
            ) AS new_users_this_week
          FROM first_seen
        `,
      ),
    ])

    response.json({
      summary: {
        totalAppointments:
          Number(appointmentRequestsResult.rows[0]?.count || 0) +
          Number(calendlyBookingsResult.rows[0]?.count || 0),
        appointmentsThisWeek: Number(appointmentsThisWeekResult.rows[0]?.count || 0),
        upcomingEvents: Number(upcomingEventsResult.rows[0]?.count || 0),
        nextEventStartsAt: upcomingEventsResult.rows[0]?.next_starts_at || null,
        blogArticles: Number(thoughtsResult.rows[0]?.count || 0),
        lastArticleCreatedAt: thoughtsResult.rows[0]?.last_created_at || null,
        activeUsers: Number(usersSummaryResult.rows[0]?.total_users || 0),
        newUsersThisWeek: Number(usersSummaryResult.rows[0]?.new_users_this_week || 0),
      },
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
    const eventRow = await insertAndFetchRow({
      insertSql: `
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
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15
        )
      `,
      insertParams: [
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
      selectSql: 'SELECT * FROM events WHERE id = $1',
    })

    response.status(201).json({
      message: 'Event created successfully',
      event: mapEventRow({
        ...eventRow,
        registrations_count: 0,
      }),
    })
  } catch (error) {
    if (isDuplicateEntryError(error)) {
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
    const eventRow = await updateAndFetchRow({
      updateSql: `
        UPDATE events
        SET
          slug = $1,
          type = $2,
          theme = $3,
          title = $4,
          description = $5,
          details = $6,
          learnings = $7,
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
      `,
      updateParams: [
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
      selectSql: 'SELECT * FROM events WHERE id = $1',
      selectParams: [request.params.id],
    })

    if (!eventRow) {
      response.status(404).json({ message: 'Event not found' })
      return
    }

    const countResult = await runQuery(
      `
        SELECT COUNT(*) AS count
        FROM event_registrations
        WHERE event_id = $1 AND status = 'registered'
      `,
      [request.params.id],
    )

    response.json({
      message: 'Event updated successfully',
      event: mapEventRow({
        ...eventRow,
        registrations_count: countResult.rows[0].count,
      }),
    })
  } catch (error) {
    if (isDuplicateEntryError(error)) {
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
    const result = await runQuery('DELETE FROM events WHERE id = $1', [
      request.params.id,
    ])

    if (!result.rowCount) {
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

app.post('/api/admin/thoughts', requireAdminAuth, requireDatabaseReady, asyncHandler(async (request, response) => {
  const payload = validateThoughtPayload(request.body || {})

  if (payload.error) {
    response.status(400).json({ message: payload.error })
    return
  }

  try {
    const thoughtRow = await insertAndFetchRow({
      insertSql: `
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
          $1, $2, $3, $4, $5, $6, $7, $8, $9
        )
      `,
      insertParams: [
        payload.slug,
        payload.category,
        payload.title,
        payload.description,
        payload.publishedAt,
        payload.readTime,
        payload.author,
        payload.intro,
        JSON.stringify(payload.sections),
      ],
      selectSql: 'SELECT * FROM thoughts WHERE id = $1',
    })

    response.status(201).json({
      message: 'Thought created successfully',
      thought: mapThoughtRow(thoughtRow),
    })
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      response.status(409).json({ message: 'A thought with this slug already exists' })
      return
    }

    throw error
  }
}))

app.put('/api/admin/thoughts/:id', requireAdminAuth, requireDatabaseReady, asyncHandler(async (request, response) => {
  const payload = validateThoughtPayload(request.body || {})

  if (payload.error) {
    response.status(400).json({ message: payload.error })
    return
  }

  try {
    const thoughtRow = await updateAndFetchRow({
      updateSql: `
        UPDATE thoughts
        SET
          slug = $1,
          category = $2,
          title = $3,
          description = $4,
          published_at = $5,
          read_time = $6,
          author = $7,
          intro = $8,
          sections = $9,
          updated_at = NOW()
        WHERE id = $10
      `,
      updateParams: [
        payload.slug,
        payload.category,
        payload.title,
        payload.description,
        payload.publishedAt,
        payload.readTime,
        payload.author,
        payload.intro,
        JSON.stringify(payload.sections),
        request.params.id,
      ],
      selectSql: 'SELECT * FROM thoughts WHERE id = $1',
      selectParams: [request.params.id],
    })

    if (!thoughtRow) {
      response.status(404).json({ message: 'Thought not found' })
      return
    }

    response.json({
      message: 'Thought updated successfully',
      thought: mapThoughtRow(thoughtRow),
    })
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      response.status(409).json({ message: 'A thought with this slug already exists' })
      return
    }

    throw error
  }
}))

app.delete(
  '/api/admin/thoughts/:id',
  requireAdminAuth,
  requireDatabaseReady,
  asyncHandler(async (request, response) => {
    const result = await runQuery('DELETE FROM thoughts WHERE id = $1', [
      request.params.id,
    ])

    if (!result.rowCount) {
      response.status(404).json({ message: 'Thought not found' })
      return
    }

    response.json({ message: 'Thought deleted successfully' })
  }),
)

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

    const bannerImageUrl = await persistUploadedImage(request.file)
    const thoughtRow = await updateAndFetchRow({
      updateSql: `
        UPDATE thoughts
        SET banner_image_url = $1,
            updated_at = NOW()
        WHERE id = $2
      `,
      updateParams: [bannerImageUrl, request.params.id],
      selectSql: 'SELECT * FROM thoughts WHERE id = $1',
      selectParams: [request.params.id],
    })

    if (!thoughtRow) {
      response.status(404).json({ message: 'Thought not found' })
      return
    }

    response.json({
      message: 'Thought banner uploaded successfully',
      thought: mapThoughtRow(thoughtRow),
    })
  }),
)

app.use((error, _request, response, _next) => {
  if (error.message === 'Origin not allowed by CORS') {
    response.status(403).json({ message: error.message })
    return
  }

  if (error.code === 'LIMIT_FILE_SIZE') {
    response.status(413).json({
      message:
        error.field === 'media'
          ? 'Gallery media files must be 50 MB or smaller.'
          : error.field === 'document'
            ? 'Private storage documents must be 100 MB or smaller.'
          : 'Banner images must be 5 MB or smaller.',
    })
    return
  }

  console.error(error)
  response.status(500).json({ message: 'Internal server error' })
})

async function initializeLocalStorage() {
  try {
    await fs.mkdir(uploadsDir, { recursive: true })
    await fs.mkdir(privateDocumentsDir, { recursive: true })
  } catch (error) {
    console.error('Local storage initialization failed:', error.message)
  }
}

const initialization = Promise.all([
  initializeLocalStorage(),
  bootstrapDatabase(),
])

export async function startServer() {
  await initialization

  app.listen(config.port, () => {
    console.log(`IronShield backend running on http://localhost:${config.port}`)
  })
}

if (process.argv[1] === __filename) {
  startServer().catch((error) => {
    console.error('Failed to start IronShield backend:', error)
    process.exit(1)
  })
} else {
  await initialization
}

export default app
