import type { NextConfig } from "next";
import withPWAInit from "@ducanh2912/next-pwa";
import {
  DEFAULT_ACCOUNTS_URL,
  DEFAULT_AUTH_URL,
  describeRejectedServiceUrl,
} from "./lib/config/urls";

// NEXT_PUBLIC_* values are inlined at build time. Say so in the build log when
// a configured SAMKIEL URL is ignored (for example the retired
// account.samkiel.tech), so the Vercel setting gets fixed.
for (const [name, fallback] of [
  ["NEXT_PUBLIC_SAMKIEL_ACCOUNTS_URL", DEFAULT_ACCOUNTS_URL],
  ["NEXT_PUBLIC_AUTH_URL", DEFAULT_AUTH_URL],
  ["AUTH_URL", DEFAULT_AUTH_URL],
] as const) {
  const problem = describeRejectedServiceUrl(process.env[name], fallback);
  if (problem) console.warn(`[kiv] ${name}: ${problem}`);
}

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
  customWorkerSrc: "worker",
});

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-XSS-Protection",
            value: "1; mode=block",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
          },
        ],
      },
    ];
  },
};

export default withPWA(nextConfig);

