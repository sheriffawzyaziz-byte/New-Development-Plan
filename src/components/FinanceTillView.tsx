import React, { useMemo, useState } from 'react';
import {
  Landmark,
  Unlock,
  AlertTriangle,
  PlusCircle,
  RotateCcw,
  Percent,
  Download,
  ShieldCheck,
} from 'lucide-react';
import type {
  Branch,
  CashierUser,
  Locale,
  RestaurantOrder,
  TillOperation,
  TillSession,
} from '../types/tallybox';
import {
  buildOrdersCsv,
  computeOperationalReports,
  computeTillTotals,
  computeTillVariance,
  formatMoney,
} from '../lib/tallyboxEngine';
import { BUSINESS_DATE } from '../data/seedData';

interface FinanceTillViewProps {
  locale: Locale;
  activeBranchId: string;
  branches: Branch[];
  activeCashier: CashierUser;
  tillSessions: TillSession[];
  orders: RestaurantOrder[];
  openOrdersForBranch: RestaurantOrder[];
  onOpenNewTill: (cashboxName: string, openingAmount: number) => void;
  onRecordTillOperation: (
    tillId: string,
    opType: TillOperation['type'],
    amount: number,
    notes: string
  ) => void;
  onCloseTill: (tillId: string, countedCash: number) => void;
  onOpenOrderDetail: (orderId: string) => void;
}

type FinanceTab = 'till' | 'returns_voids' | 'discounts';

