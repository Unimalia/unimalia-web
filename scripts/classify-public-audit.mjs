import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const paths = new Set(["/", "/adotta", "/smarrimenti", "/trovati", "/servizi", "/identita", "/professionisti/login"]);
const outcomes = new Set(["expected", "flaky", "unexpected", "skipped"]);

function* specs(suites) {
  for (const suite of suites) {
    yield* suite.specs ?? [];
    yield* specs(suite.suites ?? []);
  }
}

function evidence(attempt, path) {
  const attachment = attempt.attachments?.find(({ name, contentType }) =>
    name === "HTTP evidence" && contentType === "application/json");
  if (typeof attachment?.body !== "string") return null;
  try {
    const value = JSON.parse(Buffer.from(attachment.body, "base64").toString("utf8"));
    if (value.url === `https://unimalia.it${path}` &&
        Number.isInteger(value.status) && value.status >= 100 && value.status <= 599 &&
        typeof value.challenge === "boolean") {
      return value;
    }
  } catch {
    return null;
  }
  return null;
}

function classify(test, path) {
  if (test.status === "expected") return "passed";
  if (test.status === "flaky") return "passed-on-retry";
  if (test.status === "skipped") return "not-run";

  const attempts = test.results.filter(({ status }) => status !== "skipped");
  const signals = attempts.map(attempt => evidence(attempt, path));
  if (signals.some(signal => signal?.challenge || [401, 403, 429].includes(signal?.status))) {
    return "access-unverified";
  }
  if (signals.some(signal => signal && signal.status >= 300 && signal.status < 400)) {
    return "redirect";
  }
  if (signals.length >= 2 && signals.every(signal => [404, 410].includes(signal?.status))) {
    return "missing-page-candidate";
  }
  if (signals.length >= 2 && signals.every(signal => signal?.status >= 500)) {
    return "outage-candidate";
  }
  if (signals.every(Boolean) && signals.length && signals.every(signal => signal.status === 200)) {
    return "content-check-failed";
  }
  if (signals.length && signals.every(signal => !signal)) {
    return "no-http-evidence";
  }
  return "unconfirmed";
}

export function classifyPublicAudit(report, sha) {
  if (!/^[a-f0-9]{40}$/.test(sha) || !Array.isArray(report.suites) ||
      !Number.isFinite(Date.parse(report.stats?.startTime)) ||
      !Number.isFinite(report.stats?.duration) || report.stats.duration < 0) {
    throw new Error("Missing or invalid public audit metadata.");
  }
  const tests = new Map();
  for (const spec of specs(report.suites)) {
    const path = spec.title?.match(/^anonymous HTML GET (\/\S*)$/)?.[1];
    const test = spec.tests?.[0];
    if (!paths.has(path) || tests.has(path) || spec.tests.length !== 1 ||
        !outcomes.has(test?.status) || !Array.isArray(test.results)) {
      throw new Error("Unexpected public audit test or duplicate route.");
    }
    const category = classify(test, path);
    tests.set(path, {
      path,
      category,
      attempts: test.results.filter(({ status }) => status !== "skipped").length,
      fingerprint: `public-http:${category}:${path}`,
    });
  }
  const counts = Object.fromEntries([...outcomes].map(outcome => [outcome, 0]));
  const categories = [...tests.values()];
  for (const item of categories) {
    const outcome = {
      passed: "expected",
      "passed-on-retry": "flaky",
      "not-run": "skipped",
    }[item.category] ?? "unexpected";
    counts[outcome]++;
  }
  if (tests.size !== paths.size || Object.entries(counts).some(([key, count]) => report.stats[key] !== count)) {
    throw new Error("Incomplete or inconsistent public audit results.");
  }

  return { sha, startTime: report.stats.startTime, durationMs: report.stats.duration, counts, tests: categories };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [, , reportPath, sha] = process.argv;
    const report = JSON.parse(readFileSync(reportPath, "utf8"));
    console.log(JSON.stringify(classifyPublicAudit(report, sha), null, 2));
  } catch {
    console.error("Could not classify the public audit report.");
    process.exitCode = 1;
  }
}
