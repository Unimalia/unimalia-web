import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {checkReportPayload,DEFAULT_REPORT_LIMIT_BYTES} from '../src/lib/integrations/report-payload.ts';
// Synthetic marker-only bytes, deliberately not claimed as a structurally valid PDF.
const sample=()=>Buffer.from('%PDF-1.7\nSynthetic report fixture\n%%EOF\n');
const digest=b=>createHash('sha256').update(b).digest('hex');
test('matching synthetic PDF markers and digest only enter quarantine',()=>{const b=sample();const r=checkReportPayload(b,'application/pdf',digest(b));assert.equal(r.ok,true);assert.equal(r.quarantine,true);assert.deepEqual(r.bytes,b);b.fill(0);assert.notDeepEqual(r.bytes,b)});
test('bad digest rejected',()=>assert.deepEqual(checkReportPayload(sample(),'application/pdf','0'.repeat(64)),{ok:false,reason:'DIGEST'}));
test('invalid digest encoding rejected',()=>assert.equal(checkReportPayload(sample(),'application/pdf','z'.repeat(64)).reason,'DIGEST'));
test('unsupported content type rejected',()=>{const b=sample();assert.equal(checkReportPayload(b,'application/octet-stream',digest(b)).reason,'CONTENT_TYPE')});
test('incorrect signature rejected',()=>{const b=Buffer.from('Not a PDF\nSynthetic report fixture\n%%EOF\n');assert.equal(checkReportPayload(b,'application/pdf',digest(b)).reason,'FORMAT')});
test('truncated and trailing unexpected data rejected',()=>{for(const b of [Buffer.from('%PDF-1.7\ntruncated data'),Buffer.concat([sample(),Buffer.from('unexpected')])])assert.equal(checkReportPayload(b,'application/pdf',digest(b)).reason,'FORMAT')});
test('oversize and invalid configured limits rejected before hashing',()=>{const b=sample();assert.equal(checkReportPayload(b,'application/pdf',digest(b),16).reason,'SIZE');assert.equal(checkReportPayload(b,'application/pdf',digest(b),DEFAULT_REPORT_LIMIT_BYTES+1).reason,'SIZE');assert.equal(checkReportPayload(b,'application/pdf',digest(b),NaN).reason,'SIZE')});
