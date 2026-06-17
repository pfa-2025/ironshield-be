# IronShield Backend

Express backend for admin auth, event registration, thought/event banner uploads, PostgreSQL storage, and email delivery.

## Main stack

- Express
- PostgreSQL
- Nodemailer
- Multer

## Local development

```bash
npm install
npm run dev
```

Runs by default at `http://localhost:4000`.

## Environment

Use `.env` for real values.

Example keys are in `.env.example`.

Important keys:

```env
PORT=
PUBLIC_APP_URL=
ALLOWED_ORIGINS=
ADMIN_USERNAME=
ADMIN_INITIAL_PASSWORD=
ADMIN_TOKEN_SECRET=
PGHOST=
PGPORT=
PGDATABASE=
PGUSER=
PGPASSWORD=
PGSSL=
SMTP_HOST=
SMTP_PORT=
SMTP_SECURE=
SMTP_USER=
SMTP_PASS=
SMTP_FROM=
SMTP_REPLY_TO=
```

## What this backend handles

- admin login, session, and password change
- public events API
- public thoughts API
- event registration storage
- confirmation emails
- event banner uploads
- thought banner uploads

## Main folders

- `src/` backend source
- `uploads/` uploaded banner images
- `data/` local admin JSON file

## Commands

```bash
npm run dev
npm run start
```
