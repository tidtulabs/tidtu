import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { logger } from "@lib/logger";

export function getR2NodeClient() {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID || "";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID || "";
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY || "";
  const endpoint = process.env.R2_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`;

  if (!accessKeyId || !secretAccessKey || !accountId) {
    return null;
  }

  return new S3Client({
    region: "auto",
    endpoint,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
}

export async function uploadToR2Node(
  key: string,
  buffer: ArrayBuffer | Buffer,
  contentType: string,
): Promise<string> {
  const nodeBuf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const isDevMode =
    process.env.NODE_ENV === "dev" ||
    !process.env.R2_ACCESS_KEY_ID ||
    !process.env.R2_SECRET_ACCESS_KEY;

  if (isDevMode) {
    logger.debug({ key }, "[R2] Uploading to LOCAL Miniflare R2");
    const { getMiniflareR2 } = require("../lib/miniflare");
    const mfR2 = await getMiniflareR2();
    await mfR2.put(key, nodeBuf, {
      httpMetadata: { contentType },
    });
    return key;
  }

  const client = getR2NodeClient();
  if (!client) {
    throw new Error("R2 client not initialized. Check Cloudflare credentials in .env");
  }

  const bucketName = process.env.R2_BUCKET_NAME || "tidtu-files-v2";
  const endpoint = process.env.R2_ENDPOINT || "";
  logger.debug({ key, bucketName, endpoint }, "[R2] Uploading to REMOTE R2");

  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: key,
    Body: nodeBuf,
    ContentType: contentType,
  });

  await client.send(command);
  return key;
}

export async function getFromR2Node(key: string): Promise<Buffer | null> {
  const isDevMode =
    process.env.NODE_ENV === "dev" ||
    !process.env.R2_ACCESS_KEY_ID ||
    !process.env.R2_SECRET_ACCESS_KEY;

  if (isDevMode) {
    logger.debug({ key }, "[R2] Fetching from LOCAL Miniflare R2");
    try {
      const { getMiniflareR2 } = require("../lib/miniflare");
      const mfR2 = await getMiniflareR2();
      const object = await mfR2.get(key);
      if (object) {
        const arrayBuf = await object.arrayBuffer();
        return Buffer.from(arrayBuf);
      }
      logger.warn({ key }, "[R2] Object not found in LOCAL Miniflare R2");
      return null;
    } catch (err: any) {
      logger.error({ err, key }, "[R2] Local Miniflare fetch failed");
      return null;
    }
  }

  const client = getR2NodeClient();
  if (!client) return null;

  const bucketName = process.env.R2_BUCKET_NAME || "tidtu-files-v2";
  const endpoint = process.env.R2_ENDPOINT || "";
  logger.debug({ key, bucketName, endpoint }, "[R2] Fetching from REMOTE R2");
  try {
    const command = new GetObjectCommand({
      Bucket: bucketName,
      Key: key,
    });
    const response = await client.send(command);
    if (!response.Body) return null;

    const byteArray = await response.Body.transformToByteArray();
    return Buffer.from(byteArray);
  } catch (err: any) {
    logger.error({ err, key }, "[R2] Failed to get remote object");
    return null;
  }
}

export async function deleteFromR2Node(key: string): Promise<void> {
  const isDevMode =
    process.env.NODE_ENV === "dev" ||
    !process.env.R2_ACCESS_KEY_ID ||
    !process.env.R2_SECRET_ACCESS_KEY;

  if (isDevMode) {
    logger.debug({ key }, "[R2] Deleting from LOCAL Miniflare R2");
    try {
      const { getMiniflareR2 } = require("../lib/miniflare");
      const mfR2 = await getMiniflareR2();
      await mfR2.delete(key);
    } catch (err: any) {
      logger.error({ err, key }, "[R2] Local Miniflare delete failed");
    }
    return;
  }

  const client = getR2NodeClient();
  if (!client) return;

  const bucketName = process.env.R2_BUCKET_NAME || "tidtu-files-v2";
  try {
    const command = new DeleteObjectCommand({
      Bucket: bucketName,
      Key: key,
    });
    await client.send(command);
    logger.debug({ key, bucketName }, "[R2] Deleted object from REMOTE R2");
  } catch (err: any) {
    logger.error({ err, key }, "[R2] Failed to delete remote object");
  }
}
