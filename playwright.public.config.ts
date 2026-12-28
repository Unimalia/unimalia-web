import { defineConfig } from "@playwright/test";

const proxyServer = process.env.HTTPS_PROXY || process.env.https_proxy;

export default defineConfig({
  testDir: "./public-checks",
  testMatch: "public-http.spec.ts",
  workers: 1,
  outputDir: "test-results/public-http",
  retries: 1,
  timeout: 25_000,
  reporter: [["list"], ["json", { outputFile: "test-results/public-http.json" }]],
  use: {
    proxy: proxyServer ? { server: proxyServer } : undefined,
    baseURL: "https://unimalia.it",
    extraHTTPHeaders: { Accept: "text/html", "Cache-Control": "no-cache" },
  },
});
