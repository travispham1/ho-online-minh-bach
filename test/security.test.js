import test from 'node:test';
import assert from 'node:assert/strict';
import { handler } from '../server/service.js';

function client() {
  let reads = 0;
  const serve = handler({ read() { reads++; }, write() { return true; } });
  return async (body, headers = {}) => {
    const res = { statusCode: 200, setHeader() {}, end() {} };
    await serve({method:'POST', body, headers:{'content-type':'application/json',
      authorization:'Bearer ' + 'a'.repeat(64), ...headers}}, res);
    return [res.statusCode, reads];
  };
}
test('Reject unsupported, cross-site and oversized requests before storage', async () => {
  const call = client();
  assert.deepEqual(await call({action:'invalid'}), [400,0]);
  assert.deepEqual(await call({}, {'sec-fetch-site':'cross-site'}), [403,0]);
  for (const body of ['x'.repeat(8193), {name:'ầ'.repeat(3000)}])
    assert.deepEqual(await call(body), [413,0]);
});
test('Bound repeated room creation on one instance without blocking reads', async () => {
  const call = client();
  const body = {id:'b'.repeat(32),action:'create',type:'office',name:'Test'};
  for (let i=1; i<=8; i++) assert.deepEqual(await call(body), [200,i]);
  assert.deepEqual(await call(body), [429,8]);
  assert.deepEqual(await call({...body,action:'read'}), [404,9]);
});
