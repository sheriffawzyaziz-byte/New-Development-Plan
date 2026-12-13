import React, { useMemo, useState } from 'react';
import {
  Users,
  Clock,
  QrCode,
  Plus,
  Receipt,
  CreditCard,
  X,
  ArrowRightLeft,
  GitMerge,
  MoveRight,
  CheckSquare,
  Square,
  AlertTriangle,
  Timer,
  Check,
} from 'lucide-react';
import type { DiningTable, Locale, RestaurantOrder, TableSection } from '../types/tallybox';
import {
  computeOrderTotals,
  computeTableDwell,
  formatMoney,
  getOrderFlatDiscount,
  type TableDwellInfo,
} from '../lib/tallyboxEngine';

interface TablesViewProps {
  locale: Locale;
  activeBranchId: string;
  sections: TableSection[];
  tables: DiningTable[];
  orders: RestaurantOrder[];
  onStartTableOrder: (tableId: string) => void;
  onAddItemsToTable: (orderId: string) => void;
  onOpenOrderDetail: (orderId: string) => void;
  onTakePayment: (orderId: string) => void;
  onOpenCustomerQrMenu: (tableId: string) => void;
  onTransferTable: (orderId: string, targetTableId: string) => void;
  onMergeTables: (sourceOrderId: string, destinationOrderId: string) => void;
  onTransferItems: (
    sourceOrderId: string,
    destinationOrderId: string,
    itemIdsToTransfer: string[]
  ) => void;
}

type TableStatusFilter = 'all' | 'available' | 'occupied' | 'long_dwell';
type OperationTab = 'transfer' | 'merge' | 'move_items';

