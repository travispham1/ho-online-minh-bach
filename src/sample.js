import { calculateModeBRound, GROUP_TYPES } from './ledger.js';

function unallocatedRound(roundNumber, dueDate, bidding = false) {
  return { roundNumber, dueDate, status: bidding ? 'bidding' : 'upcoming', winnerId: null,
    totalIn: 0, totalOut: 0, winningBid: 0, contributions: [], bids: [],
    biddingEndsAt: bidding ? new Date(Date.now() + 6 * 3600000).toISOString() : null,
    formulaSummary: bidding ? 'Đang nhận phiếu bỏ lãi.' : 'Chưa mở kỳ' };
}

export function migrateSavedState(state) {
  const family = state.groups.find(g => g.id === 'grp_gd_01');
  if (family?.mode !== 'A') return state;
  const rounds = family.rounds.map(round => {
    const recorded = round.winnerConfirmedAt || round.bids?.length || round.contributions.some(c =>
      c.status !== 'unpaid' || c.paidAt || c.confirmedAt || c.receiptUrl || c.penaltyNote);
    if (round.status === 'completed' || recorded) return round;
    return unallocatedRound(round.roundNumber, round.dueDate, round.status === 'open');
  });
  const upgraded = { ...family, mode: 'B', maxAnnualRatePct: GROUP_TYPES.family.rate,
    description: 'Dây họ gia đình, bỏ lãi theo kỳ.', orderMethod: 'bidding', interestRule: 'direct_deduct',
    drawSeed: null, rounds, payoutOrder: rounds.map(r => r.winnerId),
    auditLogs: [{ id: 'family-rate-v2', timestamp: new Date().toISOString(), actor: 'Hệ thống',
      action: 'Áp dụng trần 9%/năm cho các phiên bỏ lãi mới. Giữ nguyên các khoản đã ghi nhận.' }, ...family.auditLogs] };
  return { ...state, groups: state.groups.map(g => g === family ? upgraded : g) };
}

