import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { classifyPublicAudit } from "./classify-public-audit.mjs";

const repository = "Unimalia/unimalia-codex-pilot";
const endpoint = `repos/${repository}`;
const confirmedCategories = new Map([
  ["missing-page-candidate", "HTTP 404 o 410 in entrambe le letture"],
  ["outage-candidate", "HTTP 5xx in entrambe le letture"],
]);

function proposal(result, item) {
  const marker = `<!-- ${item.fingerprint} -->`;
  const end = "<!-- fine-evidenza-audit-pubblico -->";
  const title = `AUDIT UNIMALIA: pagina non disponibile ${item.path}`;
  // A change from 404 to 5xx on the same route must update the same issue.
  const key = `<!-- public-http:availability:${item.path} -->`;
  const block = [
    key,
    marker,
    `- Test: anonymous HTML GET ${item.path}`,
    `- Osservato: ${confirmedCategories.get(item.category)}`,
    "- Atteso: HTTP 200 con documento HTML.",
    `- SHA del collaudatore: ${result.sha}`,
    `- Inizio collaudo UTC: ${new Date(result.startTime).toISOString()}`,
    "- Ambiente: sito pubblico, Playwright APIRequestContext, GET senza autenticazione.",
    `- Evidenza: ${item.attempts} tentativi registrati, senza challenge rilevata.`,
    `- Chiave di deduplicazione: public-http:availability:${item.path}`,
    end,
  ].join("\n");
  return { title, key, end, block };
}

export async function publishPublicAuditIssues(report, sha, github, { publish = false } = {}) {
  const result = classifyPublicAudit(report, sha);
  const candidates = result.tests
    .filter(item => item.attempts === 2 && confirmedCategories.has(item.category))
    .map(item => proposal(result, item));

  if (!publish || !candidates.length) {
    return candidates.map(({ title }) => ({ title, action: "would-publish" }));
  }

  if ((await github.repository()).visibility !== "private") {
    throw new Error("Cannot verify the private issue repository.");
  }
  const issues = await github.listIssues();
  let created = 0;
  const actions = [];
  for (const candidate of candidates) {
    const { title, key, end, block } = candidate;
    const matches = issues.filter(issue => !issue.pull_request &&
      (issue.title === title || (issue.body ?? "").includes(key)));
    if (matches.length > 1) throw new Error("Multiple existing issues match the same route.");
    const existing = matches[0];
    if (!existing) {
      if (created >= 2) {
        actions.push({ title, action: "limit-reached" });
        continue;
      }
      const issue = await github.createIssue({ title, body: block });
      actions.push({ title, action: "created", number: issue.number });
      created++;
      continue;
    }
    const original = existing.body ?? "";
    const start = original.indexOf(key);
    const finish = original.indexOf(end, start);
    if (start >= 0 && finish < 0) throw new Error("Existing audit evidence is missing its end marker.");
    const body = start < 0
      ? [original, block].filter(Boolean).join("\n\n")
      : original.slice(0, start) + block + original.slice(finish + end.length);
    if (body === original) {
      actions.push({ title, action: "unchanged", number: existing.number });
      continue;
    }
    await github.updateIssue(existing.number, { body });
    actions.push({ title, action: "updated", number: existing.number });
  }
  return actions;
}

function gh(args, body) {
  try {
    return JSON.parse(execFileSync("gh", ["api", "--hostname", "github.com", ...args], {
      encoding: "utf8",
      input: body ? JSON.stringify(body) : undefined,
      stdio: [body ? "pipe" : "ignore", "pipe", "pipe"],
      timeout: 30_000,
      maxBuffer: 8 * 1024 * 1024,
    }));
  } catch {
    throw new Error("GitHub API request failed. Check the repository before repeating a write.");
  }
}

const github = {
  repository: () => gh([endpoint]),
  listIssues: () => gh(["--paginate", "--slurp", `${endpoint}/issues?state=all&per_page=100`]).flat(),
  createIssue: body => gh(["-X", "POST", `${endpoint}/issues`, "--input", "-"], body),
  updateIssue: (number, body) => gh(["-X", "PATCH", `${endpoint}/issues/${number}`, "--input", "-"], body),
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , file, sha, flag, lockDirectory, ...other] = process.argv;
  let locked = false;
  try {
    if (!file || other.length || (flag !== undefined && flag !== "--publish") ||
        (flag === "--publish" && !lockDirectory)) {
      throw new Error("Usage: node scripts/publish-public-audit-issues.mjs REPORT SHA [--publish LOCK_DIRECTORY]");
    }
    if (flag === "--publish") {
      // The publisher must share this lock directory with all other invocations.
      mkdirSync(lockDirectory);
      locked = true;
    }
    const actions = await publishPublicAuditIssues(JSON.parse(readFileSync(file, "utf8")), sha, github, {
      publish: flag === "--publish",
    });
    console.log(JSON.stringify(actions, null, 2));
  } catch (error) {
    console.error(error instanceof SyntaxError ? "Invalid audit report." : error.code ? "Could not read the report or acquire the publication lock." : error.message);
    process.exitCode = 1;
  } finally {
    if (locked) rmdirSync(lockDirectory);
  }
}
