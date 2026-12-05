import React, { useEffect, useRef, useState } from 'react';
import { Brand } from './LoginScreen.jsx';
import { RateField, RateSettings } from './RateSettings.jsx';
import { GROUP_TYPES, parseAnnualRate, formatVND, validateBidAmount, getPeriodsPerYear } from './ledger.js';

const storageKey = 'ho_shared_memberships_v1';
const randomHex = length => Array.from(crypto.getRandomValues(new Uint8Array(length)), n => n.toString(16).padStart(2, '0')).join('');
function savedRooms() {
  try { return JSON.parse(localStorage.getItem(storageKey)) || {}; } catch { return {}; }
}
function remember(session) {
  localStorage.setItem(storageKey, JSON.stringify({ ...savedRooms(), [session.id]: session }));
}
async function request(session, action, fields = {}) {
  const response = await fetch('/api/so', { method: 'POST', cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...(session && { Authorization: 'Bearer ' + session.key }) },
    body: JSON.stringify({ ...fields, id: session?.id, action }) });
  if (!response.headers.get('content-type')?.includes('application/json')) throw Error('Sổ chung cần máy chủ Họ Online đang hoạt động.');
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Chưa thể cập nhật sổ.');
  return result;
}

export default function SharedRoom() {
  const params = new URLSearchParams(location.search);
  const requested = params.get('so');
  const invite = new URLSearchParams(location.hash.slice(1)).get('moi') || '';
  const [session, setSession] = useState(() => (savedRooms()[requested]?.pending ? null : savedRooms()[requested]) || null);
  const [room, setRoom] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [type, setType] = useState('family');
  const [createRate, setCreateRate] = useState(String(GROUP_TYPES.family.rate));
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [recovery, setRecovery] = useState('');
  const [personalCode, setPersonalCode] = useState('');
  const [bid, setBid] = useState('');
  const viewId = useRef(session?.id);
  const draftSession = useRef(null);
  const r = room?.round;
  const isHost = room && room.host === room.me;
  const accept = next => setRoom(old => old?.id === next.id && old.revision > next.revision ? old : next);

  useEffect(() => {
    if (!session) return;
    let active = true;
    let timer;
    async function sync() {
      try {
        if (!document.hidden) {
          const next = await request(session, 'read');
          if (active) accept(next);
        }
      } catch (err) { if (active) setError(err.message); }
      if (active) timer = setTimeout(sync, 5000);
    }
    sync();
    return () => { active = false; clearTimeout(timer); };
  }, [session]);

  function enter(s, next) {
    const record = { ...s, title: next.title };
    remember(record);
    viewId.current = s.id;
    setSession(record);
    setRoom(next);
    history.replaceState(null, '', '?so=' + s.id);
  }
  async function run(fn) {
    if (busy) return;
    setBusy(true); setError('');
    try { await fn(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  function open(event) {
    event.preventDefault();
    run(async () => {
      if (requested && !/^[0-9a-f]{32}$/.test(requested)) throw Error('Đường dẫn sổ không hợp lệ.');
      const id = requested || draftSession.current?.id || randomHex(16);
      const s = savedRooms()[id] || draftSession.current || { id, key: randomHex(32) };
      draftSession.current = s;
      // Save before sending so that a lost response can be retried with the same identity.
      remember({ ...s, title: title || GROUP_TYPES[type].name, pending: true });
      const next = await request(s, requested ? 'join' : 'create', requested ? { name, invite } : { type, name, title, rate: createRate });
      enter({ id: s.id, key: s.key }, next);
    });
  }
  function act(action, fields) {
    run(async () => {
      const next = await request(session, action, { round: r?.number, ...fields });
      if (viewId.current === next.id) { accept(next); if (action === 'bid') setBid(''); }
    });
  }
  function forgetDevice() {
    if (!window.confirm('Xóa mã của sổ này khỏi trình duyệt? Bạn cần mã cá nhân đã cất riêng để mở lại.')) return;
    const records = savedRooms();
    delete records[session.id];
    localStorage.setItem(storageKey, JSON.stringify(records));
    location.replace('?chung=1');
  }
  function restore(event) {
    event.preventDefault();
    run(async () => {
      const match = /^([0-9a-f]{32})\.([0-9a-f]{64})$/.exec(recovery.trim());
      const code = recovery.trim().toUpperCase();
      if (!match && !/^[A-Z]{12}$/.test(code)) throw Error('Nhập đủ 12 chữ cái của mã cá nhân.');
      const s = match ? { id: match[1], key: match[2] } : await request(null, 'recover', { code });
      enter(s, await request(s, 'read'));
      setRecovery('');
    });
  }
  const memberName = id => room?.members?.find(m => m.id === id)?.name || 'Thành viên';
  const members = room?.members?.filter(m => m.status === 'active') || [];
  const pending = room?.members?.filter(m => m.status === 'pending') || [];
  const terms = r && { denomination: room.denomination, totalMembers: members.length, roundNumber: r.number, cycle: 'monthly', groupMaxRatePct: r.rate ?? room.rate };
  const check = terms && bid !== '' ? validateBidAmount({ ...terms, bidAmount: bid }) : null;
  const inviteUrl = room?.invite && location.origin + location.pathname + '?so=' + room.id + '#moi=' + room.invite;
  const saved = Object.values(savedRooms()).filter(s => !s.pending);
  return <main className="shared">
    <header><a href="./" aria-label="Trang chủ Họ Online"><Brand /></a><a href="?chung=1">Sổ của tôi</a></header>
    {error && <p role="alert" className="shared-error">{error}</p>}
    {!session ? <>
      <section className="shared-card">
        <h1>{requested ? 'Tham gia dây họ' : 'Tạo dây họ dùng chung'}</h1>
        <p>{requested ? 'Nhập tên để gửi yêu cầu cho chủ họ.' : 'Chọn mẫu rồi gửi đường mời riêng cho từng thành viên.'}</p>
        {(!requested || invite) && <form onSubmit={open}>
          <label>Tên của bạn<input autoComplete="given-name" required maxLength={60} value={name} onChange={e => setName(e.target.value)} /></label>
          {!requested && <>
            <label>Mẫu dây họ<select value={type} onChange={e => { setType(e.target.value); setCreateRate(String(GROUP_TYPES[e.target.value].rate)); }}>
              {Object.entries(GROUP_TYPES).map(([key, t]) => <option key={key} value={key}>{t.name} · {t.rate}%/năm</option>)}
            </select></label>
            <RateField value={createRate} onChange={setCreateRate} />
            <label>Tên dây họ<input placeholder={GROUP_TYPES[type].name} maxLength={60} value={title} onChange={e => setTitle(e.target.value)} /></label>
            <p>{formatVND(GROUP_TYPES[type].denomination)}/phần · Hàng tháng · 2–10 người</p>
          </>}
          <button disabled={busy || (!requested && parseAnnualRate(createRate) === null)}>{requested ? 'Gửi yêu cầu' : 'Tạo sổ chung'}</button>
        </form>}
        {requested && !invite && <p>Dùng đường mời do chủ họ gửi, hoặc nhập mã cá nhân bên dưới để mở sổ trên thiết bị mới.</p>}
      </section>
      {saved.length > 0 && <section className="shared-card"><h2>Sổ trên thiết bị này</h2>{saved.map(s => <a className="room-link" href={'?so='+s.id} key={s.id}>{s.title}</a>)}</section>}
      <section className="shared-card"><details><summary>Mở bằng mã cá nhân</summary><form onSubmit={restore}>
        <label>Mã cá nhân<input type="password" placeholder="12 chữ cái in hoa" autoComplete="off" spellCheck={false} required value={recovery} onChange={e => setRecovery(e.target.value)} /></label>
        <button disabled={busy}>Mở sổ</button></form></details></section>
    </> : !room ? <section className="shared-card"><h1>Đang mở sổ…</h1><a href="?chung=1">Về danh sách sổ</a></section> : <>
      <section className="shared-card"><h1>{room.title}</h1>
        {room.phase === 'pending' ? <p>Đang chờ chủ họ duyệt yêu cầu của bạn.</p> : <>
          <p>{isHost ? 'Chủ họ' : 'Thành viên'} · {memberName(room.me)} · {members.length} người</p>
          <div className="shared-facts"><div><span>Phần họ mỗi tháng</span><strong>{formatVND(room.denomination)}</strong></div>
          <div><span>Trần mặc định của dây họ</span><strong>{room.rate}%/năm</strong></div></div>
          {isHost && (room.phase === 'forming' || (r && r.number < members.length)) &&
            <RateSettings key={room.id + ':' + room.rate} rate={room.rate} templateRate={GROUP_TYPES[room.type].rate}
              nextRound={(r?.number ?? 0) + 1} busy={busy}
              onSave={rate => act('setRate', { rate, expectedRound: r?.number ?? 0 })} />}
        </>}
      </section>
      {room.phase === 'forming' && <section className="shared-card"><h2>Thành viên</h2>
        {inviteUrl && <label>Đường mời tham gia<input readOnly value={inviteUrl} onFocus={e => e.target.select()} /></label>}
        <ul>{members.map(m => <li key={m.id}>{m.name}{m.id === room.host && ' · Chủ họ'}</li>)}</ul>
        {pending.map(m => <div className="shared-row" key={m.id}><span>{m.name} · Đang chờ</span><div><button disabled={busy} onClick={() => act('approve',{memberId:m.id})}>Duyệt</button> <button className="secondary" disabled={busy} onClick={() => act('reject',{memberId:m.id})}>Từ chối</button></div></div>)}
        {isHost && <button disabled={busy || members.length < 2 || pending.length > 0} onClick={() => act('start')}>Khóa danh sách và mở kỳ 1</button>}
      </section>}
      {r && <section className="shared-card" key={r.number}><h2>Kỳ {r.number}/{members.length} · {room.phase === 'bidding' ? 'Bỏ lãi' : 'Góp họ'}</h2>
        {room.phase === 'bidding' ? <>
          <p>Mức tối đa mỗi phần là <strong>{formatVND(r.cap)}</strong>.</p>
          <p className="small">{formatVND(room.denomination)} × {terms.groupMaxRatePct}% × {members.length - r.number} kỳ còn lại ÷ {getPeriodsPerYear(terms.cycle)} kỳ/năm.</p>
          {r.eligible ? <form onSubmit={e => { e.preventDefault(); act('bid',{amount:bid}); }}>
            <label>Lãi bạn muốn bỏ (VND)<input type="text" inputMode="numeric" maxLength={20} required placeholder={'0 – '+formatVND(r.cap)} value={bid} onChange={e => setBid(e.target.value)} /></label>
            {check && !check.valid && <p role="alert" className="shared-error">{check.error}</p>}
            {r.myBid !== null && <p>Phiếu của bạn đã ghi nhận {formatVND(r.myBid)}.</p>}
            <button disabled={busy || !check?.valid}>{r.myBid === null ? 'Gửi phiếu kín' : 'Cập nhật phiếu'}</button>
          </form> : <p>Bạn đã lĩnh ở một kỳ trước.</p>}
          <p>{r.bidCount}/{r.voters} phiếu đã nộp. Có thể bỏ 0 ₫.</p>
          {isHost && <button className="secondary" disabled={busy || r.bidCount !== r.voters} onClick={() => act('finalize')}>Chốt và công bố kết quả</button>}
        </> : <>
          <p>Người lĩnh <strong>{memberName(r.winnerId)}</strong> · Trần kỳ này {r.rate}%/năm · Bỏ lãi {formatVND(r.winningBid)} · Tổng lĩnh <strong>{formatVND(r.total)}</strong></p>
          {r.contributions.map(c => <div className="shared-row" key={c.memberId}><span>{memberName(c.memberId)}<br/><strong>{formatVND(c.amount)}</strong></span>
            {r.confirmed.includes(c.memberId) ? <span>Đã góp</span> : isHost ? <button disabled={busy} onClick={() => act('confirm',{memberId:c.memberId})}>Xác nhận đã góp</button> : <span>Chờ xác nhận</span>}</div>)}
          {room.me === r.winnerId && <button disabled={busy || r.confirmed.length !== members.length} onClick={() => act('received')}>Xác nhận đã lĩnh đủ</button>}
        </>}
      </section>}
      {room.phase === 'done' && <section className="shared-card"><h2>Dây họ đã hoàn tất</h2></section>}
      {!!room.history?.length && <section className="shared-card"><h2>Các kỳ đã lĩnh</h2>{room.history.map(h => <details key={h.number}><summary>Kỳ {h.number} · {memberName(h.winnerId)} · {formatVND(h.total)}</summary><p>Trần kỳ này {h.rate}%/năm · Bỏ lãi {formatVND(h.winningBid)}</p>{h.contributions.map(c => <p key={c.memberId}>{memberName(c.memberId)} · {formatVND(c.amount)}</p>)}</details>)}</section>}
      <section className="shared-card"><details onToggle={async e => {
        if (!e.currentTarget.open || personalCode) return;
        try { setPersonalCode((await request(session, 'issueCode')).code); }
        catch (err) { setError(err.message); }
      }}><summary>Mã cá nhân để mở sổ trên thiết bị khác</summary>{personalCode && <label>Giữ riêng mã này. Người có mã có thể thao tác dưới tên bạn.<input readOnly value={personalCode} onFocus={e => e.target.select()} /></label>}</details>
        <button className="secondary" disabled={busy} onClick={forgetDevice}>Quên sổ trên thiết bị này</button></section>
    </>}
  </main>;
}
