import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const transpile = src => ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const asModule = src => "data:text/javascript;base64," + Buffer.from(transpile(src)).toString("base64");
const helper = asModule(read("src/lib/seo/deployment.ts"));
const { isNonPublicDeployment } = await import(helper);
const loadRoute = path => import(asModule(read(path).replace(/from "[^"]+\/seo\/deployment"/, 'from "' + helper + '"')));
const { default: robots } = await loadRoute("src/app/robots.ts");
const { GET } = await loadRoute("src/app/sitemap.xml/route.ts");

test("preview, custom and staging targets are nonpublic even if another flag says production", () => {
  assert.equal(isNonPublicDeployment({}), false);
  assert.equal(isNonPublicDeployment({ VERCEL_ENV: "production" }), false);
  for (const env of [
    { VERCEL_ENV: "preview" },
    { VERCEL_ENV: "development" },
    { VERCEL_ENV: "production", UNIMALIA_DEPLOYMENT_MODE: "staging" },
    { VERCEL_ENV: "production", VERCEL_TARGET_ENV: "staging" },
    { VERCEL_ENV: "preview", UNIMALIA_DEPLOYMENT_MODE: "production" },
    { UNIMALIA_DEPLOYMENT_MODE: "typo" },
  ]) assert.equal(isNonPublicDeployment(env), true);
});

test("robots and sitemap use one policy and preserve production discovery", async () => {
  const keys = ["UNIMALIA_DEPLOYMENT_MODE", "VERCEL_ENV", "VERCEL_TARGET_ENV"];
  const before = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  try {
    for (const key of keys) delete process.env[key];
    process.env.VERCEL_ENV = "production";
    assert.equal(robots().sitemap, "https://unimalia.it/sitemap.xml");
    assert.match(await (await GET()).text(), /<loc>https:\/\/unimalia\.it\//);
    process.env.UNIMALIA_DEPLOYMENT_MODE = "staging";
    assert.deepEqual(robots(), { rules: { userAgent: "*", disallow: "/" } });
    const staging = await GET();
    assert.equal(staging.headers.get("cache-control"), "private, no-store");
    assert.doesNotMatch(await staging.text(), /<loc[\s>]/);
  } finally {
    for (const key of keys) {
      if (before[key] === undefined) delete process.env[key];
      else process.env[key] = before[key];
    }
  }
});

test("global staging header is ordered after any indexable city rule", () => {
  const config = read("next.config.ts");
  assert.ok(config.indexOf('isNonPublicDeployment() ?') > config.indexOf('value: "index, follow"'));
  assert.match(config, /staging\\\\\.unimalia\\\\\.it/);
});
