import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
const source = readFileSync(new URL("../src/lib/authRoles.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { hasTrustedVetRole, hasTrustedProfessionalRole } = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
for (const [claim, check] of [["is_vet", hasTrustedVetRole], ["is_professional", hasTrustedProfessionalRole]]) {
  test(claim + " only accepts trusted true", () => {
    assert.equal(check({ app_metadata: { [claim]: true } }), true);
    for (const user of [null, {}, { user_metadata: { [claim]: true } }, { app_metadata: { [claim]: "true" } }, { app_metadata: { [claim]: false }, user_metadata: { [claim]: true } }]) assert.equal(check(user), false);
  });
}
