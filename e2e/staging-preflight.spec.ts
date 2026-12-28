import { test, expect } from "@playwright/test";

// No login, third-party calls, browser storage, mutation or redirect following.
// The Playwright config enforces the declared isolated target before any test.
const options = { maxRedirects: 0, failOnStatusCode: false } as const;

for (const path of ["/", "/chi-siamo", "/professionisti/veterinario/firenze", "/favicon-96x96.png"]) {
  test("staging noindex: " + path, async ({ request }) => {
    const response = await request.get(path, options);
    expect(response.status(), "staging must be reachable (edge denial is not a pass)").toBe(200);
    expect(response.headers()["x-robots-tag"] ?? "").toMatch(/\bnoindex\b/i);
    expect(response.headers()["x-robots-tag"] ?? "").toMatch(/\bnofollow\b/i);
  });
}

test("staging robots disallow all and omit sitemap", async ({ request }) => {
  const response = await request.get("/robots.txt", options);
  expect(response.status()).toBe(200);
  const body = await response.text();
  expect(body).toMatch(/^Disallow:\s*\/\s*$/im);
  expect(body).not.toMatch(/^Sitemap:/im);
});

test("staging sitemap contains no public URLs", async ({ request }) => {
  const response = await request.get("/sitemap.xml", options);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"] ?? "").toContain("application/xml");
  expect(response.headers()["cache-control"] ?? "").toContain("no-store");
  expect(await response.text()).not.toMatch(/<loc[\s>]/i);
});

for (const path of ["/api/me", "/api/consult-requests", "/api/clinic/imaging/multipart/list-drafts"]) {
  test("staging anonymous access denied: " + path, async ({ request }) => {
    const response = await request.get(path, options);
    expect([401, 403]).toContain(response.status());
    expect(response.headers()["content-type"] ?? "").toContain("application/json");
    expect(response.headers()["cf-mitigated"] ?? "").not.toBe("challenge");
    expect(response.headers()["x-robots-tag"] ?? "").toMatch(/\bnoindex\b/i);
  });
}
