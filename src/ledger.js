export const LEGAL_DISCLAIMER =
  'Ứng dụng chỉ hỗ trợ ghi chép và tính toán, không phải bên bảo lãnh. Các thành viên tự chịu trách nhiệm thỏa thuận với nhau.';

export const GROUP_TYPES = {
  family: { name: 'Họ Gia Đình Thân Thiết', rate: 9, denomination: 1000000 },
  office: { name: 'Họ Đồng Nghiệp Văn Phòng', rate: 18, denomination: 2000000 },
};

export const MIN_MEMBERS = 2;
export const MAX_MEMBERS = 10;
export const LEGAL_MAX_ANNUAL_RATE_PCT = 20;

export function parseAnnualRate(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null;
  const pct = Number(text);
  return pct <= LEGAL_MAX_ANNUAL_RATE_PCT ? pct : null;
}

/** Định dạng số nguyên VND: 1.000.000 ₫ */
export function formatVND(amount) {
  const n = Math.trunc(Number(amount) || 0);
  const sign = n < 0 ? '-' : '';
  const absStr = Math.abs(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${absStr} ₫`;
}

/** Định dạng ngày dd/mm/yyyy theo múi giờ Asia/Ho_Chi_Minh */
export function formatDateVN(dateInput) {
  if (!dateInput) return '--/--/----';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

/** Định dạng ngày giờ dd/mm/yyyy HH:mm */
export function formatDateTimeVN(dateInput) {
  if (!dateInput) return '--/--/---- --:--';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);
  const datePart = formatDateVN(d);
  const timePart = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  return `${datePart} ${timePart}`;
}

/** Che số tài khoản ngân hàng khi hiển thị ngoài dây họ */
export function maskBankAccount(accountNumber) {
  if (!accountNumber) return 'Chưa cập nhật';
  const cleaned = String(accountNumber).replace(/\s+/g, '');
  if (cleaned.length <= 4) return '****';
  return `**** ${cleaned.slice(-4)}`;
}

/** Validate cứng số thành viên (2..10) */
export function validateMemberCount(count) {
  const n = Number(count);
  if (!Number.isInteger(n) || n < MIN_MEMBERS || n > MAX_MEMBERS) {
    return {
      valid: false,
      error: `Số thành viên phải là số nguyên từ ${MIN_MEMBERS} đến ${MAX_MEMBERS} người.`,
    };
  }
  return { valid: true, error: null };
}

/** Số kỳ trên 1 năm theo chu kỳ */
export function getPeriodsPerYear(cycle) {
  if (cycle === 'weekly') return 52;
  if (cycle === 'biweekly') return 26;
  return 12; // monthly
}

export function getCycleLabel(cycle) {
  if (cycle === 'weekly') return 'Hàng tuần';
  if (cycle === 'biweekly') return '2 tuần/lần';
  return 'Hàng tháng';
}

export function getRoundDueDate(startDate, cycle, index) {
  const date = new Date(startDate + 'T00:00:00Z');
  if (cycle === 'weekly' || cycle === 'biweekly') {
    const days = cycle === 'biweekly' ? 14 : 7;
    date.setUTCDate(date.getUTCDate() + index * days);
  } else {
    const wantedDay = date.getUTCDate();
    date.setUTCMonth(date.getUTCMonth() + index + 1, 0);
    date.setUTCDate(Math.min(wantedDay, date.getUTCDate()));
  }
  return date.toISOString().slice(0, 10);
}

/** Bộ sinh số ngẫu nhiên tất định (Deterministic PRNG) từ chuỗi seed */
export function hashSeedToUint32(seedStr) {
  let h = 2166136261 >>> 0;
  const str = String(seedStr || 'DEFAULT_SEED');
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seedUint32) {
  let a = seedUint32 >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Bốc thăm ngẫu nhiên công khai có seed bất biến (Fisher-Yates) */
export function seededShuffle(items, seedStr) {
  const arr = [...items];
  const rand = mulberry32(hashSeedToUint32(seedStr));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Tính giới hạn bỏ lãi mỗi phần cho kỳ k (1..N) theo cấu hình dây họ
 * Ứng dụng giới hạn mức cấu hình ở 20%/năm.
 * Công thức nguyên VND (làm tròn xuống):
 *   maxBidPerShare = Math.floor((denomination * effectiveRateBps * remainingRounds) / (10000 * periodsPerYear))
 */
export function calculateLegalBidCap({
  denomination,
  totalMembers,
  roundNumber,
  cycle,
  groupMaxRatePct = 20,
}) {
  const P = Math.trunc(Number(denomination) || 0);
  const N = Math.trunc(Number(totalMembers) || 0);
  const k = Math.trunc(Number(roundNumber) || 1);
  const periodsPerYear = getPeriodsPerYear(cycle);
  const remainingRounds = Math.max(0, N - k);
  const cappedPct = Math.min(Math.max(0, Number(groupMaxRatePct) || 0), LEGAL_MAX_ANNUAL_RATE_PCT);
  const effectiveRateBps = Math.round(cappedPct * 100);

  const maxBidPerShare =
    remainingRounds === 0
      ? 0
      : Math.floor((P * effectiveRateBps * remainingRounds) / (10000 * periodsPerYear));

  return {
    maxBidPerShare,
    remainingRounds,
    periodsPerYear,
    effectiveRatePct: cappedPct,
    legalMaxAnnualRatePct: LEGAL_MAX_ANNUAL_RATE_PCT,
  };
}

/** Quy đổi mức bỏ lãi VND sang %/năm tương đương để hiển thị cho người dùng */
export function calculateAnnualizedRatePct({
  bidAmount,
  denomination,
  totalMembers,
  roundNumber,
  cycle,
}) {
  const remainingRounds = Math.max(0, totalMembers - roundNumber);
  if (remainingRounds === 0 || denomination <= 0 || bidAmount <= 0) return 0;
  const periodsPerYear = getPeriodsPerYear(cycle);
  return (bidAmount * periodsPerYear * 100) / (denomination * remainingRounds);
}

export function parseBidVND(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value >= 0 ? value : null;
  if (typeof value !== 'string') return null;
  const text = String(value).trim();
  if (!/^(?:\d+|[1-9]\d{0,2}(?:\.\d{3})+)$/.test(text)) return null;
  const amount = Number(text.replaceAll('.', ''));
  return Number.isSafeInteger(amount) ? amount : null;
}

/** Validate mức bỏ lãi chế độ B */
export function validateBidAmount({
  bidAmount,
  denomination,
  totalMembers,
  roundNumber,
  cycle,
  groupMaxRatePct,
}) {
  const b = parseBidVND(bidAmount);
  if (b === null) {
    return { valid: false, error: 'Mức bỏ lãi phải là số nguyên không âm (VND).' };
  }
  const cap = calculateLegalBidCap({
    denomination,
    totalMembers,
    roundNumber,
    cycle,
    groupMaxRatePct,
  });
  if (b > cap.maxBidPerShare) {
    return {
      valid: false,
      cap,
      error: `Vượt giới hạn của dây họ. Với mức ${cap.effectiveRatePct}%/năm, mức bỏ lãi tối đa cho Kỳ ${roundNumber}/${totalMembers} là ${formatVND(cap.maxBidPerShare)}.`,
    };
  }
  return { valid: true, amount: b, cap, error: null };
}

/**
 * Tính toán dòng tiền Chế độ A (Họ không lãi / Họ đều)
 * Mọi người đóng đúng P; người lĩnh nhận P * N.
 * Kiểm tra bất biến: totalIn === totalOut.
 */
export function calculateModeARound({ denomination, members, winnerId }) {
  const P = Math.trunc(Number(denomination) || 0);
  const contributions = members.map((m) => ({
    memberId: m.id,
    memberName: m.name,
    isWinner: m.id === winnerId,
    amountDue: P,
    formula: `${formatVND(P)} (mệnh giá)`,
  }));
  const totalIn = contributions.reduce((s, c) => s + c.amountDue, 0);
  const totalOut = P * members.length;
  return {
    mode: 'A',
    winnerId,
    contributions,
    totalIn,
    totalOut,
    invariantOk: totalIn === totalOut,
    formulaSummary: `Mỗi người đóng ${formatVND(P)} × ${members.length} người = ${formatVND(totalOut)}`,
  };
}

/**
 * Chốt kết quả bỏ lãi Chế độ B (có xử lý hòa lãi bằng bốc thăm seed bất biến)
 */
export function resolveModeBBids({ bids, eligibleMemberIds, tieBreakSeed }) {
  const validBids = eligibleMemberIds.map((id) => {
    const found = bids.find((b) => b.memberId === id);
    return { memberId: id, amount: found ? Math.trunc(found.amount) : 0 };
  });
  if (validBids.length === 0) {
    return { winnerId: null, winningBid: 0, tiedMemberIds: [], wasTieBroken: false, seedUsed: null };
  }
  const maxBid = Math.max(...validBids.map((b) => b.amount));
  const tied = validBids.filter((b) => b.amount === maxBid).map((b) => b.memberId);

  if (tied.length === 1) {
    return {
      winnerId: tied[0],
      winningBid: maxBid,
      tiedMemberIds: tied,
      wasTieBroken: false,
      seedUsed: null,
    };
  }

  const seed = tieBreakSeed || `TIE-${maxBid}-${tied.join('-')}`;
  const shuffled = seededShuffle(tied, seed);
  return {
    winnerId: shuffled[0],
    winningBid: maxBid,
    tiedMemberIds: tied,
    wasTieBroken: true,
    seedUsed: seed,
  };
}

/**
 * Tính toán dòng tiền Chế độ B (Họ có lãi)
 * Quy tắc 1 (direct_deduct - Khấu trừ trực tiếp):
 *   - Người đã lĩnh các kỳ trước: đóng P
 *   - Người lĩnh kỳ này: đóng đối ứng P
 *   - Người chưa lĩnh khác: đóng P - b_k
 * Quy tắc 2 (deferred_interest - Cộng lãi trả sau kết hợp giảm trừ):
 *   - Người đã lĩnh ở kỳ j trước đó (với mức lãi b_j): đóng P + b_j
 *   - Người lĩnh kỳ này: đóng đối ứng P
 *   - Người chưa lĩnh khác: đóng P - b_k
 * Bất biến: totalIn === totalOut (người lĩnh nhận đúng tổng tiền thu của kỳ).
 */
export function calculateModeBRound({
  denomination,
  members,
  winnerId,
  winningBid,
  previousWinnersMap = {}, // { [memberId]: winningBidOfTheirRound }
  interestRule = 'direct_deduct',
}) {
  const P = Math.trunc(Number(denomination) || 0);
  const bk = Math.trunc(Number(winningBid) || 0);

  const contributions = members.map((m) => {
    const isWinner = m.id === winnerId;
    const hasWonBefore = Object.prototype.hasOwnProperty.call(previousWinnersMap, m.id);

    if (isWinner) {
      return {
        memberId: m.id,
        memberName: m.name,
        roleInRound: 'winner',
        amountDue: P,
        formula: `${formatVND(P)} (phần đối ứng người lĩnh)`,
      };
    }

    if (hasWonBefore) {
      const prevBid = Math.trunc(Number(previousWinnersMap[m.id]) || 0);
      if (interestRule === 'deferred_interest') {
        const amt = P + prevBid;
        return {
          memberId: m.id,
          memberName: m.name,
          roleInRound: 'previous_winner',
          amountDue: amt,
          formula: `${formatVND(P)} + ${formatVND(prevBid)} (đã lĩnh trước, cộng lãi trả sau)`,
        };
      }
      return {
        memberId: m.id,
        memberName: m.name,
        roleInRound: 'previous_winner',
        amountDue: P,
        formula: `${formatVND(P)} (đã lĩnh trước, đóng đủ mệnh giá)`,
      };
    }

    const amt = Math.max(0, P - bk);
    return {
      memberId: m.id,
      memberName: m.name,
      roleInRound: 'not_won_yet',
      amountDue: amt,
      formula: `${formatVND(P)} - ${formatVND(bk)} (chưa lĩnh, trừ lãi kỳ này)`,
    };
  });

  const totalIn = contributions.reduce((s, c) => s + c.amountDue, 0);
  const totalOut = totalIn;

  const prevCount = contributions.filter((c) => c.roleInRound === 'previous_winner').length;
  const notWonCount = contributions.filter((c) => c.roleInRound === 'not_won_yet').length;

  const formulaSummary =
    interestRule === 'deferred_interest'
      ? `Người lĩnh (${formatVND(P)}) + ${prevCount} người đã lĩnh (P + lãi cũ) + ${notWonCount} người chưa lĩnh (${formatVND(P - bk)}) = ${formatVND(totalOut)}`
      : `${prevCount + 1} phần nguyên giá (${formatVND(P)}) + ${notWonCount} phần trừ lãi (${formatVND(P - bk)}) = ${formatVND(totalOut)}`;

  return {
    mode: 'B',
    interestRule,
    winnerId,
    winningBid: bk,
    contributions,
    totalIn,
    totalOut,
    invariantOk: totalIn === totalOut,
    formulaSummary,
  };
}

/**
 * Đối soát công nợ khi có thành viên bỏ cuộc
 */
export function calculateDropoutReconciliation({ group, droppedMemberId }) {
  const member = group.members.find((m) => m.id === droppedMemberId);
  if (!member) return null;

  let totalContributed = 0;
  let totalReceived = 0;
  let roundsCompletedCount = 0;

  group.rounds.forEach((r) => {
    const contrib = r.contributions.find((c) => c.memberId === droppedMemberId);
    if (contrib && contrib.status === 'confirmed') {
      totalContributed += Math.trunc(contrib.amountDue || 0);
    }
    if (r.winnerId === droppedMemberId && r.status === 'completed') {
      totalReceived += Math.trunc(r.totalOut || 0);
    }
    if (r.status === 'completed') {
      roundsCompletedCount += 1;
    }
  });

  // netBalance > 0: dây họ còn nợ người bỏ cuộc (họ đóng nhiều hơn nhận)
  // netBalance < 0: người bỏ cuộc còn nợ dây họ (họ đã lĩnh họ trước khi bỏ)
  const netBalance = totalContributed - totalReceived;
  const remainingMembers = group.members.filter(
    (m) => m.id !== droppedMemberId && m.status !== 'dropped'
  );
  const remainingCount = Math.max(1, remainingMembers.length);
  const perMemberAdjustment = Math.trunc(Math.abs(netBalance) / remainingCount);
  const remainder = Math.abs(netBalance) - perMemberAdjustment * remainingCount;

  return {
    memberId: droppedMemberId,
    memberName: member.name,
    totalContributed,
    totalReceived,
    netBalance,
    statusLabel:
      netBalance < 0
        ? `Người bỏ cuộc cần hoàn trả dây họ ${formatVND(Math.abs(netBalance))}`
        : netBalance > 0
        ? `Dây họ cần tất toán lại cho người bỏ cuộc ${formatVND(netBalance)} (theo thỏa thuận)`
        : 'Đã cân bằng công nợ (0 ₫)',
    remainingCount,
    perMemberAdjustment,
    remainder,
    roundsCompletedCount,
  };
}

/**
 * Bộ Unit Test tự động (8 test cases bắt buộc)
 */
export function runUnitTests() {
  const results = [];
  const assert = (name, condition, detail) => {
    results.push({ name, passed: Boolean(condition), detail });
  };

  // Test 1: Chế độ A - 2 người
  const m2 = [
    { id: 'u1', name: 'An' },
    { id: 'u2', name: 'Bình' },
  ];
  const resA2 = calculateModeARound({ denomination: 1000000, members: m2, winnerId: 'u1' });
  assert(
    '1. Chế độ A (2 người × 1.000.000 ₫)',
    resA2.totalIn === 2000000 && resA2.totalOut === 2000000 && resA2.invariantOk,
    `Thu = ${formatVND(resA2.totalIn)}, Chi = ${formatVND(resA2.totalOut)}`
  );

  // Test 2: Chế độ A - 10 người
  const m10 = Array.from({ length: 10 }, (_, i) => ({ id: `u${i + 1}`, name: `TV ${i + 1}` }));
  const resA10 = calculateModeARound({ denomination: 500000, members: m10, winnerId: 'u5' });
  assert(
    '2. Chế độ A (10 người × 500.000 ₫)',
    resA10.totalIn === 5000000 && resA10.totalOut === 5000000 && resA10.invariantOk,
    `Thu = ${formatVND(resA10.totalIn)}, Chi = ${formatVND(resA10.totalOut)}`
  );

  // Test 3: Validate chặn < 2 và > 10 người
  const v1 = validateMemberCount(1);
  const v11 = validateMemberCount(11);
  const v5 = validateMemberCount(5);
  assert(
    '3. Validate cứng số thành viên (<2 và >10 bị chặn)',
    !v1.valid && !v11.valid && v5.valid,
    `1 người: ${v1.valid ? 'OK' : 'Chặn'} | 11 người: ${v11.valid ? 'OK' : 'Chặn'} | 5 người: ${v5.valid ? 'OK' : 'Chặn'}`
  );

  // Test 4: Chế độ B - Lãi bằng 0đ
  const m5 = Array.from({ length: 5 }, (_, i) => ({ id: `u${i + 1}`, name: `TV ${i + 1}` }));
  const resB0 = calculateModeBRound({
    denomination: 2000000,
    members: m5,
    winnerId: 'u2',
    winningBid: 0,
    previousWinnersMap: { u1: 100000 },
    interestRule: 'direct_deduct',
  });
  assert(
    '4. Chế độ B (Lãi 0 ₫)',
    resB0.totalIn === 10000000 && resB0.totalOut === 10000000 && resB0.invariantOk,
    `Lãi 0 ₫ -> Tổng nhận = ${formatVND(resB0.totalOut)}`
  );

  // Test 5: Chế độ B - Hòa lãi bốc thăm có seed bất biến
  const tieBids = [
    { memberId: 'u2', amount: 100000 },
    { memberId: 'u3', amount: 100000 },
    { memberId: 'u4', amount: 50000 },
  ];
  const tieRun1 = resolveModeBBids({
    bids: tieBids,
    eligibleMemberIds: ['u2', 'u3', 'u4'],
    tieBreakSeed: 'SEED-TIE-TEST-2026',
  });
  const tieRun2 = resolveModeBBids({
    bids: tieBids,
    eligibleMemberIds: ['u2', 'u3', 'u4'],
    tieBreakSeed: 'SEED-TIE-TEST-2026',
  });
  assert(
    '5. Chế độ B (Hòa lãi bốc thăm seed bất biến)',
    tieRun1.wasTieBroken &&
      tieRun1.tiedMemberIds.length === 2 &&
      tieRun1.winnerId === tieRun2.winnerId,
    `Hòa giữa [${tieRun1.tiedMemberIds.join(', ')}] -> Thắng nhất quán: ${tieRun1.winnerId}`
  );

  // Test 6: Chế độ B - Chặn lãi vượt trần 20%/năm (Điều 21 NĐ 19/2019/NĐ-CP)
  // P = 2.000.000, N = 5, k = 2, monthly (12 kỳ/năm), remaining = 3
  // Trần = floor(2.000.000 * 2000 * 3 / (10000 * 12)) = 100.000 ₫
  const capCheck = calculateLegalBidCap({
    denomination: 2000000,
    totalMembers: 5,
    roundNumber: 2,
    cycle: 'monthly',
    groupMaxRatePct: 25, // cố tình cấu hình 25% nhưng phải bị ép về 20%
  });
  const overBid = validateBidAmount({
    bidAmount: 100001,
    denomination: 2000000,
    totalMembers: 5,
    roundNumber: 2,
    cycle: 'monthly',
    groupMaxRatePct: 25,
  });
  const okBid = validateBidAmount({
    bidAmount: 100000,
    denomination: 2000000,
    totalMembers: 5,
    roundNumber: 2,
    cycle: 'monthly',
    groupMaxRatePct: 25,
  });
  assert(
    '6. Chế độ B (Chặn lãi vượt giới hạn cấu hình 20%/năm)',
    capCheck.maxBidPerShare === 100000 && !overBid.valid && okBid.valid,
    `Trần kỳ 2/5: ${formatVND(capCheck.maxBidPerShare)} | Nhập 100.001 ₫: Chặn | Nhập 100.000 ₫: Hợp lệ`
  );

  // Test 7: Kiểm tra bất biến Tổng thu === Tổng chi cho cả 2 chế độ (gồm cả deferred_interest)
  const resBDef = calculateModeBRound({
    denomination: 2000000,
    members: m5,
    winnerId: 'u3',
    winningBid: 80000,
    previousWinnersMap: { u1: 120000, u2: 90000 },
    interestRule: 'deferred_interest',
  });
  assert(
    '7. Bất biến Tổng thu === Tổng chi (Chế độ A & B)',
    resA10.invariantOk && resB0.invariantOk && resBDef.invariantOk && resBDef.totalIn === 10050000,
    `Chế độ B (cộng lãi trả sau): Thu = ${formatVND(resBDef.totalIn)} === Chi = ${formatVND(resBDef.totalOut)}`
  );

  // Test 8: Đối soát thành viên bỏ cuộc
  const mockGroup = {
    members: [
      { id: 'u1', name: 'An', status: 'active' },
      { id: 'u2', name: 'Bình', status: 'active' },
      { id: 'u3', name: 'Chi', status: 'active' },
    ],
    rounds: [
      {
        status: 'completed',
        winnerId: 'u1',
        totalOut: 3000000,
        contributions: [
          { memberId: 'u1', amountDue: 1000000, status: 'confirmed' },
          { memberId: 'u2', amountDue: 1000000, status: 'confirmed' },
          { memberId: 'u3', amountDue: 1000000, status: 'confirmed' },
        ],
      },
    ],
  };
  const rec = calculateDropoutReconciliation({ group: mockGroup, droppedMemberId: 'u1' });
  assert(
    '8. Đối soát thành viên bỏ cuộc sau khi đã lĩnh',
    rec && rec.totalContributed === 1000000 && rec.totalReceived === 3000000 && rec.netBalance === -2000000,
    `Đã đóng ${formatVND(rec.totalContributed)}, đã lĩnh ${formatVND(rec.totalReceived)} -> Nợ dây họ ${formatVND(Math.abs(rec.netBalance))}`
  );

  return results;
}
