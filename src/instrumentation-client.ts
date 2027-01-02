// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";
import { minimalDataCollection, minimalErrorEvent } from "./lib/security/sentry-minimal";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  // In development teniamolo alto per testare bene.
  // In production lo abbassiamo per non raccogliere troppo.
  tracesSampleRate: 0,

  // Per UNIMALIA meglio partire senza PII automatica.
  dataCollection: minimalDataCollection,
  beforeSend: minimalErrorEvent,
  beforeBreadcrumb: () => null,

  environment: process.env.SENTRY_ENVIRONMENT,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;