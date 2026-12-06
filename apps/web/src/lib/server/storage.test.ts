import { afterEach, describe, expect, it, vi } from "vitest";

const ENV_KEYS = ["MINIO_ENDPOINT", "MINIO_BUCKET", "MINIO_ACCESS_KEY", "MINIO_SECRET_KEY"] as const;

describe("storage driver selection", () => {
  const saved: Record<string, string | undefined> = {};

  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    vi.resetModules();
  });

  function snapshotEnv() {
    for (const k of ENV_KEYS) saved[k] = process.env[k];
  }

  it("uses local when MinIO env is incomplete", async () => {
    snapshotEnv();
    for (const k of ENV_KEYS) delete process.env[k];
    process.env.MINIO_ENDPOINT = "http://localhost:9002";
    process.env.MINIO_BUCKET = "boardora";
    // missing keys → local
    vi.resetModules();
    const { activeStorageDriver, buildStorageKey } = await import("./storage");
    expect(activeStorageDriver()).toBe("local");
    expect(buildStorageKey("ws", "img", "png")).toBe("ws/img.png");
  });

  it("uses s3 when all MinIO env vars are set", async () => {
    snapshotEnv();
    process.env.MINIO_ENDPOINT = "http://localhost:9002";
    process.env.MINIO_BUCKET = "boardora";
    process.env.MINIO_ACCESS_KEY = "test-access";
    process.env.MINIO_SECRET_KEY = "test-secret";
    vi.resetModules();
    const { activeStorageDriver, buildStorageKey } = await import("./storage");
    expect(activeStorageDriver()).toBe("s3");
    expect(buildStorageKey("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "png")).toBe(
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.png",
    );
  });
});
