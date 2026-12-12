import React, { useMemo, useState } from 'react';
import {
  Calendar,
  ArrowUpRight,
  Eye,
  EyeOff,
  CreditCard,
  Banknote,
  Smartphone,
  QrCode,
  AlertTriangle,
  Download,
  ChevronDown,
} from 'lucide-react';
import type {
  Branch,
  Locale,
  NavSectionId,
  RawMaterialSku,
  RestaurantOrder,
  TillSession,
} from '../types/tallybox';
import {
  buildOrdersCsv,
  computeDashboardMetrics,
  computeTillVariance,
  formatMoney,
  roundMoney,
} from '../lib/tallyboxEngine';
import { t } from '../lib/i18n';
import { BUSINESS_DATE } from '../data/seedData';

interface DashboardViewProps {
  locale: Locale;
  branches: Branch[];
  activeBranchId: string;
  orders: RestaurantOrder[];
  tillSessions: TillSession[];
  skus: RawMaterialSku[];
  canViewCosts: boolean;
  onNavigate: (nav: NavSectionId) => void;
  onOpenOrderDetail: (orderId: string) => void;
}

type PeriodPreset = 'today' | 'week' | 'custom' | 'all';

const DEC_2026_DAYS = Array.from({ length: 31 }, (_, i) => {
  const day = String(i + 1).padStart(2, '0');
  return `2026-12-${day}`;
});

