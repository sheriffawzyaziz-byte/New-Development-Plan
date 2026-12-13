import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  ShoppingBag,
  Grid2x2,
  ClipboardList,
  UtensilsCrossed,
  Landmark,
  Boxes,
  Users,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  UserCheck,
  Building2,
  Menu,
  X,
  Lock,
  Code2,
  Cloud,
  CloudUpload,
  LogOut,
  CheckCircle2,
} from 'lucide-react';
import type { Branch, CashierUser, Locale, NavSectionId, ThemeMode } from '../types/tallybox';
import { t } from '../lib/i18n';

interface AppShellProps {
  activeNav: NavSectionId;
  onNavigate: (nav: NavSectionId) => void;
  locale: Locale;
  onToggleLocale: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  branches: Branch[];
  activeBranchId: string;
  onSelectBranch: (branchId: string) => void;
  cashiers: CashierUser[];
  activeCashier: CashierUser;
  onSwitchCashier: (cashierId: string) => void;
  pendingQrCount: number;
  lowStockCount: number;
  openOrdersCount: number;
  cloudAuthReady?: boolean;
  cloudUserEmail?: string | null;
  cloudUserDisplayName?: string | null;
  cloudWorkspaceSeeded?: boolean;
  cloudSyncing?: boolean;
  cloudAuthError?: string | null;
  onSignInGoogle?: () => Promise<void>;
  onSignOut?: () => Promise<void>;
  onSeedWorkspaceToCloud?: () => Promise<void>;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeNav,
  onNavigate,
  locale,
  onToggleLocale,
  theme,
  onToggleTheme,
  branches,
  activeBranchId,
  onSelectBranch,
  cashiers,
  activeCashier,
  onSwitchCashier,
  pendingQrCount,
  lowStockCount,
  openOrdersCount,
  cloudAuthReady = false,
  cloudUserEmail = null,
  cloudUserDisplayName = null,
  cloudWorkspaceSeeded = false,
  cloudSyncing = false,
  cloudAuthError = null,
  onSignInGoogle,
  onSignOut,
  onSeedWorkspaceToCloud,
  children,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [cashierModalOpen, setCashierModalOpen] = useState(false);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [selectedCandidateId, setSelectedCandidateId] = useState(activeCashier.id);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  useEffect(() => {
    if (!cloudModalOpen && !cashierModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCloudModalOpen(false);
        setCashierModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cloudModalOpen, cashierModalOpen]);

  const isAr = locale === 'ar';

  const navItems: {
    id: NavSectionId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    group: 'service' | 'backoffice';
    badge?: number;
  }[] = [
    { id: 'dashboard', label: t(locale, 'navDashboard'), icon: LayoutDashboard, group: 'service' },
    { id: 'pos', label: t(locale, 'navPos'), icon: ShoppingBag, group: 'service' },
    { id: 'tables', label: t(locale, 'navTables'), icon: Grid2x2, group: 'service' },
    {
      id: 'orders',
      label: t(locale, 'navOrders'),
      icon: ClipboardList,
      group: 'service',
      badge: pendingQrCount > 0 ? pendingQrCount : openOrdersCount > 0 ? openOrdersCount : undefined,
    },
    { id: 'menu', label: t(locale, 'navMenu'), icon: UtensilsCrossed, group: 'backoffice' },
    { id: 'finance', label: t(locale, 'navFinance'), icon: Landmark, group: 'backoffice' },
    {
      id: 'inventory',
      label: t(locale, 'navInventory'),
      icon: Boxes,
      group: 'backoffice',
      badge: lowStockCount > 0 ? lowStockCount : undefined,
    },
    { id: 'crm', label: t(locale, 'navCrm'), icon: Users, group: 'backoffice' },
    { id: 'staff', label: t(locale, 'navStaff'), icon: UserCheck, group: 'backoffice' },
    { id: 'django_kit', label: t(locale, 'navDjangoKit'), icon: Code2, group: 'backoffice' },
  ];

  const handleOpenCashierModal = () => {
    setSelectedCandidateId(activeCashier.id);
    setPinInput('');
    setPinError('');
    setCashierModalOpen(true);
  };

  const handleSubmitCashierSwitch = (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = cashiers.find((c) => c.id === selectedCandidateId);
    if (!candidate) return;
    if (pinInput.trim() !== candidate.pin) {
      setPinError(
        isAr ? 'رمز PIN غير صحيح. جرب الرمز الموضح أدناه.' : 'Incorrect PIN. Check the cashier PIN hint below.'
      );
      return;
    }
    onSwitchCashier(candidate.id);
    setCashierModalOpen(false);
    setPinInput('');
    setPinError('');
  };

  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? branches[0];

  const renderNavLink = (item: (typeof navItems)[number]) => {
    const Icon = item.icon;
    const isActive = activeNav === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onNavigate(item.id);
          setMobileNavOpen(false);
        }}
        title={sidebarCollapsed ? item.label : undefined}
        className={`group flex w-full items-center gap-3 rounded-xl px-3 min-h-[44px] text-sm font-medium transition-colors whitespace-nowrap ${
          isActive
            ? 'bg-emerald-600/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400 font-semibold'
            : 'text-[var(--tb-mu)] hover:bg-[var(--tb-s2)] hover:text-[var(--tb-tx)]'
        }`}
      >
        <Icon
          className={`h-[18px] w-[18px] shrink-0 ${
            isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--tb-mu)] group-hover:text-[var(--tb-tx)]'
          }`}
        />
        {!sidebarCollapsed && <span className="truncate flex-1 text-start">{item.label}</span>}
        {!sidebarCollapsed && item.badge !== undefined && (
          <span
            className={`font-mono-num text-xs font-semibold px-1.5 py-0.5 rounded-md ${
              item.id === 'orders' && pendingQrCount > 0
                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                : item.id === 'inventory'
                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                : 'bg-[var(--tb-s2)] text-[var(--tb-tx)]'
            }`}
          >
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-[var(--tb-bg)] text-[var(--tb-tx)] flex">
      {/* Desktop Sidebar */}
      <aside
        aria-label={isAr ? 'القائمة الرئيسية' : 'Primary Navigation'}
        className={`hidden lg:flex flex-col shrink-0 border-e border-[var(--tb-ln)] bg-[var(--tb-s1)] transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[74px]' : 'w-[248px]'
        }`}
      >
        {/* Compact Brand Header (replaces legacy 164px block) */}
        <div className="h-[60px] px-4 flex items-center justify-between border-b border-[var(--tb-ln)]">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-2.5 min-w-0 text-start focus-visible:outline-none"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white font-bold text-base shadow-sm">
              TB
            </span>
            {!sidebarCollapsed && (
              <span className="text-base font-bold tracking-tight text-[var(--tb-tx)] whitespace-nowrap">
                TallyBox
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-label={sidebarCollapsed ? (isAr ? 'توسيع القائمة' : 'Expand sidebar') : (isAr ? 'طي القائمة' : 'Collapse sidebar')}
            className="hidden lg:flex h-9 w-9 items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)] hover:text-[var(--tb-tx)] transition-colors shrink-0"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          <div className="space-y-1">
            {!sidebarCollapsed && (
              <div className="px-3 pb-1 text-[11px] font-semibold text-[var(--tb-mu)]">
                {isAr ? 'التشغيل والخدمة' : 'Front of House'}
              </div>
            )}
            {navItems.filter((i) => i.group === 'service').map(renderNavLink)}
          </div>

          <div className="pt-2 border-t border-[var(--tb-ln)] space-y-1">
            {!sidebarCollapsed && (
              <div className="px-3 pb-1 text-[11px] font-semibold text-[var(--tb-mu)]">
                {isAr ? 'الإدارة والمخزون' : 'Back of House'}
              </div>
            )}
            {navItems.filter((i) => i.group === 'backoffice').map(renderNavLink)}
          </div>
        </nav>

        {/* Active Cashier Footer */}
        <div className="p-3 border-t border-[var(--tb-ln)]">
          <button
            type="button"
            onClick={handleOpenCashierModal}
            data-switch-cashier
            className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 hover:bg-[var(--tb-s2)] transition-colors text-start min-h-[44px]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--tb-s2)] text-[var(--tb-tx)] text-xs font-bold">
              {activeCashier.name
                .split(' ')
                .map((p) => p[0])
                .join('')
                .slice(0, 2)}
            </span>
            {!sidebarCollapsed && (
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-[var(--tb-tx)] truncate">
                  {activeCashier.name}
                </span>
                <span className="block text-[11px] text-[var(--tb-mu)] truncate">
                  {isAr ? activeCashier.roleAr : activeCashier.role}
                </span>
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-[272px] max-w-[85vw] bg-[var(--tb-s1)] border-e border-[var(--tb-ln)] flex flex-col h-full">
            <div className="h-[56px] px-4 flex items-center justify-between border-b border-[var(--tb-ln)]">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold text-sm">
                  TB
                </span>
                <span className="text-base font-bold text-[var(--tb-tx)]">TallyBox</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label={isAr ? 'إغلاق القائمة' : 'Close menu'}
                className="h-10 w-10 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-4">
              <div className="space-y-1">
                {navItems.filter((i) => i.group === 'service').map(renderNavLink)}
              </div>
              <div className="pt-3 border-t border-[var(--tb-ln)] space-y-1">
                {navItems.filter((i) => i.group === 'backoffice').map(renderNavLink)}
              </div>
            </nav>
            <div className="p-3 border-t border-[var(--tb-ln)]">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  handleOpenCashierModal();
                }}
                className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 bg-[var(--tb-s2)] text-sm font-medium min-h-[44px]"
              >
                <UserCheck className="h-4 w-4 text-emerald-500" />
                <span className="truncate">{activeCashier.name}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Top Operational Bar */}
        <header className="sticky top-0 z-30 h-[56px] lg:h-[60px] bg-[var(--tb-s1)]/95 backdrop-blur-md border-b border-[var(--tb-ln)] px-4 lg:px-6 flex items-center justify-between gap-4">
          {/* Zone 1: Mobile Menu + Active Context */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label={isAr ? 'فتح القائمة' : 'Open menu'}
              className="lg:hidden h-10 w-10 -ms-1 flex items-center justify-center rounded-lg text-[var(--tb-tx)] hover:bg-[var(--tb-s2)] shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="lg:hidden font-bold text-base tracking-tight whitespace-nowrap">
              TallyBox
            </span>
            <div className="hidden sm:flex items-center gap-2 min-w-0">
              <Building2 className="h-4 w-4 text-[var(--tb-mu)] shrink-0" />
              <label htmlFor="global-branch-select" className="sr-only">
                {t(locale, 'branchScope')}
              </label>
              <select
                id="global-branch-select"
                value={activeBranchId}
                onChange={(e) => onSelectBranch(e.target.value)}
                className="bg-transparent text-sm font-semibold text-[var(--tb-tx)] border border-[var(--tb-ln)] rounded-lg px-2.5 py-1.5 min-h-[38px] focus:border-emerald-500 cursor-pointer"
              >
                {branches.map((branch) => (
                  <option
                    key={branch.id}
                    value={branch.id}
                    className="bg-[var(--tb-s1)] text-[var(--tb-tx)]"
                  >
                    {isAr ? branch.nameAr : branch.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Zone 2 & 3: Utility Controls + Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCloudModalOpen(true)}
              data-cloud-sync-btn
              title={cloudUserEmail ?? t(locale, 'cloudSync')}
              className={`inline-flex items-center gap-1.5 px-2.5 min-h-[38px] rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                cloudUserEmail && cloudWorkspaceSeeded
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15'
                  : cloudUserEmail
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15'
                  : 'border-[var(--tb-ln)] text-[var(--tb-tx)] hover:bg-[var(--tb-s2)]'
              }`}
            >
              <Cloud className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">
                {cloudUserEmail && cloudWorkspaceSeeded
                  ? t(locale, 'cloudSynced')
                  : cloudUserEmail
                  ? t(locale, 'cloudUploadReady')
                  : t(locale, 'cloudSync')}
              </span>
            </button>

            <button
              type="button"
              onClick={handleOpenCashierModal}
              className="hidden md:inline-flex items-center gap-2 px-3 min-h-[38px] rounded-lg border border-[var(--tb-ln)] text-xs font-medium text-[var(--tb-tx)] hover:bg-[var(--tb-s2)] transition-colors whitespace-nowrap shrink-0"
            >
              <UserCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{t(locale, 'switchCashier')}</span>
            </button>

            <button
              type="button"
              onClick={onToggleLocale}
              aria-label={isAr ? 'Switch to English' : 'التبديل إلى العربية'}
              className="px-2.5 min-h-[38px] min-w-[44px] rounded-lg border border-[var(--tb-ln)] text-xs font-semibold text-[var(--tb-tx)] hover:bg-[var(--tb-s2)] transition-colors whitespace-nowrap shrink-0"
            >
              {isAr ? 'EN' : 'عربي'}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                theme === 'dark'
                  ? isAr
                    ? 'تفعيل الوضع الفاتح'
                    : 'Switch to Light Mode'
                  : isAr
                  ? 'تفعيل الوضع الداكن'
                  : 'Switch to Dark Mode'
              }
              className="h-[38px] w-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[var(--tb-ln)] text-[var(--tb-tx)] hover:bg-[var(--tb-s2)] transition-colors shrink-0"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {activeNav !== 'pos' ? (
              <button
                type="button"
                onClick={() => onNavigate('pos')}
                className="px-3.5 min-h-[38px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                {isAr ? 'فتح نقطة البيع' : 'Open POS'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('tables')}
                className="px-3.5 min-h-[38px] rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-s2)] hover:bg-[var(--tb-ln)]/50 text-[var(--tb-tx)] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                {t(locale, 'navTables')}
              </button>
            )}
          </div>
        </header>

        {/* Workspace Canvas */}
        <main className="flex-1 min-w-0 p-4 lg:p-6 pb-24 lg:pb-8 max-w-[1600px] w-full mx-auto">
          {activeBranch && (
            <div className="sm:hidden mb-3 flex items-center justify-between gap-2 text-xs text-[var(--tb-mu)]">
              <span>{isAr ? activeBranch.nameAr : activeBranch.name}</span>
              <span>{activeCashier.name}</span>
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (4 concise tabs <= 15% height) */}
      <nav
        aria-label={isAr ? 'شريط التنقل السريع' : 'Mobile quick navigation'}
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-[var(--tb-s1)]/95 backdrop-blur-md border-t border-[var(--tb-ln)] grid grid-cols-4 items-center px-1"
      >
        {(
          [
            { id: 'dashboard', label: isAr ? 'الرئيسية' : 'Dashboard', icon: LayoutDashboard },
            { id: 'pos', label: isAr ? 'الكاشير' : 'POS', icon: ShoppingBag },
            { id: 'tables', label: isAr ? 'الطاولات' : 'Tables', icon: Grid2x2 },
            { id: 'orders', label: isAr ? 'الطلبات' : 'Orders', icon: ClipboardList },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeNav === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onNavigate(tab.id)}
              className={`relative flex flex-col items-center justify-center min-h-[48px] text-[11px] font-medium transition-colors ${
                active ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-[var(--tb-mu)]'
              }`}
            >
              <Icon className="h-5 w-5 mb-0.5" />
              <span className="truncate max-w-full px-1">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Switch Cashier Modal */}
      {cashierModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="switch-cashier-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-[var(--tb-s1)] border border-[var(--tb-ln)] p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <Lock className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <h2 id="switch-cashier-title" className="text-lg font-bold">
                  {t(locale, 'switchCashier')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCashierModalOpen(false)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="h-9 w-9 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitCashierSwitch} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--tb-mu)] mb-1.5">
                  {isAr ? 'اختر الموظف' : 'Select staff member'}
                </label>
                <div className="space-y-2">
                  {cashiers.map((c) => {
                    const selected = c.id === selectedCandidateId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedCandidateId(c.id);
                          setPinInput(c.pin);
                          setPinError('');
                        }}
                        className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-start transition-colors min-h-[44px] ${
                          selected
                            ? 'border-emerald-500 bg-emerald-500/10 text-[var(--tb-tx)]'
                            : 'border-[var(--tb-ln)] hover:bg-[var(--tb-s2)]'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-semibold">{c.name}</div>
                          <div className="text-xs text-[var(--tb-mu)]">
                            {isAr ? c.roleAr : c.role} ·{' '}
                            {c.canApproveDiscounts
                              ? isAr
                                ? 'صلاحية اعتماد الخصومات'
                                : 'Can approve discounts'
                              : isAr
                              ? 'كاشير قياسي'
                              : 'Standard POS'}
                          </div>
                        </div>
                        <span className="font-mono-num text-xs text-[var(--tb-mu)]">PIN {c.pin}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="cashier-pin-input" className="block text-xs font-medium text-[var(--tb-mu)] mb-1.5">
                  {isAr ? 'أدخل رمز PIN' : 'Enter staff PIN'}
                </label>
                <input
                  id="cashier-pin-input"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    setPinError('');
                  }}
                  placeholder="••••"
                  className="w-full font-mono-num text-base tracking-widest px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-[var(--tb-tx)]"
                />
                {pinError && <p className="mt-1.5 text-xs text-rose-500">{pinError}</p>}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCashierModalOpen(false)}
                  className="px-4 min-h-[44px] rounded-xl border border-[var(--tb-ln)] text-sm font-medium hover:bg-[var(--tb-s2)]"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-5 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
                >
                  {isAr ? 'تأكيد التبديل' : 'Switch session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cloud Sync & Google Account Modal */}
      {cloudModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cloud-sync-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCloudModalOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-[var(--tb-s1)] border border-[var(--tb-ln)] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Cloud className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <h2 id="cloud-sync-title" className="text-lg font-bold">
                  {t(locale, 'cloudSync')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCloudModalOpen(false)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="h-9 w-9 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!cloudUserEmail ? (
              <div className="space-y-4">
                <p className="text-sm text-[var(--tb-mu)] leading-relaxed">
                  {t(locale, 'cloudSignInHint')}
                </p>
                {cloudAuthError && (
                  <p className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-xl p-3">
                    {cloudAuthError}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCloudModalOpen(false)}
                    className="px-4 min-h-[42px] rounded-xl border border-[var(--tb-ln)] text-sm font-medium hover:bg-[var(--tb-s2)]"
                  >
                    {isAr ? 'إغلاق' : 'Close'}
                  </button>
                  <button
                    type="button"
                    disabled={!cloudAuthReady || cloudSyncing}
                    onClick={() => {
                      void onSignInGoogle?.();
                    }}
                    className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold"
                  >
                    <Cloud className="h-4 w-4" />
                    <span>{t(locale, 'signInGoogle')}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] p-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold truncate">
                      {cloudUserDisplayName || cloudUserEmail}
                    </span>
                    {cloudWorkspaceSeeded && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t(locale, 'cloudSynced')}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[var(--tb-mu)] truncate">
                    {cloudUserEmail}
                  </div>
                </div>

                <p className="text-sm text-[var(--tb-mu)] leading-relaxed">
                  {cloudWorkspaceSeeded
                    ? t(locale, 'cloudSyncedHint')
                    : t(locale, 'cloudUnseededHint')}
                </p>

                {cloudAuthError && (
                  <p className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-xl p-3">
                    {cloudAuthError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={cloudSyncing}
                    onClick={() => {
                      void onSignOut?.();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] rounded-xl border border-[var(--tb-ln)] text-sm font-medium hover:bg-[var(--tb-s2)] disabled:opacity-50"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>{t(locale, 'signOut')}</span>
                  </button>

                  {!cloudWorkspaceSeeded ? (
                    <button
                      type="button"
                      disabled={cloudSyncing}
                      onClick={() => {
                        void onSeedWorkspaceToCloud?.();
                      }}
                      className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold"
                    >
                      <CloudUpload className="h-4 w-4" />
                      <span>
                        {cloudSyncing
                          ? t(locale, 'uploadingCloud')
                          : t(locale, 'uploadWorkspaceCloud')}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCloudModalOpen(false)}
                      className="px-4 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
                    >
                      {isAr ? 'تم' : 'Done'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
