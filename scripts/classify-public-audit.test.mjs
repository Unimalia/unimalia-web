import assert from "node:assert/strict";
import test from "node:test";
import { classifyPublicAudit } from "./classify-public-audit.mjs";

const sha = "a".repeat(40);
const routes = ["/", "/adotta", "/smarrimenti", "/trovati", "/servizi", "/identita", "/professionisti/login"];

function attempt(path, status, challenge = false) {
  return {
    status: "failed",
    error: { message: "private diagnostic text" },
    attachments: status === null ? [] : [{
      name: "HTTP evidence",
      contentType: "application/json",
      body: Buffer.from(JSON.stringify({ url: `https://unimalia.it${path}`, status, challenge })).toString("base64"),
    }],
  };
}

function report(outcome, results) {
  const stats = { startTime: "2026-12-21T12:20:38Z", duration: 100, expected: 6, flaky: 0, unexpected: 0, skipped: 0 };
  stats[outcome]++;
  const specs = routes.map((path, index) => ({
    title: `anonymous HTML GET ${path}`,
    tests: index === 0 ? [{ status: outcome, results }] : [{ status: "expected", results: [{ status: "passed" }] }],
  }));
  return { stats, suites: [{ suites: [{ specs }] }] };
}

test("classifies a recovered retry and excludes raw errors", () => {
  const output = classifyPublicAudit(report("flaky", [attempt("/", null), { status: "passed" }]), sha);
  assert.equal(output.tests[0].category, "passed-on-retry");
  assert.equal(output.tests[0].attempts, 2);
  assert.equal(output.counts.flaky, 1);
  assert.doesNotMatch(JSON.stringify(output), /private diagnostic text/);
});

test("requires two compatible readings for HTTP candidates", () => {
  for (const [statuses, category] of [
    [[404, 410], "missing-page-candidate"],
    [[404], "unconfirmed"],
    [[404, null], "unconfirmed"],
    [[502, 503], "outage-candidate"],
    [[301, 404], "redirect"],
    [[404, 429], "access-unverified"],
    [[null, null], "no-http-evidence"],
    [[200, 200], "content-check-failed"],
  ]) {
    const input = report("unexpected", statuses.map(status => attempt("/", status)));
    assert.equal(classifyPublicAudit(input, sha).tests[0].fingerprint, `public-http:${category}:/`);
  }
});

test("treats a challenge as inconclusive even when it returns HTTP 404", () => {
  const input = report("unexpected", [attempt("/", 404), attempt("/", 404, true)]);
  assert.equal(classifyPublicAudit(input, sha).tests[0].category, "access-unverified");
});

test("rejects incomplete or inconsistent reports", () => {
  const input = report("unexpected", [attempt("/", 404)]);
  input.stats.expected--;
  assert.throws(() => classifyPublicAudit(input, sha), /inconsistent/);
  input.suites[0].suites[0].specs.push(input.suites[0].suites[0].specs[0]);
  assert.throws(() => classifyPublicAudit(input, sha), /duplicate/);
});
