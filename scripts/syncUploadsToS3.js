import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { config } from '../src/config.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const uploadsDir = path.join(__dirname, '..', 'uploads')

function getContentType(filename) {
  const extension = path.extname(filename).toLowerCase()

  if (extension === '.png') {
    return 'image/png'
  }

  if (extension === '.webp') {
    return 'image/webp'
  }

  return 'image/jpeg'
}

function getPublicAssetUrl(filename) {
  const baseUrl =
    config.s3.publicBaseUrl ||
    `https://${config.s3.bucketName}.s3.${config.s3.region}.amazonaws.com`

  return `${baseUrl}/${encodeURIComponent(filename)}`
}

async function main() {
  if (!config.s3.bucketName || !config.s3.region) {
    throw new Error('Set S3_BUCKET_NAME and AWS_REGION before syncing uploads')
  }

  const client = new S3Client({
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

  const entries = await fs.readdir(uploadsDir, { withFileTypes: true })
  const filenames = entries.filter((entry) => entry.isFile()).map((entry) => entry.name)

  if (filenames.length === 0) {
    console.log('No local uploads found to sync.')
    return
  }

  for (const filename of filenames) {
    const filePath = path.join(uploadsDir, filename)
    const body = await fs.readFile(filePath)

    await client.send(
      new PutObjectCommand({
        Bucket: config.s3.bucketName,
        Key: filename,
        Body: body,
        ContentType: getContentType(filename),
      }),
    )

    console.log(`Uploaded ${filename} -> ${getPublicAssetUrl(filename)}`)
  }

  console.log(`Synced ${filenames.length} upload file(s) to S3.`)
}

main().catch((error) => {
  console.error(error.message || error)
  process.exit(1)
})
