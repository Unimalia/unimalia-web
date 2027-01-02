import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const {outputText}=ts.transpileModule(read("src/lib/professionisti/historyAccess.ts"),{compilerOptions:{module:ts.ModuleKind.ESNext}});
const {historyGrantAllows, ownerHistoryPremiumActive, NON_CLINICAL_HISTORY_SCOPES, PROFESSIONAL_HISTORY_VISIBILITY, OWNER_HISTORY_VISIBILITY, HISTORY_TIMELINE_COLUMNS}=await import("data:text/javascript;base64,"+Buffer.from(outputText).toString("base64"));
const now=Date.parse("2026-12-28T00:00:00Z");
const base={status:"active",valid_from:null,valid_to:null,revoked_at:null,scope_read:true,scope_write:false};
test("read and write independently require active valid permission",()=>{
  assert.equal(historyGrantAllows(base,"read",now),true);
  assert.equal(historyGrantAllows(base,"write",now),false);
  assert.equal(historyGrantAllows({...base,scope_read:false,scope_write:true},"read",now),false);
  assert.equal(historyGrantAllows({...base,scope_read:false,scope_write:true},"write",now),true);
  for(const g of [{status:"revoked"},{revoked_at:"2026-12-27"},{valid_from:"2026-12-29"},{valid_from:"invalid"},{valid_to:"2026-12-28T00:00:00Z"},{valid_to:"invalid"}]) {
    assert.equal(historyGrantAllows({...base,...g},"read",now),false);
  }
  assert.equal(historyGrantAllows({...base,valid_to:"2026-12-29"},"read",now),true);
});
test("private owner notes, professional-only notes and clinical data remain separated",()=>{
  assert.deepEqual([...OWNER_HISTORY_VISIBILITY],["shared","owner"]);
  assert.deepEqual([...PROFESSIONAL_HISTORY_VISIBILITY],["shared","professionals"]);
  assert.ok(!NON_CLINICAL_HISTORY_SCOPES.includes("clinical_reminder"));
  assert.ok(!HISTORY_TIMELINE_COLUMNS.split(",").includes("meta"));
});
test("owner history premium expiry fails closed",()=>{
  assert.equal(ownerHistoryPremiumActive({premium_active:false},now),false);
  assert.equal(ownerHistoryPremiumActive({premium_active:true,premium_expires_at:"2026-12-28T00:00:00Z"},now),false);
  assert.equal(ownerHistoryPremiumActive({premium_active:true,premium_expires_at:"invalid"},now),false);
  assert.equal(ownerHistoryPremiumActive({premium_active:true,premium_expires_at:"2026-12-29"},now),true);
});
test("server routes select current organization and separate grant permissions",()=>{
  const professional=read("src/app/api/professionisti/animal-history/route.ts");
  const owner=read("src/app/api/owner/animals/[animalId]/history/route.ts");
  const animal=read("src/app/api/professionisti/animal/route.ts");
  assert.match(professional,/hasTrustedProfessionalRole\(user\)/);
  assert.match(professional,/if \(!access\?\.canRead\)/);
  assert.match(professional,/if \(!access\?\.canWrite\)/);
  assert.match(professional,/\.eq\("grantee_id", organizationId\)/);
  assert.match(owner,/\.eq\("owner_id", user.id\)/);
  assert.match(owner,/ownerHistoryPremiumActive\(animal\)/);
  assert.match(animal,/canReadAndWriteExistingAnimal\(matchedAnimal.id, organizationId\)/);
  assert.doesNotMatch(animal,/ensureOrganizationGrant\(\{\s*animalId: matchedAnimal.id/);
});
