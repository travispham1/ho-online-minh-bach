import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getRoundDueDate, runUnitTests, validateBidAmount } from '../src/ledger.js';

for (const result of runUnitTests()) {
  test(result.name, () => assert.ok(result.passed, result.detail));
}

test('Cuối tháng và năm nhuận giữ đúng lịch góp', () => {
  assert.equal(getRoundDueDate('2026-01-31', 'monthly', 1), '2026-02-28');
  assert.equal(getRoundDueDate('2024-01-31', 'monthly', 1), '2024-02-29');
  assert.equal(getRoundDueDate('2026-01-31', 'monthly', 2), '2026-03-31');
  assert.equal(getRoundDueDate('2026-12-28', 'weekly', 1), '2027-01-04');
  assert.equal(getRoundDueDate('2026-12-28', 'biweekly', 1), '2027-01-11');
});

test('Phiếu chỉ nhận số nguyên VND, kể cả khi người dùng nhập số 0', () => {
  const round = { denomination: 2000000, totalMembers: 5, roundNumber: 2, cycle: 'monthly', groupMaxRatePct: 18 };
  for (const bidAmount of [null, '', ' ', -0.5, 99.9]) {
    assert.equal(validateBidAmount({ ...round, bidAmount }).valid, false);
  }
  assert.equal(validateBidAmount({ ...round, bidAmount: '0' }).valid, true);
});
