import React, { useState } from 'react';
import { parseAnnualRate } from './ledger.js';

export function RateField({ value, onChange }) {
  const invalid = parseAnnualRate(value) === null;
  return <label className="rate-field">
    Trần bỏ lãi mặc định (%/năm)
    <input type="text" inputMode="decimal" maxLength={6} required value={value}
      aria-invalid={invalid} onChange={event => onChange(event.target.value)} />
    {invalid && <small role="alert">Nhập từ 0 đến 20, tối đa hai chữ số thập phân.</small>}
  </label>;
}

export function RateSettings({ rate, templateRate, nextRound, busy = false, onSave }) {
  const [draft, setDraft] = useState(String(rate));
  const parsed = parseAnnualRate(draft);
  return <details className="rate-settings">
    <summary>Cài đặt trần bỏ lãi của dây họ</summary>
    <form onSubmit={event => { event.preventDefault(); if (parsed !== null) onSave(parsed); }}>
      <RateField value={draft} onChange={setDraft} />
      <p>Mức đã lưu là {rate}%/năm. Thay đổi áp dụng từ kỳ {nextRound}.</p>
      <div>
        {templateRate !== undefined && parsed !== templateRate && <button type="button" className="secondary"
          onClick={() => setDraft(String(templateRate))}>Dùng mức mẫu {templateRate}%</button>}
        <button type="submit" disabled={busy || parsed === null || parsed === rate}>Lưu mức mặc định</button>
      </div>
    </form>
  </details>;
}
