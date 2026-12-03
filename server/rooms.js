import { createHash, randomBytes } from 'node:crypto';
import { GROUP_TYPES, MAX_MEMBERS, parseAnnualRate, calculateLegalBidCap, validateBidAmount, resolveModeBBids, calculateModeBRound } from '../src/ledger.js';

export class RoomError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function requireThat(ok, status, message) { if (!ok) throw new RoomError(status, message); }
const hex = bytes => randomBytes(bytes).toString('hex');
export const validRoomId = id => typeof id === 'string' && /^[0-9a-f]{32}$/.test(id);
export function identity(id, secret) {
  requireThat(validRoomId(id) && typeof secret === 'string' && /^[0-9a-f]{64}$/.test(secret), 401, 'Thiếu mã truy cập cá nhân.');
  return createHash('sha256').update(id + ':' + secret).digest('hex');
}
function displayName(value) {
  requireThat(typeof value === 'string' && value.trim().length >= 1 && value.trim().length <= 60, 400, 'Tên cần từ 1 đến 60 ký tự.');
  return value.trim();
}
function newMember(key, name, status) { return { id: hex(12), key, name: displayName(name), status }; }
function checkedRate(value) {
  const rate = parseAnnualRate(value);
  requireThat(rate !== null, 400, 'Nhập từ 0 đến 20%/năm, tối đa hai chữ số thập phân.');
  return rate;
}
export function createRoom(id, key, input) {
  const type = typeof input.type === 'string' && Object.hasOwn(GROUP_TYPES, input.type) && GROUP_TYPES[input.type];
  requireThat(type, 400, 'Chọn dây Gia Đình hoặc Văn Phòng.');
  const creator = newMember(key, input.name, 'active');
  return { id, title: displayName(input.title || type.name), type: input.type, rate: input.rate === undefined ? type.rate : checkedRate(input.rate),
    denomination: type.denomination, cycle: 'monthly', host: creator.id, invite: hex(16),
    members: [creator], history: [], round: null, phase: 'forming', revision: 1 };
}
function terms(room) {
  return { denomination: room.denomination, totalMembers: room.members.filter(m => m.status === 'active').length,
    roundNumber: room.round.number, cycle: room.cycle, groupMaxRatePct: room.round.rate ?? room.rate };
}
function openRound(room) {
  room.phase = 'bidding';
  room.round = { number: room.history.length + 1, rate: room.rate, bids: {}, confirmed: [] };
}
export function changeRoom(room, key, input) {
  const who = room.members.find(m => m.key === key);
  if (input.action === 'join') {
    if (who) return;
    requireThat(input.invite === room.invite && room.phase === 'forming', 403, 'Lời mời không hợp lệ hoặc dây đã bắt đầu.');
    requireThat(room.members.length < MAX_MEMBERS * 2, 409, 'Danh sách chờ đã đầy.');
    room.members.push(newMember(key, input.name, 'pending'));
    return;
  }
  requireThat(who?.status === 'active', 403, 'Bạn chưa được duyệt vào dây họ.');
  const host = who.id === room.host;
  const active = room.members.filter(m => m.status === 'active');
  if (['approve', 'reject', 'start', 'finalize', 'confirm', 'setRate'].includes(input.action))
    requireThat(host, 403, 'Chỉ chủ họ được thực hiện thao tác này.');
  if (input.action === 'setRate') {
    requireThat(room.phase === 'forming' || (room.round && room.round.number < active.length), 409, 'Dây họ đã mở kỳ cuối.');
    requireThat(input.expectedRound === (room.round?.number ?? 0), 409, 'Kỳ họ vừa thay đổi. Hãy xem lại trước khi lưu.');
    const rate = checkedRate(input.rate);
    // Sổ tạo trước phiên bản có tùy chỉnh chỉ lưu tỷ lệ ở cấp dây họ.
    for (const past of room.history) past.rate ??= room.rate;
    if (room.round) room.round.rate ??= room.rate;
    room.rate = rate;
    return;
  }
  if (input.action === 'approve' || input.action === 'reject') {
    const member = room.members.find(m => m.id === input.memberId && m.status === 'pending');
    requireThat(room.phase === 'forming' && member, 409, 'Yêu cầu này đã thay đổi.');
    if (input.action === 'reject') room.members = room.members.filter(m => m !== member);
    else {
      requireThat(active.length < MAX_MEMBERS, 409, 'Dây đã đủ 10 thành viên.');
      member.status = 'active';
    }
    return;
  }
  if (input.action === 'start') {
    requireThat(room.phase === 'forming' && active.length >= 2 && active.length === room.members.length, 409, 'Cần ít nhất 2 thành viên đã duyệt và xử lý hết yêu cầu chờ.');
    openRound(room);
    return;
  }
  requireThat(room.round && input.round === room.round.number, 409, 'Kỳ họ đã thay đổi. Hãy kiểm tra lại.');
  const r = room.round;
  const previous = Object.fromEntries(room.history.map(h => [h.winnerId, h.winningBid]));
  const eligible = active.filter(m => !Object.hasOwn(previous, m.id));
  if (input.action === 'bid') {
    requireThat(room.phase === 'bidding' && !Object.hasOwn(previous, who.id), 409, 'Bạn không thể bỏ lãi trong kỳ này.');
    const check = validateBidAmount({ ...terms(room), bidAmount: input.amount });
    requireThat(check.valid, 400, check.error);
    r.bids[who.id] = check.amount;
  } else if (input.action === 'finalize') {
    requireThat(room.phase === 'bidding' && eligible.every(m => Object.hasOwn(r.bids, m.id)), 409, 'Chờ đủ phiếu. Thành viên có thể bỏ 0 ₫.');
    const result = resolveModeBBids({ bids: Object.entries(r.bids).map(([memberId, amount]) => ({ memberId, amount })),
      eligibleMemberIds: eligible.map(m => m.id), tieBreakSeed: hex(16) });
    const calc = calculateModeBRound({ denomination: room.denomination, members: active, winnerId: result.winnerId,
      winningBid: result.winningBid, previousWinnersMap: previous });
    Object.assign(r, { winnerId: result.winnerId, winningBid: result.winningBid, total: calc.totalOut,
      contributions: calc.contributions.map(c => ({ memberId: c.memberId, amount: c.amountDue })),
      drawSeed: result.seedUsed, tiedMembers: result.tiedMemberIds });
    room.phase = 'collecting';
  } else if (input.action === 'confirm') {
    requireThat(room.phase === 'collecting' && active.some(m => m.id === input.memberId), 409, 'Chưa thể xác nhận khoản góp này.');
    if (!r.confirmed.includes(input.memberId)) r.confirmed.push(input.memberId);
  } else if (input.action === 'received') {
    requireThat(room.phase === 'collecting' && r.winnerId === who.id && r.confirmed.length === active.length, 409, 'Người lĩnh xác nhận sau khi chủ họ ghi nhận đủ tiền góp.');
    room.history.push({ ...publicRound(r), rate: r.rate ?? room.rate });
    if (room.history.length === active.length) { room.phase = 'done'; room.round = null; }
    else openRound(room);
  } else throw new RoomError(400, 'Thao tác không hợp lệ.');
}
function publicRound(r) {
  const { bids, ...visible } = r;
  return visible;
}
export function roomView(room, key) {
  const me = room.members.find(m => m.key === key);
  requireThat(me, 403, 'Bạn cần mã mời hoặc mã cá nhân để mở sổ này.');
  const header = { id: room.id, title: room.title, revision: room.revision, me: me.id };
  if (me.status === 'pending') return { ...header, phase: 'pending' };
  const host = me.id === room.host;
  const members = room.members.filter(m => host || m.status === 'active').map(({ id, name, status }) => ({ id, name, status }));
  const round = room.round;
  return { ...header, phase: room.phase, type: room.type, rate: room.rate, denomination: room.denomination,
    host: room.host, invite: host && room.phase === 'forming' ? room.invite : null, members,
    history: room.history.map(past => ({ ...past, rate: past.rate ?? room.rate })),
    round: round && { ...publicRound(round), rate: round.rate ?? room.rate, cap: calculateLegalBidCap(terms(room)).maxBidPerShare,
      eligible: !room.history.some(r => r.winnerId === me.id), myBid: round.bids[me.id] ?? null,
      bidCount: Object.keys(round.bids).length, voters: members.filter(m => m.status === 'active').length - room.history.length } };
}
