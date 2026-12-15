import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { sha256 } from './manifest.mjs';

// Private, durable storage. Never return SDK errors: they can contain signed URLs.
export class PublishingStore {
  constructor({ bucket, endpoint, region = 'auto', accessKeyId, secretAccessKey, client }) {
    if (!bucket || !accessKeyId || !secretAccessKey) throw new Error('Configure R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY');
    if (!endpoint?.startsWith('https://')) throw new Error('Configure the HTTPS R2_ENDPOINT');
    this.bucket = bucket;
    this.client = client || new S3Client({ endpoint, region, credentials: { accessKeyId, secretAccessKey }, maxAttempts: 3,
      requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED' });
  }
  async get(key) {
    try {
      const result = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      return { bytes: Buffer.from(await result.Body.transformToByteArray()), etag: result.ETag };
    } catch (error) {
      if (error.name === 'NoSuchKey' || error.$metadata?.httpStatusCode === 404) return null;
      throw new Error('Storage read failed');
    }
  }
  async put(key, bytes, { etag, create = false, contentType = 'application/octet-stream' } = {}) {
    try {
      const result = await this.client.send(new PutObjectCommand({
        Bucket: this.bucket, Key: key, Body: bytes, ContentType: contentType,
        ...(create ? { IfNoneMatch: '*' } : {}), ...(etag ? { IfMatch: etag } : {}),
      }));
      return result.ETag;
    } catch (error) {
      if (error.$metadata?.httpStatusCode === 412 || error.$metadata?.httpStatusCode === 409) throw new Error('Storage conflict: another run changed this record');
      throw new Error('Storage write failed');
    }
  }
  async immutable(key, bytes, contentType) {
    const existing = await this.get(key);
    if (existing) {
      if (sha256(existing.bytes) !== sha256(bytes)) throw new Error(`Immutable archive conflict: ${key}`);
      return;
    }
    await this.put(key, bytes, { create: true, contentType });
  }
  async downloadUrl(key) {
    try {
      return await getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: 3600 });
    } catch { throw new Error('Could not create temporary image delivery URL'); }
  }
}

export function storeFromEnv(env = process.env) {
  return new PublishingStore({ bucket: env.R2_BUCKET, endpoint: env.R2_ENDPOINT,
    region: env.R2_REGION || 'auto', accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY });
}
