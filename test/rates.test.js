import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, changeRoom, roomView } from '../server/rooms.js';
import { parseAnnualRate } from '../src/ledger.js';

const create = (type, override = {}) => createRoom('test', 'host-key', { type, name:'Chủ họ', ...override });
const act = (room, key, action, fields = {}) => changeRoom(room, key, { action, ...fields });

test('Mặc định theo mẫu, tùy chỉnh tách riêng từng dây và chấp nhận 0%', () => {
  assert.equal(create('family').rate, 9);
  assert.equal(create('office').rate, 18);
  assert.equal(create('family', {rate:'8,25'}).rate, 8.25);
  assert.equal(create('office', {rate:0}).rate, 0);
  const room = create('office');
  act(room, 'host-key', 'setRate', {rate:9, expectedRound:0});
  assert.equal(roomView(room,'host-key').rate,9);
  assert.equal(create('office').rate,18);
});
test('Kiểm tra miền tỷ lệ và độ chính xác trên máy chủ', () => {
  for (const rate of ['',null,[],true,-1,'2e1',20.01,'5.001',Infinity]) {
    assert.equal(parseAnnualRate(rate), null);
    assert.throws(() => create('family',{rate}), { status:400 });
  }
  assert.equal(parseAnnualRate('20,00'),20);
});
test('Chủ họ đổi tỷ lệ cho kỳ sau mà vẫn giữ nguyên điều kiện của phiếu và sổ cũ', () => {
  const room = create('family');
  for (const name of ['B','C']) {
    act(room,name,'join',{invite:room.invite,name});
    act(room,'host-key','approve',{memberId:room.members.at(-1).id});
  }
  act(room,'host-key','start');
  delete room.round.rate; // Định dạng sổ trước khi hỗ trợ tỷ lệ riêng.
  act(room,'B','bid',{round:1,amount:15000});
  assert.throws(() => act(room,'B','setRate',{rate:1,expectedRound:1}),{status:403});
  assert.throws(() => act(room,'host-key','setRate',{rate:10,expectedRound:0}),{status:409});
  act(room,'host-key','setRate',{rate:'12,5',expectedRound:1});
  const view = roomView(room,'B');
  assert.equal(view.rate,12.5); assert.equal(view.round.rate,9);
  assert.equal(view.round.myBid,15000); assert.equal(view.round.cap,15000);
  assert.throws(() => act(room,'B','bid',{round:1,amount:15001}),{status:400});
  for (const key of ['host-key','C']) act(room,key,'bid',{round:1,amount:0});
  act(room,'host-key','finalize',{round:1});
  for (const m of room.members) act(room,'host-key','confirm',{round:1,memberId:m.id});
  act(room,'B','received',{round:1});
  const next = roomView(room,'C');
  assert.equal(next.history[0].rate,9);
  assert.equal(next.round.rate,12.5); assert.equal(next.round.cap,10416);
  act(room,'C','bid',{round:2,amount:10416});
  assert.throws(() => act(room,'C','bid',{round:2,amount:10417}),{status:400});
});
