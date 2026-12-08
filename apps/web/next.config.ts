import type { NextConfig } from "next";

const CSP_REPORT_ONLY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data: https://esm.sh",
  "connect-src 'self' ws: wss: http://localhost:3101 http://127.0.0.1:3101 http://localhost:8180 http://127.0.0.1:8180",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "report-uri /api/v1/csp-report",
].join("; ");

const config: NextConfig = {
  reactStrictMode: true,
  // Production builds can set BOARDORA_DIST_DIR so they do not clobber the running dev .next
  distDir: process.env.BOARDORA_DIST_DIR || ".next",
  // Keep the repo free of CLI-generated AGENTS.md during next dev/build.
  agentRules: false,
  devIndicators: false,
  experimental: { agentUpgrade: false },
  allowedDevOrigins: ["127.0.0.1", "localhost", "100.93.252.84"],
  async rewrites() {
    return [{ source: "/v1/:path*", destination: "/api/v1/:path*" }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Report-Only while we collect violations at /api/v1/csp-report; promote to enforcing later.
          { key: "Content-Security-Policy-Report-Only", value: CSP_REPORT_ONLY },
        ],
      },
    ];
  },
};
export default config;