export const FinanceTillView: React.FC<FinanceTillViewProps> = ({
  locale,
  activeBranchId,
  branches,
  activeCashier,
  tillSessions,
  orders,
  openOrdersForBranch,
  onOpenNewTill,
  onRecordTillOperation,
  onCloseTill,
  onOpenOrderDetail,
}) => {
  const isAr = locale === 'ar';

  const [activeTab, setActiveTab] = useState<FinanceTab>('till');
  const [reportScope, setReportScope] = useState<string>(activeBranchId);
  const [fromDate, setFromDate] = useState<string>('2026-12-06');
  const [toDate, setToDate] = useState<string>(BUSINESS_DATE);

  const branchTills = useMemo(
    () => tillSessions.filter((t) => t.branchId === activeBranchId),
    [tillSessions, activeBranchId]
  );

  const activeTill = branchTills.find((t) => t.status === 'open') ?? null;
  const closedTills = branchTills.filter((t) => t.status === 'closed');

  const [newCashboxName, setNewCashboxName] = useState('Main Register #1');
  const [newOpeningFloat, setNewOpeningFloat] = useState('2500');

  const [opType, setOpType] = useState<'pay_in' | 'pay_out' | 'cash_drop'>('pay_in');
  const [opAmount, setOpAmount] = useState('');
  const [opNotes, setOpNotes] = useState('');
  const [drawerNotes, setDrawerNotes] = useState('');
  const [countedCashInput, setCountedCashInput] = useState('');

  const activeTotals = useMemo(
    () => (activeTill ? computeTillTotals(activeTill) : null),
    [activeTill]
  );

  const reports = useMemo(
    () => computeOperationalReports(orders, reportScope, fromDate || undefined, toDate || undefined),
    [orders, reportScope, fromDate, toDate]
  );

  const handleExportAuditCsv = () => {
    const csv = buildOrdersCsv(orders, reportScope, fromDate || undefined, toDate || undefined);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tallybox-audit-${reportScope}-${fromDate || 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenTillSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number.parseFloat(newOpeningFloat) || 0;
    if (amount < 0 || !newCashboxName.trim()) return;
    onOpenNewTill(newCashboxName.trim(), amount);
  };

  const handleOperationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTill) return;
    const amount = Number.parseFloat(opAmount);
    if (!Number.isFinite(amount) || amount <= 0) return;
    onRecordTillOperation(activeTill.id, opType, amount, opNotes.trim() || opType);
    setOpAmount('');
    setOpNotes('');
  };

  const handleDrawerOpen = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTill) return;
    onRecordTillOperation(
      activeTill.id,
      'drawer_open',
      0,
      drawerNotes.trim() || 'Manual drawer check'
    );
    setDrawerNotes('');
  };

  const handleCloseTillSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTill || openOrdersForBranch.length > 0) return;
    const counted = Number.parseFloat(countedCashInput);
    if (!Number.isFinite(counted) || counted < 0) return;
    onCloseTill(activeTill.id, counted);
    setCountedCashInput('');
  };

  return (
    <div className="space-y-6">
      {/* Header + Workspace Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {isAr ? 'الخزينة والتقارير المالية' : 'Till, Cash & Financial Reports'}
          </h1>
          <p className="mt-1 text-xs text-[var(--tb-mu)]">
            {isAr
              ? 'إدارة وردية الخزينة، وتقارير المرتجعات والإلغاءات، ومراجعة الخصومات المعدلة.'
              : 'Manage shift register reconciliation, returns & voids audit, and modified discounts.'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label={isAr ? 'أقسام المالية والتقارير' : 'Finance and report tabs'}
          className="inline-flex items-center gap-1 p-1 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] overflow-x-auto self-start lg:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'till'}
            onClick={() => setActiveTab('till')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'till'
                ? 'bg-emerald-600 text-white'
                : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
            }`}
          >
            <Landmark className="h-3.5 w-3.5" />
            <span>{isAr ? 'الخزينة والورديات' : 'Shift Till & Drawer'}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'returns_voids'}
            onClick={() => setActiveTab('returns_voids')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'returns_voids'
                ? 'bg-emerald-600 text-white'
                : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{isAr ? 'المرتجعات والإلغاءات' : 'Returns & Voids'}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'discounts'}
            onClick={() => setActiveTab('discounts')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'discounts'
                ? 'bg-emerald-600 text-white'
                : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
            }`}
          >
            <Percent className="h-3.5 w-3.5" />
            <span>{isAr ? 'الخصومات المعدلة' : 'Discounts & Audit'}</span>
          </button>
        </div>
      </div>

      {activeTab === 'till' ? (
        /* ========================== SHIFT TILL & DRAWER ========================== */
        <>
          {activeTill && activeTotals ? (
            <div className="space-y-6">
              <section className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--tb-ln)]">
                  <div className="flex items-center gap-3">
                    <span className="h-10 w-10 rounded-xl bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <Landmark className="h-5 w-5" />
                    </span>
                    <div>
                      <h2 className="text-base font-bold">
                        {activeTill.cashboxName} ·{' '}
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {isAr ? 'مفتوحة' : 'OPEN'}
                        </span>
                      </h2>
                      <p className="text-xs text-[var(--tb-mu)]">
                        {activeTill.openedBy} · {activeTill.businessDate}
                      </p>
                    </div>
                  </div>

                  <div className="text-end">
                    <span className="text-xs text-[var(--tb-mu)] block">
                      {isAr ? 'النقدية المتوقعة بالدرج' : 'Expected cash in drawer'}
                    </span>
                    <strong className="font-mono-num text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                      {formatMoney(activeTotals.expectedCash)}
                    </strong>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                  <div>
                    <span className="text-xs text-[var(--tb-mu)] block">
                      {isAr ? 'رصيد الافتتاح' : 'Opening float'}
                    </span>
                    <strong className="font-mono-num text-base font-bold">
                      {formatMoney(activeTill.openingAmount)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--tb-mu)] block">
                      {isAr ? 'صافي المبيعات النقدية' : 'Net cash sales'}
                    </span>
                    <strong className="font-mono-num text-base font-bold">
                      {formatMoney(activeTotals.netCashPayments)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--tb-mu)] block">
                      {isAr ? 'إيداع / صرف' : 'Pay-ins / Pay-outs'}
                    </span>
                    <strong className="font-mono-num text-base font-bold">
                      +{activeTotals.payIns.toFixed(0)} / -{activeTotals.payOuts.toFixed(0)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--tb-mu)] block">
                      {isAr ? 'ترحيل للخزينة' : 'Cash drops'}
                    </span>
                    <strong className="font-mono-num text-base font-bold">
                      {formatMoney(activeTotals.cashDrops)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--tb-mu)] block">
                      {isAr ? 'فتح الدرج يدوياً' : 'Manual drawer opens'}
                    </span>
                    <strong className="font-mono-num text-base font-bold">
                      {activeTotals.manualDrawerOpens}
                    </strong>
                  </div>
                </div>
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-5 space-y-5">
                  <h3 className="text-base font-bold">
                    {isAr ? 'عمليات الخزينة والدرج' : 'Till Operations & Drawer'}
                  </h3>

                  <form onSubmit={handleOperationSubmit} className="space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'pay_in', label: isAr ? 'إيداع نقدي' : 'Pay in' },
                          { id: 'pay_out', label: isAr ? 'مصروف / صرف' : 'Pay out' },
                          { id: 'cash_drop', label: isAr ? 'توريد خزينة' : 'Cash drop' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setOpType(opt.id)}
                          className={`min-h-[40px] rounded-xl border text-xs font-semibold transition-colors ${
                            opType === opt.id
                              ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                              : 'border-[var(--tb-ln)] hover:bg-[var(--tb-s2)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        value={opAmount}
                        onChange={(e) => setOpAmount(e.target.value)}
                        placeholder={isAr ? 'المبلغ (EGP)' : 'Amount (EGP)'}
                        aria-label={isAr ? 'المبلغ' : 'Operation amount'}
                        className="min-h-[42px] px-3.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num text-sm"
                      />
                      <input
                        type="text"
                        value={opNotes}
                        onChange={(e) => setOpNotes(e.target.value)}
                        placeholder={isAr ? 'البيان / السبب' : 'Reason / notes'}
                        aria-label={isAr ? 'البيان' : 'Operation notes'}
                        className="min-h-[42px] px-3.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-sm"
                      />
                    </div>

                    <button
                      type="submit"
                      className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <PlusCircle className="h-4 w-4" />
                      <span>{isAr ? 'تسجيل العملية' : 'Record operation'}</span>
                    </button>
                  </form>

                  <form
                    onSubmit={handleDrawerOpen}
                    className="pt-4 border-t border-[var(--tb-ln)] flex flex-col sm:flex-row gap-2"
                  >
                    <input
                      type="text"
                      value={drawerNotes}
                      onChange={(e) => setDrawerNotes(e.target.value)}
                      placeholder={isAr ? 'سبب فتح الدرج يدوياً' : 'Manual drawer open reason'}
                      className="flex-1 min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] px-3.5 rounded-xl border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Unlock className="h-3.5 w-3.5" />
                      <span>{isAr ? 'تسجيل فتح الدرج' : 'Record drawer open'}</span>
                    </button>
                  </form>
                </section>

                <section className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-5 space-y-4">
                  <h3 className="text-base font-bold">
                    {isAr ? 'جرد وإغلاق الخزينة' : 'Close Till Reconciliation'}
                  </h3>
                  <p className="text-xs text-[var(--tb-mu)]">
                    {isAr
                      ? 'النقدية المتوقعة = الافتتاح + المبيعات النقدية − المرتجعات + الإيداعات − المصروفات − التوريدات.'
                      : 'Expected cash = opening + cash sales − refunds + pay-ins − pay-outs − cash drops.'}
                  </p>

                  {openOrdersForBranch.length > 0 && (
                    <div
                      role="alert"
                      className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200"
                    >
                      <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold">
                          {openOrdersForBranch.length}{' '}
                          {isAr
                            ? 'طلبات مفتوحة تمنع إغلاق الخزينة'
                            : 'open order(s) must be settled or voided before closing'}
                        </div>
                        <div className="mt-1 font-mono-num">
                          {openOrdersForBranch.map((o) => o.orderNumber).join(' · ')}
                        </div>
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleCloseTillSubmit} className="space-y-3">
                    <div>
                      <label htmlFor="counted-cash-input" className="block text-xs font-semibold mb-1.5">
                        {isAr ? 'النقدية الفعلية المعدودة (EGP)' : 'Actual counted cash (EGP)'}
                      </label>
                      <input
                        id="counted-cash-input"
                        type="number"
                        step="0.01"
                        min="0"
                        value={countedCashInput}
                        onChange={(e) => setCountedCashInput(e.target.value)}
                        placeholder={activeTotals.expectedCash.toFixed(2)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num text-base font-bold"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={openOrdersForBranch.length > 0 || !countedCashInput}
                      className="w-full min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-sm font-semibold"
                    >
                      {isAr ? 'إغلاق الوردية وترحيل الفرق' : 'Close Till & Post Variance'}
                    </button>
                  </form>
                </section>
              </div>
            </div>
          ) : (
            <section className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-6 max-w-lg space-y-4">
              <h2 className="text-base font-bold">
                {isAr ? 'فتح وردية خزينة جديدة' : 'Open New Register Till'}
              </h2>
              <form onSubmit={handleOpenTillSubmit} className="space-y-4">
                <div>
                  <label htmlFor="new-cashbox-name" className="block text-xs font-semibold mb-1">
                    {isAr ? 'اسم الخزينة / الدرج' : 'Cashbox / register name'}
                  </label>
                  <input
                    id="new-cashbox-name"
                    type="text"
                    value={newCashboxName}
                    onChange={(e) => setNewCashboxName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="new-opening-float" className="block text-xs font-semibold mb-1">
                    {isAr ? 'عهدة البداية (EGP)' : 'Opening float (EGP)'}
                  </label>
                  <input
                    id="new-opening-float"
                    type="number"
                    step="0.01"
                    value={newOpeningFloat}
                    onChange={(e) => setNewOpeningFloat(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num text-sm font-bold"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!activeCashier.canOpenTill}
                  className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
                >
                  {isAr ? 'بدء الوردية' : 'Open Till Session'}
                </button>
              </form>
            </section>
          )}

          {/* Closed Tills Report Table */}
          <section className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--tb-ln)]">
              <h2 className="text-base font-bold">
                {isAr ? 'سجل الخزائن المغلقة' : 'Closed Tills Report'}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--tb-s2)]/60 text-xs text-[var(--tb-mu)]">
                  <tr>
                    <th className="text-start font-semibold px-5 py-3">
                      {isAr ? 'التاريخ' : 'Business date'}
                    </th>
                    <th className="text-start font-semibold px-4 py-3">
                      {isAr ? 'الخزينة / الكاشير' : 'Cashbox / Cashier'}
                    </th>
                    <th className="text-end font-semibold px-4 py-3">
                      {isAr ? 'المتوقع' : 'Expected'}
                    </th>
                    <th className="text-end font-semibold px-4 py-3">
                      {isAr ? 'الفعلي' : 'Counted'}
                    </th>
                    <th className="text-end font-semibold px-5 py-3">
                      {isAr ? 'الفرق' : 'Variance'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--tb-ln)]">
                  {closedTills.map((till) => {
                    const v = computeTillVariance(till);
                    return (
                      <tr key={till.id} className="hover:bg-[var(--tb-s2)]/40">
                        <td className="px-5 py-3 font-mono-num text-xs">{till.businessDate}</td>
                        <td className="px-4 py-3 font-medium">
                          {till.cashboxName} · {till.openedBy}
                        </td>
                        <td className="px-4 py-3 text-end font-mono-num">
                          {formatMoney(v.expectedCash)}
                        </td>
                        <td className="px-4 py-3 text-end font-mono-num">
                          {formatMoney(till.countedClosingAmount ?? 0)}
                        </td>
                        <td className="px-5 py-3 text-end font-mono-num font-bold">
                          <span
                            className={
                              v.direction === 'BALANCED'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : v.direction === 'SHORT'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }
                          >
                            {v.direction === 'BALANCED'
                              ? 'BALANCED'
                              : `${v.direction} ${formatMoney(v.varianceAmount)}`}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        /* ========================== REPORTS FILTER BAR + CONTENT ========================== */
        <div className="space-y-6">
          <section className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={reportScope}
                onChange={(e) => setReportScope(e.target.value)}
                aria-label={isAr ? 'الفرع' : 'Report branch'}
                className="min-h-[40px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs font-semibold"
              >
                <option value="all">{isAr ? 'جميع الفروع' : 'All branches'}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {isAr ? b.nameAr : b.name}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2">
                <label htmlFor="rep-from" className="text-xs text-[var(--tb-mu)]">
                  {isAr ? 'من' : 'From'}
                </label>
                <input
                  id="rep-from"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="min-h-[40px] px-2.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num text-xs"
                />
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="rep-to" className="text-xs text-[var(--tb-mu)]">
                  {isAr ? 'إلى' : 'To'}
                </label>
                <input
                  id="rep-to"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="min-h-[40px] px-2.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num text-xs"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setFromDate(BUSINESS_DATE);
                  setToDate(BUSINESS_DATE);
                }}
                className="min-h-[38px] px-3 rounded-xl border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-xs font-semibold"
              >
                {isAr ? 'اليوم فقط' : 'Today'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setFromDate('2026-12-06');
                  setToDate(BUSINESS_DATE);
                }}
                className="min-h-[38px] px-3 rounded-xl border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-xs font-semibold"
              >
                {isAr ? 'آخر ٧ أيام' : 'Last 7 Days'}
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportAuditCsv}
              className="min-h-[40px] px-3.5 rounded-xl border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isAr ? 'تصدير CSV' : 'Export CSV'}</span>
            </button>
          </section>

          {activeTab === 'returns_voids' ? (
            <div className="space-y-6">
              {/* Returns & Voids KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <article className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-4">
                  <span className="text-xs text-[var(--tb-mu)]">
                    {isAr ? 'إجمالي المرتجعات' : 'Returns total'}
                  </span>
                  <div className="mt-1.5 font-mono-num text-xl font-bold text-rose-600 dark:text-rose-400">
                    {formatMoney(reports.returnsTotal)}
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--tb-mu)] font-mono-num">
                    {reports.returns.length} {isAr ? 'فواتير مرتجعة' : 'returned orders'}
                  </div>
                </article>

                <article className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-4">
                  <span className="text-xs text-[var(--tb-mu)]">
                    {isAr ? 'إجمالي الإلغاءات (قبل الضريبة)' : 'Voided items & orders'}
                  </span>
                  <div className="mt-1.5 font-mono-num text-xl font-bold text-amber-600 dark:text-amber-400">
                    {formatMoney(reports.voidsTotal)}
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--tb-mu)] font-mono-num">
                    {reports.voids.length} {isAr ? 'عملية إلغاء' : 'void events'}
                  </div>
                </article>

                <article className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-4">
                  <span className="text-xs text-[var(--tb-mu)]">
                    {isAr ? 'صافي المبيعات المحصلة' : 'Net paid sales'}
                  </span>
                  <div className="mt-1.5 font-mono-num text-xl font-bold text-emerald-600 dark:text-emerald-400">
                    {formatMoney(reports.netPaidSales)}
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--tb-mu)] font-mono-num">
                    {reports.paidOrdersCount} {isAr ? 'فاتورة مدفوعة' : 'paid orders'}
                  </div>
                </article>

                <article className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-4">
                  <span className="text-xs text-[var(--tb-mu)]">
                    {isAr ? 'نسبة المرتجعات والإلغاءات' : 'Return + void rate'}
                  </span>
                  <div className="mt-1.5 font-mono-num text-xl font-bold">
                    {reports.netPaidSales > 0
                      ? (
                          ((reports.returnsTotal + reports.voidsTotal) / reports.netPaidSales) *
                          100
                        ).toFixed(1)
                      : '0.0'}
                    %
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--tb-mu)]">
                    {isAr ? 'مقابل صافي المبيعات' : 'vs. net paid sales'}
                  </div>
                </article>
              </div>

              {/* Returns Ledger Table */}
              <section className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] overflow-hidden">
                <div className="px-5 py-4 border-b border-[var(--tb-ln)] flex items-center justify-between">
                  <h2 className="text-base font-bold">
                    {isAr ? 'سجل المرتجعات (Returns)' : 'Order Returns Ledger'}
                  </h2>
                  <span className="text-xs font-mono-num text-[var(--tb-mu)]">
                    {reports.returns.length} {isAr ? 'سجل' : 'records'}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-[var(--tb-s2)]/60 text-xs text-[var(--tb-mu)]">
                      <tr>
                        <th className="text-start font-semibold px-5 py-3">
                          {isAr ? 'الطلب / الفاتورة' : 'Order / Invoice'}
                        </th>
                        <th className="text-start font-semibold px-4 py-3">
                          {isAr ? 'وقت الاسترجاع' : 'Returned At'}
                        </th>
                        <th className="text-start font-semibold px-4 py-3">
                          {isAr ? 'السبب' : 'Reason'}
                        </th>
                        <th className="text-start font-semibold px-4 py-3">
                          {isAr ? 'الطريقة / الاعتماد' : 'Method / Approved By'}
                        </th>
                        <th className="text-end font-semibold px-5 py-3">
                          {isAr ? 'المبلغ المسترد' : 'Refund Amount'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--tb-ln)]">
                      {reports.returns.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-5 py-8 text-center text-sm text-[var(--tb-mu)]">
                            {isAr ? 'لا توجد مرتجعات في هذه الفترة.' : 'No order returns in this date range.'}
                          </td>
                        </tr>
                      ) : (
                        reports.returns.map((row) => (
                          <tr key={row.orderId} className="hover:bg-[var(--tb-s2)]/40">
                            <td className="px-5 py-3.5">
                              <button
                                type="button"
                                onClick={() => onOpenOrderDetail(row.orderId)}
                                className="font-mono-num font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                              >
                                {row.orderNumber}
                              </button>
                              {row.invoiceNumber && (
                                <div className="text-[11px] text-[var(--tb-mu)] font-mono-num">
                                  {row.invoiceNumber}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3.5 font-mono-num text-xs text-[var(--tb-mu)]">
                              {row.returnedAt.slice(0, 10)} · {row.returnedAt.slice(11, 16)}
                            </td>
                            <td className="px-4 py-3.5 text-xs">{row.reason}</td>
                            <td className="px-4 py-3.5 text-xs text-[var(--tb-mu)] capitalize">
                              {row.method} · {row.approvedBy}
                            </td>
                            <td className="px-5 py-3.5 text-end font-mono-num font-bold text-rose-600 dark:text-rose-400">
                              -{formatMoney(row.refundAmount)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Voids Ledger Table */}
              <section className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] overflow-hidden">
                <div className="px-5 py-4 border-b border-[var(--tb-ln)] flex items-center justify-between">
                  <h2 className="text-base font-bold">
                    {isAr ? 'سجل الإلغاءات (Voids)' : 'Voided Items & Cancelled Orders'}
                  </h2>
                  <span className="text-xs font-mono-num text-[var(--tb-mu)]">
                    {reports.voids.length} {isAr ? 'سجل' : 'records'}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-[var(--tb-s2)]/60 text-xs text-[var(--tb-mu)]">
                      <tr>
                        <th className="text-start font-semibold px-5 py-3">
                          {isAr ? 'الطلب' : 'Order'}
                        </th>
                        <th className="text-start font-semibold px-4 py-3">
                          {isAr ? 'الصنف / النطاق' : 'Item / Scope'}
                        </th>
                        <th className="text-start font-semibold px-4 py-3">
                          {isAr ? 'السبب / الملاحظة' : 'Reason / Note'}
                        </th>
                        <th className="text-start font-semibold px-4 py-3">
                          {isAr ? 'المسؤول' : 'Cashier'}
                        </th>
                        <th className="text-end font-semibold px-5 py-3">
                          {isAr ? 'القيمة' : 'Void Value'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--tb-ln)]">
                      {reports.voids.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-5 py-8 text-center text-sm text-[var(--tb-mu)]">
                            {isAr ? 'لا توجد إلغاءات في هذه الفترة.' : 'No void events in this date range.'}
                          </td>
                        </tr>
                      ) : (
                        reports.voids.map((row) => (
                          <tr key={row.id} className="hover:bg-[var(--tb-s2)]/40">
                            <td className="px-5 py-3.5">
                              <button
                                type="button"
                                onClick={() => onOpenOrderDetail(row.orderId)}
                                className="font-mono-num font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                              >
                                {row.orderNumber}
                              </button>
                              <div className="text-[11px] text-[var(--tb-mu)] font-mono-num">
                                {row.createdAt.slice(0, 10)} · {row.createdAt.slice(11, 16)}
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="font-semibold">
                                {row.quantity}× {isAr ? row.itemNameAr : row.itemName}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-xs text-[var(--tb-mu)]">{row.note}</td>
                            <td className="px-4 py-3.5 text-xs">{row.waiterName}</td>
                            <td className="px-5 py-3.5 text-end font-mono-num font-bold text-amber-600 dark:text-amber-400">
                              {formatMoney(row.amount)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          ) : (
            /* ========================== MODIFIED DISCOUNTS & AUDIT ========================== */
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <article className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-4">
                  <span className="text-xs text-[var(--tb-mu)]">
                    {isAr ? 'إجمالي الخصومات الممنوحة' : 'Total discounts granted'}
                  </span>
                  <div className="mt-1.5 font-mono-num text-xl font-bold text-emerald-600 dark:text-emerald-400">
                    {formatMoney(reports.discountsTotal)}
                  </div>
                </article>
                <article className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-4">
                  <span className="text-xs text-[var(--tb-mu)]">
                    {isAr ? 'الطلبات ذات الخصومات' : 'Discounted orders'}
                  </span>
                  <div className="mt-1.5 font-mono-num text-xl font-bold">
                    {reports.discounts.length}
                  </div>
                </article>
                <article className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-4">
                  <span className="text-xs text-[var(--tb-mu)]">
                    {isAr ? 'خصومات مقيدة بموافقة مدير' : 'Restricted / Manager-approved'}
                  </span>
                  <div className="mt-1.5 font-mono-num text-xl font-bold text-amber-600 dark:text-amber-400">
                    {reports.discounts.filter((d) => d.isRestricted).length}
                  </div>
                </article>
              </div>

              <section className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] overflow-hidden">
                <div className="px-5 py-4 border-b border-[var(--tb-ln)] flex items-center justify-between">
                  <h2 className="text-base font-bold">
                    {isAr ? 'سجل الخصومات والمراجعات' : 'Modified & Approved Discounts Audit'}
                  </h2>
                  <span className="text-xs font-mono-num text-[var(--tb-mu)]">
                    {reports.discounts.length} {isAr ? 'طلب' : 'orders'}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-[var(--tb-s2)]/60 text-xs text-[var(--tb-mu)]">
                      <tr>
                        <th className="text-start font-semibold px-5 py-3">
                          {isAr ? 'الطلب / الفاتورة' : 'Order / Invoice'}
                        </th>
                        <th className="text-start font-semibold px-4 py-3">
                          {isAr ? 'نوع الخصم' : 'Discount Rule'}
                        </th>
                        <th className="text-end font-semibold px-4 py-3">
                          {isAr ? 'قبل الخصم' : 'Subtotal'}
                        </th>
                        <th className="text-end font-semibold px-4 py-3">
                          {isAr ? 'قيمة الخصم' : 'Discount'}
                        </th>
                        <th className="text-end font-semibold px-4 py-3">
                          {isAr ? 'صافي الفاتورة' : 'Net Total'}
                        </th>
                        <th className="text-start font-semibold px-5 py-3">
                          {isAr ? 'الكاشير / الاعتماد' : 'Cashier / Approval'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--tb-ln)]">
                      {reports.discounts.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-5 py-8 text-center text-sm text-[var(--tb-mu)]">
                            {isAr ? 'لا توجد خصومات في هذه الفترة.' : 'No discounts applied in this date range.'}
                          </td>
                        </tr>
                      ) : (
                        reports.discounts.map((row) => (
                          <tr key={row.orderId} className="hover:bg-[var(--tb-s2)]/40">
                            <td className="px-5 py-3.5">
                              <button
                                type="button"
                                onClick={() => onOpenOrderDetail(row.orderId)}
                                className="font-mono-num font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                              >
                                {row.orderNumber}
                              </button>
                              <div className="text-[11px] text-[var(--tb-mu)] font-mono-num">
                                {row.createdAt.slice(0, 10)} · {row.invoiceNumber ?? 'Open'}
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="font-semibold text-xs">{row.discountName}</div>
                              <div className="font-mono-num text-[11px] text-[var(--tb-mu)]">
                                {row.discountPercentage}%
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-end font-mono-num">
                              {formatMoney(row.subtotal)}
                            </td>
                            <td className="px-4 py-3.5 text-end font-mono-num font-bold text-rose-600 dark:text-rose-400">
                              -{formatMoney(row.discountAmount)}
                            </td>
                            <td className="px-4 py-3.5 text-end font-mono-num font-semibold">
                              {formatMoney(row.netTotal)}
                            </td>
                            <td className="px-5 py-3.5 text-xs">
                              <div>{row.waiterName}</div>
                              {row.isRestricted && (
                                <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
                                  <ShieldCheck className="h-3 w-3" />
                                  <span>
                                    {row.approvedBy
                                      ? `${isAr ? 'معتمد:' : 'Approved:'} ${row.approvedBy}`
                                      : isAr
                                      ? 'خصم مقيد'
                                      : 'Restricted PIN'}
                                  </span>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
