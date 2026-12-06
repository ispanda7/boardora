import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import path from "path";

export type StorageDriver = "local" | "s3";

export type StorageObject = {
  body: Buffer;
  contentType?: string;
};

function minioConfigured(): boolean {
  return Boolean(
    process.env.MINIO_ENDPOINT &&
      process.env.MINIO_BUCKET &&
      process.env.MINIO_ACCESS_KEY &&
      process.env.MINIO_SECRET_KEY,
  );
}

/** Runtime driver: S3-compatible when all MinIO env vars are set, else local disk. */
export function activeStorageDriver(): StorageDriver {
  return minioConfigured() ? "s3" : "local";
}

export function buildStorageKey(workspaceId: string, imageId: string, ext: string): string {
  return `${workspaceId}/${imageId}.${ext}`;
}

function localRoot(): string {
  return path.join(process.cwd(), ".data", "images");
}

function s3Client(): S3Client {
  return new S3Client({
    endpoint: process.env.MINIO_ENDPOINT,
    region: "us-east-1",
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.MINIO_ACCESS_KEY!,
      secretAccessKey: process.env.MINIO_SECRET_KEY!,
    },
  });
}

async function putLocal(key: string, buf: Buffer): Promise<"local"> {
  const full = path.join(localRoot(), key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, buf);
  return "local";
}

async function putS3(key: string, buf: Buffer, contentType: string): Promise<"s3"> {
  const client = s3Client();
  await client.send(
    new PutObjectCommand({
      Bucket: process.env.MINIO_BUCKET!,
      Key: key,
      Body: buf,
      ContentType: contentType,
    }),
  );
  return "s3";
}

export async function putObject(
  key: string,
  buf: Buffer,
  contentType: string,
  prefer: StorageDriver = activeStorageDriver(),
): Promise<StorageDriver> {
  if (prefer === "s3" && minioConfigured()) {
    try {
      return await putS3(key, buf, contentType);
    } catch {
      return putLocal(key, buf);
    }
  }
  return putLocal(key, buf);
}

export async function getObject(key: string, driver: StorageDriver = "local"): Promise<StorageObject> {
  if (driver === "s3") {
    const client = s3Client();
    const out = await client.send(
      new GetObjectCommand({
        Bucket: process.env.MINIO_BUCKET!,
        Key: key,
      }),
    );
    const bytes = await out.Body?.transformToByteArray();
    if (!bytes) throw new Error("empty object");
    return { body: Buffer.from(bytes), contentType: out.ContentType };
  }
  const body = await readFile(path.join(localRoot(), key));
  return { body };
}

export async function deleteObject(key: string, driver: StorageDriver = activeStorageDriver()): Promise<void> {
  if (driver === "s3") {
    const client = s3Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: process.env.MINIO_BUCKET!,
        Key: key,
      }),
    );
    return;
  }
  try {
    await unlink(path.join(localRoot(), key));
  } catch {
    /* missing file is fine */
  }
}

/** Smoke helper — does not log credentials or keys. */
export async function headObject(key: string): Promise<boolean> {
  if (activeStorageDriver() !== "s3") return false;
  const client = s3Client();
  await client.send(
    new HeadObjectCommand({
      Bucket: process.env.MINIO_BUCKET!,
      Key: key,
    }),
  );
  return true;
}
