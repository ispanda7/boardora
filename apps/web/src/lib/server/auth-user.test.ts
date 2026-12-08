import { beforeEach, describe, expect, it, vi } from "vitest";
import { generatePat, sha256Hex } from "../token-hash";

const queryMock = vi.fn();
const currentUserMock = vi.fn();
vi.mock("../db", () => ({ query: (...a: unknown[]) => queryMock(...a) }));
vi.mock("../session", () => ({ currentUser: () => currentUserMock() }));

import { currentUserFromRequest } from "./auth-user";

const req = (h?: string) => new Request("http://x.test/api", { headers: h ? { authorization: h } : {} });

beforeEach(() => {
  queryMock.mockReset();
  currentUserMock.mockReset();
});

describe("currentUserFromRequest", () => {
  it("falls back to the cookie session when no Bearer header", async () => {
    currentUserMock.mockResolvedValue({ id: "u1", email: "a@example.com" });
    expect(await currentUserFromRequest(req())).toEqual({ id: "u1", email: "a@example.com" });
    expect(queryMock).not.toHaveBeenCalled();
  });

  it("resolves a valid PAT by sha256 hash and bumps last_used_at", async () => {
    const { token, hash } = generatePat();
    queryMock.mockResolvedValueOnce({ rows: [{ id: "u2", email: "b@example.com", token_id: "t1" }] });
    queryMock.mockResolvedValueOnce({ rows: [] });
    const u = await currentUserFromRequest(req(`Bearer ${token}`));
    expect(u).toEqual({ id: "u2", email: "b@example.com" });
    const [sql, params] = queryMock.mock.calls[0]!;
    expect(sql).toContain("revoked_at IS NULL");
    expect(params).toEqual([hash]);
    expect(params[0]).toBe(sha256Hex(token));
    expect(queryMock.mock.calls[1]![0]).toContain("last_used_at");
    expect(currentUserMock).not.toHaveBeenCalled();
  });

  it("returns null for revoked/unknown tokens and does NOT fall back to the cookie", async () => {
    currentUserMock.mockResolvedValue({ id: "cookie", email: "c@example.com" });
    queryMock.mockResolvedValueOnce({ rows: [] });
    expect(await currentUserFromRequest(req(`Bearer ${generatePat().token}`))).toBeNull();
    expect(currentUserMock).not.toHaveBeenCalled();
  });

  it("rejects malformed bearer tokens without touching the database", async () => {
    expect(await currentUserFromRequest(req("Bearer not-a-pat"))).toBeNull();
    expect(queryMock).not.toHaveBeenCalled();
  });
});