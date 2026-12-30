import type { DataCollection, ErrorEvent } from "@sentry/core";

// Sentry 11 defaults to collecting rich data. Never rely on those defaults.
export const minimalDataCollection: DataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  frameContextLines: 0,
};

/**
 * Allowlist technical information; never send URL, request, identity, raw error
 * message, breadcrumbs, arbitrary tags or context from private clinical flows.
 */
export function minimalErrorEvent(event: ErrorEvent): ErrorEvent {
  const values = event.exception?.values?.map(value => ({
    type: "Error",
    value: "Errore applicativo (dettagli privati rimossi)",
    stacktrace: {
      frames: (value.stacktrace?.frames ?? []).map(frame => {
        // Keep only compiled/build code names, not arbitrary runtime URLs.
        const match = frame.filename?.match(/(?:^|\/)((?:[A-Za-z0-9_.-]+\/)*)?([A-Za-z0-9_.-]+\.(?:js|jsx|ts|tsx|mjs|cjs))$/);
        return {
          filename: match ? match[2] : "app",
          lineno: frame.lineno,
          colno: frame.colno,
          in_app: frame.in_app,
        };
      }),
    },
  }));
  return {
    type: event.type,
    event_id: event.event_id,
    timestamp: event.timestamp,
    platform: event.platform,
    level: event.level,
    release: event.release,
    environment: event.environment,
    exception: values?.length ? { values } : undefined,
    message: values?.length ? undefined : "Errore applicativo (dettagli privati rimossi)",
  };
}
