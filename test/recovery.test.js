import assert from 'node:assert/strict';
import test from 'node:test';
import { roomRequest } from '../server/service.js';

test('12 uppercase letters restore the same existing membership on another device', async () => {
  const records = new Map();
  const store = {
    read(id) { return structuredClone(records.get(id)); },
    write(id, room, version) {
      if ((records.get(id)?.version ?? null) !== version) return false;
      records.set(id, {room:structuredClone(room), version:(version || 0) + 1});
      return true;
    }
  };
  const id='1'.repeat(32), host='2'.repeat(64), member='3'.repeat(64);
  const call=(key,action,fields={})=>roomRequest(store,key,{id,action,...fields});
  const first=await call(host,'create',{type:'family',name:'Host'});
  const pending=await call(member,'join',{name:'Member',invite:first.invite});
  await call(host,'approve',{memberId:pending.me});
  const [a,b]=await Promise.all([call(member,'issueCode'),call(member,'issueCode')]);
  assert.match(a.code,/^[A-Z]{12}$/);
  assert.deepEqual(a,b);
  assert.notEqual((await call(host,'issueCode')).code,a.code);
  await assert.rejects(call('4'.repeat(64),'issueCode'),{status:403});
  const restored=await roomRequest(store,null,{action:'recover',code:a.code});
  assert.deepEqual(restored,{id,key:member});
  assert.equal((await call(restored.key,'read')).me,pending.me);
  await assert.rejects(call(null,'recover',{code:'123'}),{status:400});
  const absent=a.code[0]==='A'?'B':'A';
  await assert.rejects(call(null,'recover',{code:absent+a.code.slice(1)}),{status:403});
  const stored=JSON.stringify([...records]);
  assert.ok(!stored.includes(a.code) && !stored.includes(member));
});
