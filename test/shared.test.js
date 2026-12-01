import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUP_TYPES, calculateLegalBidCap, parseBidVND, validateBidAmount } from '../src/ledger.js';
import { createInitialSeedState, migrateSavedState } from '../src/sample.js';
import { roomRequest } from '../server/service.js';

for (const [type, group] of Object.entries(GROUP_TYPES)) {
  test(type + ': kiểm tra từng kỳ và sai lệch 1 đồng', () => {
    const expected = type === 'family' ? [30000,22500,15000,7500,0] : [120000,90000,60000,30000,0];
    for (const [index, cap] of expected.entries()) {
      const terms = { denomination:group.denomination, totalMembers:5, cycle:'monthly', groupMaxRatePct:group.rate, roundNumber:index + 1 };
      assert.equal(calculateLegalBidCap(terms).maxBidPerShare, cap);
      assert.equal(validateBidAmount({...terms,bidAmount:cap}).valid, true);
      assert.equal(validateBidAmount({...terms,bidAmount:cap+1}).valid, false);
    }
    const demo = createInitialSeedState().groups.find(g => g.name === group.name);
    assert.equal(demo.mode, 'B'); assert.equal(demo.maxAnnualRatePct, group.rate);
    assert.ok(demo.rounds.some(r => r.status === 'bidding'));
  });
}
test('Nhập tiền VND nguyên hoặc có dấu nhóm nghìn', () => {
  for (const v of ['90.000','90000',90000]) assert.equal(parseBidVND(v),90000);
  for (const v of ['12.34','3e3','+0','-1','',1.234,[],null]) assert.equal(parseBidVND(v),null);
});
test('Nâng cấp sổ cũ giữ kỳ đã ghi nhận, người lĩnh và nhóm tự tạo', () => {
  const state=createInitialSeedState(), family=state.groups[0];
  family.mode='A'; family.maxAnnualRatePct=0;
  family.rounds[0]={...family.rounds[0],status:'open',winnerId:'owner',contributions:[{status:'pending_confirm',receiptUrl:'receipt'}]};
  const oldRound=structuredClone(family.rounds[0]);
  state.groups.push({...family,id:'custom'});
  const saved=migrateSavedState(state);
  assert.deepEqual(saved.groups[0].rounds[0],oldRound);
  assert.equal(saved.groups[0].rounds[1].winnerId,null);
  assert.equal(saved.groups[0].maxAnnualRatePct,9);
  assert.equal(saved.groups[2].mode,'A');
  assert.deepEqual(migrateSavedState(saved),saved);
});

test('Ba phiên riêng, phiếu đồng thời, phân quyền và hoàn tất dây họ', async () => {
  let record;
  const store = {read() { return structuredClone(record); }, write(id,room,version) {
    if ((record?.version ?? null)!==version) return false;
    record={room:structuredClone(room),version:room.revision}; return true;
  }};
  const id='a'.repeat(32), host='a'.repeat(64), guest='b'.repeat(64), outsider='c'.repeat(64);
  const call=(key,action,fields={})=>roomRequest(store,key,{id,action,...fields});
  const room=await call(host,'create',{type:'family',name:'An'});
  const participant=await call(guest,'join',{invite:room.invite,name:'Bình'});
  assert.equal(participant.phase,'pending'); assert.equal(participant.members,undefined);
  await assert.rejects(call(outsider,'read'));
  await assert.rejects(call(guest,'start'));
  await call(host,'approve',{memberId:participant.me}); await call(host,'start');
  await assert.rejects(call(host,'bid',{round:1,amount:7501}));
  await Promise.all([call(host,'bid',{round:1,amount:0}),call(guest,'bid',{round:1,amount:'7.500'})]);
  const before=await call(host,'read');
  assert.equal(before.round.bidCount,2); assert.equal(before.round.myBid,0);
  assert.equal(before.round.bids,undefined); assert.ok(!JSON.stringify(before).includes(guest));
  await assert.rejects(call(guest,'finalize',{round:1}));
  const result=await call(host,'finalize',{round:1});
  assert.equal(result.round.winnerId,participant.me); assert.equal(result.round.total,1992500);
  await assert.rejects(call(guest,'received',{round:1}));
  await Promise.all(result.members.map(m=>call(host,'confirm',{round:1,memberId:m.id})));
  await assert.rejects(call(host,'received',{round:1}));
  await call(guest,'received',{round:1});
  await assert.rejects(call(guest,'bid',{round:2,amount:0}));
  await assert.rejects(call(host,'bid',{round:2,amount:1}));
  await call(host,'bid',{round:2,amount:0});
  await call(host,'finalize',{round:2});
  for (const m of result.members) await call(host,'confirm',{round:2,memberId:m.id});
  const end=await call(host,'received',{round:2});
  assert.equal(end.phase,'done'); assert.equal(end.history.length,2);
});
