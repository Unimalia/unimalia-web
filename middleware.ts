import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isSensitiveMutationPath, isSameOriginMutation } from "./src/lib/security/request-boundary";

function cspValue(value: string) {
  return value.replace(/\s{2,}/g, " ").trim();
}

function generateNonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);

  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary);
}

// Exact local exception for the isolated Windows collaudo; never a wildcard.
function isLocalCollaudo(req: NextRequest) {
  return process.env.UNIMALIA_DEPLOYMENT_MODE === "staging" &&
    !process.env.VERCEL && !process.env.VERCEL_ENV && !process.env.VERCEL_TARGET_ENV &&
    process.env.NEXT_PUBLIC_SUPABASE_URL === "http://127.0.0.1:54321" &&
    process.env.SUPABASE_URL === "http://127.0.0.1:54321" &&
    req.nextUrl.protocol === "http:" && req.nextUrl.hostname === "127.0.0.1" &&
    ["3100", "3101"].includes(req.nextUrl.port);
}

function buildCsp(nonce: string, localCollaudo = false) {
  return cspValue(`
    default-src 'none';
    base-uri 'none';
    object-src 'none';
    frame-ancestors 'none';
    form-action 'self';

    script-src 'self' 'nonce-${nonce}' 'strict-dynamic'
      https://vercel.live
      https://maps.googleapis.com
      https://maps.gstatic.com
      https://cdn.iubenda.com
      https://embeds.iubenda.com
      https://challenges.cloudflare.com;

    script-src-elem 'self' 'nonce-${nonce}' 'strict-dynamic'
      https://vercel.live
      https://maps.googleapis.com
      https://maps.gstatic.com
      https://cdn.iubenda.com
      https://embeds.iubenda.com
      https://challenges.cloudflare.com;

    script-src-attr 'none';

    style-src 'self' 'unsafe-inline' https://cdn.iubenda.com;
    style-src-elem 'self' 'unsafe-inline' https://cdn.iubenda.com;
    style-src-attr 'unsafe-inline';

    img-src 'self' data: blob: https: https://*.googleusercontent.com https://*.gstatic.com;
    font-src 'self' data: https:;
    connect-src 'self'${localCollaudo ? ' http://127.0.0.1:54321 ws://127.0.0.1:54321' : ''}
      https://*.supabase.co
      https://maps.googleapis.com
      https://*.googleapis.com
      https://maps.gstatic.com
      https://challenges.cloudflare.com
      https://o4511234121138176.ingest.de.sentry.io
      https://*.r2.cloudflarestorage.com;

    frame-src 'self'
      https://www.google.com
      https://google.com
      https://challenges.cloudflare.com;

    manifest-src 'self';
    worker-src 'self' blob:;
    media-src 'self' data: blob: https:;
    ${localCollaudo ? "" : "upgrade-insecure-requests;"}
  `);
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // 🔒 blocco definitivo debug
  if (
    pathname.startsWith("/api/debug") ||
    pathname.startsWith("/api/_debug")
  ) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (isSensitiveMutationPath(pathname) && !isSameOriginMutation(req)) {
    return NextResponse.json({ error: "Richiesta non autorizzata" }, {
      status: 403, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" },
    });
  }

  // bypass statici e api
  if (
    pathname.startsWith("/api") ||
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/manifest.webmanifest"
  ) {
    return NextResponse.next();
  }

  const nonce = generateNonce();
  const csp = buildCsp(nonce, isLocalCollaudo(req));

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  response.headers.set("Content-Security-Policy", csp);

  // hardening base (safe)
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  const privateLink = /^\/(e|a|emergency|azione|claim|verifica|messaggi-protetti|gestisci-annuncio|imaging|auth|profilo|superadmin|identita|animali|billing)(?:\/|$)/.test(pathname);
  response.headers.set("Referrer-Policy", privateLink ? "no-referrer" : "strict-origin-when-cross-origin");
  response.headers.set(
    "Strict-Transport-Security",
    "max-age=63072000; includeSubDomains; preload"
  );
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  response.headers.set(
    "Permissions-Policy",
    `camera=${/^\/(professionisti\/)?scansiona(?:\/|$)/.test(req.nextUrl.pathname) ? "(self)" : "()" }, microphone=(), geolocation=(), usb=(), payment=(), browsing-topics=()`
  );

  return response;
}

export const config = {
  matcher: [
    "/api/debug/:path*",
    "/api/_debug/:path*",
    "/api/superadmin/:path*",
    "/api/profile/:path*",
    {
      source:
        "/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