export function createInitialSeedState() {
  const hostUser = {
    id: 'u_host',
    name: 'Nguyễn Minh Tuấn',
    phone: '0000000000',
    bankName: 'Vietcombank',
    bankAccount: '',
    avatarInitials: 'MT',
  };

  const memberUser = {
    id: 'u_m2',
    name: 'Trần Thị Lan',
    phone: '0000000000',
    bankName: 'Techcombank',
    bankAccount: '',
    avatarInitials: 'TL',
  };

  const group1Members = [
    { ...hostUser, role: 'host', status: 'active' },
    { ...memberUser, role: 'member', status: 'active' },
    {
      id: 'u_m3',
      name: 'Lê Văn Hùng',
      phone: '0000000000',
      bankName: 'BIDV',
      bankAccount: '',
      avatarInitials: 'VH',
      role: 'member',
      status: 'active',
    },
    {
      id: 'u_m4',
      name: 'Phạm Thị Mai',
      phone: '0000000000',
      bankName: 'MB Bank',
      bankAccount: '',
      avatarInitials: 'TM',
      role: 'member',
      status: 'active',
    },
    {
      id: 'u_m5',
      name: 'Hoàng Đức Nam',
      phone: '0000000000',
      bankName: 'ACB',
      bankAccount: '',
      avatarInitials: 'ĐN',
      role: 'member',
      status: 'active',
    },
  ];

  // Dây họ 2: Họ Đồng Nghiệp Văn Phòng (Chế độ B - Có lãi, 5 người x 2.000.000đ, trần 18%/năm)
  const g2Round1Calc = calculateModeBRound({
    denomination: 2000000,
    members: group1Members,
    winnerId: 'u_m5',
    winningBid: 100000,
    previousWinnersMap: {},
    interestRule: 'direct_deduct',
  });

  const group2 = {
    id: 'grp_vp_02',
    name: GROUP_TYPES.office.name,
    description: 'Dây họ bỏ lãi minh bạch phòng Kinh doanh – tuân thủ trần 18%/năm.',
    inviteCode: 'VP2026',
    mode: 'B',
    orderMethod: 'bidding',
    interestRule: 'direct_deduct',
    maxAnnualRatePct: GROUP_TYPES.office.rate,
    denomination: 2000000,
    targetMembers: 5,
    cycle: 'monthly',
    openDay: 5,
    startDate: '2026-11-05',
    status: 'active',
    locked: true,
    drawSeed: null,
    payoutOrder: ['u_m5', null, null, null, null],
    members: group1Members,
    pendingMembers: [],
    rounds: [
      {
        roundNumber: 1,
        dueDate: '2026-11-05',
        winnerId: 'u_m5',
        status: 'completed',
        totalIn: g2Round1Calc.totalIn,
        totalOut: g2Round1Calc.totalOut,
        winningBid: 100000,
        formulaSummary: g2Round1Calc.formulaSummary,
        winnerConfirmedAt: '2026-11-05T17:00:00+07:00',
        bids: [
          { memberId: 'u_m5', amount: 100000, submittedAt: '2026-11-04T15:00:00+07:00' },
          { memberId: 'u_m3', amount: 80000, submittedAt: '2026-11-04T16:00:00+07:00' },
        ],
        tieBreakSeed: null,
        contributions: g2Round1Calc.contributions.map((c) => ({
          ...c,
          status: 'confirmed',
          paidAt: '2026-11-05T10:00:00+07:00',
          confirmedAt: '2026-11-05T11:00:00+07:00',
          receiptUrl: null,
          daysLate: 0,
          penaltyNote: '',
        })),
      },
      {
        roundNumber: 2,
        dueDate: '2026-12-05',
        winnerId: null,
        status: 'bidding',
        biddingEndsAt: new Date(Date.now() + 3600 * 1000 * 5 + 1230000).toISOString(),
        totalIn: 0,
        totalOut: 0,
        winningBid: 0,
        formulaSummary: 'Đang trong giai đoạn bỏ lãi kín. Chờ chốt kết quả.',
        winnerConfirmedAt: null,
        bids: [
          { memberId: 'u_m3', amount: 70000, submittedAt: '2026-12-01T09:15:00+07:00' },
          { memberId: 'u_m4', amount: 50000, submittedAt: '2026-12-01T10:30:00+07:00' },
        ],
        tieBreakSeed: null,
        contributions: [],
      },
      ...['2027-01-05', '2027-02-05', '2027-03-05'].map((date, i) => unallocatedRound(i + 3, date)),
    ],
    auditLogs: [
      {
        id: 'log_vp_1',
        timestamp: '2026-11-01T08:00:00+07:00',
        actor: 'Nguyễn Minh Tuấn',
        action: 'Tạo dây họ "Họ Đồng Nghiệp Văn Phòng" (Chế độ B, trần 18%/năm).',
      },
      {
        id: 'log_vp_2',
        timestamp: '2026-11-05T17:00:00+07:00',
        actor: 'Hoàng Đức Nam',
        action: 'Xác nhận đã nhận đủ 9.600.000 ₫ của Kỳ 1 (lãi thắng 100.000 ₫).',
      },
      {
        id: 'log_vp_3',
        timestamp: '2026-12-01T08:00:00+07:00',
        actor: 'Hệ thống',
        action: 'Mở phiên bỏ lãi kín Kỳ 2/5 (Trần của dây họ: 90.000 ₫).',
      },
    ],
    messages: [
      {
        id: 'msg_vp_1',
        senderId: 'u_host',
        senderName: 'Nguyễn Minh Tuấn',
        timestamp: '2026-12-01T08:15:00+07:00',
        text: 'Cả nhà nhớ bỏ lãi kín Kỳ 2 trước hạn nhé. Trần tối đa kỳ này là 90.000 ₫ theo quy định 18%/năm.',
      },
    ],
  };

  const group1 = {
    id: 'grp_gd_01', name: GROUP_TYPES.family.name, description: 'Dây họ gia đình, bỏ lãi theo kỳ.',
    inviteCode: 'GD2026', mode: 'B', orderMethod: 'bidding', interestRule: 'direct_deduct',
    maxAnnualRatePct: GROUP_TYPES.family.rate, denomination: GROUP_TYPES.family.denomination,
    targetMembers: 5, cycle: 'monthly', openDay: 1, startDate: '2026-12-01',
    status: 'active', locked: true, drawSeed: null, payoutOrder: Array(5).fill(null),
    members: group1Members, pendingMembers: [], auditLogs: [], messages: [],
    rounds: ['2026-12-01', '2027-01-01', '2027-02-01', '2027-03-01', '2027-04-01']
      .map((date, i) => unallocatedRound(i + 1, date, i === 0)),
  };

  return {
    isLoggedIn: false,
    activeRole: 'host', // 'host' | 'member'
    users: { host: hostUser, member: memberUser },
    groups: [group1, group2],
    notifications: [
      {
        id: 'n3',
        title: 'Nhắc trước hạn 2 ngày – Bỏ lãi Kỳ 2',
        body: 'Dây "Họ Đồng Nghiệp Văn Phòng" đang mở phiên bỏ lãi kín Kỳ 2/5.',
        time: '2026-12-01T08:05:00+07:00',
        read: false,
        type: 'reminder',
      },
    ],
    reminderHooks: {
      inApp: true,
      zaloOA: false,
      email: true,
      webPush: false,
    },
    settings: {
      darkMode: false,
      largeText: false,
    },
  };
}

