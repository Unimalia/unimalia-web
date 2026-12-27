import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const page = read("src/app/chi-siamo/page.tsx");

test("about page has a canonical, sitemap entry and public navigation links", () => {
  assert.match(page, /canonical: "\/chi-siamo"/);
  assert.equal((read("src/app/sitemap.xml/route.ts").match(/path: "\/chi-siamo"/g) ?? []).length, 1);
  for (const path of ["src/app/page.tsx", "src/_components/AppShell.tsx", "src/app/scopri-unimalia/page.tsx"]) {
    assert.match(read(path), /(?:href=|href: )"\/chi-siamo"/);
  }
});

test("about page step anchors are unique and links point to existing routes", () => {
  const anchors = [...page.matchAll(/id: "([a-z-]+)"/g)].map((match) => match[1]);
  assert.ok(anchors.length >= 9);
  assert.equal(new Set(anchors).size, anchors.length);
  for (const [, href] of page.matchAll(/(?:href=|href: )"(\/[a-z-]+(?:\/[a-z-]+)*)"/g)) {
    assert.ok(existsSync(new URL("../src/app" + href + "/page.tsx", import.meta.url)), href);
  }
});

test("clinical and paid features are presented as in preparation, not generally available", () => {
  assert.match(page, /modello clinico e commerciale in preparazione e collaudo/);
  assert.match(page, /anche con il piano gratuito/);
  assert.match(page, /senza ottenere accesso automatico all’intera cartella/);
});
