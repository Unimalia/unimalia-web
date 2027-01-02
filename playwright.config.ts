import { defineConfig } from "@playwright/test";
import { loadEnvConfig } from "@next/env";
import { isolatedE2ETarget, isolatedLocalServerCommand } from "./e2e/helpers/staging-target";

// Use the same development env precedence as the Next server, including .env.local.
// Explicit runner environment variables remain authoritative.
loadEnvConfig(process.cwd(), true);
const target = isolatedE2ETarget(process.env);

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: 1,
  use: {
    baseURL: target.baseURL,
    headless: true,
    // These suites may contain synthetic clinical data and credentials in traces.
    // Keep diagnostic output disabled by default.
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  reporter: [["list"]],
  webServer: target.local ? {
    command: isolatedLocalServerCommand(target, process.env),
    url: target.baseURL,
    // Existing processes may have been started with production environment variables.
    reuseExistingServer: false,
    timeout: 120_000,
  } : undefined,
});
