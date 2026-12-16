/** Shared browser/server scrubbing: diagnostics must never include credentials or URL queries. */
const PRIVATE_KEY = /^(?:password|passwd|secret|secret_hash|token|access_token|refresh_token|push_token|authorization|cookie|apikey|api_key|adminKey|hubToken|jpeg)$/i;

export function sanitizeDiagnosticText(text: string): string {
  return text
    .replace(/\bpostgres(?:ql)?:\/\/[^\s<>"']+/gi, "[database-url]")
    .replace(/https?:\/\/[^\s<>"']+/gi, (value) => {
      try { const url = new URL(value); return `${url.origin}${url.pathname}`; } catch { return "[url]"; }
    })
    .replace(/\bBearer\s+[^\s,"'}]+/gi, "Bearer [redacted]")
    .replace(/\b(?:sb_secret_|sb_publishable_)[A-Za-z0-9_-]+/g, "[redacted]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[redacted]")
    .replace(/((?:password|passwd|secret|secret_hash|access_token|refresh_token|push_token|token|authorization|cookie|apikey|api_key|adminKey|hubToken)["']?\s*[=:]\s*)(?:"[^"\n]*"|'[^'\n]*'|[^\s,;&}\n]+)/gi, "$1[redacted]")
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[ip]")
    .replace(/([?&](?:code|key|id|secret|token|password|hubToken)\s*=)[^\s&#]*/gi, "$1[redacted]");
}

export function sanitizeDiagnosticDetail(detail: string): string {
  try {
    const parsed: unknown = JSON.parse(detail);
    const visit = (value: unknown, depth: number): unknown => {
      if (depth > 8) return "[truncated]";
      if (typeof value === "string") return sanitizeDiagnosticText(value);
      if (Array.isArray(value)) return value.slice(0, 100).map((item) => visit(item, depth + 1));
      if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, PRIVATE_KEY.test(key) ? "[redacted]" : visit(item, depth + 1)]));
      return value;
    };
    return JSON.stringify(visit(parsed, 0));
  } catch { return sanitizeDiagnosticText(detail); }
}

export function diagnosticError(error: unknown): string {
  if (error instanceof Error) {
    // WebKit (every iOS app) leaves the name and message out of stack, so keep them explicitly.
    const head = `${error.name}: ${error.message}`;
    const stack = error.stack ?? "";
    return sanitizeDiagnosticText(!stack ? head : stack.includes(error.message) ? stack : `${head}\n${stack}`);
  }
  if (typeof error === "string") return sanitizeDiagnosticText(error);
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") return sanitizeDiagnosticText(error.message);
  return "Operation failed";
}

export type DiagnosticContext = {
  occurredAt: string;
  route: string;
  appVersion: string;
  nativeBuild: string;
  webBuild: string;
  language: string;
};

/** Keep metadata intact and valid JSON within the existing 2 kB detail limit. */
export function diagnosticDetail(message: string, context: DiagnosticContext): string {
  const safeContext = Object.fromEntries(Object.entries(context).map(([key, value]) => [key, sanitizeDiagnosticText(value).slice(0, 120)]));
  let safeMessage = sanitizeDiagnosticDetail(message).slice(0, 1200);
  let result = JSON.stringify({ ...safeContext, message: safeMessage });
  while (result.length > 2000 && safeMessage.length) {
    safeMessage = safeMessage.slice(0, Math.max(0, safeMessage.length - 100));
    result = JSON.stringify({ ...safeContext, message: safeMessage });
  }
  return result;
}