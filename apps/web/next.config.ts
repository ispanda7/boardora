import type { NextConfig } from "next";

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
        ],
      },
    ];
  },
};
export default config;
