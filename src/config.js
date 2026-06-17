import dotenv from 'dotenv'

dotenv.config()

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
    .map((entry) => entry.trim())
    .filter(Boolean)
}

export const config = {
  nodeEnv: textEnv('NODE_ENV', 'development'),
  port: numberEnv('PORT', 4000),
  publicAppUrl: textEnv('PUBLIC_APP_URL', 'http://localhost:5173'),
  allowedOrigins: listEnv('ALLOWED_ORIGINS', ['http://localhost:5173']),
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
}
