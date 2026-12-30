import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import { isNonPublicDeployment } from "./src/lib/seo/deployment";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,

  async headers() {
    const commonSecurityHeaders = [
      {
        key: "Strict-Transport-Security",
        value: "max-age=63072000; includeSubDomains; preload",
      },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Cross-Origin-Resource-Policy", value: "same-site" },
    ];

    const noindex = { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet" };
    const noReferrer = { key: "Referrer-Policy", value: "no-referrer" };
    const privateCache = { key: "Cache-Control", value: "private, no-store, max-age=0" };
    const permissions = (camera = false) => ({
      key: "Permissions-Policy",
      value: `geolocation=(), microphone=(), camera=${camera ? "(self)" : "()" }, usb=(), payment=(), browsing-topics=()`,
    });

    return [
      { source: "/(.*)", headers: [...commonSecurityHeaders, { key: "X-Content-Type-Options", value: "nosniff" }, permissions()] },
      ...["/e/:path*", "/a/:path*", "/emergency/:path*", "/azione/:path*", "/claim/:path*", "/verifica/:path*", "/messaggi-protetti/:path*", "/gestisci-annuncio/:path*", "/identita/:path*", "/animali/:path*", "/profilo/:path*", "/superadmin/:path*", "/billing/:path*", "/miei-annunci/:path*", "/i-miei-annunci/:path*", "/imaging/:path*", "/api/:path*", "/auth/:path*"].map(source => ({
        source, headers: [noindex, privateCache, noReferrer],
      })),
      ...["/login", "/smarrimenti/nuovo", "/trovati/nuovo", "/smarrimento", "/smarrimenti/miei", "/professionisti/:path*"].map(source => ({
        source, headers: [noindex],
      })),
      { source: "/professionisti/veterinario/:city", headers: [{ key: "X-Robots-Tag", value: "index, follow" }] },
      { source: "/professionisti/scansiona/:path*", headers: [permissions(true)] },
      { source: "/scansiona/:path*", headers: [permissions(true), noindex, privateCache] },
      // Last matching header wins, including for otherwise indexable city pages and public assets.
      ...(isNonPublicDeployment() ? [{ source: "/(.*)", headers: [noindex] }] : []),
      // Additional host safeguard if the staging deployment flag was omitted.
      { source: "/(.*)", has: [{ type: "host" as const, value: "staging\\.unimalia\\.it" }], headers: [noindex] },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  telemetry: !isNonPublicDeployment(),

  webpack: {
    automaticVercelMonitors: true,
    treeshake: {
      removeDebugLogging: true,
    },
  },
});
