import { S3Client } from '@aws-sdk/client-s3'
import { config } from './config.js'

const { r2 } = config

export function isR2Configured() {
  return Boolean(r2.accountId && r2.bucketName && r2.accessKeyId && r2.secretAccessKey)
}

// Cloudflare R2 speaks the S3 API, so the AWS SDK works with a custom endpoint.
export function createR2Client() {
  if (!isR2Configured()) {
    return null
  }

  return new S3Client({
    region: 'auto',
    endpoint: `https://${r2.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: r2.accessKeyId,
      secretAccessKey: r2.secretAccessKey,
    },
  })
}

// R2_PUBLIC_BASE_URL must be the bucket's public r2.dev URL or a custom domain.
export function getAssetUrl(filename) {
  return `${r2.publicBaseUrl}/${encodeURIComponent(filename)}`
}