export const TablesView: React.FC<TablesViewProps> = ({
  locale,
  activeBranchId,
  sections,
  tables,
  orders,
  onStartTableOrder,
  onAddItemsToTable,
  onOpenOrderDetail,
  onTakePayment,
  onOpenCustomerQrMenu,
  onTransferTable,
  onMergeTables,
  onTransferItems,
}) => {
  const isAr = locale === 'ar';

  const branchSections = useMemo(
    () =>
      sections
        .filter((s) => s.branchId === activeBranchId)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [sections, activeBranchId]
  );

  const branchTables = useMemo(
    () => tables.filter((tb) => tb.branchId === activeBranchId),
    [tables, activeBranchId]
  );

  const [selectedSectionId, setSelectedSectionId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<TableStatusFilter>('all');
  const [qrModalTable, setQrModalTable] = useState<DiningTable | null>(null);

  // Table operations modal state
  const [activeOpsTable, setActiveOpsTable] = useState<{
    table: DiningTable;
    order: RestaurantOrder;
  } | null>(null);
  const [activeOpsTab, setActiveOpsTab] = useState<OperationTab>('transfer');
  const [selectedTargetTableId, setSelectedTargetTableId] = useState<string>('');
  const [selectedItemIdsToMove, setSelectedItemIdsToMove] = useState<string[]>([]);
  const [opsSuccessToast, setOpsSuccessToast] = useState<string | null>(null);

  const activeOrderByTable = useMemo(() => {
    const map = new Map<string, RestaurantOrder>();
    for (const o of orders) {
      if (
        o.branchId === activeBranchId &&
        o.tableId &&
        o.status !== 'paid' &&
        o.status !== 'voided' &&
        o.status !== 'returned'
      ) {
        map.set(o.tableId, o);
      }
    }
    return map;
  }, [orders, activeBranchId]);

  const occupiedCount = branchTables.filter((tb) => activeOrderByTable.has(tb.id)).length;
  const availableCount = branchTables.length - occupiedCount;

  const longDwellCount = useMemo(() => {
    let count = 0;
    for (const tb of branchTables) {
      const ord = activeOrderByTable.get(tb.id);
      if (ord) {
        const dwell = computeTableDwell(ord.createdAt);
        if (dwell.elapsedMinutes >= 35) count += 1;
      }
    }
    return count;
  }, [branchTables, activeOrderByTable]);

  const availableTables = useMemo(
    () => branchTables.filter((tb) => !activeOrderByTable.has(tb.id)),
    [branchTables, activeOrderByTable]
  );

  const otherOccupiedTables = useMemo(
    () =>
      branchTables.filter(
        (tb) => activeOrderByTable.has(tb.id) && tb.id !== activeOpsTable?.table.id
      ),
    [branchTables, activeOrderByTable, activeOpsTable]
  );

  const visibleTables = useMemo(() => {
    return branchTables.filter((tb) => {
      if (selectedSectionId !== 'all' && tb.sectionId !== selectedSectionId) return false;
      const order = activeOrderByTable.get(tb.id);
      if (statusFilter === 'available' && order) return false;
      if (statusFilter === 'occupied' && !order) return false;
      if (statusFilter === 'long_dwell') {
        if (!order) return false;
        const dwell = computeTableDwell(order.createdAt);
        if (dwell.elapsedMinutes < 35) return false;
      }
      return true;
    });
  }, [branchTables, selectedSectionId, statusFilter, activeOrderByTable]);

  const handleOpenOpsModal = (
    table: DiningTable,
    order: RestaurantOrder,
    initialTab: OperationTab = 'transfer'
  ) => {
    setActiveOpsTable({ table, order });
    setActiveOpsTab(initialTab);
    setSelectedItemIdsToMove([]);
    if (initialTab === 'transfer') {
      const firstAvail = branchTables.find(
        (tb) => !activeOrderByTable.has(tb.id) && tb.id !== table.id
      );
      setSelectedTargetTableId(firstAvail?.id ?? '');
    } else {
      const firstOcc = branchTables.find(
        (tb) => activeOrderByTable.has(tb.id) && tb.id !== table.id
      );
      setSelectedTargetTableId(firstOcc?.id ?? '');
    }
  };

  const handleConfirmTransferTable = () => {
    if (!activeOpsTable || !selectedTargetTableId) return;
    const target = branchTables.find((tb) => tb.id === selectedTargetTableId);
    if (!target) return;
    onTransferTable(activeOpsTable.order.id, selectedTargetTableId);
    setOpsSuccessToast(
      isAr
        ? `تم نقل الطلب بنجاح إلى طاولة ${target.name}`
        : `Order transferred successfully to Table ${target.name}`
    );
    setActiveOpsTable(null);
    window.setTimeout(() => setOpsSuccessToast(null), 3000);
  };

  const handleConfirmMergeTables = () => {
    if (!activeOpsTable || !selectedTargetTableId) return;
    const destOrder = activeOrderByTable.get(selectedTargetTableId);
    const targetTable = branchTables.find((tb) => tb.id === selectedTargetTableId);
    if (!destOrder || !targetTable) return;
    onMergeTables(activeOpsTable.order.id, destOrder.id);
    setOpsSuccessToast(
      isAr
        ? `تم دمج طاولة ${activeOpsTable.table.name} في طاولة ${targetTable.name}`
        : `Merged Table ${activeOpsTable.table.name} into Table ${targetTable.name}`
    );
    setActiveOpsTable(null);
    window.setTimeout(() => setOpsSuccessToast(null), 3000);
  };

  const handleConfirmTransferItems = () => {
    if (!activeOpsTable || !selectedTargetTableId || selectedItemIdsToMove.length === 0) return;
    const destOrder = activeOrderByTable.get(selectedTargetTableId);
    const targetTable = branchTables.find((tb) => tb.id === selectedTargetTableId);
    if (!destOrder || !targetTable) return;
    onTransferItems(activeOpsTable.order.id, destOrder.id, selectedItemIdsToMove);
    setOpsSuccessToast(
      isAr
        ? `تم نقل ${selectedItemIdsToMove.length} أصناف إلى طاولة ${targetTable.name}`
        : `Transferred ${selectedItemIdsToMove.length} items to Table ${targetTable.name}`
    );
    setActiveOpsTable(null);
    window.setTimeout(() => setOpsSuccessToast(null), 3000);
  };

  const toggleItemSelection = (itemId: string) => {
    setSelectedItemIdsToMove((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {opsSuccessToast && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-emerald-500/50 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 px-4 py-3 text-sm font-semibold flex items-center gap-2"
        >
          <Check className="h-4 w-4 shrink-0" />
          <span>{opsSuccessToast}</span>
        </div>
      )}

      {/* Header & Quick Summary */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--tb-tx)]">
            {isAr ? 'خريطة الطاولات والصالة' : 'Tables & Floor Flow'}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--tb-mu)]">
            <span>
              <strong className="font-mono-num text-emerald-600 dark:text-emerald-400">
                {availableCount}
              </strong>{' '}
              {isAr ? 'متاحة' : 'available'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-mono-num text-amber-600 dark:text-amber-400">
                {occupiedCount}
              </strong>{' '}
              {isAr ? 'مشغولة' : 'in service'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-mono-num text-rose-600 dark:text-rose-400">
                {longDwellCount}
              </strong>{' '}
              {isAr ? 'إقامة متأخرة (>35د)' : 'long dwell (>35m)'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {branchTables.length} {isAr ? 'إجمالي الطاولات' : 'total tables'}
            </span>
          </div>
        </div>

        {/* Status Filters */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[var(--tb-s2)]">
          {(
            [
              { id: 'all', label: isAr ? 'الكل' : 'All', count: branchTables.length },
              { id: 'available', label: isAr ? 'متاحة' : 'Available', count: availableCount },
              { id: 'occupied', label: isAr ? 'مشغولة' : 'In Service', count: occupiedCount },
              { id: 'long_dwell', label: isAr ? 'متأخرة' : 'Long Dwell', count: longDwellCount },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                statusFilter === tab.id
                  ? 'bg-[var(--tb-s1)] text-[var(--tb-tx)] shadow-xs'
                  : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
              }`}
            >
              <span>{tab.label}</span>
              <span className="font-mono-num text-[11px] opacity-75">{tab.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Section Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedSectionId('all')}
          className={`px-3.5 min-h-[38px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
            selectedSectionId === 'all'
              ? 'bg-emerald-600 text-white'
              : 'border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
          }`}
        >
          {isAr ? 'كل الأقسام' : 'All sections'}
        </button>
        {branchSections.map((sec) => (
          <button
            key={sec.id}
            type="button"
            onClick={() => setSelectedSectionId(sec.id)}
            className={`px-3.5 min-h-[38px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              selectedSectionId === sec.id
                ? 'bg-emerald-600 text-white'
                : 'border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
            }`}
          >
            {isAr ? sec.nameAr : sec.name}
          </button>
        ))}
      </div>

      {/* Tables Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {visibleTables.map((table) => {
          const activeOrder = activeOrderByTable.get(table.id);
          const totals = activeOrder
            ? computeOrderTotals(
                activeOrder.items,
                activeOrder.discountPercentage,
                getOrderFlatDiscount(activeOrder)
              )
            : null;
          const isQrPending = activeOrder?.source === 'qr' && activeOrder.status === 'draft';
          const dwellInfo: TableDwellInfo | null = activeOrder
            ? computeTableDwell(activeOrder.createdAt)
            : null;

          return (
            <article
              key={table.id}
              data-table-name={table.name}
              className={`rounded-2xl border p-4 flex flex-col justify-between transition-colors ${
                isQrPending
                  ? 'border-amber-500/60 bg-amber-500/5'
                  : activeOrder
                  ? dwellInfo?.tier === 'critical'
                    ? 'border-rose-500/60 bg-[var(--tb-s1)] ring-1 ring-rose-500/20'
                    : dwellInfo?.tier === 'warning'
                    ? 'border-amber-500/50 bg-[var(--tb-s1)]'
                    : 'border-emerald-500/50 bg-[var(--tb-s1)]'
                  : 'border-[var(--tb-ln)] bg-[var(--tb-s1)]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold text-[var(--tb-tx)]">{table.name}</h3>
                      <span className="text-xs text-[var(--tb-mu)] inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        <span className="font-mono-num">{table.capacity}</span>
                      </span>
                    </div>

                    <p className="text-xs text-[var(--tb-mu)] mt-0.5 truncate">
                      {isQrPending
                        ? isAr
                          ? 'طلب QR بانتظار الاعتماد'
                          : 'QR order pending review'
                        : activeOrder
                        ? `${activeOrder.orderNumber} · ${activeOrder.waiterName}`
                        : isAr
                        ? 'طاولة متاحة'
                        : 'Available for seating'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setQrModalTable(table)}
                    aria-label={`QR code for table ${table.name}`}
                    className="h-9 w-9 flex items-center justify-center rounded-xl border border-[var(--tb-ln)] text-[var(--tb-mu)] hover:text-[var(--tb-tx)] hover:bg-[var(--tb-s2)] shrink-0"
                  >
                    <QrCode className="h-4 w-4" />
                  </button>
                </div>

                {/* Dwell Time & Order Metrics */}
                {activeOrder && totals && dwellInfo && (
                  <div className="mt-3.5 pt-3 border-t border-[var(--tb-ln)] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      {/* Dwell Badge */}
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono-num font-semibold ${
                          dwellInfo.tier === 'critical'
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                            : dwellInfo.tier === 'warning'
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                            : 'bg-[var(--tb-s2)] text-[var(--tb-mu)]'
                        }`}
                      >
                        <Timer className="h-3 w-3" />
                        <span>{isAr ? dwellInfo.labelAr : dwellInfo.label}</span>
                      </span>

                      <span className="font-semibold text-emerald-600 dark:text-emerald-400 capitalize">
                        {activeOrder.status}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[var(--tb-mu)]">
                        {totals.itemCount} {isAr ? 'أصناف' : 'items'} ·{' '}
                        {activeOrder.guestCount ?? table.capacity} {isAr ? 'ضيوف' : 'guests'}
                      </span>
                      <span
                        className="font-mono-num text-sm font-bold text-[var(--tb-tx)]"
                        dir="ltr"
                      >
                        {formatMoney(totals.total)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="mt-4 pt-3 border-t border-[var(--tb-ln)] flex flex-wrap gap-1.5">
                {!activeOrder ? (
                  <button
                    type="button"
                    onClick={() => onStartTableOrder(table.id)}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{isAr ? 'فتح طلب جديد' : 'Open POS order'}</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenOrderDetail(activeOrder.id)}
                      className="flex-1 min-h-[38px] px-2.5 rounded-xl border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-xs font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      <span>{isAr ? 'تفاصيل' : 'Details'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onAddItemsToTable(activeOrder.id)}
                      className="min-h-[38px] px-2.5 rounded-xl border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-xs font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{isAr ? 'أصناف' : 'Add'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenOpsModal(table, activeOrder, 'transfer')}
                      title={isAr ? 'نقل الطاولة أو دمج الحسابات' : 'Transfer table or merge orders'}
                      className="min-h-[38px] px-2.5 rounded-xl border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-xs font-semibold inline-flex items-center justify-center gap-1 text-[var(--tb-tx)]"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>{isAr ? 'نقل/دمج' : 'Move'}</span>
                    </button>

                    {activeOrder.status !== 'draft' && (
                      <button
                        type="button"
                        onClick={() => onTakePayment(activeOrder.id)}
                        className="min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        <span>{isAr ? 'دفع' : 'Pay'}</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {visibleTables.length === 0 && (
        <div className="py-12 text-center text-sm text-[var(--tb-mu)]">
          {isAr
            ? 'لا توجد طاولات تطابق خيارات التصفية الحالية.'
            : 'No tables match the active filter criteria.'}
        </div>
      )}

      {/* Table Operations Modal: Transfer Table / Merge Tables / Move Items */}
      {activeOpsTable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="table-ops-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--tb-ln)]">
              <div>
                <h2 id="table-ops-modal-title" className="text-base font-bold text-[var(--tb-tx)]">
                  {isAr
                    ? `إدارة عمليات طاولة ${activeOpsTable.table.name}`
                    : `Table ${activeOpsTable.table.name} Operations`}
                </h2>
                <div className="text-xs text-[var(--tb-mu)]">
                  {activeOpsTable.order.orderNumber} · {activeOpsTable.order.items.length}{' '}
                  {isAr ? 'أصناف' : 'items'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveOpsTable(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="h-9 w-9 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--tb-s2)] text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setActiveOpsTab('transfer');
                  const firstAvail = branchTables.find(
                    (tb) => !activeOrderByTable.has(tb.id) && tb.id !== activeOpsTable.table.id
                  );
                  setSelectedTargetTableId(firstAvail?.id ?? '');
                }}
                className={`py-2 rounded-lg transition-colors text-center ${
                  activeOpsTab === 'transfer'
                    ? 'bg-[var(--tb-s1)] text-[var(--tb-tx)] shadow-xs'
                    : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                }`}
              >
                {isAr ? 'نقل الطاولة' : 'Move Table'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveOpsTab('merge');
                  const firstOcc = branchTables.find(
                    (tb) => activeOrderByTable.has(tb.id) && tb.id !== activeOpsTable.table.id
                  );
                  setSelectedTargetTableId(firstOcc?.id ?? '');
                }}
                className={`py-2 rounded-lg transition-colors text-center ${
                  activeOpsTab === 'merge'
                    ? 'bg-[var(--tb-s1)] text-[var(--tb-tx)] shadow-xs'
                    : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                }`}
              >
                {isAr ? 'دمج الطاولات' : 'Merge Checks'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveOpsTab('move_items');
                  const firstOcc = branchTables.find(
                    (tb) => activeOrderByTable.has(tb.id) && tb.id !== activeOpsTable.table.id
                  );
                  setSelectedTargetTableId(firstOcc?.id ?? '');
                }}
                className={`py-2 rounded-lg transition-colors text-center ${
                  activeOpsTab === 'move_items'
                    ? 'bg-[var(--tb-s1)] text-[var(--tb-tx)] shadow-xs'
                    : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                }`}
              >
                {isAr ? 'نقل أصناف' : 'Transfer Items'}
              </button>
            </div>

            {/* Tab 1: Transfer Entire Table Order */}
            {activeOpsTab === 'transfer' && (
              <div className="space-y-4">
                <p className="text-xs text-[var(--tb-mu)]">
                  {isAr
                    ? `اختر طاولة فارغة لنقل حساب وطلبات طاولة ${activeOpsTable.table.name} إليها بالكامل.`
                    : `Move all items and open order from Table ${activeOpsTable.table.name} to an available table.`}
                </p>

                <div>
                  <label
                    htmlFor="target-transfer-table-select"
                    className="block text-xs font-semibold text-[var(--tb-tx)] mb-1.5"
                  >
                    {isAr ? 'الطاولة المستهدفة المتاحة' : 'Target Available Table'}
                  </label>
                  <select
                    id="target-transfer-table-select"
                    value={selectedTargetTableId}
                    onChange={(e) => setSelectedTargetTableId(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-sm px-3 font-semibold text-[var(--tb-tx)] cursor-pointer"
                  >
                    {availableTables.map((tb) => (
                      <option key={tb.id} value={tb.id}>
                        {tb.name} ({tb.capacity} {isAr ? 'مقاعد' : 'seats'}) ·{' '}
                        {branchSections.find((s) => s.id === tb.sectionId)?.name ?? ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] p-3.5 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--tb-mu)]">{isAr ? 'الطاولة الحالية' : 'Current Table'}</span>
                    <span className="font-semibold">{activeOpsTable.table.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--tb-mu)]">{isAr ? 'إجمالي الحساب' : 'Ticket Total'}</span>
                    <span className="font-mono-num font-bold text-emerald-600 dark:text-emerald-400" dir="ltr">
                      {formatMoney(
                        computeOrderTotals(
                          activeOpsTable.order.items,
                          activeOpsTable.order.discountPercentage,
                          getOrderFlatDiscount(activeOpsTable.order)
                        ).total
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveOpsTable(null)}
                    className="px-4 min-h-[42px] rounded-xl border border-[var(--tb-ln)] text-xs font-semibold hover:bg-[var(--tb-s2)]"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedTargetTableId}
                    onClick={handleConfirmTransferTable}
                    className="px-5 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <ArrowRightLeft className="h-4 w-4" />
                    <span>{isAr ? 'تأكيد نقل الطاولة' : 'Confirm Transfer'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Tab 2: Merge Two Occupied Tables */}
            {activeOpsTab === 'merge' && (
              <div className="space-y-4">
                <p className="text-xs text-[var(--tb-mu)]">
                  {isAr
                    ? `ادمج حساب طاولة ${activeOpsTable.table.name} في طاولة أخرى مشغولة لتجميع الفاتورة وإخلاء الطاولة الأولى.`
                    : `Merge Table ${activeOpsTable.table.name} into another occupied table to combine checks and free this table.`}
                </p>

                {otherOccupiedTables.length === 0 ? (
                  <div className="p-4 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-center text-xs text-[var(--tb-mu)]">
                    {isAr
                      ? 'لا توجد طاولات مشغولة أخرى في هذا الفرع للدمج معها.'
                      : 'No other occupied tables available to merge with.'}
                  </div>
                ) : (
                  <>
                    <div>
                      <label
                        htmlFor="target-merge-table-select"
                        className="block text-xs font-semibold text-[var(--tb-tx)] mb-1.5"
                      >
                        {isAr ? 'ادمج الحساب في طاولة' : 'Merge Into Table'}
                      </label>
                      <select
                        id="target-merge-table-select"
                        value={selectedTargetTableId}
                        onChange={(e) => setSelectedTargetTableId(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-sm px-3 font-semibold text-[var(--tb-tx)] cursor-pointer"
                      >
                        {otherOccupiedTables.map((tb) => {
                          const ord = activeOrderByTable.get(tb.id);
                          return (
                            <option key={tb.id} value={tb.id}>
                              {tb.name} ({ord?.orderNumber ?? ''} · {ord?.waiterName ?? ''})
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {/* Merge Total Preview */}
                    {selectedTargetTableId && (
                      <div className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] p-3.5 space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[var(--tb-mu)]">
                            {isAr ? 'حساب طاولة المصدر' : 'Source Table Bill'}
                          </span>
                          <span className="font-mono-num font-semibold" dir="ltr">
                            {formatMoney(
                              computeOrderTotals(
                                activeOpsTable.order.items,
                                activeOpsTable.order.discountPercentage,
                                getOrderFlatDiscount(activeOpsTable.order)
                              ).total
                            )}
                          </span>
                        </div>
                        {activeOrderByTable.get(selectedTargetTableId) && (
                          <div className="flex justify-between">
                            <span className="text-[var(--tb-mu)]">
                              {isAr ? 'حساب الطاولة المستهدفة' : 'Destination Table Bill'}
                            </span>
                            <span className="font-mono-num font-semibold" dir="ltr">
                              {formatMoney(
                                computeOrderTotals(
                                  activeOrderByTable.get(selectedTargetTableId)!.items,
                                  activeOrderByTable.get(selectedTargetTableId)!
                                    .discountPercentage,
                                  getOrderFlatDiscount(
                                    activeOrderByTable.get(selectedTargetTableId)!
                                  )
                                ).total
                              )}
                            </span>
                          </div>
                        )}
                        <div className="border-t border-[var(--tb-ln)] pt-2 flex justify-between font-bold text-sm">
                          <span>{isAr ? 'الإجمالي المجمع بعد الدمج' : 'Combined Total'}</span>
                          <span className="font-mono-num text-emerald-600 dark:text-emerald-400" dir="ltr">
                            {formatMoney(
                              computeOrderTotals(
                                activeOpsTable.order.items,
                                activeOpsTable.order.discountPercentage,
                                getOrderFlatDiscount(activeOpsTable.order)
                              ).total +
                                (activeOrderByTable.get(selectedTargetTableId)
                                  ? computeOrderTotals(
                                      activeOrderByTable.get(selectedTargetTableId)!.items,
                                      activeOrderByTable.get(selectedTargetTableId)!
                                        .discountPercentage,
                                      getOrderFlatDiscount(
                                        activeOrderByTable.get(selectedTargetTableId)!
                                      )
                                    ).total
                                  : 0)
                            )}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setActiveOpsTable(null)}
                        className="px-4 min-h-[42px] rounded-xl border border-[var(--tb-ln)] text-xs font-semibold hover:bg-[var(--tb-s2)]"
                      >
                        {isAr ? 'إلغاء' : 'Cancel'}
                      </button>
                      <button
                        type="button"
                        disabled={!selectedTargetTableId}
                        onClick={handleConfirmMergeTables}
                        className="px-5 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <GitMerge className="h-4 w-4" />
                        <span>{isAr ? 'تأكيد دمج الطاولات' : 'Confirm Merge'}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Tab 3: Transfer Specific Items */}
            {activeOpsTab === 'move_items' && (
              <div className="space-y-4">
                <p className="text-xs text-[var(--tb-mu)]">
                  {isAr
                    ? 'حدد الأصناف التي تود نقلها من هذه الفاتورة إلى طاولة أخرى.'
                    : 'Select the line items you wish to transfer to another table.'}
                </p>

                <div>
                  <label
                    htmlFor="target-items-table-select"
                    className="block text-xs font-semibold text-[var(--tb-tx)] mb-1.5"
                  >
                    {isAr ? 'الطاولة المستهدفة' : 'Destination Table'}
                  </label>
                  <select
                    id="target-items-table-select"
                    value={selectedTargetTableId}
                    onChange={(e) => setSelectedTargetTableId(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-sm px-3 font-semibold text-[var(--tb-tx)] cursor-pointer"
                  >
                    {otherOccupiedTables.map((tb) => (
                      <option key={tb.id} value={tb.id}>
                        {tb.name} ({activeOrderByTable.get(tb.id)?.orderNumber ?? ''})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Line Items Checklist */}
                <div className="space-y-1.5 max-h-[220px] overflow-y-auto">
                  {activeOpsTable.order.items.map((item) => {
                    const checked = selectedItemIdsToMove.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleItemSelection(item.id)}
                        className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-start transition-colors ${
                          checked
                            ? 'border-emerald-500 bg-emerald-500/10'
                            : 'border-[var(--tb-ln)] hover:bg-[var(--tb-s2)]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {checked ? (
                            <CheckSquare className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          ) : (
                            <Square className="h-4 w-4 text-[var(--tb-mu)] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[var(--tb-tx)] truncate">
                              {item.quantity}× {isAr ? item.nameAr : item.name}
                            </div>
                            {item.note && (
                              <div className="text-[11px] text-[var(--tb-mu)] truncate">
                                {item.note}
                              </div>
                            )}
                          </div>
                        </div>
                        <span className="font-mono-num text-xs font-semibold shrink-0" dir="ltr">
                          {formatMoney(item.unitPrice * item.quantity)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveOpsTable(null)}
                    className="px-4 min-h-[42px] rounded-xl border border-[var(--tb-ln)] text-xs font-semibold hover:bg-[var(--tb-s2)]"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedTargetTableId || selectedItemIdsToMove.length === 0}
                    onClick={handleConfirmTransferItems}
                    className="px-5 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <MoveRight className="h-4 w-4" />
                    <span>
                      {isAr
                        ? `نقل (${selectedItemIdsToMove.length}) أصناف`
                        : `Move (${selectedItemIdsToMove.length}) Items`}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Table QR Preview Dialog */}
      {qrModalTable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="table-qr-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-6 shadow-xl text-center space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="table-qr-title" className="text-base font-bold">
                {isAr ? `رمز QR طاولة ${qrModalTable.name}` : `Table ${qrModalTable.name} QR`}
              </h2>
              <button
                type="button"
                onClick={() => setQrModalTable(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="h-9 w-9 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mx-auto w-44 h-44 rounded-2xl border border-[var(--tb-ln)] bg-white p-4 flex flex-col items-center justify-center text-slate-900">
              <QrCode className="h-28 w-28 stroke-[1.5]" />
              <span className="font-mono-num text-[11px] font-bold mt-1">
                {qrModalTable.qrCodeToken}
              </span>
            </div>

            <p className="text-xs text-[var(--tb-mu)]">
              {isAr
                ? 'يمسح الضيف هذا الرمز لتصفح المنيو الرقمي وإرسال الطلب مباشرة للمراجعة.'
                : 'Guests scan this table code to browse the Digital Menu and submit QR orders.'}
            </p>

            <button
              type="button"
              onClick={() => {
                const tableId = qrModalTable.id;
                setQrModalTable(null);
                onOpenCustomerQrMenu(tableId);
              }}
              className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
            >
              {isAr ? 'فتح تجربة العميل على هذه الطاولة' : 'Preview Customer QR Menu'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
