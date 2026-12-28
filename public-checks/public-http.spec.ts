import { expect, test } from "@playwright/test";

const paths = ["/", "/adotta", "/smarrimenti", "/trovati", "/servizi", "/identita", "/professionisti/login"];

for (const path of paths) {
  test(`anonymous HTML GET ${path}`, async ({ request }, testInfo) => {
    const response = await request.get(path, { maxRedirects: 0, timeout: 18_000 });
    const headers = response.headers();
    const evidence = {
      url: response.url(),
      status: response.status(),
      contentType: headers["content-type"],
      challenge: Boolean(headers["cf-mitigated"] || headers["x-vercel-mitigated"]),
    };

    await testInfo.attach("HTTP evidence", {
      body: JSON.stringify(evidence),
      contentType: "application/json",
    });

    expect(evidence.challenge, "A challenge prevents verification").toBe(false);
    expect(evidence.status).toBe(200);
    expect(evidence.contentType).toContain("text/html");

    const html = await response.text();
    expect(html).not.toContain("<title>Vercel Security Checkpoint</title>");
    const title = html.match(/<title\b[^>]*>([^<]+)<\/title>/i)?.[1];
    expect(title?.trim(), "The HTML has a page title").toBeTruthy();
    expect(title).not.toMatch(/\bUNIMALIA(?:[\W_]|&[a-z0-9#]+;)+UNIMALIA[\W_]*$/i);
  });
}
