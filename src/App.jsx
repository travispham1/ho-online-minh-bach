import React, { useState, useEffect, useMemo } from 'react';
import {
  Home, Users, Bell, User, Plus, QrCode, BookOpen, ShieldAlert,
  CheckCircle2, Clock, AlertTriangle, ChevronRight, ChevronLeft,
  Copy, Check, Download, Printer, Lock, Unlock, Sparkles,
  MessageSquare, History, Calendar, Wallet, ArrowUpRight,
  ArrowDownLeft, Moon, Sun, Type, Play, RotateCcw, Trash2,
  Upload, Eye, X, Award, Scale, FileText, Send, UserCheck,
  UserX, HelpCircle, LogOut, Smartphone, Mail, BellRing, Info
} from 'lucide-react';

import { QRCodeSVG } from 'qrcode.react';
import { RateSettings } from './RateSettings.jsx';
import { Brand, LoginScreen } from './LoginScreen.jsx';
import { createInitialSeedState, migrateSavedState } from './sample.js';
import {
  GROUP_TYPES, parseAnnualRate, LEGAL_DISCLAIMER,
  MIN_MEMBERS,
  formatVND,
  formatDateVN,
  formatDateTimeVN,
  maskBankAccount,
  validateMemberCount,
  getCycleLabel,
  getRoundDueDate,
  seededShuffle,
  calculateLegalBidCap,
  calculateAnnualizedRatePct,
  validateBidAmount,
  parseBidVND,
  calculateModeARound,
  resolveModeBBids,
  calculateModeBRound,
  calculateDropoutReconciliation,
  runUnitTests
} from './ledger.js';

const STORAGE_KEY = 'ho_online_minh_bach_v1';

