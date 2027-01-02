// This file configures the initialization of Sentry on the server.
// The config you add here will be used whenever the server handles a request.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";
import { minimalDataCollection, minimalErrorEvent } from "./lib/security/sentry-minimal";

import { isNonPublicDeployment } from "./lib/seo/deployment";

Sentry.init({
  enabled: !isNonPublicDeployment(),
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: 0,
  dataCollection: minimalDataCollection,
  beforeSend: minimalErrorEvent,
  beforeBreadcrumb: () => null,
  environment: process.env.SENTRY_ENVIRONMENT,
});