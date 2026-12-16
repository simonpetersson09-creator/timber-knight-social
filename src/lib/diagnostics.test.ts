import { describe, expect, it } from "vitest";
import { diagnosticDetail, diagnosticError, sanitizeDiagnosticDetail, sanitizeDiagnosticText } from "./diagnostics";

describe("diagnostic privacy", () => {
  it("removes nested credentials and image data", () => {
    const result = sanitizeDiagnosticDetail(JSON.stringify({ message: "failed", request: { password: "test-pass", secret: "test-secret", access_token: "test-token", jpeg: "test-image" } }));
    expect(result).toContain("failed");
    for (const value of ["test-pass", "test-secret", "test-token", "test-image"]) expect(result).not.toContain(value);
    expect(JSON.parse(result).request.password).toBe("[redacted]");
  });
  it("strips URL queries, fragments, user info, bearer credentials and IP addresses", () => {
    const result = sanitizeDiagnosticText("https://user:test-pass@example.com/play?id=game&secret=test-secret#token Authorization: Bearer test-bearer 192.168.1.42 postgres://user:test-db@host/db");
    expect(result).toContain("https://example.com/play");
    for (const value of ["test-pass", "test-secret", "test-bearer", "192.168.1.42", "test-db"]) expect(result).not.toContain(value);
  });
  it("scrubs malformed JSON and opaque service keys", () => {
    const result = sanitizeDiagnosticDetail('{"secret":"fake-sensitive-value", password=test-password sb_secret_testprivkey');
    for (const value of ["fake-sensitive-value", "test-password", "testprivkey"]) expect(result).not.toContain(value);
  });
  it("preserves original time and route with valid bounded JSON", () => {
    const result = diagnosticDetail('"\\\n'.repeat(5000), { occurredAt: "2026-12-01T15:51:00.000Z", route: "/play", appVersion: "1.0", nativeBuild: "12", webBuild: "2026-12-01T15:50:00Z", language: "sv" });
    expect(result.length).toBeLessThanOrEqual(2000);
    const parsed = JSON.parse(result);
    expect(parsed.occurredAt).toBe("2026-12-01T15:51:00.000Z");
    expect(parsed.route).toBe("/play");
    expect(parsed.nativeBuild).toBe("12");
  });
  it("uses only a scrubbed message from unexpected thrown objects", () => {
    expect(diagnosticError({ message: "failed", secret: "test-secret" })).toBe("failed");
    expect(diagnosticError({ secret: "test-secret" })).not.toContain("test-secret");
  });
  it("keeps the error message when the stack omits it, as on iOS", () => {
    const error = new Error("Load failed");
    error.stack = "load@https://example.com/app.js:1:2";
    expect(diagnosticError(error)).toBe("Error: Load failed\nload@https://example.com/app.js:1:2");
    const chromium = new Error("boom");
    expect(diagnosticError(chromium).match(/boom/g)?.length).toBe(1);
  });
});