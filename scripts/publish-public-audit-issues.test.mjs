import assert from "node:assert/strict";
import test from "node:test";
import { publishPublicAuditIssues } from "./publish-public-audit-issues.mjs";

const sha = "a".repeat(40);
const routes = ["/", "/adotta", "/smarrimenti", "/trovati", "/servizi", "/identita", "/professionisti/login"];

function report(statuses, outcome = "unexpected", timestamp = "2026-12-21T12:20:38Z") {
  const stats = { startTime: timestamp, duration: 300, expected: 6, flaky: 0, unexpected: 0, skipped: 0 };
  stats[outcome]++;
  return { stats, suites: [{ specs: routes.map((path, index) => ({
    title: `anonymous HTML GET ${path}`,
    tests: [{
      status: index === 0 ? outcome : "expected",
      results: index > 0 ? [{ status: "passed" }] : statuses.map(status => ({
        status: status === 200 ? "passed" : "failed",
        error: { message: "private token" },
        attachments: status === null ? [] : [{
          name: "HTTP evidence",
          contentType: "application/json",
          body: Buffer.from(JSON.stringify({ url: `https://unimalia.it${path}`, status, challenge: false })).toString("base64"),
        }],
      })),
    }],
  })) }] };
}

function fakeGitHub(issues = []) {
  const writes = [];
  return {
    issues,
    writes,
    repository: async () => ({ visibility: "private" }),
    listIssues: async () => issues,
    createIssue: async body => {
      const issue = { ...body, number: issues.length + 1 };
      writes.push(["create", issue]);
      issues.push(issue);
      return issue;
    },
    updateIssue: async (number, body) => {
      writes.push(["update", number]);
      Object.assign(issues.find(issue => issue.number === number), body);
    },
  };
}

const publish = (input, github) => publishPublicAuditIssues(input, sha, github, { publish: true });

test("creates one issue with sanitized evidence and deduplicates replay", async () => {
  const github = fakeGitHub();
  const input = report([404, 410]);
  assert.equal((await publish(input, github))[0].action, "created");
  assert.equal((await publish(input, github))[0].action, "unchanged");
  assert.equal(github.writes.length, 1);
  assert.match(github.issues[0].body, /HTTP 404 o 410/);
  assert.match(github.issues[0].body, new RegExp(sha));
  assert.doesNotMatch(github.issues[0].body, /private token/);
});

test("updates a closed issue without reopening it or removing manual notes", async () => {
  const title = "AUDIT UNIMALIA: pagina non disponibile /";
  const github = fakeGitHub([{ title, number: 9, state: "closed", body: "Note manuali" }]);
  assert.equal((await publish(report([404, 410]), github))[0].action, "updated");
  assert.equal((await publish(report([502, 503], "unexpected", "2026-12-21T13:20:38Z"), github))[0].action, "updated");
  const [issue] = github.issues;
  assert.equal(issue.state, "closed");
  assert.match(issue.body, /^Note manuali/);
  assert.match(issue.body, /HTTP 5xx/);
  assert.equal((issue.body.match(/<!-- public-http:availability:/g) ?? []).length, 1);
});

test("ignores recovered retries, environment failures and single 404s", async () => {
  for (const input of [report([404, 200], "flaky"), report([null, null]), report([404]), report([403, 403])]) {
    const noGitHub = { repository: () => assert.fail("Should not contact GitHub") };
    assert.deepEqual(await publish(input, noGitHub), []);
  }
});

test("defaults to dry-run and fails closed on GitHub failures or ambiguity", async () => {
  const input = report([503, 503]);
  assert.equal((await publishPublicAuditIssues(input, sha, {}))[0].action, "would-publish");
  const github = fakeGitHub();
  github.listIssues = async () => { throw new Error("read unavailable"); };
  await assert.rejects(publish(input, github), /read unavailable/);
  assert.deepEqual(github.writes, []);
  github.listIssues = async () => [];
  github.createIssue = async () => { throw new Error("write unavailable"); };
  await assert.rejects(publish(input, github), /write unavailable/);
  github.listIssues = async () => Array.from({ length: 2 }, () => ({ title: "AUDIT UNIMALIA: pagina non disponibile /" }));
  await assert.rejects(publish(input, github), /Multiple existing issues/);
});