export const DashboardView: React.FC<DashboardViewProps> = ({
  locale,
  branches,
  activeBranchId,
  orders,
  tillSessions,
  skus,
  canViewCosts,
  onNavigate,
  onOpenOrderDetail,
}) => {
  const [scopeBranch, setScopeBranch] = useState<string>(activeBranchId);
  const [period, setPeriod] = useState<PeriodPreset>('today');
  const [customFrom, setCustomFrom] = useState<string>('2026-12-09');
  const [customTo, setCustomTo] = useState<string>(BUSINESS_DATE);
  const [showCalendarPopover, setShowCalendarPopover] = useState(false);
  const [pickingEnd, setPickingEnd] = useState(false);
  const [showSidePanel, setShowSidePanel] = useState(true);
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  const isAr = locale === 'ar';

  const dateFilter = useMemo(() => {
    if (period === 'today') return { from: BUSINESS_DATE, to: BUSINESS_DATE };
    if (period === 'week') return { from: '2026-12-06', to: BUSINESS_DATE };
    if (period === 'custom') {
      const from = customFrom <= customTo ? customFrom : customTo;
      const to = customFrom <= customTo ? customTo : customFrom;
      return { from, to };
    }
    return { from: undefined, to: undefined };
  }, [period, customFrom, customTo]);

  const metrics = useMemo(
    () => computeDashboardMetrics(orders, scopeBranch, dateFilter.from, dateFilter.to),
    [orders, scopeBranch, dateFilter]
  );

  const handleExportCsv = () => {
    const csv = buildOrdersCsv(orders, scopeBranch, dateFilter.from, dateFilter.to);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tallybox-sales-${scopeBranch}-${dateFilter.from ?? 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCalendarDayClick = (isoDate: string) => {
    if (!pickingEnd) {
      setCustomFrom(isoDate);
      setCustomTo(isoDate);
      setPickingEnd(true);
    } else {
      if (isoDate < customFrom) {
        setCustomTo(customFrom);
        setCustomFrom(isoDate);
      } else {
        setCustomTo(isoDate);
      }
      setPickingEnd(false);
      setPeriod('custom');
    }
  };

  const scopedSkus = useMemo(
    () => (scopeBranch === 'all' ? skus : skus.filter((s) => s.branchId === scopeBranch)),
    [skus, scopeBranch]
  );

  const lowStockCount = useMemo(
    () => scopedSkus.filter((s) => s.balance <= s.minStock).length,
    [scopedSkus]
  );

  const inventoryValue = useMemo(
    () => roundMoney(scopedSkus.reduce((sum, s) => sum + s.balance * s.wacCost, 0)),
    [scopedSkus]
  );

  const scopedTills = useMemo(
    () =>
      scopeBranch === 'all'
        ? tillSessions
        : tillSessions.filter((till) => till.branchId === scopeBranch),
    [tillSessions, scopeBranch]
  );

  const openTillsCount = scopedTills.filter((till) => till.status === 'open').length;
  const closedTills = scopedTills.filter((till) => till.status === 'closed');

  const varianceSummary = useMemo(() => {
    let netDiff = 0;
    const rows = closedTills.map((session) => {
      const v = computeTillVariance(session);
      if (v.direction === 'OVER') netDiff += v.varianceAmount;
      if (v.direction === 'SHORT') netDiff -= v.varianceAmount;
      return { session, variance: v };
    });
    return {
      rows,
      netDiff: roundMoney(netDiff),
    };
  }, [closedTills]);

  const activeBranchObj = branches.find((b) => b.id === scopeBranch);

  const orderTypeLabel = (type: string) => {
    if (type === 'dine_in') return t(locale, 'dineIn');
    if (type === 'takeaway') return t(locale, 'takeaway');
    return t(locale, 'delivery');
  };

  const paymentMethodMeta = (method: 'card' | 'cash' | 'wallet') => {
    if (method === 'card')
      return { label: isAr ? 'بطاقة بنكية' : 'Card', icon: CreditCard, barClass: 'bg-emerald-500' };
    if (method === 'cash')
      return { label: isAr ? 'نقدي' : 'Cash', icon: Banknote, barClass: 'bg-sky-500' };
    return { label: isAr ? 'محفظة إلكترونية' : 'Digital Wallet', icon: Smartphone, barClass: 'bg-amber-500' };
  };

  const hoveredPoint =
    metrics.hourlySales.find((h) => h.hour === hoveredHour) ??
    metrics.hourlySales.find((h) => h.isPeak) ??
    metrics.hourlySales[0];

  return (
    <div className="space-y-6">
      {/* Header & Scope Controls */}
      <div className="flex flex-col 2xl:flex-row 2xl:items-center 2xl:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--tb-tx)]">
            {t(locale, 'navDashboard')}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--tb-mu)]">
            <span>
              {scopeBranch === 'all'
                ? t(locale, 'allBranches')
                : isAr
                ? activeBranchObj?.nameAr
                : activeBranchObj?.name}
            </span>
            <span aria-hidden="true">·</span>
            <span>{t(locale, 'businessDayOpen')} ({BUSINESS_DATE})</span>
            <span aria-hidden="true">·</span>
            <span>{t(locale, 'amountsIn')} EGP</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Scope Selector */}
          <label htmlFor="dashboard-branch" className="sr-only">
            {t(locale, 'branchScope')}
          </label>
          <select
            id="dashboard-branch"
            value={scopeBranch}
            onChange={(e) => setScopeBranch(e.target.value)}
            className="min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-xs sm:text-sm font-medium text-[var(--tb-tx)] cursor-pointer"
          >
            <option value="all">{t(locale, 'allBranches')}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {isAr ? b.nameAr : b.name}
              </option>
            ))}
          </select>

          {/* Segmented Date Presets + Calendar Popover */}
          <div className="relative">
            <div className="inline-flex items-center p-1 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)]">
              <Calendar className="h-3.5 w-3.5 text-[var(--tb-mu)] mx-2 shrink-0" />
              {(
                [
                  { id: 'today', label: isAr ? 'اليوم' : 'Today' },
                  { id: 'week', label: isAr ? 'هذا الأسبوع' : 'This Week' },
                  { id: 'all', label: isAr ? 'كل السجل' : 'All History' },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => {
                    setPeriod(btn.id);
                    setShowCalendarPopover(false);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    period === btn.id
                      ? 'bg-emerald-600 text-white'
                      : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
              <button
                type="button"
                aria-expanded={showCalendarPopover}
                onClick={() => setShowCalendarPopover((v) => !v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                  period === 'custom'
                    ? 'bg-emerald-600 text-white'
                    : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                }`}
              >
                <span className={period === 'custom' ? 'font-mono-num' : ''}>
                  {period === 'custom'
                    ? `${customFrom.slice(5)} → ${customTo.slice(5)}`
                    : isAr
                    ? 'نطاق مخصص'
                    : 'Custom Range'}
                </span>
                <ChevronDown className="h-3 w-3" />
              </button>
            </div>

            {showCalendarPopover && (
              <div
                role="dialog"
                aria-label={isAr ? 'منتقي النطاق الزمني' : 'Date range calendar'}
                className="absolute end-0 mt-2 z-40 w-[310px] rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] shadow-2xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>{isAr ? 'ديسمبر ٢٠٢٦' : 'December 2026'}</span>
                  <span className="text-[11px] font-normal text-[var(--tb-mu)]">
                    {pickingEnd
                      ? isAr
                        ? 'اختر تاريخ النهاية'
                        : 'Select end date'
                      : isAr
                      ? 'اختر تاريخ البداية'
                      : 'Select start date'}
                  </span>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[var(--tb-mu)]">
                  {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </div>

                {/* Dec 1, 2026 is Tuesday (offset 2) */}
                <div className="grid grid-cols-7 gap-1">
                  <span />
                  <span />
                  {DEC_2026_DAYS.map((iso) => {
                    const dayNum = Number.parseInt(iso.slice(8), 10);
                    const isEdge = iso === customFrom || iso === customTo;
                    const inRange = iso >= customFrom && iso <= customTo;
                    const isFuture = iso > BUSINESS_DATE;
                    return (
                      <button
                        key={iso}
                        type="button"
                        disabled={isFuture}
                        onClick={() => handleCalendarDayClick(iso)}
                        className={`h-8 rounded-lg font-mono-num text-xs font-semibold transition-colors ${
                          isFuture
                            ? 'opacity-30 cursor-not-allowed'
                            : isEdge
                            ? 'bg-emerald-600 text-white'
                            : inRange
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : 'hover:bg-[var(--tb-s2)] text-[var(--tb-tx)]'
                        }`}
                      >
                        {dayNum}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--tb-ln)]">
                  <div>
                    <label htmlFor="dash-from-date" className="block text-[10px] text-[var(--tb-mu)] mb-0.5">
                      {isAr ? 'من' : 'From'}
                    </label>
                    <input
                      id="dash-from-date"
                      type="date"
                      value={customFrom}
                      max={BUSINESS_DATE}
                      onChange={(e) => {
                        setCustomFrom(e.target.value);
                        setPeriod('custom');
                      }}
                      className="w-full px-2 py-1 rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num text-[11px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="dash-to-date" className="block text-[10px] text-[var(--tb-mu)] mb-0.5">
                      {isAr ? 'إلى' : 'To'}
                    </label>
                    <input
                      id="dash-to-date"
                      type="date"
                      value={customTo}
                      max={BUSINESS_DATE}
                      onChange={(e) => {
                        setCustomTo(e.target.value);
                        setPeriod('custom');
                      }}
                      className="w-full px-2 py-1 rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num text-[11px]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCustomFrom('2026-12-09');
                      setCustomTo(BUSINESS_DATE);
                      setPeriod('custom');
                    }}
                    className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    {isAr ? 'آخر ٤ أيام' : 'Last 4 days'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPeriod('custom');
                      setShowCalendarPopover(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    {isAr ? 'تطبيق' : 'Apply Range'}
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] hover:bg-[var(--tb-s2)] text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isAr ? 'تصدير CSV' : 'Export CSV'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSidePanel((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] hover:bg-[var(--tb-s2)] text-xs font-semibold whitespace-nowrap shrink-0"
          >
            {showSidePanel ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span>{showSidePanel ? (isAr ? 'إخفاء اللوحة الجانبية' : 'Hide Side Panel') : (isAr ? 'إظهار اللوحة الجانبية' : 'Show Side Panel')}</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <section aria-label={isAr ? 'المؤشرات الرئيسية' : 'Key metrics'} className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Hero Net Sales Card */}
        <article className="lg:col-span-5 rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="text-xs font-semibold text-[var(--tb-mu)]">
                {t(locale, 'netSales')}
              </span>
              <div className="mt-2 font-mono-num text-3xl sm:text-4xl font-bold tracking-tight text-[var(--tb-tx)]">
                {formatMoney(metrics.netSalesTotal)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
            >
              <span>{t(locale, 'viewAllOrders')}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-5 pt-4 border-t border-[var(--tb-ln)] flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--tb-mu)]">
            <span>{t(locale, 'paidNonVoid')}: <strong className="font-mono-num text-[var(--tb-tx)]">{metrics.ordersCount}</strong></span>
            <span>{t(locale, 'averageCheck')}: <strong className="font-mono-num text-[var(--tb-tx)]">{formatMoney(metrics.averageCheck)}</strong></span>
          </div>
        </article>

        {/* Secondary KPI Grid */}
        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <article className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-4 flex flex-col justify-between">
            <span className="text-xs text-[var(--tb-mu)]">{t(locale, 'orders')}</span>
            <strong className="mt-2 font-mono-num text-2xl font-bold">{metrics.ordersCount}</strong>
            <span className="mt-2 text-[11px] text-[var(--tb-mu)]">{t(locale, 'paidNonVoid')}</span>
          </article>

          <article className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-4 flex flex-col justify-between">
            <span className="text-xs text-[var(--tb-mu)]">{t(locale, 'averageCheck')}</span>
            <strong className="mt-2 font-mono-num text-2xl font-bold">
              {metrics.averageCheck.toLocaleString('en-US', { maximumFractionDigits: 0 })}
            </strong>
            <span className="mt-2 text-[11px] text-[var(--tb-mu)]">EGP / {isAr ? 'طلب' : 'order'}</span>
          </article>

          <article className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-4 flex flex-col justify-between">
            <span className="text-xs text-[var(--tb-mu)]">{t(locale, 'voidedItems')}</span>
            <strong className="mt-2 font-mono-num text-2xl font-bold text-rose-600 dark:text-rose-400">
              {metrics.voidsTotal.toLocaleString('en-US', { minimumFractionDigits: 0 })}
            </strong>
            <span className="mt-2 text-[11px] text-[var(--tb-mu)]">
              {metrics.voidsCount} {isAr ? 'إلغاء' : metrics.voidsCount === 1 ? 'void' : 'voids'} · {metrics.voidsPercentage.toFixed(1)}%
            </span>
          </article>

          <article className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-4 flex flex-col justify-between">
            <span className="text-xs text-[var(--tb-mu)]">
              {canViewCosts ? t(locale, 'inventoryValue') : t(locale, 'lowStockSkus')}
            </span>
            <strong
              className={`mt-2 font-mono-num text-2xl font-bold ${
                lowStockCount > 0 ? 'text-amber-600 dark:text-amber-400' : ''
              }`}
            >
              {canViewCosts
                ? inventoryValue.toLocaleString('en-US', { maximumFractionDigits: 0 })
                : lowStockCount}
            </strong>
            <span className="mt-2 text-[11px] text-[var(--tb-mu)]">
              {lowStockCount} {isAr ? 'أصناف تحت الحد الأدنى' : 'below par'} · {scopedSkus.length} SKUs
            </span>
          </article>
        </div>
      </section>

      {/* Live Operations Bar */}
      <section
        id="dashboard-live-strip"
        aria-label={t(locale, 'liveOperations')}
        className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] px-5 py-3.5 flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <span className="text-xs text-[var(--tb-mu)] block">{t(locale, 'openOrders')}</span>
            <strong className="font-mono-num text-lg font-bold">{metrics.openOrdersCount}</strong>
          </div>
          <div className="h-7 w-px bg-[var(--tb-ln)] hidden sm:block" />
          <div>
            <span className="text-xs text-[var(--tb-mu)] block">{t(locale, 'activeTables')}</span>
            <strong className="font-mono-num text-lg font-bold">{metrics.activeTablesCount}</strong>
          </div>
          <div className="h-7 w-px bg-[var(--tb-ln)] hidden sm:block" />
          <div>
            <span className="text-xs text-[var(--tb-mu)] block">{t(locale, 'openTills')}</span>
            <strong className="font-mono-num text-lg font-bold text-emerald-600 dark:text-emerald-400">
              {openTillsCount}
            </strong>
          </div>
          {lowStockCount > 0 && (
            <>
              <div className="h-7 w-px bg-[var(--tb-ln)] hidden sm:block" />
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="flex items-center gap-2 text-start hover:opacity-80"
              >
                <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                <div>
                  <span className="text-xs text-[var(--tb-mu)] block">{t(locale, 'lowStockSkus')}</span>
                  <strong className="font-mono-num text-sm font-bold text-amber-600 dark:text-amber-400">
                    {lowStockCount} {isAr ? 'أصناف' : 'items'}
                  </strong>
                </div>
              </button>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {metrics.pendingQrOrdersCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="inline-flex items-center gap-2 px-3.5 min-h-[40px] rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/25 transition-colors whitespace-nowrap"
            >
              <QrCode className="h-4 w-4" />
              <span>
                {metrics.pendingQrOrdersCount} {t(locale, 'pendingQrOrders')}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('tables')}
            className="px-3.5 min-h-[40px] rounded-xl border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-xs font-semibold whitespace-nowrap"
          >
            {t(locale, 'navTables')}
          </button>
        </div>
      </section>

      {/* Main Analytics Grid */}
      <div className={`grid grid-cols-1 ${showSidePanel ? 'xl:grid-cols-12' : ''} gap-6`}>
        {/* Left/Center Main Analytics Column */}
        <div className={`${showSidePanel ? 'xl:col-span-8' : ''} space-y-6`}>
          {/* Hourly Sales Interactive Chart */}
          <article className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="text-base font-bold text-[var(--tb-tx)]">
                  {t(locale, 'salesByHour')}
                </h2>
                <p className="text-xs text-[var(--tb-mu)] mt-0.5">
                  {isAr ? 'أداء المبيعات حسب ساعة الخدمة' : 'Service rhythm across operating hours'}
                </p>
              </div>
              {hoveredPoint && (
                <div className="text-end">
                  <span className="text-xs text-[var(--tb-mu)]">{hoveredPoint.label}</span>
                  <div className="font-mono-num text-sm font-bold text-emerald-600 dark:text-emerald-400">
                    {formatMoney(hoveredPoint.amount)}
                  </div>
                </div>
              )}
            </div>

            <div className="overflow-x-auto pb-1">
              <div className="min-w-[560px] h-[210px] flex items-end gap-2 pt-4">
                {metrics.hourlySales.map((point) => (
                  <button
                    key={point.hour}
                    type="button"
                    onMouseEnter={() => setHoveredHour(point.hour)}
                    onFocus={() => setHoveredHour(point.hour)}
                    onClick={() => setHoveredHour(point.hour)}
                    className="group flex-1 h-full flex flex-col items-center justify-end gap-2 focus:outline-none"
                    aria-label={`${point.label}: ${formatMoney(point.amount)}`}
                  >
                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        style={{ height: `${point.heightPercent}%` }}
                        className={`w-full max-w-[28px] rounded-t-lg transition-all duration-200 ${
                          point.isPeak
                            ? 'bg-emerald-500 group-hover:bg-emerald-400'
                            : point.amount > 0
                            ? 'bg-emerald-600/35 dark:bg-emerald-500/35 group-hover:bg-emerald-500/70'
                            : 'bg-[var(--tb-s2)]'
                        }`}
                      />
                    </div>
                    <span className="font-mono-num text-[11px] text-[var(--tb-mu)] group-hover:text-[var(--tb-tx)]">
                      {point.label.slice(0, 2)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </article>

          {/* Order Type Analysis Table */}
          <article id="dashboard-order-types" className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--tb-ln)] flex items-center justify-between">
              <h2 className="text-base font-bold">{t(locale, 'orderTypeAnalysis')}</h2>
              <span className="text-xs text-[var(--tb-mu)]">{metrics.ordersCount} {t(locale, 'orders')}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--tb-s2)]/60 text-xs text-[var(--tb-mu)]">
                  <tr>
                    <th className="text-start font-semibold px-5 py-3">{isAr ? 'نوع الطلب' : 'Order type'}</th>
                    <th className="text-end font-semibold px-4 py-3">{t(locale, 'orders')}</th>
                    <th className="text-end font-semibold px-4 py-3">{isAr ? 'الحصة' : 'Share'}</th>
                    <th className="text-end font-semibold px-4 py-3">{t(locale, 'netSales')}</th>
                    <th className="text-end font-semibold px-5 py-3">{isAr ? 'متوسط الطلب' : 'Average sale'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--tb-ln)]">
                  {metrics.orderTypeAnalysis.map((row) => (
                    <tr key={row.orderType} className="hover:bg-[var(--tb-s2)]/40 transition-colors">
                      <td className="px-5 py-3 font-semibold text-[var(--tb-tx)]">
                        {orderTypeLabel(row.orderType)}
                      </td>
                      <td className="px-4 py-3 text-end font-mono-num">{row.orderCount}</td>
                      <td className="px-4 py-3 text-end font-mono-num text-[var(--tb-mu)]">
                        {row.ordersPercentage.toFixed(1)}%
                      </td>
                      <td className="px-4 py-3 text-end font-mono-num font-semibold">
                        {formatMoney(row.salesTotal)}
                      </td>
                      <td className="px-5 py-3 text-end font-mono-num text-[var(--tb-mu)]">
                        {formatMoney(row.averageSale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>

          {/* Recent Sales */}
          <article id="dashboard-recent-sales" className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--tb-ln)] flex items-center justify-between">
              <h2 className="text-base font-bold">{t(locale, 'recentSales')}</h2>
              <button
                type="button"
                onClick={() => onNavigate('orders')}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                {t(locale, 'viewAllOrders')}
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--tb-s2)]/60 text-xs text-[var(--tb-mu)]">
                  <tr>
                    <th className="text-start font-semibold px-5 py-3">{isAr ? 'الفاتورة' : 'Invoice'}</th>
                    <th className="text-start font-semibold px-4 py-3">{isAr ? 'الوقت' : 'Time'}</th>
                    <th className="text-start font-semibold px-4 py-3">{isAr ? 'الكاشير' : 'Cashier'}</th>
                    <th className="text-start font-semibold px-4 py-3">{isAr ? 'النوع' : 'Type'}</th>
                    <th className="text-end font-semibold px-5 py-3">{t(locale, 'total')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--tb-ln)]">
                  {metrics.recentSales.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-8 text-center text-sm text-[var(--tb-mu)]">
                        {isAr ? 'لا توجد مبيعات في هذه الفترة.' : 'No recent sales for this period.'}
                      </td>
                    </tr>
                  ) : (
                    metrics.recentSales.map((sale) => (
                      <tr key={sale.id} className="hover:bg-[var(--tb-s2)]/40 transition-colors">
                        <td className="px-5 py-3">
                          <button
                            type="button"
                            onClick={() => onOpenOrderDetail(sale.id)}
                            className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                          >
                            {sale.invoiceNumber ?? sale.orderNumber}
                          </button>
                        </td>
                        <td className="px-4 py-3 font-mono-num text-[var(--tb-mu)]">
                          {sale.createdAt.slice(11, 16)}
                        </td>
                        <td className="px-4 py-3">{sale.waiterName}</td>
                        <td className="px-4 py-3 text-[var(--tb-mu)]">
                          {orderTypeLabel(sale.orderType)}
                          {sale.tableName ? ` · ${sale.tableName}` : ''}
                        </td>
                        <td className="px-5 py-3 text-end font-mono-num font-semibold">
                          {formatMoney(sale.netTotal)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </article>
        </div>

        {/* Hideable Right-hand Analytics Panel (Top 10 Products, Payments, Cash Variance) */}
        {showSidePanel && (
          <div className="xl:col-span-4 space-y-6">
            {/* Top 10 Products */}
            <article className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold">{t(locale, 'topProducts')}</h2>
                <span className="text-xs text-[var(--tb-mu)]">{isAr ? 'بالكمية' : 'By qty'}</span>
              </div>
              <div className="space-y-3">
                {metrics.topProducts.length === 0 ? (
                  <p className="text-sm text-[var(--tb-mu)] py-4 text-center">
                    {isAr ? 'لا توجد مبيعات أصناف.' : 'No product sales in this period.'}
                  </p>
                ) : (
                  metrics.topProducts.map((item, idx) => (
                    <div
                      key={item.menuItemId}
                      className="flex items-center justify-between gap-3 py-1.5 border-b last:border-b-0 border-[var(--tb-ln)]/60"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono-num text-xs font-bold text-[var(--tb-mu)] w-5 shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[var(--tb-tx)] truncate">
                            {isAr ? item.nameAr : item.name}
                          </div>
                          <div className="text-xs text-[var(--tb-mu)] font-mono-num">
                            {item.soldQty} {t(locale, 'sold')}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-num text-sm font-semibold text-[var(--tb-tx)] shrink-0">
                        {formatMoney(item.netSales)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </article>

            {/* Payment Breakdown */}
            <article className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-5">
              <h2 className="text-base font-bold mb-4">{t(locale, 'paymentMix')}</h2>
              <div className="space-y-4">
                {metrics.paymentMix.map((pm) => {
                  const meta = paymentMethodMeta(pm.method);
                  const Icon = meta.icon;
                  return (
                    <div key={pm.method} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-2 font-medium text-[var(--tb-tx)]">
                          <Icon className="h-3.5 w-3.5 text-[var(--tb-mu)]" />
                          {meta.label}
                        </span>
                        <span className="font-mono-num font-semibold">
                          {formatMoney(pm.amount)} · {pm.sharePercent.toFixed(0)}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--tb-s2)] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${meta.barClass}`}
                          style={{ width: `${pm.sharePercent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </article>

            {/* Closed Till Cash Variance */}
            <article className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold">{t(locale, 'closedTillVariance')}</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('finance')}
                  className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  {t(locale, 'viewAllTills')}
                </button>
              </div>
              <div className="space-y-3">
                {varianceSummary.rows.length === 0 ? (
                  <p className="text-sm text-[var(--tb-mu)] py-2">
                    {isAr ? 'لا توجد خزائن مغلقة.' : 'No closed tills recorded.'}
                  </p>
                ) : (
                  varianceSummary.rows.map(({ session, variance }) => (
                    <div
                      key={session.id}
                      className="flex items-center justify-between gap-2 py-2 border-b last:border-b-0 border-[var(--tb-ln)]/60"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--tb-tx)] truncate">
                          {session.cashboxName} · {session.openedBy}
                        </div>
                        <div className="text-[11px] text-[var(--tb-mu)] font-mono-num">
                          {session.businessDate}
                        </div>
                      </div>
                      <span
                        className={`font-mono-num text-xs font-semibold ${
                          variance.direction === 'BALANCED'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : variance.direction === 'SHORT'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {variance.direction === 'BALANCED'
                          ? t(locale, 'balanced')
                          : `${variance.direction === 'OVER' ? '+' : '-'}${formatMoney(
                              variance.varianceAmount
                            )}`}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </article>
          </div>
        )}
      </div>
    </div>
  );
};
