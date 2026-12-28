import {test} from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const {outputText}=ts.transpileModule(read("src/lib/adoptionFilters.ts"),{compilerOptions:{module:ts.ModuleKind.ESNext}});
const {ageRangeMatches,adoptionCompatible}=await import("data:text/javascript;base64,"+Buffer.from(outputText).toString("base64"));
test("all completed ages match exactly one selection",()=>{
  for(let m=0;m<240;m++) assert.equal(["0-2","3-6","7+"].filter(r=>ageRangeMatches(m,r)).length,1);
  assert.equal(ageRangeMatches(35,"0-2"),true);
  assert.equal(ageRangeMatches(83,"3-6"),true);
  assert.equal(ageRangeMatches(null,"0-2"),false);
  assert.equal(ageRangeMatches(-1,"0-2"),false);
});
test("canonical compatibility wins, including explicit false",()=>{
  for(const kind of ["dogs","cats","kids"]) {
    assert.equal(adoptionCompatible({["good_with_"+kind]:true},kind),true);
    assert.equal(adoptionCompatible({["good_with_"+kind]:false,["with_"+kind]:true},kind),false);
    assert.equal(adoptionCompatible({["with_"+kind]:true},kind),true);
    assert.equal(adoptionCompatible({},kind),false);
  }
});
test("public report list failures are not empty results",()=>{
  for(const path of ["src/app/smarrimenti/PageClient.tsx","src/app/trovati/PageClient.tsx"]) {
    const s=read(path);
    assert.match(s,/loadError \? \(/);
    assert.match(s,/setLoadError\(true\)/);
    assert.match(s,/setRetry\(\(n\) => n \+ 1\)/);
    assert.doesNotMatch(s,/\.select\("\*"\)/);
  }
});
