import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PutObjectCommand } from '@aws-sdk/client-s3'
import { config } from '../src/config.js'
import { createR2Client, getAssetUrl, isR2Configured } from '../src/storage.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const uploadsDir = path.join(__dirname, '..', 'uploads')

const contentTypes = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
}

function getContentType(filename) {
  return contentTypes[path.extname(filename).toLowerCase()] || 'application/octet-stream'
}

async function main() {
  if (!isR2Configured()) {
    throw new Error(
      'Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET_NAME before syncing uploads',
    )
  }

  const client = createR2Client()
  const entries = await fs.readdir(uploadsDir, { withFileTypes: true })
  const filenames = entries
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)

  if (filenames.length === 0) {
    console.log('No local uploads found to sync.')
    return
  }

  for (const filename of filenames) {
    const body = await fs.readFile(path.join(uploadsDir, filename))

    await client.send(
      new PutObjectCommand({
        Bucket: config.r2.bucketName,
        Key: filename,
        Body: body,
        ContentType: getContentType(filename),
      }),
    )

    console.log(`Uploaded ${filename} -> ${config.r2.publicBaseUrl ? getAssetUrl(filename) : filename}`)
  }

  console.log(`Synced ${filenames.length} upload file(s) to Cloudflare R2.`)
}

main().catch((error) => {
  console.error(error.message || error)
  process.exit(1)
})
