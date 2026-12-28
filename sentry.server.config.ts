// This file configures the initialization of Sentry on the server.
// The config you add here will be used whenever the server handles a request.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";
import { minimalErrorEvent } from "./src/lib/security/sentry-minimal";

Sentry.init({
  dsn: "https://b4ed1aa384e1bbca8a81a7e7115dcfaa@o4511234121138176.ingest.de.sentry.io/4511234124349520",

  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  tracesSampleRate: 0,

  // Never send default personal information.
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#sendDefaultPii
  sendDefaultPii: false,
  beforeSend: minimalErrorEvent,
  beforeBreadcrumb: () => null,
});
