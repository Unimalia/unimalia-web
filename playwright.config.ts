import { defineConfig } from "@playwright/test";
import dotenv from "dotenv";
import { isolatedE2ETarget } from "./e2e/helpers/staging-target";

// Existing environment variables take precedence; do not silently override
// a CI safety setting with a developer's .env.
dotenv.config({ path: ".env", override: false });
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
    command: "npm run dev -- --port " + (new URL(target.baseURL).port || "80"),
    url: target.baseURL,
    // Existing processes may have been started with production environment variables.
    reuseExistingServer: false,
    timeout: 120_000,
  } : undefined,
});
