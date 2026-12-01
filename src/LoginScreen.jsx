import React from 'react';
import { BookOpen, BookOpenCheck, Check, CircleDashed, Monitor, Users } from 'lucide-react';
import { GROUP_TYPES, formatVND } from './ledger.js';

export function Brand({ compact = false }) {
  return (
    <span className={compact ? 'brand brand-compact' : 'brand'}>
      <span className="brand-mark"><BookOpenCheck size={23} strokeWidth={1.8} /></span>
      <span>Họ Online</span>
    </span>
  );
}

function LedgerPreview() {
  const family = GROUP_TYPES.family;
  return (
    <figure className="ledger-scene" aria-label="Một trang sổ họ gia đình minh họa">
      <div className="ledger-back" aria-hidden="true" />
      <div className="ledger-sheet">
        <div className="paper-holes" aria-hidden="true"><i /><i /><i /></div>
        <div className="paper-head"><span>Sổ họ mẫu</span><span className="serial">GD2026</span></div>
        <div className="paper-name">Họ gia đình</div>
        <div className="paper-sub">5 thành viên <span>·</span> Hàng tháng</div>
        <div className="paper-amount"><span>Phần họ mỗi kỳ</span><strong>{formatVND(family.denomination)}</strong></div>
        <div className="paper-foot"><Users size={15} /><span>Trần bỏ lãi {family.rate}%/năm</span></div>
      </div>
    </figure>
  );
}

export function LoginScreen({ onLoginSuccess }) {
  return (
    <main className="login-page">
      <header className="login-header">
        <Brand />
        <span className="demo-label"><BookOpen size={15} /> Sổ góp họ</span>
      </header>
      <div className="login-layout">
        <section className="ledger-cover" aria-labelledby="cover-title">
          <div className="cover-copy">
            <h1 id="cover-title">Sổ họ<br /><em>minh bạch.</em></h1>
            <p>Theo dõi từng kỳ góp, từng lượt lĩnh và đối soát số tiền của cả dây họ.</p>
          </div>
          <LedgerPreview />
        </section>
        <section className="login-actions" aria-labelledby="login-title">
          <div className="login-heading-icon" aria-hidden="true"><BookOpen size={23} /></div>
          <h2 id="login-title">Mở sổ họ</h2>
          <p className="login-intro">Tạo dây họ, mời thành viên rồi cùng theo dõi phiếu bỏ lãi và tiền góp từ điện thoại hoặc máy tính.</p>
          {location.protocol !== 'file:' && <a className="entry-button primary" href="?chung=1"><Users size={18}/> Mở sổ dùng chung</a>}
          <button className="entry-button mt-3" onClick={onLoginSuccess}><BookOpenCheck size={18}/> Vào sổ họ mẫu</button>
          <p className="storage-note"><Monitor size={17} /> <span>Sổ mẫu lưu riêng trên thiết bị. Sổ dùng chung cập nhật qua máy chủ.</span></p>
        </section>
      </div>
      <footer className="login-footer"><span><Check size={15} /> Công cụ ghi chép và đối soát</span><span><CircleDashed size={14} /> Các thành viên tự thỏa thuận việc góp và lĩnh họ.</span></footer>
    </main>
  );
}
