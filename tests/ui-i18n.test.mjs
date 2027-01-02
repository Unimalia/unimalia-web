import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInThisContext } from "node:vm";
import ts from "typescript";
import React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
function compile(path, imports = {}) {
  const { outputText } = ts.transpileModule(read(path), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX }
  });
  const result = {};
  runInThisContext(`(function(exports, require) { ${outputText}\n})`)(result, name => {
    assert.ok(Object.hasOwn(imports, name), "unexpected import " + name);
    return imports[name];
  });
  return result;
}
const catalog = compile("src/lib/i18n/catalog.ts");
const { resolveLocale, getLocale, translate, localeCatalog } = catalog;
for (const [value, expected] of [
  ["it-IT", "it"], ["en-US", "en"], ["EN-gb", "en"], ["fr-CA", "fr"],
  ["de-DE", "de"], ["es-MX", "es"], ["en-US-u-nu-latn", "en"],
  ["ja-JP", "it"], ["ar", "it"], ["", "it"], [null, "it"], [undefined, "it"],
  ["__proto__", "it"], ["constructor", "it"], ["<script>", "it"], ["a".repeat(90), "it"],
]) {
  test("locale resolution: " + String(value).slice(0, 30), () => assert.equal(resolveLocale(value), expected));
}
test("every advertised language has the same complete message catalogue", () => {
  const expected = Object.keys(localeCatalog.it.messages).sort();
  for (const [locale, entry] of Object.entries(localeCatalog)) {
    assert.deepEqual(Object.keys(entry.messages).sort(), expected, locale);
    assert.ok(["ltr", "rtl"].includes(entry.direction));
    for (const key of expected) assert.ok(entry.messages[key].trim(), locale + " " + key);
  }
  assert.equal(translate("en-GB", "lost"), "Lost pets");
  assert.equal(translate("ar", "lost"), "Smarrimenti");
  assert.equal(getLocale("fr").name, "Français");
});
const components = compile("src/_components/i18n/LanguageProvider.tsx", {
  react: React, "react/jsx-runtime": jsxRuntime, "@/lib/i18n/catalog": catalog
});
test("shared language selector renders on server without browser storage or external service", () => {
  const tree = React.createElement(components.LanguageProvider, null, [
    React.createElement(components.LanguageSelect, {key:"selector"}),
    React.createElement(components.Message, {key:"text", id:"lost"})
  ]);
  const html = renderToStaticMarkup(tree);
  assert.match(html, /<option value="it" lang="it" dir="ltr" selected/);
  assert.match(html, /<option value="en"/);
  assert.match(html, /lang="it" dir="ltr">Smarrimenti<\/span>/);
  assert.doesNotMatch(html, /https?:\/\//);
});
test("provider wraps app while untranslated root document and URLs remain Italian", () => {
  const layout = read("src/app/layout.tsx");
  assert.match(layout, /<html lang="it">/);
  assert.match(layout, /<LanguageProvider>\s*<InstallAppProvider>\s*<AppShell>\{children\}<\/AppShell>\s*<\/InstallAppProvider>\s*<\/LanguageProvider>/);
  assert.match(read("src/app/page.tsx"), /<LanguageSelect\s*\/>/);
  assert.match(read("src/_components/AppShellClient.tsx"), /<LanguageSelect\s*\/>/);
  assert.match(read("src/_components/AppShell.tsx"), /<LanguageSelect\s*\/>/);
  assert.match(read("src/_components/i18n/LanguageProvider.tsx"), /t\("partial"\)/);
  assert.match(read("src/app/page.tsx"), /href="\/smarrimenti"/);
});