export default function App() {
  const [state, setState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return migrateSavedState(JSON.parse(saved));
    } catch {
      // fallback to seed
    }
    return createInitialSeedState();
  });

  // Navigation & Modal states
  const [activeTab, setActiveTab] = useState('home'); // home | groups | notifications | account
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [groupDetailTab, setGroupDetailTab] = useState('overview'); // overview | round | log | chat
  const [selectedRoundNum, setSelectedRoundNum] = useState(1);

  const [showCreateWizard, setShowCreateWizard] = useState(false);
  const [inviteCode, setInviteCode] = useState(() => new URL(location.href).searchParams.get('moi') || '');
  const [showJoinModal, setShowJoinModal] = useState(Boolean(inviteCode));
  const [saveFailed, setSaveFailed] = useState(false);
  const closeJoin = () => {
    setShowJoinModal(false);
    setInviteCode('');
    const url = new URL(location.href);
    if (url.searchParams.has('moi')) {
      url.searchParams.delete('moi');
      history.replaceState(null, '', url);
    }
  };
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showUnitTestModal, setShowUnitTestModal] = useState(false);
  const [inviteSuccessGroup, setInviteSuccessGroup] = useState(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState(null);
  const [toast, setToast] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);

  // Sync to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }, [state]);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  };

  const currentUser = state.users[state.activeRole];
  const isHostRole = state.activeRole === 'host';
  const unreadNotifCount = state.notifications.filter((n) => !n.read).length;

  const selectedGroup = useMemo(
    () => state.groups.find((g) => g.id === selectedGroupId) || null,
    [state.groups, selectedGroupId]
  );

  // Dashboard metrics
  const dashboardStats = useMemo(() => {
    let upcomingToPay = 0;
    let upcomingToReceive = 0;
    let activeGroupsCount = 0;

    state.groups.forEach((g) => {
      if (g.status === 'active') activeGroupsCount += 1;
      g.rounds.forEach((r) => {
        if (r.status === 'open' || r.status === 'bidding') {
          const myContrib = r.contributions.find((c) => c.memberId === currentUser.id);
          if (myContrib && (myContrib.status === 'unpaid' || myContrib.status === 'overdue')) {
            upcomingToPay += myContrib.amountDue;
          }
          if (r.winnerId === currentUser.id && r.status === 'open') {
            upcomingToReceive += r.totalOut;
          }
        }
      });
    });

    return { upcomingToPay, upcomingToReceive, activeGroupsCount };
  }, [state.groups, currentUser.id]);

  // Helper to update a specific group + append audit log
  const updateGroup = (groupId, updater, logAction = null) => {
    setState((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => {
        if (g.id !== groupId) return g;
        const updated = updater(g);
        if (!logAction) return updated;
        return {
          ...updated,
          auditLogs: [
            {
              id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              timestamp: new Date().toISOString(),
              actor: prev.users[prev.activeRole].name,
              action: logAction,
            },
            ...(updated.auditLogs || []),
          ],
        };
      }),
    }));
  };

  const addNotification = (title, body, type = 'info') => {
    setState((prev) => ({
      ...prev,
      notifications: [
        {
          id: `notif_${Date.now()}`,
          title,
          body,
          time: new Date().toISOString(),
          read: false,
          type,
        },
        ...prev.notifications,
      ],
    }));
  };

  const openGroupDetail = (group) => {
    setSelectedGroupId(group.id);
    setGroupDetailTab('round');
    const activeRound =
      group.rounds.find((r) => r.status === 'open' || r.status === 'bidding') ||
      group.rounds[group.rounds.length - 1];
    setSelectedRoundNum(activeRound ? activeRound.roundNumber : 1);
  };

  // Theme classes
  const isDark = state.settings.darkMode;
  const isLarge = state.settings.largeText;
  const bgApp = isDark ? 'bg-[#0F172A] text-slate-100' : 'bg-[#FAF9F6] text-slate-900';
  const cardBg = isDark
    ? 'bg-slate-800/90 border-slate-700 text-slate-100'
    : 'bg-white border-stone-200/80 text-slate-900';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';

  // ==========================================================================
  // MÀN HÌNH ĐĂNG NHẬP
  // ==========================================================================
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.classList.toggle('large-text', isLarge);
  }, [isDark, isLarge]);

  if (!state.isLoggedIn) {
    return <LoginScreen onLoginSuccess={() => setState((p) => ({ ...p, isLoggedIn: true }))} />;
  }

  return (
    <div className={`workspace min-h-screen ${bgApp}`}>
      <div className="workspace-inner">
        {/* Toast notification */}
        {toast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[60] w-[90%] max-w-[440px]">
            <div
              className={`px-4 py-3 rounded-2xl shadow-lg flex items-center gap-2.5 text-white font-medium ${
                toast.type === 'error' ? 'bg-rose-600' : 'bg-teal-700'
              }`}
            >
              {toast.type === 'error' ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
              <span className="flex-1">{toast.msg}</span>
            </div>
          </div>
        )}

        {/* Thanh chuyển đổi vai trò nhanh (RBAC Demo) */}
        <div
          className={`rolebar sticky top-0 z-30 px-4 py-2.5 border-b flex items-center justify-between gap-2 backdrop-blur-md print:hidden ${
            isDark ? 'bg-slate-900/95 border-slate-800' : 'bg-teal-800 text-white border-teal-900/20'
          }`}
        >
          <div className="role-person flex items-center gap-2 min-w-0"><Brand compact />
            <div className="w-7 h-7 rounded-xl bg-amber-500 text-white font-bold flex items-center justify-center text-xs shrink-0">
              {currentUser.avatarInitials}
            </div>
            <div className="truncate">
              <div className="text-xs font-semibold truncate">{currentUser.name}</div>
              <div className="text-[11px] opacity-80">
                <a href="?chung=1" className="underline">Sổ dùng chung</a> · Mẫu · {isHostRole ? 'Chủ họ' : 'Thành viên'}
              </div>
            </div>
          </div>
          <div className="flex bg-black/20 p-0.5 rounded-xl shrink-0">
            <button
              onClick={() => {
                setState((p) => ({ ...p, activeRole: 'host' }));
                showToast('Đã chuyển sang vai trò Chủ họ (Toàn quyền)');
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                isHostRole ? 'bg-amber-500 text-white shadow' : 'text-white/80 hover:text-white'
              }`}
            >
              Chủ họ
            </button>
            <button
              onClick={() => {
                setState((p) => ({ ...p, activeRole: 'member' }));
                showToast('Đã chuyển sang vai trò Nhà con (Trần Thị Lan)');
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                !isHostRole ? 'bg-amber-500 text-white shadow' : 'text-white/80 hover:text-white'
              }`}
            >
              Nhà con
            </button>
          </div>
        </div>

        {/* NỘI DUNG CHÍNH */}
        <main className="app-content">
          {saveFailed && <p role="alert" className="save-warning">Trình duyệt chưa lưu được thay đổi. Hãy xuất bản sao JSON trong Tài khoản trước khi đóng trang.</p>}
          {selectedGroup ? (
            <GroupDetailView
              group={selectedGroup}
              currentUser={currentUser}
              isHostRole={isHostRole}
              isDark={isDark}
              cardBg={cardBg}
              mutedText={mutedText}
              activeTab={groupDetailTab}
              setActiveTab={setGroupDetailTab}
              selectedRoundNum={selectedRoundNum}
              setSelectedRoundNum={setSelectedRoundNum}
              onBack={() => setSelectedGroupId(null)}
              updateGroup={updateGroup}
              addNotification={addNotification}
              showToast={showToast}
              onPreviewReceipt={setReceiptPreviewUrl}
              onShowInvite={() => setInviteSuccessGroup(selectedGroup)}
            />
          ) : activeTab === 'home' ? (
            <DashboardView
              stats={dashboardStats}
              groups={state.groups}
              currentUser={currentUser}
              isDark={isDark}
              cardBg={cardBg}
              mutedText={mutedText}
              onCreateGroup={() => setShowCreateWizard(true)}
              onJoinGroup={() => setShowJoinModal(true)}
              onOpenGuide={() => setShowGuideModal(true)}
              onSelectGroup={openGroupDetail}
            />
          ) : activeTab === 'groups' ? (
            <GroupsListView
              groups={state.groups}
              isDark={isDark}
              cardBg={cardBg}
              mutedText={mutedText}
              onCreateGroup={() => setShowCreateWizard(true)}
              onJoinGroup={() => setShowJoinModal(true)}
              onSelectGroup={openGroupDetail}
            />
          ) : activeTab === 'notifications' ? (
            <NotificationsView
              notifications={state.notifications}
              reminderHooks={state.reminderHooks}
              isDark={isDark}
              cardBg={cardBg}
              mutedText={mutedText}
              onMarkAllRead={() =>
                setState((p) => ({
                  ...p,
                  notifications: p.notifications.map((n) => ({ ...n, read: true })),
                }))
              }
              onToggleHook={(key) => {
                setState((p) => ({
                  ...p,
                  reminderHooks: { ...p.reminderHooks, [key]: !p.reminderHooks[key] },
                }));
                showToast('Đã cập nhật cấu hình kênh nhắc nhở');
              }}
            />
          ) : (
            <AccountView key={currentUser.id}
              currentUser={currentUser}
              isHostRole={isHostRole}
              settings={state.settings}
              isDark={isDark}
              cardBg={cardBg}
              mutedText={mutedText}
              onUpdateProfile={(updates) => {
                setState((p) => ({
                  ...p,
                  users: {
                    ...p.users,
                    [p.activeRole]: { ...p.users[p.activeRole], ...updates },
                  },
                }));
                showToast('Đã lưu thông tin hồ sơ');
              }}
              onToggleDark={() =>
                setState((p) => ({
                  ...p,
                  settings: { ...p.settings, darkMode: !p.settings.darkMode },
                }))
              }
              onToggleLargeText={() =>
                setState((p) => ({
                  ...p,
                  settings: { ...p.settings, largeText: !p.settings.largeText },
                }))
              }
              onOpenUnitTests={() => setShowUnitTestModal(true)}
              onExportJSON={() => {
                const blob = new Blob([JSON.stringify(state, null, 2)], {
                  type: 'application/json',
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `ho-online-du-lieu-${new Date().toISOString().slice(0, 10)}.json`;
                a.click();
                URL.revokeObjectURL(url);
                showToast('Đã xuất dữ liệu cá nhân (JSON)');
              }}
              onResetDemo={() => {
                setConfirmModal({
                  title: 'Khôi phục dữ liệu mẫu?',
                  message: 'Toàn bộ thay đổi hiện tại sẽ được đặt lại về 2 dây họ mẫu ban đầu.',
                  confirmText: 'Khôi phục ngay',
                  onConfirm: () => {
                    const fresh = createInitialSeedState();
                    fresh.isLoggedIn = true;
                    setState(fresh);
                    setSelectedGroupId(null);
                    setConfirmModal(null);
                    showToast('Đã khôi phục dữ liệu mẫu thành công');
                  },
                });
              }}
              onDeleteAccount={() => {
                setConfirmModal({
                  title: 'Xóa tài khoản & dữ liệu cục bộ?',
                  message:
                    'Hành động này sẽ xóa toàn bộ dữ liệu lưu trên trình duyệt và đăng xuất khỏi ứng dụng.',
                  confirmText: 'Xác nhận xóa',
                  danger: true,
                  onConfirm: () => {
                    localStorage.removeItem(STORAGE_KEY);
                    setState(createInitialSeedState());
                    setSelectedGroupId(null);
                    setConfirmModal(null);
                  },
                });
              }}
              onLogout={() => setState((p) => ({ ...p, isLoggedIn: false }))}
            />
          )}
        </main>

        {/* THANH ĐIỀU HƯỚNG DƯỚI CỐ ĐỊNH */}
        <nav
          className={`main-nav fixed bottom-0 w-full border-t px-2 py-2 flex justify-around items-center z-30 print:hidden ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-stone-200'
          }`}
        >
          <div className="nav-brand"><Brand /></div>
          {[
            { id: 'home', label: 'Trang chủ', icon: Home },
            { id: 'groups', label: 'Dây họ', icon: Users },
            { id: 'notifications', label: 'Thông báo', icon: Bell, badge: unreadNotifCount },
            { id: 'account', label: 'Tài khoản', icon: User },
          ].map((item) => {
            const Icon = item.icon;
            const active = !selectedGroup && activeTab === item.id;
            return (
              <button
                key={item.id}
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  setSelectedGroupId(null);
                  setActiveTab(item.id);
                }}
                className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl relative transition ${
                  active
                    ? 'text-teal-700 dark:text-teal-400 font-semibold'
                    : mutedText
                }`}
              >
                <div className="relative">
                  <Icon size={21} strokeWidth={active ? 2.4 : 1.9} />
                  {item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2 bg-rose-600 text-white text-[10px] font-bold min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[11px]">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* MODALS */}
        {showCreateWizard && (
          <CreateGroupWizard
            currentUser={currentUser}
            isDark={isDark}
            cardBg={cardBg}
            mutedText={mutedText}
            onClose={() => setShowCreateWizard(false)}
            onCreated={(newGroup) => {
              setState((p) => ({ ...p, groups: [newGroup, ...p.groups] }));
              setShowCreateWizard(false);
              setInviteSuccessGroup(newGroup);
              addNotification(
                `Đã tạo dây họ "${newGroup.name}"`,
                `Mã mời: ${newGroup.inviteCode}. Chia sẻ mã để nhà con tham gia.`,
                'info'
              );
            }}
          />
        )}

        {inviteSuccessGroup && (
          <InviteModal
            group={inviteSuccessGroup}
            isDark={isDark}
            cardBg={cardBg}
            mutedText={mutedText}
            showToast={showToast}
            onClose={() => setInviteSuccessGroup(null)}
            onOpenGroup={() => {
              const g = inviteSuccessGroup;
              setInviteSuccessGroup(null);
              openGroupDetail(g);
            }}
          />
        )}

        {showJoinModal && (
          <JoinGroupModal
            initialCode={inviteCode}
            groups={state.groups}
            currentUser={currentUser}
            isDark={isDark}
            cardBg={cardBg}
            mutedText={mutedText}
            onClose={closeJoin}
            onJoinRequest={(groupId) => {
              updateGroup(
                groupId,
                (g) => {
                  const alreadyIn =
                    g.members.some((m) => m.id === currentUser.id) ||
                    (g.pendingMembers || []).some((m) => m.id === currentUser.id);
                  if (alreadyIn) return g;
                  return {
                    ...g,
                    pendingMembers: [
                      ...(g.pendingMembers || []),
                      { ...currentUser, role: 'member', status: 'pending' },
                    ],
                  };
                },
                `${currentUser.name} gửi yêu cầu tham gia dây họ.`
              );
              closeJoin();
              showToast('Đã gửi yêu cầu tham gia! Chờ Chủ họ phê duyệt.');
            }}
          />
        )}

        {showGuideModal && (
          <HowToPlayModal isDark={isDark} cardBg={cardBg} mutedText={mutedText} onClose={() => setShowGuideModal(false)} />
        )}

        {showUnitTestModal && (
          <UnitTestsModal isDark={isDark} cardBg={cardBg} mutedText={mutedText} onClose={() => setShowUnitTestModal(false)} />
        )}

        {receiptPreviewUrl && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
            <div className={`w-full max-w-[420px] rounded-2xl p-4 ${cardBg}`}>
              <div className="flex justify-between items-center mb-3">
                <h3 className="font-bold">Ảnh biên lai đóng họ</h3>
                <button onClick={() => setReceiptPreviewUrl(null)} className="p-1.5 rounded-lg hover:bg-slate-200/30">
                  <X size={20} />
                </button>
              </div>
              <img
                src={receiptPreviewUrl}
                alt="Biên lai đóng họ"
                className="w-full rounded-xl border border-stone-200 max-h-[60vh] object-contain bg-white"
              />
            </div>
          </div>
        )}

        {confirmModal && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className={`w-full max-w-[380px] rounded-2xl p-5 border shadow-xl ${cardBg}`}>
              <h3 className="font-bold text-base mb-2">{confirmModal.title}</h3>
              <p className={`text-sm mb-5 ${mutedText}`}>{confirmModal.message}</p>
              <div className="flex gap-2 justify-end">
                <button
                  onClick={() => setConfirmModal(null)}
                  className="px-4 py-2 rounded-xl border border-stone-300 dark:border-slate-600 font-medium"
                >
                  Hủy
                </button>
                <button
                  onClick={confirmModal.onConfirm}
                  className={`px-4 py-2 rounded-xl text-white font-semibold ${
                    confirmModal.danger ? 'bg-rose-600' : 'bg-teal-700'
                  }`}
                >
                  {confirmModal.confirmText}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 5. MÀN HÌNH ĐĂNG NHẬP
// ============================================================================

// 6. TRANG CHỦ (DASHBOARD)
// ============================================================================

function DashboardView({
  stats,
  groups,
  currentUser,
  cardBg,
  mutedText,
  onCreateGroup,
  onJoinGroup,
  onOpenGuide,
  onSelectGroup,
}) {
  return (
    <div className="dashboard p-4 space-y-5">
      {/* Thẻ tổng quan */}
      <div className="rounded-2xl p-5 bg-gradient-to-br from-teal-800 via-teal-700 to-emerald-700 text-white shadow-lg">
        <div className="flex justify-between items-start mb-4">
          <div>
            <p className="text-xs text-teal-100">Xin chào,</p>
            <h2 className="text-lg font-bold">{currentUser.name}</h2>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-white/15 text-xs font-semibold">
            {stats.activeGroupsCount} dây đang chạy
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="bg-black/15 rounded-xl p-3">
            <div className="flex items-center gap-1 text-[11px] text-teal-100 mb-1">
              <ArrowUpRight size={14} className="text-amber-300" />
              Phải đóng sắp tới
            </div>
            <div className="font-bold text-base">{formatVND(stats.upcomingToPay)}</div>
          </div>
          <div className="bg-black/15 rounded-xl p-3">
            <div className="flex items-center gap-1 text-[11px] text-teal-100 mb-1">
              <ArrowDownLeft size={14} className="text-emerald-300" />
              Dự kiến nhận
            </div>
            <div className="font-bold text-base">{formatVND(stats.upcomingToReceive)}</div>
          </div>
        </div>
      </div>

      {/* Nút thao tác nhanh */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          onClick={onCreateGroup}
          className="p-3 rounded-2xl bg-teal-700 text-white font-semibold text-xs flex flex-col items-center gap-1.5 shadow-sm hover:bg-teal-800 transition"
        >
          <Plus size={20} />
          Tạo dây họ
        </button>
        <button
          onClick={onJoinGroup}
          className={`p-3 rounded-2xl border font-semibold text-xs flex flex-col items-center gap-1.5 shadow-sm transition ${cardBg}`}
        >
          <QrCode size={20} className="text-amber-600" />
          Nhập mã mời
        </button>
        <button
          onClick={onOpenGuide}
          className={`p-3 rounded-2xl border font-semibold text-xs flex flex-col items-center gap-1.5 shadow-sm transition ${cardBg}`}
        >
          <BookOpen size={20} className="text-teal-700" />
          Cách chơi họ
        </button>
      </div>

      {/* Danh sách dây họ đang tham gia */}
      <div>
        <div className="flex justify-between items-center mb-3">
          <h3 className="font-bold text-base">Dây họ của bạn</h3>
          <span className={`text-xs ${mutedText}`}>{groups.length} dây họ</span>
        </div>

        {groups.length === 0 ? (
          <div className={`rounded-2xl p-6 border text-center space-y-2 ${cardBg}`}>
            <Users size={32} className="mx-auto text-teal-600 opacity-70" />
            <p className="font-semibold">Bạn chưa tham gia dây họ nào</p>
            <p className={`text-xs ${mutedText}`}>
              Bấm "Tạo dây họ" để mở dây mới hoặc "Nhập mã mời" để tham gia cùng người thân.
            </p>
          </div>
        ) : (
          <div className="group-grid space-y-3">
            {groups.map((g) => {
              const completedRounds = g.rounds.filter((r) => r.status === 'completed').length;
              const totalRounds = g.rounds.length || g.targetMembers;
              const progressPct = Math.round((completedRounds / totalRounds) * 100);
              const currentRound = g.rounds.find((r) => r.status === 'open' || r.status === 'bidding');

              return (
                <div
                  key={g.id}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelectGroup(g);
                    }
                  }}
                  onClick={() => onSelectGroup(g)}
                  className={`rounded-2xl p-4 border shadow-sm cursor-pointer hover:border-teal-500 transition ${cardBg}`}
                >
                  <div className="flex justify-between items-start gap-2 mb-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            g.mode === 'A'
                              ? 'bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                          }`}
                        >
                          {g.mode === 'A' ? 'Họ đều (0% lãi)' : `Họ có lãi (≤${g.maxAnnualRatePct}%/năm)`}
                        </span>
                        <span className={`text-[10px] font-medium ${mutedText}`}>
                          Mã: {g.inviteCode}
                        </span>
                      </div>
                      <h4 className="font-bold text-base mt-1">{g.name}</h4>
                    </div>
                    <ChevronRight size={18} className={mutedText} />
                  </div>

                  <div className="flex items-center justify-between text-xs mb-2.5">
                    <span className={mutedText}>
                      {g.members.length}/{g.targetMembers} người • {formatVND(g.denomination)}/kỳ
                    </span>
                    <span className="font-semibold text-teal-700 dark:text-teal-400">
                      {currentRound
                        ? currentRound.status === 'bidding'
                          ? `Kỳ ${currentRound.roundNumber}: Đang bỏ lãi`
                          : `Kỳ ${currentRound.roundNumber}/${totalRounds} đang mở`
                        : g.status === 'completed'
                        ? 'Đã kết thúc'
                        : 'Chờ khóa sổ'}
                    </span>
                  </div>

                  {/* Thanh tiến độ */}
                  <div className="w-full h-2 rounded-full bg-stone-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full bg-teal-600 rounded-full transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <div className={`flex justify-between text-[11px] mt-1 ${mutedText}`}>
                    <span>Hoàn tất {completedRounds}/{totalRounds} kỳ</span>
                    <span>{progressPct}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 7. DANH SÁCH DÂY HỌ
// ============================================================================

function GroupsListView({ groups, cardBg, mutedText, onCreateGroup, onJoinGroup, onSelectGroup }) {
  return (
    <div className="p-4 space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-bold">Danh sách dây họ</h2>
        <div className="flex gap-2">
          <button
            onClick={onJoinGroup}
            className="px-3 py-1.5 rounded-xl border border-teal-700 text-teal-700 dark:text-teal-400 text-xs font-semibold"
          >
            Nhập mã
          </button>
          <button
            onClick={onCreateGroup}
            className="px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-semibold flex items-center gap-1"
          >
            <Plus size={15} /> Tạo mới
          </button>
        </div>
      </div>

      <div className="group-grid space-y-3">
        {groups.map((g) => (
          <div
            key={g.id}
            role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelectGroup(g);
                    }
                  }}
                  onClick={() => onSelectGroup(g)}
            className={`rounded-2xl p-4 border shadow-sm cursor-pointer hover:border-teal-500 transition ${cardBg}`}
          >
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-bold">{g.name}</h3>
                <p className={`text-xs mt-0.5 ${mutedText}`}>{g.description}</p>
              </div>
              <span
                className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
                  g.status === 'completed'
                    ? 'bg-emerald-100 text-emerald-800'
                    : g.locked
                    ? 'bg-teal-100 text-teal-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {g.status === 'completed' ? 'Hoàn tất' : g.locked ? 'Đang chạy' : 'Đang tuyển'}
              </span>
            </div>
            <div className={`mt-3 pt-3 border-t border-stone-100 dark:border-slate-700 flex justify-between text-xs ${mutedText}`}>
              <span>Phần họ: <strong className="text-slate-800 dark:text-slate-100">{formatVND(g.denomination)}</strong></span>
              <span>{getCycleLabel(g.cycle)} • {g.members.length}/{g.targetMembers} TV</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 8. WIZARD TẠO DÂY HỌ (4 BƯỚC)
// ============================================================================

function CreateGroupWizard({ currentUser, cardBg, mutedText, onClose, onCreated }) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [targetMembers, setTargetMembers] = useState(5);
  const [denomination, setDenomination] = useState(1000000);
  const [cycle, setCycle] = useState('monthly');
  
  const [startDate, setStartDate] = useState(() => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()));
  const [mode, setMode] = useState('A');
  const [orderMethod, setOrderMethod] = useState('random');
  const [interestRule, setInterestRule] = useState('direct_deduct');
  const [maxAnnualRatePct, setMaxAnnualRatePct] = useState(18);
  const [error, setError] = useState('');

  const handleNext = () => {
    setError('');
    if (step === 1 && !name.trim()) {
      setError('Vui lòng nhập tên dây họ.');
      return;
    }
    if (step === 2) {
      const v = validateMemberCount(targetMembers);
      if (!v.valid) {
        setError(v.error);
        return;
      }
      if (!startDate) {
        setError('Vui lòng chọn ngày bắt đầu.');
        return;
      }
      if (!Number.isSafeInteger(denomination) || denomination < 50000 || !Number.isSafeInteger(denomination * targetMembers * 10000)) {
        setError('Nhập số tiền nguyên từ 50.000 ₫, trong phạm vi tính toán của dây họ.');
        return;
      }
    }
    if (step === 3 && mode === 'B') {
      if (parseAnnualRate(maxAnnualRatePct) === null) {
        setError('Nhập mức lãi từ 0 đến 20%/năm cho bản mô phỏng.');
        return;
      }
    }
    setStep((s) => s + 1);
  };

  const handleCreate = () => {
    const inviteCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    const newGroup = {
      id: `grp_${Date.now()}`,
      name: name.trim(),
      description: description.trim() || 'Dây họ minh bạch tạo trên Họ Online.',
      inviteCode,
      mode,
      orderMethod: mode === 'A' ? orderMethod : 'bidding',
      interestRule: mode === 'B' ? interestRule : 'none',
      maxAnnualRatePct: mode === 'B' ? Math.min(20, Number(maxAnnualRatePct)) : 0,
      denomination: Math.trunc(Number(denomination)),
      targetMembers: Math.trunc(Number(targetMembers)),
      cycle,
      openDay: Number(startDate.slice(-2)),
      startDate,
      status: 'recruiting',
      locked: false,
      drawSeed: null,
      payoutOrder: [],
      members: [{ ...currentUser, role: 'host', status: 'active' }],
      pendingMembers: [],
      rounds: [],
      auditLogs: [
        {
          id: `log_${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: currentUser.name,
          action: `Tạo dây họ "${name.trim()}" (${targetMembers} người × ${formatVND(denomination)}).`,
        },
      ],
      messages: [],
    };
    onCreated(newGroup);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center">
      <div className={`w-full max-w-[480px] max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 ${cardBg}`}>
        <div className="flex justify-between items-center mb-3">
          <div>
            <h2 className="font-bold text-base">Tạo dây họ mới</h2>
            <p className={`text-xs ${mutedText}`}>Bước {step} / 4</p>
          </div>
          <button onClick={onClose} aria-label="Đóng" className="p-1.5 rounded-xl hover:bg-stone-200/40">
            <X size={20} />
          </button>
        </div>

        {/* Thanh tiến trình 4 bước */}
        <div className="grid grid-cols-4 gap-1.5 mb-5">
          {[1, 2, 3, 4].map((s) => (
            <div
              key={s}
              className={`h-1.5 rounded-full ${s <= step ? 'bg-teal-600' : 'bg-stone-200 dark:bg-slate-700'}`}
            />
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Tên dây họ *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Họ Chị Em Khu Phố"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-slate-600 bg-transparent"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Mô tả / Quy ước chung</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="VD: Đóng họ vào mùng 1 hàng tháng, chuyển khoản qua STK Chủ họ..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-slate-600 bg-transparent"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Số thành viên (Bắt buộc từ 2 đến 10 người)
              </label>
              <input
                type="number"
                min={2}
                max={10}
                value={targetMembers}
                onChange={(e) => setTargetMembers(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-slate-600 bg-transparent font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Mệnh giá phần họ (VND)</label>
              <input
                type="number"
                step={100000}
                value={denomination}
                onChange={(e) => setDenomination(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-slate-600 bg-transparent font-bold"
              />
              <div className="flex gap-1.5 flex-wrap mt-2">
                {[500000, 1000000, 2000000, 5000000].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setDenomination(v)}
                    className={`px-2.5 py-1 rounded-lg text-xs border ${
                      denomination === v
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'border-stone-300 dark:border-slate-600'
                    }`}
                  >
                    {formatVND(v)}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Chu kỳ mở họ</label>
                <select
                  value={cycle}
                  onChange={(e) => setCycle(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-stone-300 dark:border-slate-600 bg-transparent"
                >
                  <option value="weekly">Hàng tuần</option>
                  <option value="biweekly">2 tuần / lần</option>
                  <option value="monthly">Hàng tháng</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Ngày bắt đầu</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-stone-300 dark:border-slate-600 bg-transparent"
                />
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setMode('A')}
                className={`p-3 rounded-2xl border text-left transition ${
                  mode === 'A'
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-900/30'
                    : 'border-stone-200 dark:border-slate-700'
                }`}
              >
                <div className="font-bold text-sm">Chế độ A</div>
                <div className={`text-xs mt-0.5 ${mutedText}`}>Họ đều (Không lãi)</div>
              </button>
              <button
                type="button"
                onClick={() => setMode('B')}
                className={`p-3 rounded-2xl border text-left transition ${
                  mode === 'B'
                    ? 'border-amber-600 bg-amber-50 dark:bg-amber-900/30'
                    : 'border-stone-200 dark:border-slate-700'
                }`}
              >
                <div className="font-bold text-sm">Chế độ B</div>
                <div className={`text-xs mt-0.5 ${mutedText}`}>Họ có lãi (bỏ lãi kín)</div>
              </button>
            </div>

            {mode === 'A' ? (
              <div className="space-y-2">
                <label className="block text-xs font-semibold">Cách xác định thứ tự lĩnh họ</label>
                <label className="flex items-center gap-2 p-3 rounded-xl border border-stone-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="radio"
                    checked={orderMethod === 'random'}
                    onChange={() => setOrderMethod('random')}
                  />
                  <span className="text-xs font-medium">Bốc thăm ngẫu nhiên công khai (lưu seed bất biến)</span>
                </label>
                <label className="flex items-center gap-2 p-3 rounded-xl border border-stone-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="radio"
                    checked={orderMethod === 'manual'}
                    onChange={() => setOrderMethod('manual')}
                  />
                  <span className="text-xs font-medium">Chủ họ sắp xếp theo thỏa thuận</span>
                </label>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Trần lãi suất tối đa (%/năm, tối đa 20%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={maxAnnualRatePct}
                    step="0.01"
                    onChange={(e) => setMaxAnnualRatePct(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-stone-300 dark:border-slate-600 bg-transparent font-bold"
                  />
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">
                    Mô hình tính của ứng dụng giới hạn mức nhập ở 20%/năm.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Quy tắc tính lãi</label>
                  <select
                    value={interestRule}
                    onChange={(e) => setInterestRule(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-600 bg-transparent text-xs"
                  >
                    <option value="direct_deduct">Khấu trừ trực tiếp (Chưa lĩnh đóng P - lãi, Đã lĩnh đóng P)</option>
                    <option value="deferred_interest">Cộng lãi trả sau (Đã lĩnh đóng P + lãi cũ, Chưa lĩnh đóng P - lãi)</option>
                  </select>
                </div>

                {/* Bảng trần pháp lý từng kỳ */}
                <div className="p-3 rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200 dark:border-slate-700">
                  <div className="text-xs font-bold mb-2">Trần bỏ lãi của dây họ dự kiến từng kỳ:</div>
                  <div className="grid grid-cols-2 gap-1.5 text-xs">
                    {Array.from({ length: Math.min(10, Math.max(2, targetMembers)) }, (_, i) => {
                      const k = i + 1;
                      const cap = calculateLegalBidCap({
                        denomination,
                        totalMembers: targetMembers,
                        roundNumber: k,
                        cycle,
                        groupMaxRatePct: maxAnnualRatePct,
                      });
                      return (
                        <div key={k} className="flex justify-between px-2 py-1 rounded bg-white dark:bg-slate-800">
                          <span>Kỳ {k}:</span>
                          <strong className="text-teal-700 dark:text-teal-400">
                            {formatVND(cap.maxBidPerShare)}
                          </strong>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200 dark:border-slate-700 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className={mutedText}>Tên dây họ:</span>
                <strong>{name}</strong>
              </div>
              <div className="flex justify-between">
                <span className={mutedText}>Quy mô:</span>
                <strong>{targetMembers} người × {formatVND(denomination)}</strong>
              </div>
              <div className="flex justify-between">
                <span className={mutedText}>Chu kỳ:</span>
                <strong>{getCycleLabel(cycle)} (từ {formatDateVN(startDate)})</strong>
              </div>
              <div className="flex justify-between">
                <span className={mutedText}>Chế độ:</span>
                <strong>
                  {mode === 'A'
                    ? `Họ đều (${orderMethod === 'random' ? 'Bốc thăm' : 'Sắp xếp'})`
                    : `Họ có lãi (Trần ${maxAnnualRatePct}%/năm)`}
                </strong>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex gap-2 text-xs text-amber-900 dark:text-amber-200">
              <ShieldAlert size={16} className="shrink-0 mt-0.5" />
              <span>{LEGAL_DISCLAIMER}</span>
            </div>
          </div>
        )}

        {error && <p className="text-xs text-rose-600 font-semibold mt-3">{error}</p>}

        <div className="flex gap-2 mt-5">
          {step > 1 && (
            <button
              onClick={() => setStep((s) => s - 1)}
              className="px-4 py-2.5 rounded-xl border border-stone-300 dark:border-slate-600 font-semibold"
            >
              Quay lại
            </button>
          )}
          {step < 4 ? (
            <button
              onClick={handleNext}
              className="flex-1 py-2.5 rounded-xl bg-teal-700 text-white font-semibold"
            >
              Tiếp tục
            </button>
          ) : (
            <button
              onClick={handleCreate}
              className="flex-1 py-2.5 rounded-xl bg-amber-600 text-white font-semibold"
            >
              Tạo dây họ & Sinh mã mời
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 9. MODAL MÃ MỜI + QR SVG
// ============================================================================

function InviteModal({ group, cardBg, mutedText, showToast, onClose, onOpenGroup }) {
  const inviteUrl = new URL(location.href);
  inviteUrl.searchParams.set('moi', group.inviteCode);
  const online = ['http:', 'https:'].includes(inviteUrl.protocol);
  const inviteLink = inviteUrl.href;
  const copyText = async (txt, label) => {
    try {
      await navigator.clipboard.writeText(txt);
      showToast(`Đã sao chép ${label}!`);
    } catch {
      showToast('Trình duyệt chặn sao chép. Bạn có thể chọn mã mời rồi sao chép thủ công.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className={`w-full max-w-[400px] rounded-3xl p-5 text-center space-y-4 ${cardBg}`}>
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-base">Mời thành viên tham gia</h3>
          <button onClick={onClose} aria-label="Đóng" className="p-1 rounded-lg hover:bg-stone-200/40">
            <X size={20} />
          </button>
        </div>

        <p className={`text-xs ${mutedText}`}>
          Mã mời của <strong>{group.name}</strong>. Dây họ mới chỉ được lưu trong trình duyệt đã tạo dây.
        </p>

        <QRCodeSVG className="mx-auto rounded-lg bg-white" value={online ? inviteLink : group.inviteCode} size={170} marginSize={4} title={`Mã mời ${group.inviteCode}`} />

        <div className="p-3 rounded-2xl bg-teal-50 dark:bg-teal-900/30 border border-teal-200 dark:border-teal-800">
          <div className="text-[11px] text-teal-700 dark:text-teal-300 font-medium">MÃ MỜI 6 KÝ TỰ</div>
          <div className="text-2xl font-extrabold tracking-[0.25em] text-teal-900 dark:text-teal-200 my-1">
            {group.inviteCode}
          </div>
          <div className="flex gap-2 justify-center mt-2">
            <button
              onClick={() => copyText(group.inviteCode, 'mã mời')}
              className="px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-semibold flex items-center gap-1"
            >
              <Copy size={13} /> Sao chép mã
            </button>
            {online && <button
              onClick={() => copyText(inviteLink, 'đường dẫn mời')}
              className="px-3 py-1.5 rounded-xl border border-teal-700 text-teal-700 dark:text-teal-300 text-xs font-semibold"
            >
              Sao chép link
            </button>}
          </div>
          {online && <a className="inline-block mt-3 underline text-sm" href={inviteLink}>Mở đường mời</a>}
        </div>

        <button
          onClick={onOpenGroup}
          className="w-full py-2.5 rounded-xl bg-amber-600 text-white font-semibold"
        >
          Vào quản lý dây họ
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// 10. MODAL THAM GIA BẰNG MÃ MỜI
// ============================================================================

function JoinGroupModal({ initialCode, groups, currentUser, cardBg, mutedText, onClose, onJoinRequest }) {
  const [code, setCode] = useState(initialCode.toUpperCase());
  const foundGroup = groups.find(
    (g) => g.inviteCode.toUpperCase() === code.trim().toUpperCase()
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className={`w-full max-w-[420px] rounded-3xl p-5 space-y-4 ${cardBg}`}>
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-base">Tham gia dây họ</h3>
          <button onClick={onClose} aria-label="Đóng" className="p-1 rounded-lg">
            <X size={20} />
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Nhập mã mời 6 ký tự</label>
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="VD: GD2026"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-slate-600 bg-transparent font-bold tracking-widest uppercase"
            />
            <button
              onClick={() => setCode(groups[0]?.inviteCode || 'GD2026')}
              className="px-3 rounded-xl border border-amber-600 text-amber-700 dark:text-amber-400 text-xs font-semibold flex items-center gap-1"
            >
              <QrCode size={15} /> Quét demo
            </button>
          </div>
        </div>

        {foundGroup ? (
          <div className="p-3.5 rounded-2xl border border-teal-200 dark:border-teal-800 bg-teal-50/60 dark:bg-teal-900/20 space-y-2 text-xs">
            <div className="font-bold text-sm text-teal-900 dark:text-teal-200">{foundGroup.name}</div>
            <p className={mutedText}>{foundGroup.description}</p>
            <div>Mệnh giá: <strong>{formatVND(foundGroup.denomination)}</strong> • {getCycleLabel(foundGroup.cycle)}</div>
            <div>Thành viên: <strong>{foundGroup.members.length}/{foundGroup.targetMembers}</strong></div>
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-[11px]">
              {LEGAL_DISCLAIMER}
            </div>
            {foundGroup.locked ? (
              <p className="text-rose-600 font-semibold">Dây họ này đã khóa danh sách và bắt đầu.</p>
            ) : foundGroup.members.some((m) => m.id === currentUser.id) ? (
              <p className="text-teal-700 font-semibold">Bạn đã là thành viên của dây họ này.</p>
            ) : foundGroup.pendingMembers?.some((m) => m.id === currentUser.id) ? (
              <p>Yêu cầu của bạn đang chờ chủ họ duyệt.</p>
            ) : (
              <button
                onClick={() => onJoinRequest(foundGroup.id)}
                className="w-full py-2.5 rounded-xl bg-teal-700 text-white font-semibold mt-2"
              >
                Gửi yêu cầu tham gia
              </button>
            )}
          </div>
        ) : (
          code.length >= 4 && (
            <p className="text-xs text-rose-600">Trình duyệt này chưa có dây họ mang mã “{code}”.</p>
          )
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 11. CHI TIẾT DÂY HỌ (4 TAB: TỔNG QUAN | KỲ HỌ | NHẬT KÝ | TRAO ĐỔI)
// ============================================================================

function GroupDetailView({
  group,
  currentUser,
  isHostRole,
  isDark,
  cardBg,
  mutedText,
  activeTab,
  setActiveTab,
  selectedRoundNum,
  setSelectedRoundNum,
  onBack,
  updateGroup,
  addNotification,
  showToast,
  onPreviewReceipt,
  onShowInvite,
}) {
  const [drawAnimOrder, setDrawAnimOrder] = useState(null);
  const [isDrawing, setIsDrawing] = useState(false);

  // Xuất CSV toàn bộ giao dịch
  const handleExportCSV = () => {
    const rows = [
      ['Ky', 'Han dong', 'Nguoi linh', 'Thanh vien', 'So tien (VND)', 'Trang thai', 'Ngay dong'],
    ];
    group.rounds.forEach((r) => {
      const winner = group.members.find((m) => m.id === r.winnerId)?.name || 'Chưa xác định';
      r.contributions.forEach((c) => {
        rows.push([
          `Kỳ ${r.roundNumber}`,
          formatDateVN(r.dueDate),
          winner,
          c.memberName,
          c.amountDue,
          c.status,
          c.paidAt ? formatDateTimeVN(c.paidAt) : '',
        ]);
      });
    });
    const csvContent =
      '\uFEFF' + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bao-cao-${group.inviteCode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã tải xuống báo cáo CSV!');
  };

  // Thêm nhanh thành viên demo khi dây họ đang tuyển
  const handleAddDemoMember = () => {
    if (group.members.length >= group.targetMembers) return;
    const idx = group.members.length + 1;
    const demoNames = ['Đỗ Văn Minh', 'Vũ Thị Hạnh', 'Bùi Quang Huy', 'Ngô Thị Thảo', 'Đặng Tuấn Anh', 'Lý Thu Hà', 'Phan Đức Anh', 'Tạ Kim Chi'];
    const name = demoNames[(idx - 2) % demoNames.length];
    updateGroup(
      group.id,
      (g) => ({
        ...g,
        members: [
          ...g.members,
          {
            id: `u_demo_${Date.now()}_${idx}`,
            name,
            phone: '0000000000',
            bankName: 'VietinBank',
            bankAccount: '',
            avatarInitials: name.split(' ').slice(-2).map((w) => w[0]).join(''),
            role: 'member',
            status: 'active',
          },
        ],
      }),
      `Chủ họ thêm thành viên ${name} vào danh sách.`
    );
    showToast(`Đã thêm ${name}`);
  };

  // Khóa danh sách & bắt đầu dây họ (kèm bốc thăm nếu Chế độ A random)
  const handleLockAndStart = () => {
    const v = validateMemberCount(group.members.length);
    if (!v.valid) {
      showToast(v.error, 'error');
      return;
    }

    const finalizeStart = (orderIds, seedStr) => {
      const rounds = Array.from({ length: group.members.length }, (_, idx) => {
        const roundNumber = idx + 1;
        const dueDate = getRoundDueDate(group.startDate, group.cycle, idx);

        if (group.mode === 'A') {
          const wId = orderIds[idx];
          const calc = calculateModeARound({
            denomination: group.denomination,
            members: group.members,
            winnerId: wId,
          });
          return {
            roundNumber,
            dueDate,
            winnerId: wId,
            status: roundNumber === 1 ? 'open' : 'upcoming',
            totalIn: calc.totalIn,
            totalOut: calc.totalOut,
            winningBid: 0,
            formulaSummary: calc.formulaSummary,
            winnerConfirmedAt: null,
            contributions: calc.contributions.map((c) => ({
              ...c,
              status: 'unpaid',
              paidAt: null,
              confirmedAt: null,
              receiptUrl: null,
              daysLate: 0,
              penaltyNote: '',
            })),
          };
        }

        return {
          roundNumber,
          dueDate,
          winnerId: null,
          status: roundNumber === 1 ? 'bidding' : 'upcoming',
          biddingEndsAt:
            roundNumber === 1 ? new Date(Date.now() + 3600 * 1000 * 6).toISOString() : null,
          totalIn: 0,
          totalOut: 0,
          winningBid: 0,
          formulaSummary: roundNumber === 1 ? 'Đang mở bỏ lãi kín Kỳ 1.' : 'Chưa mở kỳ',
          winnerConfirmedAt: null,
          bids: [],
          tieBreakSeed: null,
          contributions: [],
        };
      });

      updateGroup(
        group.id,
        (g) => ({
          ...g,
          locked: true,
          status: 'active',
          drawSeed: seedStr,
          payoutOrder: group.mode === 'A' ? orderIds : Array(group.members.length).fill(null),
          rounds,
        }),
        seedStr
          ? `Khóa danh sách & bốc thăm công khai (Seed bất biến: ${seedStr}).`
          : 'Khóa danh sách thành viên và bắt đầu dây họ.'
      );
      setSelectedRoundNum(1);
      setActiveTab('round');
      showToast('Đã khóa danh sách & bắt đầu dây họ!');
    };

    if (group.mode === 'A' && group.orderMethod === 'random') {
      setIsDrawing(true);
      const seed = `SEED-${group.inviteCode}-${Date.now().toString(36).toUpperCase()}`;
      const finalOrder = seededShuffle(
        group.members.map((m) => m.id),
        seed
      );
      let ticks = 0;
      const timer = setInterval(() => {
        ticks += 1;
        setDrawAnimOrder(
          seededShuffle(
            group.members.map((m) => m.id),
            `${seed}-${ticks}`
          )
        );
        if (ticks >= 10) {
          clearInterval(timer);
          setDrawAnimOrder(finalOrder);
          setTimeout(() => {
            setIsDrawing(false);
            setDrawAnimOrder(null);
            finalizeStart(finalOrder, seed);
          }, 900);
        }
      }, 120);
    } else {
      finalizeStart(
        group.members.map((m) => m.id),
        null
      );
    }
  };

  return (
    <div className="pb-6">
      {/* Header dây họ */}
      <div className={`p-4 border-b ${isDark ? 'border-slate-800' : 'border-stone-200'}`}>
        <div className="flex items-center justify-between gap-2 mb-2 print:hidden">
          <button
            onClick={onBack}
            className="flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400"
          >
            <ChevronLeft size={18} /> Quay lại
          </button>
          <div className="flex gap-1.5">
            <button
              onClick={onShowInvite}
              className="px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 text-xs font-semibold flex items-center gap-1"
            >
              <QrCode size={14} /> Mã mời
            </button>
            <button
              onClick={handleExportCSV}
              className="px-2.5 py-1 rounded-lg border border-stone-300 dark:border-slate-600 text-xs font-semibold flex items-center gap-1"
              title="Xuất CSV"
            >
              <Download size={14} /> CSV
            </button>
            <button
              onClick={() => window.print()}
              className="px-2.5 py-1 rounded-lg border border-stone-300 dark:border-slate-600 text-xs font-semibold flex items-center gap-1"
              title="In / Xuất PDF"
            >
              <Printer size={14} /> PDF
            </button>
          </div>
        </div>

        <h2 className="text-lg font-extrabold">{group.name}</h2>
        <p className={`text-xs mt-0.5 ${mutedText}`}>
          {formatVND(group.denomination)}/kỳ • {getCycleLabel(group.cycle)} •{' '}
          {group.mode === 'A' ? 'Họ đều (0% lãi)' : `Họ có lãi (Trần ${group.maxAnnualRatePct}%/năm)`}
        </p>

        {/* Tabs */}
        <div className="grid grid-cols-4 gap-1 mt-4 p-1 rounded-2xl bg-stone-100 dark:bg-slate-800 print:hidden">
          {[
            { id: 'overview', label: 'Tổng quan' },
            { id: 'round', label: 'Kỳ họ' },
            { id: 'log', label: 'Nhật ký' },
            { id: 'chat', label: 'Trao đổi' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`py-2 rounded-xl text-xs font-semibold transition ${
                activeTab === t.id
                  ? 'bg-white dark:bg-slate-700 text-teal-800 dark:text-teal-300 shadow-sm'
                  : mutedText
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Animation bốc thăm công khai */}
      {isDrawing && drawAnimOrder && (
        <div className="m-4 p-4 rounded-2xl bg-gradient-to-br from-teal-700 to-emerald-700 text-white text-center space-y-2">
          <Sparkles size={24} className="mx-auto animate-spin" />
          <div className="font-bold">Đang bốc thăm thứ tự lĩnh họ công khai...</div>
          <div className="flex flex-wrap gap-1.5 justify-center">
            {drawAnimOrder.map((id, i) => {
              const m = group.members.find((x) => x.id === id);
              return (
                <span key={id} className="px-2.5 py-1 rounded-lg bg-white/20 text-xs font-semibold">
                  #{i + 1} {m?.name}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Khu vực duyệt thành viên & Khóa danh sách khi chưa khóa */}
      {!group.locked && (
        <div className={`m-4 p-4 rounded-2xl border space-y-3 ${cardBg}`}>
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm flex items-center gap-1.5">
              <Unlock size={16} className="text-amber-600" />
              Đang tuyển thành viên ({group.members.length}/{group.targetMembers})
            </h3>
            {isHostRole && group.members.length < group.targetMembers && (
              <button
                onClick={handleAddDemoMember}
                className="text-xs font-semibold text-teal-700 dark:text-teal-400 underline"
              >
                + Thêm TV demo
              </button>
            )}
          </div>

          {(group.pendingMembers || []).length > 0 && isHostRole && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-amber-700">Chờ Chủ họ duyệt:</div>
              {group.pendingMembers.map((pm) => (
                <div key={pm.id} className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50 dark:bg-amber-900/20">
                  <span className="text-xs font-semibold">{pm.name}</span>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() =>
                        updateGroup(
                          group.id,
                          (g) => ({
                            ...g,
                            members: [...g.members, { ...pm, status: 'active' }],
                            pendingMembers: g.pendingMembers.filter((x) => x.id !== pm.id),
                          }),
                          `Chủ họ duyệt ${pm.name} vào dây họ.`
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-teal-700 text-white text-xs font-semibold"
                    >
                      Duyệt
                    </button>
                    <button
                      onClick={() =>
                        updateGroup(
                          group.id,
                          (g) => ({
                            ...g,
                            pendingMembers: g.pendingMembers.filter((x) => x.id !== pm.id),
                          }),
                          `Chủ họ từ chối yêu cầu của ${pm.name}.`
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                    >
                      Từ chối
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {isHostRole && (
            <button
              onClick={handleLockAndStart}
              disabled={isDrawing || group.members.length < MIN_MEMBERS}
              className="w-full py-2.5 rounded-xl bg-teal-700 disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-2"
            >
              <Lock size={16} />
              Khóa danh sách & Bắt đầu dây họ
            </button>
          )}
        </div>
      )}

      {/* NỘI DUNG TỪNG TAB */}
      <div className="p-4">
        {activeTab === 'overview' && (
          <OverviewTab
            group={group}
            isHostRole={isHostRole}
            cardBg={cardBg}
            mutedText={mutedText}
            onSelectRound={(num) => {
              setSelectedRoundNum(num);
              setActiveTab('round');
            }}
            updateGroup={updateGroup}
            showToast={showToast}
          />
        )}

        {activeTab === 'round' && (
          <RoundTab
            group={group}
            currentUser={currentUser}
            isHostRole={isHostRole}
            selectedRoundNum={selectedRoundNum}
            setSelectedRoundNum={setSelectedRoundNum}
            cardBg={cardBg}
            mutedText={mutedText}
            updateGroup={updateGroup}
            addNotification={addNotification}
            showToast={showToast}
            onPreviewReceipt={onPreviewReceipt}
          />
        )}

        {activeTab === 'log' && (
          <div className="space-y-2.5">
            <div className={`text-xs ${mutedText} mb-2`}>
              Nhật ký thao tác của dây họ trên trình duyệt này.
            </div>
            {(group.auditLogs || []).map((log) => (
              <div key={log.id} className={`p-3 rounded-2xl border ${cardBg}`}>
                <div className="flex justify-between items-center text-[11px] mb-1">
                  <span className="font-bold text-teal-700 dark:text-teal-400">{log.actor}</span>
                  <span className={mutedText}>{formatDateTimeVN(log.timestamp)}</span>
                </div>
                <p className="text-xs">{log.action}</p>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'chat' && (
          <ChatTab
            group={group}
            currentUser={currentUser}
            cardBg={cardBg}
            mutedText={mutedText}
            updateGroup={updateGroup}
          />
        )}
      </div>

      {/* Chân trang miễn trừ trách nhiệm bắt buộc */}
      <div className="px-4 mt-2">
        <div className="p-3 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex gap-2 items-start text-[11px] text-amber-900 dark:text-amber-200">
          <ShieldAlert size={15} className="shrink-0 mt-0.5" />
          <span>{LEGAL_DISCLAIMER}</span>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// TAB TỔNG QUAN DÂY HỌ (LỊCH KỲ, STK THÀNH VIÊN, ĐỐI SOÁT BỎ CUỘC)
// ============================================================================

function OverviewTab({ group, isHostRole, cardBg, mutedText, onSelectRound, updateGroup, showToast }) {
  const [selectedDropoutId, setSelectedDropoutId] = useState(null);

  const reconciliation = useMemo(() => {
    if (!selectedDropoutId) return null;
    return calculateDropoutReconciliation({ group, droppedMemberId: selectedDropoutId });
  }, [group, selectedDropoutId]);

  return (
    <div className="space-y-4">
      {isHostRole && group.mode === 'B' && group.status !== 'completed' &&
        (!group.locked || group.rounds.some(r => r.status === 'upcoming')) && <RateSettings
          key={group.id + ':' + group.maxAnnualRatePct} rate={group.maxAnnualRatePct}
          templateRate={group.id === 'grp_gd_01' ? GROUP_TYPES.family.rate : group.id === 'grp_vp_02' ? GROUP_TYPES.office.rate : undefined}
          nextRound={group.rounds.find(r => r.status === 'upcoming')?.roundNumber ?? 1}
          onSave={rate => {
            updateGroup(group.id, g => ({ ...g, maxAnnualRatePct: rate,
              rounds: g.rounds.map(r => r.status === 'upcoming' ? r : { ...r, maxAnnualRatePct: r.maxAnnualRatePct ?? g.maxAnnualRatePct }) }),
              `Đổi trần mặc định thành ${rate}%/năm cho các kỳ chưa mở.`);
            showToast('Đã lưu mức mặc định cho dây họ.');
          }} />}
      {/* Seed bất biến nếu có */}
      {group.drawSeed && (
        <div className="p-3 rounded-2xl bg-teal-50 dark:bg-teal-900/30 border border-teal-200 dark:border-teal-800 text-xs flex items-center justify-between">
          <div>
            <div className="font-bold text-teal-800 dark:text-teal-300">Seed bốc thăm công khai (Bất biến)</div>
            <div className="font-mono text-[11px] mt-0.5">{group.drawSeed}</div>
          </div>
          <Lock size={16} className="text-teal-700" />
        </div>
      )}

      {/* Lịch tất cả các kỳ */}
      <div className={`rounded-2xl p-4 border ${cardBg}`}>
        <h3 className="font-bold text-sm mb-3 flex items-center gap-1.5">
          <Calendar size={16} className="text-teal-700" />
          Lịch các kỳ & Thứ tự lĩnh họ
        </h3>
        {group.rounds.length === 0 ? (
          <p className={`text-xs ${mutedText}`}>Chưa có lịch kỳ. Chủ họ cần khóa danh sách để bắt đầu.</p>
        ) : (
          <div className="space-y-2">
            {group.rounds.map((r) => {
              const winner = group.members.find((m) => m.id === r.winnerId);
              return (
                <div
                  key={r.roundNumber}
                  onClick={() => onSelectRound(r.roundNumber)}
                  className="p-3 rounded-xl border border-stone-200 dark:border-slate-700 flex items-center justify-between cursor-pointer hover:border-teal-500 transition"
                >
                  <div>
                    <div className="font-bold text-xs">
                      Kỳ {r.roundNumber}/{group.rounds.length} • {formatDateVN(r.dueDate)}
                    </div>
                    <div className={`text-xs mt-0.5 ${mutedText}`}>
                      Lĩnh họ: <strong className="text-slate-800 dark:text-slate-100">{winner ? winner.name : 'Chờ bỏ lãi'}</strong>
                    </div>
                  </div>
                  <div className="text-right">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        r.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : r.status === 'open'
                          ? 'bg-teal-100 text-teal-800'
                          : r.status === 'bidding'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {r.status === 'completed'
                        ? 'Hoàn tất'
                        : r.status === 'open'
                        ? 'Đang đóng'
                        : r.status === 'bidding'
                        ? 'Đang bỏ lãi'
                        : 'Sắp tới'}
                    </span>
                    {r.totalOut > 0 && (
                      <div className="text-xs font-bold mt-1">{formatVND(r.totalOut)}</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Danh sách thành viên & STK ngân hàng (chỉ hiện đầy đủ trong cùng dây họ) */}
      <div className={`rounded-2xl p-4 border ${cardBg}`}>
        <h3 className="font-bold text-sm mb-1 flex items-center gap-1.5">
          <Users size={16} className="text-teal-700" />
          Thành viên & Số tài khoản ({group.members.length} người)
        </h3>
        <p className={`text-[11px] mb-3 ${mutedText}`}>
          Số tài khoản chỉ hiển thị đầy đủ cho thành viên trong cùng dây họ này.
        </p>

        <div className="space-y-2.5">
          {group.members.map((m) => (
            <div
              key={m.id}
              className="p-3 rounded-xl border border-stone-200 dark:border-slate-700 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-xs truncate">{m.name}</span>
                  {m.role === 'host' && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                      Chủ họ
                    </span>
                  )}
                  {m.status === 'dropped' && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold">
                      Đã bỏ cuộc
                    </span>
                  )}
                </div>
                <div className={`text-[11px] mt-0.5 ${mutedText}`}>
                  {m.bankName || 'Ngân hàng'}: <span className="font-mono font-semibold">{m.bankAccount || 'Chưa cập nhật'}</span>
                </div>
              </div>

              {isHostRole && m.role !== 'host' && group.locked && (
                <button
                  onClick={() => setSelectedDropoutId(m.id)}
                  className="px-2.5 py-1 rounded-lg border border-rose-300 text-rose-600 text-[11px] font-semibold shrink-0"
                >
                  {m.status === 'dropped' ? 'Xem đối soát' : 'Đánh dấu bỏ cuộc'}
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Bảng đối soát thành viên bỏ cuộc */}
        {reconciliation && (
          <div className="mt-4 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <strong className="text-rose-800 dark:text-rose-300">
                Bảng đối soát bỏ cuộc: {reconciliation.memberName}
              </strong>
              <button onClick={() => setSelectedDropoutId(null)} className="p-1">
                <X size={15} />
              </button>
            </div>
            <div className="flex justify-between">
              <span>Tổng đã đóng (đã xác nhận):</span>
              <strong>{formatVND(reconciliation.totalContributed)}</strong>
            </div>
            <div className="flex justify-between">
              <span>Tổng đã lĩnh họ:</span>
              <strong>{formatVND(reconciliation.totalReceived)}</strong>
            </div>
            <div className="p-2 rounded-xl bg-white/80 dark:bg-slate-900 font-semibold text-rose-700 dark:text-rose-300">
              {reconciliation.statusLabel}
            </div>
            <div className="text-[11px]">
              Phân bổ đối soát tham khảo cho {reconciliation.remainingCount} thành viên còn lại:{' '}
              <strong>{formatVND(reconciliation.perMemberAdjustment)}/người</strong>
            </div>
            {group.members.find((m) => m.id === reconciliation.memberId)?.status !== 'dropped' && (
              <button
                onClick={() => {
                  updateGroup(
                    group.id,
                    (g) => ({
                      ...g,
                      members: g.members.map((m) =>
                        m.id === reconciliation.memberId ? { ...m, status: 'dropped' } : m
                      ),
                    }),
                    `Chủ họ đánh dấu ${reconciliation.memberName} bỏ cuộc. Đối soát: ${reconciliation.statusLabel}.`
                  );
                  showToast(`Đã ghi nhận ${reconciliation.memberName} bỏ cuộc & lưu bảng đối soát.`);
                }}
                className="w-full py-2 rounded-xl bg-rose-600 text-white font-semibold"
              >
                Xác nhận đánh dấu bỏ cuộc
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// TAB KỲ HỌ ("KỲ N/TỔNG", BỎ LÃI KÍN CHẾ ĐỘ B, ĐÓNG TIỀN & XÁC NHẬN)
// ============================================================================

function RoundTab({
  group,
  currentUser,
  isHostRole,
  selectedRoundNum,
  setSelectedRoundNum,
  cardBg,
  mutedText,
  updateGroup,
  addNotification,
  showToast,
  onPreviewReceipt,
}) {
  const [bidInput, setBidInput] = useState('');
  const [bidError, setBidError] = useState('');
  const [penaltyDrafts, setPenaltyDrafts] = useState({});
  const [countdownText, setCountdownText] = useState('05:20:15');

  const round = group.rounds.find((r) => r.roundNumber === selectedRoundNum);

  useEffect(() => {
    if (!round || round.status !== 'bidding' || !round.biddingEndsAt) return;
    const tick = () => {
      const diff = Math.max(0, new Date(round.biddingEndsAt).getTime() - Date.now());
      const hrs = String(Math.floor(diff / 3600000)).padStart(2, '0');
      const mins = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
      const secs = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
      setCountdownText(`${hrs}:${mins}:${secs}`);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [round]);

  if (!group.locked || !round) {
    return (
      <div className={`p-6 rounded-2xl border text-center ${cardBg}`}>
        <Clock size={28} className="mx-auto text-amber-600 mb-2" />
        <p className="font-semibold">Dây họ chưa bắt đầu</p>
        <p className={`text-xs mt-1 ${mutedText}`}>
          Khi đủ thành viên, Chủ họ bấm "Khóa danh sách & Bắt đầu" để mở Kỳ 1.
        </p>
      </div>
    );
  }

  const winner = group.members.find((m) => m.id === round.winnerId);
  const previousWinnersMap = {};
  group.rounds.forEach((r) => {
    if (r.roundNumber < round.roundNumber && r.winnerId) {
      previousWinnersMap[r.winnerId] = r.winningBid || 0;
    }
  });

  const eligibleBidders = group.members.filter(
    (m) => m.status !== 'dropped' && !Object.prototype.hasOwnProperty.call(previousWinnersMap, m.id)
  );
  const canCurrentUserBid = eligibleBidders.some((m) => m.id === currentUser.id);

  const legalCap =
    group.mode === 'B'
      ? calculateLegalBidCap({
          denomination: group.denomination,
          totalMembers: group.members.length,
          roundNumber: round.roundNumber,
          cycle: group.cycle,
          groupMaxRatePct: round.maxAnnualRatePct ?? group.maxAnnualRatePct,
        })
      : null;

  const annualizedPreview =
    group.mode === 'B' && bidInput
      ? calculateAnnualizedRatePct({
          bidAmount: parseBidVND(bidInput) ?? 0,
          denomination: group.denomination,
          totalMembers: group.members.length,
          roundNumber: round.roundNumber,
          cycle: group.cycle,
        })
      : 0;

  // Nộp phiếu bỏ lãi kín
  const handleSubmitBid = (e) => {
    e.preventDefault();
    if (round.biddingEndsAt && Date.now() >= Date.parse(round.biddingEndsAt)) {
      setBidError('Phiên đã hết hạn, đang chờ chủ họ chốt kết quả.');
      return;
    }
    const check = validateBidAmount({
      bidAmount: bidInput,
      denomination: group.denomination,
      totalMembers: group.members.length,
      roundNumber: round.roundNumber,
      cycle: group.cycle,
      groupMaxRatePct: round.maxAnnualRatePct ?? group.maxAnnualRatePct,
    });
    if (!check.valid) {
      setBidError(check.error);
      return;
    }
    setBidError('');
    const amt = check.amount;
    updateGroup(
      group.id,
      (g) => ({
        ...g,
        rounds: g.rounds.map((r) => {
          if (r.roundNumber !== round.roundNumber) return r;
          const others = (r.bids || []).filter((b) => b.memberId !== currentUser.id);
          return {
            ...r,
            bids: [...others, { memberId: currentUser.id, amount: amt, submittedAt: new Date().toISOString() }],
          };
        }),
      }),
      `${currentUser.name} đã nộp phiếu bỏ lãi kín Kỳ ${round.roundNumber}.`
    );
    setBidInput('');
    showToast('Đã ghi nhận phiếu bỏ lãi kín của bạn!');
  };

  // Chốt phiên bỏ lãi kín (có tùy chọn mô phỏng hòa lãi)
  const handleFinalizeBidding = () => {
    const seed = `TIE-${group.inviteCode}-R${round.roundNumber}-${Date.now().toString(36).toUpperCase()}`;
    const resolved = resolveModeBBids({
      bids: round.bids || [],
      eligibleMemberIds: eligibleBidders.map((m) => m.id),
      tieBreakSeed: seed,
    });

    const calc = calculateModeBRound({
      denomination: group.denomination,
      members: group.members,
      winnerId: resolved.winnerId,
      winningBid: resolved.winningBid,
      previousWinnersMap,
      interestRule: group.interestRule,
    });

    const winMember = group.members.find((m) => m.id === resolved.winnerId);

    updateGroup(
      group.id,
      (g) => ({
        ...g,
        rounds: g.rounds.map((r) => {
          if (r.roundNumber !== round.roundNumber) return r;
          return {
            ...r,
            status: 'open',
            winnerId: resolved.winnerId,
            winningBid: resolved.winningBid,
            tieBreakSeed: resolved.wasTieBroken ? resolved.seedUsed : null,
            tiedMemberIds: resolved.tiedMemberIds,
            totalIn: calc.totalIn,
            totalOut: calc.totalOut,
            formulaSummary: calc.formulaSummary,
            contributions: calc.contributions.map((c) => ({
              ...c,
              status: 'unpaid',
              paidAt: null,
              confirmedAt: null,
              receiptUrl: null,
              daysLate: 0,
              penaltyNote: '',
            })),
          };
        }),
      }),
      resolved.wasTieBroken
        ? `Chốt bỏ lãi Kỳ ${round.roundNumber}: Hòa lãi ${formatVND(resolved.winningBid)}, bốc thăm (Seed: ${resolved.seedUsed}) -> ${winMember?.name} thắng!`
        : `Chốt bỏ lãi Kỳ ${round.roundNumber}: ${winMember?.name} thắng với mức lãi ${formatVND(resolved.winningBid)}.`
    );

    showToast(
      resolved.wasTieBroken
        ? `Hòa lãi ${formatVND(resolved.winningBid)}! Đã bốc thăm công khai: ${winMember?.name} thắng.`
        : `Chốt kỳ thành công! ${winMember?.name} lĩnh họ Kỳ ${round.roundNumber}.`
    );
  };

  // Nhà con báo đã đóng + đính kèm ảnh biên lai
  const handleMarkPaid = (memberId, file) => {
    const applyUpdate = (receiptDataUrl) => {
      updateGroup(
        group.id,
        (g) => ({
          ...g,
          rounds: g.rounds.map((r) => {
            if (r.roundNumber !== round.roundNumber) return r;
            return {
              ...r,
              contributions: r.contributions.map((c) =>
                c.memberId === memberId
                  ? {
                      ...c,
                      status: 'pending_confirm',
                      paidAt: new Date().toISOString(),
                      receiptUrl: receiptDataUrl || c.receiptUrl,
                    }
                  : c
              ),
            };
          }),
        }),
        `${currentUser.name} báo đã đóng Kỳ ${round.roundNumber}${receiptDataUrl ? ' (kèm ảnh biên lai)' : ''}.`
      );
      addNotification(
        `${currentUser.name} báo đã đóng Kỳ ${round.roundNumber}`,
        `Dây "${group.name}" – Chờ Chủ họ xác nhận.`,
        'confirm'
      );
      showToast('Đã ghi nhận báo đóng tiền. Chờ chủ họ duyệt.');
    };

    if (file) {
      const reader = new FileReader();
      reader.onerror = () => showToast('Không đọc được ảnh biên lai.', 'error');
      reader.onload = () => applyUpdate(reader.result);
      reader.readAsDataURL(file);
    } else {
      applyUpdate(null);
    }
  };

  // Chủ họ xác nhận đã nhận tiền
  const handleHostConfirm = (memberId, memberName) => {
    updateGroup(
      group.id,
      (g) => ({
        ...g,
        rounds: g.rounds.map((r) => {
          if (r.roundNumber !== round.roundNumber) return r;
          return {
            ...r,
            contributions: r.contributions.map((c) =>
              c.memberId === memberId
                ? { ...c, status: 'confirmed', confirmedAt: new Date().toISOString() }
                : c
            ),
          };
        }),
      }),
      `Chủ họ xác nhận đã nhận tiền Kỳ ${round.roundNumber} của ${memberName}.`
    );
    showToast(`Đã xác nhận tiền đóng của ${memberName}`);
  };

  // Người lĩnh xác nhận đã nhận đủ họ -> Hoàn tất kỳ & mở kỳ kế tiếp
  const allConfirmed =
    round.contributions.length > 0 && round.contributions.every((c) => c.status === 'confirmed');

  const handleWinnerConfirmPayout = () => {
    const isLastRound = round.roundNumber === group.rounds.length;
    updateGroup(
      group.id,
      (g) => ({
        ...g,
        status: isLastRound ? 'completed' : g.status,
        rounds: g.rounds.map((r) => {
          if (r.roundNumber === round.roundNumber) {
            return { ...r, status: 'completed', winnerConfirmedAt: new Date().toISOString() };
          }
          if (r.roundNumber === round.roundNumber + 1 && r.status === 'upcoming') {
            return {
              ...r,
              status: g.mode === 'B' ? 'bidding' : 'open',
              biddingEndsAt:
                g.mode === 'B' ? new Date(Date.now() + 3600 * 1000 * 6).toISOString() : null,
            };
          }
          return r;
        }),
      }),
      `${winner?.name} xác nhận đã nhận đủ ${formatVND(round.totalOut)} Kỳ ${round.roundNumber}. Kỳ hoàn tất!`
    );
    showToast(
      isLastRound
        ? 'Chúc mừng! Toàn bộ dây họ đã hoàn tất 100%!'
        : `Kỳ ${round.roundNumber} hoàn tất! Đã mở Kỳ ${round.roundNumber + 1}.`
    );
  };

  return (
    <div className="space-y-4">
      {/* Bộ chọn kỳ */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {group.rounds.map((r) => (
          <button
            key={r.roundNumber}
            onClick={() => setSelectedRoundNum(r.roundNumber)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 border transition ${
              r.roundNumber === selectedRoundNum
                ? 'bg-teal-700 text-white border-teal-700'
                : 'border-stone-300 dark:border-slate-700'
            }`}
          >
            Kỳ {r.roundNumber}/{group.rounds.length}
          </button>
        ))}
      </div>

      {/* Thẻ tóm tắt Kỳ N/Tổng */}
      <div className={`rounded-2xl p-4 border space-y-2.5 ${cardBg}`}>
        <div className="flex justify-between items-start">
          <div>
            <div className={`text-xs ${mutedText}`}>
              Kỳ {round.roundNumber}/{group.rounds.length} • Hạn: {formatDateVN(round.dueDate)}
            </div>
            <h3 className="font-extrabold text-base mt-0.5">
              Người lĩnh: {winner ? winner.name : 'Đang chờ bỏ lãi kín'}
            </h3>
          </div>
          {round.totalIn > 0 && round.totalIn === round.totalOut && (
            <span className="px-2 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold flex items-center gap-1 shrink-0">
              <CheckCircle2 size={12} /> Khớp sổ 100%: Thu = Chi
            </span>
          )}
        </div>

        {round.totalOut > 0 && (
          <div className="text-2xl font-extrabold text-teal-700 dark:text-teal-400">
            {formatVND(round.totalOut)}
          </div>
        )}

        <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-slate-900/60 text-xs">
          <span className="font-semibold">Công thức kỳ này: </span>
          <span className={mutedText}>{round.formulaSummary}</span>
        </div>

        {round.tieBreakSeed && (
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-xs text-amber-900 dark:text-amber-200">
            <strong>Bốc thăm hòa lãi:</strong> Seed bất biến <span className="font-mono">{round.tieBreakSeed}</span>
          </div>
        )}
      </div>

      {/* GIAI ĐOẠN BỎ LÃI KÍN (CHẾ ĐỘ B) */}
      {round.status === 'bidding' && group.mode === 'B' && legalCap && (
        <div className={`rounded-2xl p-4 border border-amber-300 dark:border-amber-700 space-y-3 ${cardBg}`}>
          <div className="flex justify-between items-center">
            <h4 className="font-bold text-sm text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <Scale size={16} /> Phiên bỏ lãi kín Kỳ {round.roundNumber}
            </h4>
            <span className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 font-mono text-xs font-bold">
              Còn {countdownText}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-xs space-y-1">
            <div>
              Trần bỏ lãi của dây họ kỳ này (≤ {legalCap.effectiveRatePct}%/năm):{' '}
              <strong className="text-rose-700 dark:text-rose-400">
                {formatVND(legalCap.maxBidPerShare)}
              </strong>
            </div>
            <div className={`text-[11px] ${mutedText}`}>
              Đã có {(round.bids || []).length}/{eligibleBidders.length} thành viên chưa lĩnh bỏ phiếu kín.
            </div>
          </div>

          {canCurrentUserBid ? (
            <form onSubmit={handleSubmitBid} className="space-y-2.5">
              <div>
                <label htmlFor="demo-bid" className="block text-xs font-semibold mb-1">
                  Nhập mức lãi bạn muốn bỏ (VND)
                </label>
                <input
                  type="text"
                  id="demo-bid"
                  inputMode="numeric"
                  maxLength={20}
                  required
                  value={bidInput}
                  onChange={(e) => {
                    setBidInput(e.target.value);
                    setBidError('');
                  }}
                  placeholder={`Tối đa ${formatVND(legalCap.maxBidPerShare)}`}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-slate-600 bg-transparent font-bold"
                />
                {bidInput && (
                  <p className={`text-[11px] mt-1 ${annualizedPreview > legalCap.effectiveRatePct ? 'text-rose-600 font-bold' : mutedText}`}>
                    Quy đổi lãi suất năm: ~{annualizedPreview.toFixed(1)}%/năm
                  </p>
                )}
              </div>

              {bidError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 text-xs text-rose-700 dark:text-rose-300 font-medium">
                  {bidError}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-teal-700 text-white font-semibold"
              >
                Gửi phiếu bỏ lãi kín
              </button>
            </form>
          ) : (
            <p className={`text-xs ${mutedText}`}>
              Bạn đã lĩnh họ ở kỳ trước nên không tham gia bỏ lãi kỳ này.
            </p>
          )}

          {isHostRole && (
            <div className="pt-3 border-t border-stone-200 dark:border-slate-700 flex gap-2">
              <button
                onClick={handleFinalizeBidding}
                className="flex-1 py-2.5 rounded-xl bg-amber-600 text-white text-xs font-bold"
              >
                Chốt & Công bố kết quả
              </button>

            </div>
          )}
        </div>
      )}

      {/* DANH SÁCH ĐÓNG HỌ CỦA KỲ */}
      {round.contributions.length > 0 && (
        <div className="space-y-2.5">
          <h4 className="font-bold text-sm">Danh sách đóng họ ({round.contributions.length} người)</h4>

          {round.contributions.map((c) => {
            const isMe = c.memberId === currentUser.id;
            const isOverdue = c.status === 'overdue';

            return (
              <div
                key={c.memberId}
                className={`p-3.5 rounded-2xl border space-y-2 ${
                  isOverdue
                    ? 'border-rose-400 bg-rose-50/70 dark:bg-rose-950/30 dark:border-rose-800'
                    : cardBg
                }`}
              >
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div className="font-bold text-xs flex items-center gap-1.5">
                      {c.memberName}
                      {c.memberId === round.winnerId && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px]">
                          Lĩnh kỳ này
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-extrabold text-teal-700 dark:text-teal-400 mt-0.5">
                      {formatVND(c.amountDue)}
                    </div>
                  </div>

                  <span
                    className={`text-[10px] font-bold px-2 py-1 rounded-full ${
                      c.status === 'confirmed'
                        ? 'bg-emerald-100 text-emerald-800'
                        : c.status === 'pending_confirm'
                        ? 'bg-amber-100 text-amber-800'
                        : isOverdue
                        ? 'bg-rose-600 text-white'
                        : 'bg-stone-200 text-stone-700'
                    }`}
                  >
                    {c.status === 'confirmed'
                      ? 'Đã xác nhận'
                      : c.status === 'pending_confirm'
                      ? 'Chờ Chủ họ duyệt'
                      : isOverdue
                      ? `Trễ hạn ${c.daysLate} ngày`
                      : 'Chưa đóng'}
                  </span>
                </div>

                {/* Biên lai */}
                {c.receiptUrl && (
                  <button
                    onClick={() => onPreviewReceipt(c.receiptUrl)}
                    className="text-xs text-teal-700 dark:text-teal-400 font-semibold flex items-center gap-1 underline"
                  >
                    <Eye size={14} /> Xem ảnh biên lai
                  </button>
                )}

                {/* Ghi chú phạt trễ hạn (chỉ ghi chú, không tự trừ tiền) */}
                {c.penaltyNote && (
                  <div className="p-2 rounded-xl bg-white/80 dark:bg-slate-900/60 text-[11px] text-rose-700 dark:text-rose-300">
                    <strong>Ghi chú thỏa thuận (không tự trừ tiền):</strong> {c.penaltyNote}
                  </div>
                )}

                {/* Thao tác của Nhà con: Tôi đã đóng */}
                {round.status === 'open' && isMe && (c.status === 'unpaid' || c.status === 'overdue') && (
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => handleMarkPaid(c.memberId, null)}
                      className="flex-1 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold"
                    >
                      Tôi đã đóng
                    </button>
                    <label className="px-3 py-2 rounded-xl border border-teal-700 text-teal-700 dark:text-teal-300 text-xs font-semibold flex items-center gap-1 cursor-pointer">
                      <Upload size={14} /> Kèm biên lai
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files?.[0]) handleMarkPaid(c.memberId, e.target.files[0]);
                        }}
                      />
                    </label>
                  </div>
                )}

                {/* Thao tác của Chủ họ: Xác nhận đã nhận & Ghi chú trễ hạn */}
                {round.status === 'open' && isHostRole && c.status !== 'confirmed' && (
                  <div className="space-y-2 pt-1">
                    <button
                      onClick={() => handleHostConfirm(c.memberId, c.memberName)}
                      className="w-full py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1"
                    >
                      <Check size={14} /> Xác nhận đã nhận tiền
                    </button>

                    {isOverdue && (
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={penaltyDrafts[c.memberId] ?? c.penaltyNote ?? ''}
                          onChange={(e) =>
                            setPenaltyDrafts((p) => ({ ...p, [c.memberId]: e.target.value }))
                          }
                          placeholder="Ghi chú thỏa thuận phạt (không tự trừ tiền)..."
                          className="flex-1 px-2.5 py-1.5 rounded-xl border border-rose-300 bg-white dark:bg-slate-900 text-xs"
                        />
                        <button
                          onClick={() => {
                            const note = penaltyDrafts[c.memberId] || '';
                            updateGroup(
                              group.id,
                              (g) => ({
                                ...g,
                                rounds: g.rounds.map((r) =>
                                  r.roundNumber !== round.roundNumber
                                    ? r
                                    : {
                                        ...r,
                                        contributions: r.contributions.map((x) =>
                                          x.memberId === c.memberId ? { ...x, penaltyNote: note } : x
                                        ),
                                      }
                                ),
                              }),
                              `Chủ họ cập nhật ghi chú trễ hạn cho ${c.memberName}.`
                            );
                            showToast('Đã lưu ghi chú thỏa thuận');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                        >
                          Lưu
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Nút Người lĩnh xác nhận đã nhận họ */}
          {round.status === 'open' && allConfirmed && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 space-y-2 text-center">
              <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                Tất cả thành viên đã được xác nhận đóng đủ!
              </p>
              <button
                onClick={handleWinnerConfirmPayout}
                className="w-full py-2.5 rounded-xl bg-emerald-700 text-white font-bold"
              >
                Xác nhận đã nhận họ ({formatVND(round.totalOut)})
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// TAB TRAO ĐỔI (CHAT NHÓM ĐƠN GIẢN)
// ============================================================================

function ChatTab({ group, currentUser, cardBg, mutedText, updateGroup }) {
  const [text, setText] = useState('');

  const handleSend = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    updateGroup(group.id, (g) => ({
      ...g,
      messages: [
        ...(g.messages || []),
        {
          id: `msg_${Date.now()}`,
          senderId: currentUser.id,
          senderName: currentUser.name,
          timestamp: new Date().toISOString(),
          text: text.trim(),
        },
      ],
    }));
    setText('');
  };

  return (
    <div className="space-y-3">
      <div className="space-y-2.5 max-h-[50vh] overflow-y-auto">
        {(group.messages || []).length === 0 ? (
          <p className={`text-xs text-center py-6 ${mutedText}`}>
            Chưa có tin nhắn nào. Hãy gửi lời chào tới cả dây họ!
          </p>
        ) : (
          group.messages.map((m) => {
            const isMine = m.senderId === currentUser.id;
            return (
              <div key={m.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                <span className={`text-[10px] mb-0.5 ${mutedText}`}>
                  {m.senderName} • {formatDateTimeVN(m.timestamp)}
                </span>
                <div
                  className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-xs ${
                    isMine
                      ? 'bg-teal-700 text-white rounded-tr-sm'
                      : `${cardBg} border rounded-tl-sm`
                  }`}
                >
                  {m.text}
                </div>
              </div>
            );
          })
        )}
      </div>

      <form onSubmit={handleSend} className="flex gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Nhập ghi chú / tin nhắn cho dây họ..."
          className="flex-1 px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-slate-600 bg-transparent text-xs"
        />
        <button type="submit" className="px-4 rounded-xl bg-teal-700 text-white">
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}

// ============================================================================
// 12. MÀN HÌNH THÔNG BÁO & CẤU HÌNH KÊNH NHẮC NHỞ
// ============================================================================

function NotificationsView({ notifications, reminderHooks, cardBg, mutedText, onMarkAllRead, onToggleHook }) {
  return (
    <div className="p-4 space-y-5">
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-bold">Thông báo</h2>
        <button onClick={onMarkAllRead} className="text-xs font-semibold text-teal-700 dark:text-teal-400">
          Đánh dấu đã đọc tất cả
        </button>
      </div>

      <div className="space-y-2.5">
        {notifications.map((n) => (
          <div
            key={n.id}
            className={`p-3.5 rounded-2xl border ${
              !n.read ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-900/20' : cardBg
            }`}
          >
            <div className="flex justify-between items-start gap-2">
              <h4 className="font-bold text-xs">{n.title}</h4>
              <span className={`text-[10px] shrink-0 ${mutedText}`}>{formatDateTimeVN(n.time)}</span>
            </div>
            <p className={`text-xs mt-1 ${mutedText}`}>{n.body}</p>
          </div>
        ))}
      </div>

      {/* Hook kênh nhắc nhở (trước hạn 2 ngày & đúng hạn) */}
      <div className={`rounded-2xl p-4 border space-y-3 ${cardBg}`}>
        <div>
          <h3 className="font-bold text-sm">Kênh nhắc nhở tự động</h3>
          <p className={`text-xs ${mutedText}`}>Cài đặt mẫu được lưu trong trình duyệt. Các kênh gửi bên ngoài chưa kết nối.</p>
        </div>
        {[
          { key: 'inApp', label: 'Thông báo trong ứng dụng (In-app)', icon: BellRing },
          { key: 'zaloOA', label: 'Zalo OA (Sẵn sàng kết nối Webhook)', icon: MessageSquare },
          { key: 'email', label: 'Email nhắc lịch kỳ họ', icon: Mail },
          { key: 'webPush', label: 'Web Push (PWA trên điện thoại)', icon: Smartphone },
        ].map((item) => {
          const Icon = item.icon;
          const on = reminderHooks[item.key];
          return (
            <div key={item.key} className="flex items-center justify-between py-1">
              <div className="flex items-center gap-2 text-xs font-medium">
                <Icon size={16} className="text-teal-700" />
                <span>{item.label}</span>
              </div>
              <button
                aria-label={item.label} aria-pressed={on} onClick={() => onToggleHook(item.key)}
                className={`w-11 h-6 rounded-full transition p-0.5 ${on ? 'bg-teal-600' : 'bg-stone-300 dark:bg-slate-600'}`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    on ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// 13. MÀN HÌNH TÀI KHOẢN, CÀI ĐẶT & UNIT TESTS
// ============================================================================

function AccountView({
  currentUser,
  isHostRole,
  settings,
  cardBg,
  mutedText,
  onUpdateProfile,
  onToggleDark,
  onToggleLargeText,
  onOpenUnitTests,
  onExportJSON,
  onResetDemo,
  onDeleteAccount,
  onLogout,
}) {
  const [name, setName] = useState(currentUser.name);
  const [bankName, setBankName] = useState(currentUser.bankName || '');
  const [bankAccount, setBankAccount] = useState(currentUser.bankAccount || '');

  useEffect(() => {
    setName(currentUser.name);
    setBankName(currentUser.bankName || '');
    setBankAccount(currentUser.bankAccount || '');
  }, [currentUser]);

  return (
    <div className="p-4 space-y-4">
      <h2 className="text-lg font-bold">Tài khoản & Cài đặt</h2>

      {/* Hồ sơ */}
      <div className={`rounded-2xl p-4 border space-y-3 ${cardBg}`}>
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-teal-700 text-white font-bold flex items-center justify-center">
            {currentUser.avatarInitials}
          </div>
          <div>
            <div className="font-bold">{currentUser.name}</div>
            <div className={`text-xs ${mutedText}`}>
              {currentUser.phone} • {isHostRole ? 'Chủ họ' : 'Nhà con'}
            </div>
            <div className="text-[11px] text-teal-700 dark:text-teal-400">
              STK che ngoài dây: {maskBankAccount(currentUser.bankAccount)}
            </div>
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-stone-200 dark:border-slate-700">
          <div>
            <label className="block text-xs font-semibold mb-1">Tên hiển thị</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-600 bg-transparent text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold mb-1">Ngân hàng (tùy chọn)</label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-600 bg-transparent text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Số tài khoản</label>
              <input
                type="text"
                value={bankAccount}
                onChange={(e) => setBankAccount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-slate-600 bg-transparent text-xs"
              />
            </div>
          </div>
          <button
            onClick={() => onUpdateProfile({ name, bankName, bankAccount })}
            className="w-full py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold"
          >
            Lưu thay đổi hồ sơ
          </button>
        </div>
      </div>

      {/* Giao diện & Trợ năng */}
      <div className={`rounded-2xl p-4 border space-y-3 ${cardBg}`}>
        <h3 className="font-bold text-sm">Hiển thị & Trợ năng</h3>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-medium">
            {settings.darkMode ? <Moon size={16} /> : <Sun size={16} />}
            Chế độ tối (Dark mode)
          </div>
          <button
            aria-label="Chế độ tối" aria-pressed={settings.darkMode} onClick={onToggleDark}
            className={`w-11 h-6 rounded-full p-0.5 transition ${settings.darkMode ? 'bg-teal-600' : 'bg-stone-300'}`}
          >
            <div className={`w-5 h-5 rounded-full bg-white transition-transform ${settings.darkMode ? 'translate-x-5' : ''}`} />
          </button>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-medium">
            <Type size={16} />
            Chữ lớn (Dễ đọc cho người lớn tuổi)
          </div>
          <button
            aria-label="Chữ lớn" aria-pressed={settings.largeText} onClick={onToggleLargeText}
            className={`w-11 h-6 rounded-full p-0.5 transition ${settings.largeText ? 'bg-teal-600' : 'bg-stone-300'}`}
          >
            <div className={`w-5 h-5 rounded-full bg-white transition-transform ${settings.largeText ? 'translate-x-5' : ''}`} />
          </button>
        </div>
      </div>

      {/* Kiểm thử Unit Tests */}
      <button
        onClick={onOpenUnitTests}
        className="w-full p-4 rounded-2xl bg-amber-600 text-white font-bold text-sm flex items-center justify-between shadow-sm"
      >
        <span className="flex items-center gap-2">
          <Play size={18} /> Kiểm thử logic tính toán (8 Unit Tests)
        </span>
        <ChevronRight size={18} />
      </button>

      {/* Quyền riêng tư & Dữ liệu */}
      <div className={`rounded-2xl p-4 border space-y-2 ${cardBg}`}>
        <h3 className="font-bold text-sm mb-1">Dữ liệu & Quyền riêng tư</h3>
        <button
          onClick={onExportJSON}
          className="w-full py-2.5 px-3 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-2"
        >
          <Download size={15} className="text-teal-700" /> Xuất toàn bộ dữ liệu cá nhân (JSON)
        </button>
        <button
          onClick={onResetDemo}
          className="w-full py-2.5 px-3 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-2"
        >
          <RotateCcw size={15} className="text-amber-600" /> Khôi phục dữ liệu mẫu ban đầu
        </button>
        <button
          onClick={onDeleteAccount}
          className="w-full py-2.5 px-3 rounded-xl border border-rose-200 text-rose-600 text-xs font-semibold flex items-center gap-2"
        >
          <Trash2 size={15} /> Xóa tài khoản & dữ liệu
        </button>
        <button
          onClick={onLogout}
          className={`w-full py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${mutedText}`}
        >
          <LogOut size={15} /> Đăng xuất
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// 14. MODAL CÁCH CHƠI HỌ (THUẬT NGỮ MIỀN BẮC + VÍ DỤ 5 NGƯỜI × 1.000.000 ₫)
// ============================================================================

function HowToPlayModal({ cardBg, mutedText, onClose }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className={`w-full max-w-[440px] max-h-[85vh] overflow-y-auto rounded-3xl p-5 space-y-4 ${cardBg}`}>
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-base flex items-center gap-2">
            <BookOpen size={18} className="text-teal-700" /> Cách chơi họ kiểu miền Bắc
          </h3>
          <button onClick={onClose} aria-label="Đóng" className="p-1">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-2 text-xs">
          <p><strong>• Dây họ:</strong> Nhóm từ 2 đến 10 người cùng góp tiền định kỳ.</p>
          <p><strong>• Chủ họ (Nhà cái):</strong> Người lập dây họ, xác nhận tiền và điều phối.</p>
          <p><strong>• Nhà con:</strong> Các thành viên tham gia góp họ.</p>
          <p><strong>• Phần họ:</strong> Số tiền mệnh giá mỗi kỳ (VD: 1.000.000 ₫).</p>
          <p><strong>• Lĩnh họ (Hốt họ):</strong> Nhận tổng tiền của kỳ đó (mỗi người lĩnh đúng 1 lần).</p>
        </div>

        <div className="p-3.5 rounded-2xl bg-teal-50 dark:bg-teal-900/30 text-xs space-y-1.5">
          <div className="font-bold text-teal-800 dark:text-teal-300">
            Ví dụ 1: Họ đều (5 người × 1.000.000 ₫)
          </div>
          <p className={mutedText}>
            Mỗi tháng cả 5 người đóng đúng 1.000.000 ₫. Người đến lượt lĩnh nhận đủ{' '}
            <strong>5.000.000 ₫</strong>. Thứ tự lĩnh được bốc thăm công khai ngay từ đầu.
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-900/30 text-xs space-y-1.5">
          <div className="font-bold text-amber-800 dark:text-amber-300">
            Ví dụ 2: Họ có lãi (5 người × 1.000.000 ₫)
          </div>
          <p className={mutedText}>
            Kỳ 1, người cần tiền bỏ lãi cao nhất là 50.000 ₫ (theo giới hạn của dây họ mẫu) sẽ thắng.
            4 người chưa lĩnh còn lại chỉ phải đóng <strong>950.000 ₫</strong> (được trừ 50.000 ₫ lãi).
            Từ kỳ 2 trở đi, người đã lĩnh rồi phải đóng đủ 1.000.000 ₫.
          </p>
        </div>

        <button onClick={onClose} className="w-full py-2.5 rounded-xl bg-teal-700 text-white font-semibold">
          Đã hiểu
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// 15. MODAL CHẠY BỘ UNIT TESTS TRỰC TIẾP
// ============================================================================

function UnitTestsModal({ cardBg, mutedText, onClose }) {
  const results = useMemo(() => runUnitTests(), []);
  const passedCount = results.filter((r) => r.passed).length;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className={`w-full max-w-[440px] max-h-[85vh] overflow-y-auto rounded-3xl p-5 space-y-4 ${cardBg}`}>
        <div className="flex justify-between items-center">
          <div>
            <h3 className="font-bold text-base">Kiểm thử logic tính toán</h3>
            <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
              Kết quả: {passedCount}/{results.length} test cases PASS
            </p>
          </div>
          <button onClick={onClose} aria-label="Đóng" className="p-1">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-2">
          {results.map((r, i) => (
            <div
              key={i}
              className={`p-3 rounded-xl border text-xs ${
                r.passed
                  ? 'border-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-800'
                  : 'border-rose-300 bg-rose-50'
              }`}
            >
              <div className="flex justify-between items-center font-bold">
                <span>{r.name}</span>
                <span className={r.passed ? 'text-emerald-700' : 'text-rose-600'}>
                  {r.passed ? 'PASS' : 'FAIL'}
                </span>
              </div>
              <div className={`mt-1 text-[11px] ${mutedText}`}>{r.detail}</div>
            </div>
          ))}
        </div>

        <button onClick={onClose} className="w-full py-2.5 rounded-xl bg-teal-700 text-white font-semibold">
          Đóng
        </button>
      </div>
    </div>
  );
}
