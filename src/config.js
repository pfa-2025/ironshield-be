import dotenv from 'dotenv'

dotenv.config()

function normalizeOrigin(value) {
  const normalized = String(value || '').trim().replace(/\/+$/, '')
  return normalized
}

function textEnv(name, fallback = '') {
  const value = process.env[name]
  return value === undefined || value === '' ? fallback : value
}

function numberEnv(name, fallback) {
  const value = process.env[name]

  if (value === undefined || value === '') {
    return fallback
  }

  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function booleanEnv(name, fallback = false) {
  const value = process.env[name]

  if (value === undefined || value === '') {
    return fallback
  }

  return value === 'true' || value === '1'
}

function listEnv(name, fallback = []) {
  const value = process.env[name]

  if (!value) {
    return fallback
  }

  return value
    .split(',')
    .map((entry) => normalizeOrigin(entry))
    .filter(Boolean)
}

const publicAppUrl = normalizeOrigin(
  textEnv('PUBLIC_APP_URL', 'http://localhost:5173'),
)

const allowedOrigins = Array.from(
  new Set([
    ...listEnv('ALLOWED_ORIGINS', []),
    publicAppUrl,
    'http://localhost:5173',
  ]),
)

export const config = {
  nodeEnv: textEnv('NODE_ENV', 'development'),
  port: numberEnv('PORT', 4000),
  publicAppUrl,
  allowedOrigins,
  adminUsername: textEnv('ADMIN_USERNAME', 'admin'),
  adminInitialPassword: textEnv('ADMIN_INITIAL_PASSWORD', 'ChangeMe123!'),
  adminTokenSecret: textEnv(
    'ADMIN_TOKEN_SECRET',
    'ironshield-local-admin-secret',
  ),
  database: {
    connectionString: textEnv('DATABASE_URL', ''),
    host: textEnv('PGHOST', '127.0.0.1'),
    port: numberEnv('PGPORT', 5432),
    database: textEnv('PGDATABASE', 'ironshield_db'),
    user: textEnv('PGUSER', 'ironshield_user'),
    password: textEnv('PGPASSWORD', 'change_me'),
    ssl: booleanEnv('PGSSL', false),
  },
  smtp: {
    host: textEnv('SMTP_HOST', 'smtp.example.com'),
    port: numberEnv('SMTP_PORT', 587),
    secure: booleanEnv('SMTP_SECURE', false),
    user: textEnv('SMTP_USER', 'demo@example.com'),
    pass: textEnv('SMTP_PASS', 'demo-password'),
    from: textEnv('SMTP_FROM', 'IronShield Financial <noreply@example.com>'),
    replyTo: textEnv('SMTP_REPLY_TO', ''),
  },
  s3: {
    accessKeyId: textEnv('AWS_ACCESS_KEY_ID', ''),
    secretAccessKey: textEnv('AWS_SECRET_ACCESS_KEY', ''),
    region: textEnv('AWS_REGION', ''),
    bucketName: textEnv('S3_BUCKET_NAME', ''),
    publicBaseUrl: normalizeOrigin(textEnv('S3_PUBLIC_BASE_URL', '')),
  },
}
