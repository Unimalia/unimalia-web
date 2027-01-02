import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInThisContext } from 'node:vm';
import ts from 'typescript';

const animalId = '11111111-1111-4111-8111-111111111111';
const otherAnimalId = '22222222-2222-4222-8222-222222222222';
const requestId = '33333333-3333-4333-8333-333333333333';
const ownerId = 'synthetic-owner';
const orgId = 'synthetic-clinic';

const requestRow = {
  id: requestId,
  created_at: '2026-01-01T00:00:00Z',
  animal_id: animalId,
  owner_id: ownerId,
  org_id: orgId,
  status: 'pending',
  requested_scope: ['read'],
  expires_at: null,
};
const rowsByTable = {
  animal_access_requests: [
    requestRow,
    { ...requestRow, id: 'foreign-request', owner_id: 'other-owner', animal_id: otherAnimalId },
  ],
  animals: [{ id: animalId, owner_id: ownerId, name: 'Synthetic animal' }],
  animal_access_grants: [],
  organizations: [{ id: orgId, name: 'Synthetic clinic' }],
};

function setup(path, actor = ownerId) {
  const calls = [];
  const from = (table) => {
    const filters = [];
    let columns;
    const run = () => {
      const fixture = rowsByTable[table];
      assert.ok(fixture, table);
      const data = fixture.filter(row => filters.every(filter => filter(row)));
      if (table !== 'animal_access_requests' || !columns) return { data, error: null };

      const projection = columns.split(',').map(field => {
        const [alias, column = alias] = field.trim().split(':');
        return { alias, column };
      });
      if (projection.some(({ column }) => !Object.hasOwn(requestRow, column))) {
        return { data: null, error: { code: '42703', message: 'Unknown fixture column' } };
      }
      return {
        data: data.map(row => Object.fromEntries(projection.map(
          ({ alias, column }) => [alias, row[column]],
        ))),
        error: null,
      };
    };
    const query = {
      select(value) { columns = value; return this; },
      eq(key, value) { filters.push(row => row[key] === value); return this; },
      in(key, values) { filters.push(row => values.includes(row[key])); return this; },
      order() { return this; },
      limit() { return this; },
      update(payload) { calls.push([table, payload]); return this; },
      async maybeSingle() {
        const { data, error } = run();
        return { data: data?.[0] ?? null, error };
      },
      then(resolve) { return Promise.resolve(run()).then(resolve); },
    };
    return query;
  };

  const dependencies = {
    'next/server': { NextResponse: Response },
    '@/lib/server/validators': { isUuid: value => [animalId, otherAnimalId, requestId].includes(value) },
    '@/lib/supabase/server': {
      createServerSupabaseClient: async () => ({ auth: { getUser: async () => ({
        data: { user: actor ? { id: actor } : null },
      }) }, from }),
      supabaseAdmin: () => ({ from }),
    },
  };
  const source = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const handlers = {};
  runInThisContext('(function(exports, require) {' + outputText + '\n})')(
    handlers, name => dependencies[name],
  );
  return { handlers, calls };
}

const listPath = 'src/app/api/owner/access-requests/route.ts';
const detailPath = 'src/app/api/owner/animals/[animalId]/access/route.ts';
const listRequest = new Request('http://127.0.0.1/api/owner/access-requests?animalId=' + animalId);
const detailRequest = new Request('http://127.0.0.1/api/owner/animals/' + animalId + '/access');
const context = { params: Promise.resolve({ animalId }) };

test('owner list projects org_id into the public organization_id field and scopes results', async () => {
  const result = await setup(listPath).handlers.GET(listRequest);
  assert.equal(result.status, 200);
  const { rows } = await result.json();
  assert.deepEqual(rows.map(row => row.id), [requestId]);
  assert.equal(rows[0].organization_id, orgId);
  assert.equal(rows[0].organization_name, 'Synthetic clinic');
  assert.equal('org_id' in rows[0], false);
});

test('owner animal access projects org_id without changing the response shape', async () => {
  const result = await setup(detailPath).handlers.GET(detailRequest, context);
  assert.equal(result.status, 200);
  const { requests, grants } = await result.json();
  assert.deepEqual(requests.map(row => row.id), [requestId]);
  assert.equal(requests[0].organization_id, orgId);
  assert.equal(requests[0].organization_name, 'Synthetic clinic');
  assert.equal('org_id' in requests[0], false);
  assert.deepEqual(grants, []);
});

test('both reads preserve authorization boundaries', async () => {
  const list = await setup(listPath, 'other-owner').handlers.GET(listRequest);
  assert.deepEqual(await list.json(), { rows: [] });
  const detail = await setup(detailPath, 'other-owner').handlers.GET(detailRequest, context);
  assert.equal(detail.status, 404);
});

test('only the owner can reject a request backed by org_id', async () => {
  const postRequest = () => new Request(listRequest.url, {
    method: 'POST',
    body: JSON.stringify({ id: requestId, action: 'reject' }),
  });
  const foreign = setup(listPath, 'other-owner');
  assert.equal((await foreign.handlers.POST(postRequest())).status, 404);
  assert.deepEqual(foreign.calls, []);
  const owner = setup(listPath);
  const result = await owner.handlers.POST(postRequest());
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { ok: true, status: 'rejected' });
  assert.deepEqual(owner.calls, [['animal_access_requests', { status: 'rejected' }]]);
});
