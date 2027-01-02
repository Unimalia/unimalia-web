import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("private owner notes enforce ownership, premium and private visibility",()=>{const code=read("src/app/api/owner/animals/[animalId]/history/route.ts").split("export async function POST")[1];assert.match(code,/eq\("owner_id",user\.id\)/);assert.match(code,/ownerHistoryPremiumActive\(animal\)/);assert.match(code,/visibility:"owner"/);assert.match(code,/author_user_id:user\.id/);});
test("premium teaser is illustrative and does not promise push reminders",()=>{const p=read("src/app/identita/[id]/storia/page.tsx");assert.match(p,/Esempio illustrativo/);assert.match(p,/non invia ancora avvisi automatici/);});
