import { describe, expect, it } from "vitest";
import { csrfViolation } from "./csrf";

describe("csrfViolation", () => {
  it("allows safe methods and missing Origin", () => {
    expect(csrfViolation(new Request("http://localhost:3100/v1/me", { method: "GET" }))).toBeNull();
    expect(csrfViolation(new Request("http://localhost:3100/v1/login", { method: "POST" }))).toBeNull();
  });

  it("rejects cross-origin Origin on mutating requests", () => {
    const req = new Request("http://localhost:3100/v1/login", {
      method: "POST",
      headers: { Origin: "https://evil.example" },
    });
    expect(csrfViolation(req)).toBe("CSRF");
  });

  it("allows same-origin Origin", () => {
    const req = new Request("http://127.0.0.1:3100/v1/workspaces", {
      method: "POST",
      headers: { Origin: "http://127.0.0.1:3100", Host: "127.0.0.1:3100" },
    });
    expect(csrfViolation(req)).toBeNull();
  });
});
