import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Printer,
  RotateCcw,
  CheckCircle2,
  ChefHat,
  CreditCard,
  Banknote,
  Smartphone,
  Plus,
  X,
  QrCode,
  Ban,
  Split,
  Receipt,
  Clock,
  Flame,
  Coffee,
  Croissant,
  ListChecks,
} from 'lucide-react';
import type {
  Branch,
  CashierUser,
  KitchenItemStatus,
  Locale,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentRecord,
  PrinterStation,
  RestaurantOrder,
  SplitMethod,
} from '../types/tallybox';
import {
  computeLineUnitTotal,
  computeOrderPaymentBalances,
  computeOrderTotals,
  computeSplitChecks,
  formatMoney,
  getOrderFlatDiscount,
  roundMoney,
} from '../lib/tallyboxEngine';

interface OrdersViewProps {
  locale: Locale;
  activeBranch: Branch;
  activeCashier: CashierUser;
  orders: RestaurantOrder[];
  selectedOrderId: string | null;
  paymentOrderId: string | null;
  onSelectOrder: (orderId: string | null) => void;
  onOpenPaymentModal: (orderId: string | null) => void;
  onAddItemsToOrder: (orderId: string) => void;
  onApproveQrOrder: (orderId: string) => void;
  onUpdateItemStatus: (orderId: string, itemId: string, status: KitchenItemStatus) => void;
  onBumpKdsOrder: (orderId: string, stationFilter: PrinterStation | 'all') => void;
  onVoidItem: (orderId: string, itemId: string) => void;
  onVoidOrder: (orderId: string) => void;
  onRetryPrinterJob: (orderId: string, jobId: string) => void;
  onPrintGuestCheck: (orderId: string) => void;
  onSplitOrder: (
    orderId: string,
    splitMethod: SplitMethod,
    checkCount: number,
    percentages?: number[],
    itemAssignments?: Record<string, number>
  ) => void;
  onResetSplit: (orderId: string) => void;
  onSettlePayment: (
    orderId: string,
    method: PaymentMethod,
    amountToPay: number,
    tendered: number,
    checkId?: string
  ) => string | null;
  onReturnOrder: (orderId: string, reason: string, method: PaymentMethod) => void;
}

type OrdersSubView = 'list' | 'kds';

interface ThermalPreviewState {
  orderId: string;
  mode: 'payment_receipt' | 'guest_check';
  paymentId?: string;
  isReprint: boolean;
}

const PRINTER_STATIONS: PrinterStation[] = ['Hot Kitchen', 'Barista Bar', 'Pastry Station'];

export const OrdersView: React.FC<OrdersViewProps> = ({
  locale,
  activeBranch,
  activeCashier,
  orders,
  selectedOrderId,
  paymentOrderId,
  onSelectOrder,
  onOpenPaymentModal,
  onAddItemsToOrder,
  onApproveQrOrder,
  onUpdateItemStatus,
  onBumpKdsOrder,
  onVoidItem,
  onVoidOrder,
  onRetryPrinterJob,
  onPrintGuestCheck,
  onSplitOrder,
  onResetSplit,
  onSettlePayment,
  onReturnOrder,
}) => {
  const isAr = locale === 'ar';
  const activeBranchId = activeBranch.id;

  const [subView, setSubView] = useState<OrdersSubView>('list');
  const [kdsStation, setKdsStation] = useState<'all' | PrinterStation>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | OrderType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'qr_pending' | 'paid'>('all');

  // Payment & Split Bill Modal State
  const [payMethod, setPayMethod] = useState<PaymentMethod>('card');
  const [selectedCheckId, setSelectedCheckId] = useState<string | null>(null);
  const [amountInput, setAmountInput] = useState<string>('');
  const [cashTendered, setCashTendered] = useState<string>('');
  const [showSplitBuilder, setShowSplitBuilder] = useState(false);
  const [splitMethod, setSplitMethod] = useState<SplitMethod>('equal');
  const [splitCheckCount, setSplitCheckCount] = useState<number>(2);
  const [splitPercentages, setSplitPercentages] = useState<number[]>([50, 50]);
  const [splitItemAssignments, setSplitItemAssignments] = useState<Record<string, number>>({});
  const [lastSettledPaymentId, setLastSettledPaymentId] = useState<string | null>(null);

  // Order Return Form State
  const [showReturnForm, setShowReturnForm] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const [returnMethod, setReturnMethod] = useState<PaymentMethod>('cash');

  // Thermal Receipt / Guest Check Preview State
  const [thermalPreview, setThermalPreview] = useState<ThermalPreviewState | null>(null);
  const [printedPaymentIds, setPrintedPaymentIds] = useState<Record<string, boolean>>({});

  const branchOrders = useMemo(
    () =>
      orders
        .filter((o) => o.branchId === activeBranchId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [orders, activeBranchId]
  );

  const pendingQrOrders = useMemo(
    () => branchOrders.filter((o) => o.source === 'qr' && o.status === 'draft'),
    [branchOrders]
  );

  const kdsOrders = useMemo(() => {
    return branchOrders
      .filter((o) => {
        if (
          o.status === 'draft' ||
          o.status === 'paid' ||
          o.status === 'voided' ||
          o.status === 'returned'
        ) {
          return false;
        }
        const activeItems = o.items.filter(
          (item) =>
            item.status !== 'voided' &&
            item.status !== 'served' &&
            (kdsStation === 'all' || item.printerStation === kdsStation)
        );
        return activeItems.length > 0;
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [branchOrders, kdsStation]);

  const kdsCountsByStation = useMemo(() => {
    const activeKds = branchOrders.filter(
      (o) =>
        o.status !== 'draft' &&
        o.status !== 'paid' &&
        o.status !== 'voided' &&
        o.status !== 'returned' &&
        o.items.some((i) => i.status !== 'voided' && i.status !== 'served')
    );
    return {
      all: activeKds.length,
      'Hot Kitchen': activeKds.filter((o) =>
        o.items.some(
          (i) => i.printerStation === 'Hot Kitchen' && i.status !== 'voided' && i.status !== 'served'
        )
      ).length,
      'Barista Bar': activeKds.filter((o) =>
        o.items.some(
          (i) => i.printerStation === 'Barista Bar' && i.status !== 'voided' && i.status !== 'served'
        )
      ).length,
      'Pastry Station': activeKds.filter((o) =>
        o.items.some(
          (i) =>
            i.printerStation === 'Pastry Station' && i.status !== 'voided' && i.status !== 'served'
        )
      ).length,
    };
  }, [branchOrders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return branchOrders.filter((o) => {
      if (typeFilter !== 'all' && o.orderType !== typeFilter) return false;
      if (statusFilter === 'qr_pending' && !(o.source === 'qr' && o.status === 'draft'))
        return false;
      if (
        statusFilter === 'active' &&
        (o.status === 'paid' || o.status === 'voided' || o.status === 'returned')
      )
        return false;
      if (statusFilter === 'paid' && o.status !== 'paid') return false;
      if (q) {
        const hay = `${o.orderNumber} ${o.invoiceNumber ?? ''} ${o.customerName ?? ''} ${
          o.customerPhone ?? ''
        } ${o.promoCodeText ?? ''} ${o.tableName ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [branchOrders, typeFilter, statusFilter, searchQuery]);

  const activeDetailOrder = orders.find((o) => o.id === selectedOrderId) ?? null;
  const activePaymentOrder = orders.find((o) => o.id === paymentOrderId) ?? null;
  const activeThermalOrder = thermalPreview
    ? orders.find((o) => o.id === thermalPreview.orderId) ?? null
    : null;

  // Keep payment modal amounts synchronized with selected check / remaining balance
  useEffect(() => {
    if (!activePaymentOrder) return;
    const totals = computeOrderTotals(
      activePaymentOrder.items,
      activePaymentOrder.discountPercentage,
      getOrderFlatDiscount(activePaymentOrder)
    );
    const balances = computeOrderPaymentBalances(
      totals.total,
      activePaymentOrder.payments,
      activePaymentOrder.splitChecks
    );

    if (activePaymentOrder.splitChecks && activePaymentOrder.splitChecks.length > 0) {
      const currentSelected = balances.checkBalances.find(
        (c) => c.check.id === selectedCheckId && c.remaining > 0.01
      );
      const nextUnpaid =
        currentSelected ?? balances.checkBalances.find((c) => c.remaining > 0.01) ?? null;
      if (nextUnpaid) {
        setSelectedCheckId(nextUnpaid.check.id);
        const amtStr = nextUnpaid.remaining.toFixed(2);
        setAmountInput(amtStr);
        setCashTendered(amtStr);
      } else {
        setSelectedCheckId(null);
        setAmountInput('0.00');
        setCashTendered('0.00');
      }
    } else {
      setSelectedCheckId(null);
      const amtStr = balances.remaining.toFixed(2);
      setAmountInput(amtStr);
      setCashTendered(amtStr);
    }
  }, [
    activePaymentOrder?.id,
    activePaymentOrder?.payments.length,
    activePaymentOrder?.splitChecks?.length,
  ]);

  const statusLabel = (status: OrderStatus) => {
    const labels: Record<OrderStatus, { en: string; ar: string; cls: string }> = {
      draft: { en: 'QR Pending', ar: 'QR قيد المراجعة', cls: 'text-amber-600 dark:text-amber-400' },
      queued: { en: 'Queued', ar: 'في الطابور', cls: 'text-sky-600 dark:text-sky-400' },
      preparing: { en: 'Preparing', ar: 'قيد التحضير', cls: 'text-amber-600 dark:text-amber-400' },
      ready: { en: 'Ready', ar: 'جاهز للتقديم', cls: 'text-emerald-600 dark:text-emerald-400' },
      served: { en: 'Served', ar: 'تم التقديم', cls: 'text-emerald-600 dark:text-emerald-400' },
      paid: { en: 'Paid', ar: 'مدفوع', cls: 'text-emerald-600 dark:text-emerald-400' },
      voided: { en: 'Voided', ar: 'ملغى', cls: 'text-rose-600 dark:text-rose-400' },
      returned: { en: 'Returned', ar: 'مرتجع', cls: 'text-rose-600 dark:text-rose-400' },
    };
    const meta = labels[status];
    return { text: isAr ? meta.ar : meta.en, cls: meta.cls };
  };

  const itemStatusLabel = (status: KitchenItemStatus) => {
    const map: Record<KitchenItemStatus, { en: string; ar: string; cls: string }> = {
      pending: { en: 'Pending', ar: 'معلق', cls: 'text-slate-500' },
      queued: { en: 'Queued', ar: 'في الطابور', cls: 'text-sky-600 dark:text-sky-400' },
      preparing: { en: 'Preparing', ar: 'قيد التحضير', cls: 'text-amber-600 dark:text-amber-400' },
      ready: { en: 'Ready', ar: 'جاهز', cls: 'text-emerald-600 dark:text-emerald-400' },
      served: { en: 'Served', ar: 'تم التقديم', cls: 'text-emerald-600 dark:text-emerald-400' },
      voided: { en: 'Voided', ar: 'ملغى', cls: 'text-rose-600 dark:text-rose-400' },
    };
    const m = map[status];
    return { text: isAr ? m.ar : m.en, cls: m.cls };
  };

  const nextKitchenStatus = (current: KitchenItemStatus): KitchenItemStatus | null => {
    if (current === 'queued' || current === 'pending') return 'preparing';
    if (current === 'preparing') return 'ready';
    if (current === 'ready') return 'served';
    return null;
  };

  const methodLabel = (method: PaymentMethod) => {
    if (method === 'card') return isAr ? 'بطاقة' : 'Card';
    if (method === 'cash') return isAr ? 'نقدي' : 'Cash';
    return isAr ? 'محفظة' : 'Wallet';
  };

  const stationLabel = (station: PrinterStation) => {
    if (!isAr) return station;
    if (station === 'Hot Kitchen') return 'المطبخ الساخن';
    if (station === 'Barista Bar') return 'بار الباريستا';
    return 'قسم الحلويات';
  };

  const openPaymentFor = (order: RestaurantOrder) => {
    const totals = computeOrderTotals(
      order.items,
      order.discountPercentage,
      getOrderFlatDiscount(order)
    );
    const balances = computeOrderPaymentBalances(totals.total, order.payments, order.splitChecks);
    setPayMethod('card');
    setShowSplitBuilder(false);
    setSplitMethod('equal');
    setSplitCheckCount(2);
    setSplitPercentages([50, 50]);
    const initialAssignments: Record<string, number> = {};
    order.items
      .filter((i) => i.status !== 'voided')
      .forEach((item, idx) => {
        initialAssignments[item.id] = idx % 2;
      });
    setSplitItemAssignments(initialAssignments);
    setLastSettledPaymentId(null);

    const firstUnpaid = balances.checkBalances.find((c) => c.remaining > 0.01);
    if (firstUnpaid) {
      setSelectedCheckId(firstUnpaid.check.id);
      const amtStr = firstUnpaid.remaining.toFixed(2);
      setAmountInput(amtStr);
      setCashTendered(amtStr);
    } else {
      setSelectedCheckId(null);
      const amtStr = balances.remaining.toFixed(2);
      setAmountInput(amtStr);
      setCashTendered(amtStr);
    }
    onOpenPaymentModal(order.id);
  };

  const updateSplitCount = (nextCount: number) => {
    const clamped = Math.max(2, Math.min(6, nextCount));
    setSplitCheckCount(clamped);
    const base = Math.floor(100 / clamped);
    const rem = 100 - base * clamped;
    setSplitPercentages(
      Array.from({ length: clamped }, (_, i) => base + (i === clamped - 1 ? rem : 0))
    );
  };

  const openReceiptPreview = (orderId: string, payment?: PaymentRecord, forceReprint?: boolean) => {
    const isReprint = forceReprint ?? (payment ? Boolean(printedPaymentIds[payment.id]) : true);
    if (payment) {
      setPrintedPaymentIds((prev) => ({ ...prev, [payment.id]: true }));
    }
    setThermalPreview({
      orderId,
      mode: 'payment_receipt',
      paymentId: payment?.id,
      isReprint,
    });
  };

  const openGuestCheckPreview = (order: RestaurantOrder) => {
    onPrintGuestCheck(order.id);
    setThermalPreview({
      orderId: order.id,
      mode: 'guest_check',
      isReprint: order.guestCheckPrinted,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header + Sub-View Switcher (Orders List | KDS Kitchen Board) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {isAr ? 'الطلبات وشاشة المطبخ (KDS)' : 'Orders & Kitchen Display (KDS)'}
          </h1>
          <p className="mt-1 text-xs text-[var(--tb-mu)]">
            {subView === 'list'
              ? `${filteredOrders.length} ${isAr ? 'طلب مطابق' : 'matching orders'}`
              : `${kdsOrders.length} ${isAr ? 'تذكرة نشطة في المطبخ' : 'active kitchen tickets'}`}
          </p>
        </div>

        <div
          role="tablist"
          aria-label={isAr ? 'وضع عرض الطلبات' : 'Orders workspace mode'}
          className="inline-flex items-center gap-1 p-1 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] self-start sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'list'}
            onClick={() => setSubView('list')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
              subView === 'list'
                ? 'bg-emerald-600 text-white'
                : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
            }`}
          >
            <ListChecks className="h-3.5 w-3.5" />
            <span>{isAr ? 'قائمة الطلبات' : 'Orders List'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'kds'}
            onClick={() => setSubView('kds')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
              subView === 'kds'
                ? 'bg-emerald-600 text-white'
                : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
            }`}
          >
            <ChefHat className="h-3.5 w-3.5" />
            <span>{isAr ? 'شاشة المطبخ (KDS)' : 'KDS Kitchen Board'}</span>
            {kdsCountsByStation.all > 0 && (
              <span
                className={`font-mono-num text-[11px] px-1.5 py-0.5 rounded-md ${
                  subView === 'kds'
                    ? 'bg-white/20 text-white'
                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {kdsCountsByStation.all}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Pending QR Orders Review Strip */}
      {pendingQrOrders.length > 0 && (
        <section
          aria-label={isAr ? 'طلبات QR بانتظار المراجعة' : 'Pending QR Orders'}
          className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-amber-800 dark:text-amber-200">
            <QrCode className="h-4 w-4 text-amber-500" />
            <span>
              {pendingQrOrders.length}{' '}
              {isAr
                ? 'طلبات QR من الطاولات بانتظار الاعتماد والإرسال للمطبخ'
                : 'QR table order(s) waiting for review'}
            </span>
          </div>
          <div
            className={`grid gap-3 ${
              pendingQrOrders.length === 1 ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
            }`}
          >
            {pendingQrOrders.map((qrOrder) => {
              const totals = computeOrderTotals(
                qrOrder.items,
                qrOrder.discountPercentage,
                getOrderFlatDiscount(qrOrder)
              );
              return (
                <div
                  key={qrOrder.id}
                  className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-3.5 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold">
                      {qrOrder.orderNumber} · {qrOrder.tableName ?? 'QR'}
                    </div>
                    <div className="text-xs text-[var(--tb-mu)] mt-0.5">
                      {totals.itemCount} {isAr ? 'أصناف' : 'items'} ·{' '}
                      <span className="font-mono-num font-semibold text-[var(--tb-tx)]">
                        {formatMoney(totals.total)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectOrder(qrOrder.id)}
                      className="min-h-[38px] px-3 rounded-lg border border-[var(--tb-ln)] text-xs font-semibold hover:bg-[var(--tb-s2)] whitespace-nowrap"
                    >
                      {isAr ? 'عرض' : 'Review'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onApproveQrOrder(qrOrder.id)}
                      className="min-h-[38px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap"
                    >
                      {isAr ? 'اعتماد وإرسال للمطبخ' : 'Accept & Send'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {subView === 'kds' ? (
        /* ========================== KDS KITCHEN BOARD VIEW ========================== */
        <div className="space-y-4">
          {/* Station Filter Strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setKdsStation('all')}
              className={`min-h-[40px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                kdsStation === 'all'
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'border-[var(--tb-ln)] bg-[var(--tb-s1)] text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
              }`}
            >
              <ChefHat className="h-3.5 w-3.5" />
              <span>{isAr ? 'كل المحطات' : 'All Stations'}</span>
              <span className="font-mono-num text-[11px] opacity-80">
                ({kdsCountsByStation.all})
              </span>
            </button>

            {PRINTER_STATIONS.map((station) => {
              const Icon =
                station === 'Hot Kitchen'
                  ? Flame
                  : station === 'Barista Bar'
                  ? Coffee
                  : Croissant;
              const active = kdsStation === station;
              return (
                <button
                  key={station}
                  type="button"
                  onClick={() => setKdsStation(station)}
                  className={`min-h-[40px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'border-[var(--tb-ln)] bg-[var(--tb-s1)] text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{stationLabel(station)}</span>
                  <span className="font-mono-num text-[11px] opacity-80">
                    ({kdsCountsByStation[station]})
                  </span>
                </button>
              );
            })}
          </div>

          {kdsOrders.length === 0 ? (
            <div className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-12 text-center space-y-2">
              <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
              <p className="text-sm font-semibold">
                {isAr ? 'لا توجد تذاكر معلقة في هذه المحطة' : 'All clear — no pending tickets for this station'}
              </p>
              <p className="text-xs text-[var(--tb-mu)]">
                {isAr
                  ? 'ستظهر الطلبات الجديدة المعتمدة هنا فوراً.'
                  : 'New POS and approved QR table orders appear here automatically.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
              {kdsOrders.map((order) => {
                const stationItems = order.items.filter(
                  (i) =>
                    i.status !== 'voided' &&
                    i.status !== 'served' &&
                    (kdsStation === 'all' || i.printerStation === kdsStation)
                );
                const hasQueuedOrPrep = stationItems.some(
                  (i) => i.status === 'queued' || i.status === 'pending' || i.status === 'preparing'
                );
                const ticketTone = stationItems.every((i) => i.status === 'ready')
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                  : stationItems.some((i) => i.status === 'preparing')
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                  : 'bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-300';

                const ticketStatusText = stationItems.every((i) => i.status === 'ready')
                  ? isAr
                    ? 'جاهز للتسليم'
                    : 'Ready to Serve'
                  : stationItems.some((i) => i.status === 'preparing')
                  ? isAr
                    ? 'قيد التحضير'
                    : 'Preparing'
                  : isAr
                  ? 'في الطابور'
                  : 'Queued';

                return (
                  <article
                    key={order.id}
                    className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] overflow-hidden flex flex-col"
                  >
                    {/* Top Ticket Header Bar */}
                    <div
                      className={`px-4 py-3 border-b border-[var(--tb-ln)] flex items-center justify-between gap-2 ${ticketTone}`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num text-base font-bold">
                            {order.orderNumber}
                          </span>
                          <span className="text-xs font-semibold opacity-90">
                            {order.orderType === 'dine_in'
                              ? order.tableName ?? (isAr ? 'صالة' : 'Dine in')
                              : order.orderType === 'takeaway'
                              ? isAr
                                ? 'تيك أواي'
                                : 'Takeaway'
                              : isAr
                              ? 'توصيل'
                              : 'Delivery'}
                          </span>
                        </div>
                        <div className="text-[11px] opacity-80 flex items-center gap-1.5 mt-0.5 font-mono-num">
                          <Clock className="h-3 w-3" />
                          <span>{order.createdAt.slice(11, 16)}</span>
                          <span>· {order.waiterName}</span>
                        </div>
                      </div>
                      <span className="text-[11px] font-bold uppercase tracking-wider">
                        {ticketStatusText}
                      </span>
                    </div>

                    {order.notes && (
                      <div className="px-4 py-2 bg-amber-500/10 border-b border-[var(--tb-ln)] text-xs text-amber-700 dark:text-amber-300 font-medium">
                        {isAr ? 'ملاحظة:' : 'Note:'} {order.notes}
                      </div>
                    )}

                    {/* Station Items */}
                    <div className="divide-y divide-[var(--tb-ln)] flex-1">
                      {stationItems.map((item) => {
                        const nextSt = nextKitchenStatus(item.status);
                        const stMeta = itemStatusLabel(item.status);
                        return (
                          <div key={item.id} className="px-4 py-3 flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline gap-2">
                                <span className="font-mono-num text-sm font-bold text-emerald-600 dark:text-emerald-400">
                                  {item.quantity}×
                                </span>
                                <span className="text-sm font-semibold">
                                  {isAr ? item.nameAr : item.name}
                                </span>
                              </div>
                              {item.modifiers.length > 0 && (
                                <p className="text-xs text-[var(--tb-mu)] mt-0.5 ps-6">
                                  + {item.modifiers.map((m) => (isAr ? m.nameAr : m.name)).join(', ')}
                                </p>
                              )}
                              {item.note && (
                                <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5 ps-6">
                                  “{item.note}”
                                </p>
                              )}
                              <div className="text-[11px] text-[var(--tb-mu)] mt-1 ps-6 flex items-center gap-2">
                                <span>{stationLabel(item.printerStation)}</span>
                                <span>·</span>
                                <span className={`font-semibold ${stMeta.cls}`}>{stMeta.text}</span>
                              </div>
                            </div>

                            {nextSt && (
                              <button
                                type="button"
                                onClick={() => onUpdateItemStatus(order.id, item.id, nextSt)}
                                className="min-h-[34px] px-2.5 rounded-lg border border-[var(--tb-ln)] hover:border-emerald-500 hover:bg-emerald-500/10 text-xs font-semibold capitalize whitespace-nowrap shrink-0 transition-colors"
                              >
                                {isAr
                                  ? nextSt === 'preparing'
                                    ? 'بدء'
                                    : nextSt === 'ready'
                                    ? 'جاهز'
                                    : 'تسليم'
                                  : nextSt}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Ticket Footer */}
                    <div className="px-4 py-3 border-t border-[var(--tb-ln)] bg-[var(--tb-s2)]/40 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectOrder(order.id)}
                        className="min-h-[38px] px-3 rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-s1)] hover:bg-[var(--tb-s2)] text-xs font-semibold whitespace-nowrap"
                      >
                        {isAr ? 'التفاصيل' : 'Order Detail'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onBumpKdsOrder(order.id, kdsStation)}
                        className={`min-h-[38px] px-4 rounded-lg text-white text-xs font-semibold whitespace-nowrap ${
                          hasQueuedOrPrep
                            ? 'bg-emerald-600 hover:bg-emerald-700'
                            : 'bg-sky-600 hover:bg-sky-700'
                        }`}
                      >
                        {hasQueuedOrPrep
                          ? isAr
                            ? 'تجهيز الكل (Bump)'
                            : 'Bump All Ready'
                          : isAr
                          ? 'تأكيد التقديم'
                          : 'Mark Served'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ========================== ORDERS LIST VIEW ========================== */
        <>
          {/* Filter Bar */}
          <section className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] p-4 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-[var(--tb-mu)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isAr
                    ? 'ابحث برقم الطلب أو العميل أو الطاولة...'
                    : 'Search order #, customer, or table...'
                }
                className="w-full min-h-[42px] ps-10 pe-4 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-sm"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | OrderType)}
              aria-label={isAr ? 'تصفية حسب النوع' : 'Filter by order type'}
              className="min-h-[42px] px-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-xs font-semibold"
            >
              <option value="all">{isAr ? 'كل أنواع الطلبات' : 'All types'}</option>
              <option value="dine_in">{isAr ? 'صالة' : 'Dine in'}</option>
              <option value="takeaway">{isAr ? 'تيك أواي' : 'Takeaway'}</option>
              <option value="delivery">{isAr ? 'توصيل' : 'Delivery'}</option>
            </select>

            <div className="flex items-center gap-1 p-1 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] overflow-x-auto">
              {(
                [
                  { id: 'all', label: isAr ? 'الكل' : 'All' },
                  { id: 'active', label: isAr ? 'نشط' : 'Open' },
                  { id: 'qr_pending', label: isAr ? 'QR معلق' : 'QR Pending' },
                  { id: 'paid', label: isAr ? 'مدفوع' : 'Paid' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    statusFilter === tab.id
                      ? 'bg-emerald-600 text-white'
                      : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </section>

          {/* Orders Table */}
          <section className="rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--tb-s2)]/60 text-xs text-[var(--tb-mu)]">
                  <tr>
                    <th className="text-start font-semibold px-5 py-3">
                      {isAr ? 'الطلب' : 'Order'}
                    </th>
                    <th className="text-start font-semibold px-4 py-3">
                      {isAr ? 'العميل' : 'Customer'}
                    </th>
                    <th className="text-start font-semibold px-4 py-3">
                      {isAr ? 'النوع / الطاولة' : 'Type / Table'}
                    </th>
                    <th className="text-start font-semibold px-4 py-3">
                      {isAr ? 'الحالة' : 'Status'}
                    </th>
                    <th className="text-end font-semibold px-4 py-3">
                      {isAr ? 'الإجمالي' : 'Total'}
                    </th>
                    <th className="text-end font-semibold px-5 py-3">
                      {isAr ? 'إجراءات' : 'Actions'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--tb-ln)]">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-10 text-center text-sm text-[var(--tb-mu)]"
                      >
                        {isAr ? 'لا توجد طلبات مطابقة.' : 'No orders match these filters.'}
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((order) => {
                      const totals = computeOrderTotals(
                        order.items,
                        order.discountPercentage,
                        getOrderFlatDiscount(order)
                      );
                      const balances = computeOrderPaymentBalances(
                        totals.total,
                        order.payments,
                        order.splitChecks
                      );
                      const st = statusLabel(order.status);
                      const isOpen =
                        order.status !== 'paid' &&
                        order.status !== 'voided' &&
                        order.status !== 'returned';

                      return (
                        <tr
                          key={order.id}
                          className="hover:bg-[var(--tb-s2)]/40 transition-colors"
                        >
                          <td className="px-5 py-3.5">
                            <button
                              type="button"
                              onClick={() => onSelectOrder(order.id)}
                              className="font-mono-num font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                            >
                              {order.orderNumber}
                            </button>
                            <div className="text-[11px] text-[var(--tb-mu)] font-mono-num">
                              {order.createdAt.slice(11, 16)}
                              {order.source === 'qr' ? ' · QR' : ''}
                              {order.splitChecks
                                ? ` · ${order.splitChecks.length} ${isAr ? 'شيكات' : 'checks'}`
                                : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-medium">
                            <div>{order.customerName ?? (isAr ? 'عميل صالة' : 'Walk-in')}</div>
                            {(order.customerPhone || order.promoCodeText || (order.pointsRedeemed ?? 0) > 0) && (
                              <div className="text-[11px] text-[var(--tb-mu)] font-mono-num mt-0.5">
                                {[
                                  order.customerPhone,
                                  order.promoCodeText ? order.promoCodeText : null,
                                  (order.pointsRedeemed ?? 0) > 0
                                    ? `${order.pointsRedeemed} ${isAr ? 'نقطة' : 'pts'}`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-[var(--tb-mu)]">
                            {order.orderType === 'dine_in'
                              ? `${isAr ? 'صالة' : 'Dine in'} · ${order.tableName ?? '—'}`
                              : order.orderType === 'takeaway'
                              ? isAr
                                ? 'تيك أواي'
                                : 'Takeaway'
                              : isAr
                              ? 'توصيل'
                              : 'Delivery'}
                          </td>
                          <td className="px-4 py-3.5">
                            <span className={`text-xs font-semibold ${st.cls}`}>{st.text}</span>
                            {isOpen && balances.totalPaid > 0 && (
                              <div className="text-[11px] font-mono-num text-amber-600 dark:text-amber-400 mt-0.5">
                                {isAr ? 'متبقي:' : 'Rem:'} {formatMoney(balances.remaining)}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-end font-mono-num font-semibold">
                            {formatMoney(totals.total)}
                          </td>
                          <td className="px-5 py-3.5 text-end">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onSelectOrder(order.id)}
                                className="min-h-[36px] px-3 rounded-lg border border-[var(--tb-ln)] text-xs font-semibold hover:bg-[var(--tb-s2)] whitespace-nowrap"
                              >
                                {isAr ? 'فتح' : 'Open'}
                              </button>
                              {isOpen && order.status !== 'draft' && (
                                <button
                                  type="button"
                                  onClick={() => openPaymentFor(order)}
                                  className="min-h-[36px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap"
                                >
                                  {balances.totalPaid > 0
                                    ? isAr
                                      ? 'استكمال الدفع'
                                      : 'Pay Balance'
                                    : isAr
                                    ? 'دفع'
                                    : 'Pay'}
                                </button>
                              )}
                              {order.status === 'paid' && order.payments.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openReceiptPreview(
                                      order.id,
                                      order.payments[order.payments.length - 1],
                                      true
                                    )
                                  }
                                  className="min-h-[36px] px-3 rounded-lg border border-[var(--tb-ln)] text-xs font-semibold hover:bg-[var(--tb-s2)] inline-flex items-center gap-1.5 whitespace-nowrap"
                                >
                                  <Receipt className="h-3.5 w-3.5" />
                                  <span>{isAr ? 'إيصال' : 'Receipt'}</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* ========================== ORDER DETAIL MODAL ========================== */}
      {activeDetailOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-detail-title"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[var(--tb-ln)] flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 id="order-detail-title" className="text-lg font-bold font-mono-num">
                    {activeDetailOrder.orderNumber}
                  </h2>
                  <span className={`text-xs font-bold ${statusLabel(activeDetailOrder.status).cls}`}>
                    {statusLabel(activeDetailOrder.status).text}
                  </span>
                </div>
                <p className="text-xs text-[var(--tb-mu)] mt-1">
                  {activeDetailOrder.tableName ? `${activeDetailOrder.tableName} · ` : ''}
                  {activeDetailOrder.waiterName} · {activeDetailOrder.createdAt.slice(11, 16)}
                  {activeDetailOrder.customerName ? ` · ${activeDetailOrder.customerName}` : ''}
                  {activeDetailOrder.customerPhone ? ` (${activeDetailOrder.customerPhone})` : ''}
                  {activeDetailOrder.customerTier ? ` · ${activeDetailOrder.customerTier.toUpperCase()}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectOrder(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="h-9 w-9 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Items & Kitchen Progression */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <ChefHat className="h-4 w-4 text-emerald-500" />
                    <span>
                      {isAr ? 'أصناف الطلب وحالة المطبخ' : 'Order items & kitchen status'}
                    </span>
                  </h3>
                  {activeDetailOrder.status !== 'paid' &&
                    activeDetailOrder.status !== 'voided' &&
                    activeDetailOrder.status !== 'returned' && (
                    <button
                      type="button"
                      onClick={() => {
                        const oid = activeDetailOrder.id;
                        onSelectOrder(null);
                        onAddItemsToOrder(oid);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{isAr ? 'إضافة أصناف' : 'Add items'}</span>
                    </button>
                  )}
                </div>

                <div className="divide-y divide-[var(--tb-ln)] rounded-xl border border-[var(--tb-ln)] overflow-hidden">
                  {activeDetailOrder.items.map((item) => {
                    const unitSum = computeLineUnitTotal(item.unitPrice, item.modifiers);
                    const nextStatus = nextKitchenStatus(item.status);
                    const isVoided = item.status === 'voided';
                    return (
                      <div
                        key={item.id}
                        className={`p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                          isVoided ? 'opacity-50 bg-rose-500/5' : ''
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num text-xs font-bold">{item.quantity}×</span>
                            <span className={`text-sm font-semibold ${isVoided ? 'line-through' : ''}`}>
                              {isAr ? item.nameAr : item.name}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--tb-mu)] mt-0.5">
                            {stationLabel(item.printerStation)}
                            {item.modifiers.length > 0 &&
                              ` · ${item.modifiers.map((m) => (isAr ? m.nameAr : m.name)).join(', ')}`}
                            {item.note && ` · "${item.note}"`}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono-num text-xs font-semibold">
                            {formatMoney(unitSum * item.quantity)}
                          </span>

                          {!isVoided &&
                            activeDetailOrder.status !== 'paid' &&
                            activeDetailOrder.status !== 'voided' &&
                            activeDetailOrder.status !== 'returned' && (
                              <>
                                {nextStatus && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateItemStatus(activeDetailOrder.id, item.id, nextStatus)
                                    }
                                    className="px-2.5 min-h-[34px] rounded-lg bg-[var(--tb-s2)] hover:bg-emerald-600 hover:text-white text-xs font-semibold transition-colors capitalize"
                                  >
                                    {isAr ? `تحويل: ${nextStatus}` : `Mark ${nextStatus}`}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onVoidItem(activeDetailOrder.id, item.id)}
                                  aria-label={`Void ${item.name}`}
                                  className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:text-rose-500 hover:bg-rose-500/10"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Printer Station Jobs */}
              {activeDetailOrder.printerJobs.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold text-[var(--tb-mu)] mb-2">
                    {isAr ? 'مهام طابعات المطبخ' : 'Kitchen printer jobs'}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {activeDetailOrder.printerJobs.map((job) => (
                      <div
                        key={job.id}
                        className="rounded-xl border border-[var(--tb-ln)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-semibold">{stationLabel(job.station)}</div>
                          <div className="text-[11px] text-[var(--tb-mu)] font-mono-num">
                            {job.status === 'printed'
                              ? isAr
                                ? `طُبعت ${job.printedAt}`
                                : `Printed ${job.printedAt}`
                              : isAr
                              ? 'فشلت الطباعة'
                              : 'Print failed'}
                          </div>
                        </div>
                        {job.status === 'failed' ? (
                          <button
                            type="button"
                            onClick={() => onRetryPrinterJob(activeDetailOrder.id, job.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 font-semibold"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>{isAr ? 'إعادة' : 'Retry'}</span>
                          </button>
                        ) : (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Payment History */}
              {activeDetailOrder.payments.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold text-[var(--tb-mu)] mb-2">
                    {isAr ? 'سجل المدفوعات' : 'Payment history'}
                  </h3>
                  <div className="divide-y divide-[var(--tb-ln)] rounded-xl border border-[var(--tb-ln)] overflow-hidden">
                    {activeDetailOrder.payments.map((pay) => {
                      const checkLabel = pay.checkId
                        ? activeDetailOrder.splitChecks?.find((c) => c.id === pay.checkId)?.label
                        : undefined;
                      return (
                        <div
                          key={pay.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <div className="font-semibold">
                              {checkLabel ? `${checkLabel} · ` : ''}
                              {methodLabel(pay.method)}
                            </div>
                            <div className="text-[11px] text-[var(--tb-mu)] font-mono-num">
                              {pay.paidAt.slice(11, 16)}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-mono-num font-bold">{formatMoney(pay.amount)}</span>
                            <button
                              type="button"
                              onClick={() => openReceiptPreview(activeDetailOrder.id, pay, true)}
                              className="min-h-[30px] px-2.5 rounded-lg border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <Receipt className="h-3 w-3" />
                              <span>{isAr ? 'إيصال' : 'Reprint'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Totals Summary */}
              {(() => {
                const totals = computeOrderTotals(
                  activeDetailOrder.items,
                  activeDetailOrder.discountPercentage,
                  getOrderFlatDiscount(activeDetailOrder)
                );
                const balances = computeOrderPaymentBalances(
                  totals.total,
                  activeDetailOrder.payments,
                  activeDetailOrder.splitChecks
                );
                const ruleDiscountAmount = roundMoney(
                  totals.discountAmount - totals.flatDiscountAmount
                );
                return (
                  <div className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s2)]/40 p-4 space-y-1.5 text-xs">
                    <div className="flex justify-between text-[var(--tb-mu)]">
                      <span>{isAr ? 'الإجمالي الفرعي' : 'Subtotal'}</span>
                      <span className="font-mono-num">{formatMoney(totals.subtotal)}</span>
                    </div>
                    {ruleDiscountAmount > 0 && (
                      <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                        <span>
                          {isAr
                            ? `خصم (${activeDetailOrder.discountPercentage}%)`
                            : `Discount (${activeDetailOrder.discountPercentage}%)`}
                        </span>
                        <span className="font-mono-num">-{formatMoney(ruleDiscountAmount)}</span>
                      </div>
                    )}
                    {(activeDetailOrder.promoDiscountAmount ?? 0) > 0 && (
                      <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                        <span>
                          {isAr
                            ? `كود خصم (${activeDetailOrder.promoCodeText ?? 'PROMO'})`
                            : `Promo (${activeDetailOrder.promoCodeText ?? 'PROMO'})`}
                        </span>
                        <span className="font-mono-num">
                          -{formatMoney(activeDetailOrder.promoDiscountAmount ?? 0)}
                        </span>
                      </div>
                    )}
                    {(activeDetailOrder.pointsDiscountAmount ?? 0) > 0 && (
                      <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                        <span>
                          {isAr
                            ? `نقاط ولاء مستبدلة (${activeDetailOrder.pointsRedeemed ?? 0})`
                            : `Loyalty Redeemed (${activeDetailOrder.pointsRedeemed ?? 0} pts)`}
                        </span>
                        <span className="font-mono-num">
                          -{formatMoney(activeDetailOrder.pointsDiscountAmount ?? 0)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-[var(--tb-mu)]">
                      <span>{isAr ? 'ضريبة القيمة المضافة (14%)' : 'VAT (14%)'}</span>
                      <span className="font-mono-num">{formatMoney(totals.vatAmount)}</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-[var(--tb-ln)] text-base font-bold text-[var(--tb-tx)]">
                      <span>{isAr ? 'الإجمالي' : 'Total'}</span>
                      <span className="font-mono-num">{formatMoney(totals.total)}</span>
                    </div>
                    {(activeDetailOrder.pointsEarned ?? 0) > 0 && (
                      <div className="flex justify-between text-xs font-semibold text-emerald-600 dark:text-emerald-400 pt-1">
                        <span>{isAr ? 'نقاط الولاء المكتسبة' : 'Loyalty points earned'}</span>
                        <span className="font-mono-num">+{activeDetailOrder.pointsEarned}</span>
                      </div>
                    )}
                    {balances.totalPaid > 0 && balances.remaining > 0.01 && (
                      <div className="flex justify-between text-xs font-semibold text-amber-600 dark:text-amber-400 pt-1">
                        <span>{isAr ? 'الرصيد المتبقي' : 'Balance remaining'}</span>
                        <span className="font-mono-num">{formatMoney(balances.remaining)}</span>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-[var(--tb-ln)] flex flex-wrap items-center justify-between gap-2 bg-[var(--tb-s1)]">
              {activeDetailOrder.status !== 'paid' &&
              activeDetailOrder.status !== 'voided' &&
              activeDetailOrder.status !== 'returned' ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onVoidOrder(activeDetailOrder.id);
                      onSelectOrder(null);
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-semibold"
                  >
                    {isAr ? 'إلغاء الطلب' : 'Void order'}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openGuestCheckPreview(activeDetailOrder)}
                      className="min-h-[40px] px-3.5 rounded-xl border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>
                        {activeDetailOrder.guestCheckPrinted
                          ? isAr
                            ? 'إعادة شيك الضيف'
                            : 'Reprint Guest Check'
                          : isAr
                          ? 'معاينة شيك الضيف'
                          : 'Guest Check'}
                      </span>
                    </button>

                    {activeDetailOrder.source === 'qr' && activeDetailOrder.status === 'draft' ? (
                      <button
                        type="button"
                        onClick={() => onApproveQrOrder(activeDetailOrder.id)}
                        className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                      >
                        {isAr ? 'اعتماد وإرسال للمطبخ' : 'Accept & send to kitchen'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const target = activeDetailOrder;
                          onSelectOrder(null);
                          openPaymentFor(target);
                        }}
                        className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                      >
                        {isAr ? 'تحصيل / تقسيم الحساب' : 'Pay / Split Bill'}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className="w-full space-y-3">
                  {showReturnForm && activeDetailOrder.status === 'paid' && (
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 space-y-3">
                      <div className="text-xs font-bold text-rose-700 dark:text-rose-300">
                        {isAr ? 'تسجيل مرتجع للفاتورة' : 'Issue Full Order Return'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={returnReason}
                          onChange={(e) => setReturnReason(e.target.value)}
                          placeholder={isAr ? 'سبب الاسترجاع...' : 'Return reason...'}
                          aria-label={isAr ? 'سبب الاسترجاع' : 'Return reason'}
                          className="sm:col-span-2 min-h-[38px] px-3 rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-xs"
                        />
                        <select
                          value={returnMethod}
                          onChange={(e) => setReturnMethod(e.target.value as PaymentMethod)}
                          aria-label={isAr ? 'طريقة الاسترداد' : 'Refund method'}
                          className="min-h-[38px] px-2.5 rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-xs font-semibold"
                        >
                          <option value="cash">{isAr ? 'استرداد نقدي' : 'Cash refund'}</option>
                          <option value="card">{isAr ? 'استرداد بطاقة' : 'Card refund'}</option>
                          <option value="wallet">{isAr ? 'استرداد محفظة' : 'Wallet refund'}</option>
                        </select>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowReturnForm(false);
                            setReturnReason('');
                          }}
                          className="min-h-[34px] px-3 rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-s1)] text-xs font-semibold"
                        >
                          {isAr ? 'إلغاء' : 'Cancel'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onReturnOrder(activeDetailOrder.id, returnReason, returnMethod);
                            setShowReturnForm(false);
                            setReturnReason('');
                          }}
                          className="min-h-[34px] px-3.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                        >
                          {isAr ? 'تأكيد المرتجع' : 'Confirm Return'}
                        </button>
                      </div>
                    </div>
                  )}

                  {activeDetailOrder.status === 'returned' && activeDetailOrder.returnReason && (
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <strong>{isAr ? 'سبب المرتجع:' : 'Return reason:'}</strong>{' '}
                        {activeDetailOrder.returnReason}
                      </span>
                      <span className="font-mono-num">
                        {activeDetailOrder.returnApprovedBy ?? ''}
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--tb-mu)]">
                    <span>
                      {activeDetailOrder.invoiceNumber
                        ? `${isAr ? 'رقم الفاتورة:' : 'Invoice:'} ${activeDetailOrder.invoiceNumber}`
                        : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      {activeDetailOrder.status === 'paid' && !showReturnForm && (
                        <button
                          type="button"
                          onClick={() => {
                            setReturnMethod(activeDetailOrder.payments[0]?.method ?? 'cash');
                            setShowReturnForm(true);
                          }}
                          className="min-h-[40px] px-3.5 rounded-xl border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 font-semibold"
                        >
                          {isAr ? 'استرجاع الفاتورة' : 'Issue Return'}
                        </button>
                      )}
                      {activeDetailOrder.payments.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            openReceiptPreview(
                              activeDetailOrder.id,
                              activeDetailOrder.payments[activeDetailOrder.payments.length - 1],
                              true
                            )
                          }
                          className="min-h-[40px] px-3.5 rounded-xl border border-[var(--tb-ln)] text-[var(--tb-tx)] font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--tb-s2)]"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          <span>{isAr ? 'طباعة الإيصال' : 'Reprint Receipt'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setShowReturnForm(false);
                          onSelectOrder(null);
                        }}
                        className="min-h-[40px] px-4 rounded-xl border border-[var(--tb-ln)] text-[var(--tb-tx)] font-semibold"
                      >
                        {isAr ? 'إغلاق' : 'Close'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================== PAYMENT & SPLIT BILL DIALOG ========================== */}
      {activePaymentOrder && (() => {
        const totals = computeOrderTotals(
          activePaymentOrder.items,
          activePaymentOrder.discountPercentage,
          getOrderFlatDiscount(activePaymentOrder)
        );
        const balances = computeOrderPaymentBalances(
          totals.total,
          activePaymentOrder.payments,
          activePaymentOrder.splitChecks
        );
        const hasSplit = Boolean(
          activePaymentOrder.splitChecks && activePaymentOrder.splitChecks.length > 0
        );
        const selectedCheckBalance = hasSplit
          ? balances.checkBalances.find((c) => c.check.id === selectedCheckId) ?? null
          : null;

        const maxPayable = selectedCheckBalance
          ? selectedCheckBalance.remaining
          : balances.remaining;

        const parsedAmount = roundMoney(Number.parseFloat(amountInput) || 0);
        const payableNow = Math.min(maxPayable, Math.max(0, parsedAmount));
        const tenderedNum = roundMoney(Number.parseFloat(cashTendered) || 0);
        const changeDue = payMethod === 'cash' ? Math.max(0, roundMoney(tenderedNum - payableNow)) : 0;
        const canSettle =
          balances.remaining > 0.01 &&
          payableNow > 0.01 &&
          (!hasSplit || Boolean(selectedCheckBalance && selectedCheckBalance.remaining > 0.01)) &&
          (payMethod !== 'cash' || tenderedNum >= payableNow);

        const activeItems = activePaymentOrder.items.filter((i) => i.status !== 'voided');
        const pctSum = splitPercentages.reduce((s, v) => s + v, 0);
        const canApplySplit =
          activePaymentOrder.payments.length === 0 &&
          (splitMethod !== 'percentage' || Math.abs(pctSum - 100) < 0.05);

        const previewChecks = showSplitBuilder
          ? computeSplitChecks(
              activePaymentOrder.items,
              activePaymentOrder.discountPercentage,
              splitMethod,
              splitCheckCount,
              splitPercentages,
              splitItemAssignments,
              getOrderFlatDiscount(activePaymentOrder)
            )
          : [];

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-dialog-title"
          >
            <div className="w-full max-w-xl rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
              {/* Dialog Header */}
              <div className="px-6 py-4 border-b border-[var(--tb-ln)] flex items-start justify-between gap-4">
                <div>
                  <h2 id="payment-dialog-title" className="text-lg font-bold">
                    {isAr ? 'تسوية الحساب وتقسيم الفاتورة' : 'Order Payment & Split Bill'}
                  </h2>
                  <p className="text-xs text-[var(--tb-mu)] font-mono-num mt-0.5">
                    {activePaymentOrder.orderNumber}
                    {activePaymentOrder.tableName ? ` · ${activePaymentOrder.tableName}` : ''}
                    {activePaymentOrder.invoiceNumber
                      ? ` · ${activePaymentOrder.invoiceNumber}`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openGuestCheckPreview(activePaymentOrder)}
                    className="min-h-[34px] px-2.5 rounded-lg border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>{isAr ? 'شيك الضيف' : 'Guest Check'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPaymentModal(null)}
                    aria-label={isAr ? 'إغلاق' : 'Close'}
                    className="h-9 w-9 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                {/* Summary Strip */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s2)]/40 p-3">
                    <div className="text-[11px] text-[var(--tb-mu)]">
                      {isAr ? 'إجمالي الطلب' : 'Order Total'}
                    </div>
                    <div className="mt-0.5 font-mono-num text-sm font-bold">
                      {formatMoney(totals.total)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s2)]/40 p-3">
                    <div className="text-[11px] text-[var(--tb-mu)]">
                      {isAr ? 'المدفوع' : 'Paid'}
                    </div>
                    <div className="mt-0.5 font-mono-num text-sm font-bold text-emerald-600 dark:text-emerald-400">
                      {formatMoney(balances.totalPaid)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s2)]/40 p-3">
                    <div className="text-[11px] text-[var(--tb-mu)]">
                      {isAr ? 'المتبقي' : 'Balance Remaining'}
                    </div>
                    <div className="mt-0.5 font-mono-num text-sm font-bold text-amber-600 dark:text-amber-400">
                      {formatMoney(balances.remaining)}
                    </div>
                  </div>
                </div>

                {/* Split Bill Configurator (when no payments have been recorded and not yet split) */}
                {!hasSplit && activePaymentOrder.payments.length === 0 && (
                  <div className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)]/60 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowSplitBuilder((prev) => !prev)}
                      className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold hover:bg-[var(--tb-s2)]/50 transition-colors"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Split className="h-4 w-4 text-emerald-500" />
                        <span>{isAr ? 'تقسيم الفاتورة على عدة شيكات' : 'Split Bill into Multiple Checks'}</span>
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {showSplitBuilder
                          ? isAr
                            ? 'إخفاء'
                            : 'Hide'
                          : isAr
                          ? 'تهيئة التقسيم'
                          : 'Configure Split'}
                      </span>
                    </button>

                    {showSplitBuilder && (
                      <div className="px-4 pb-4 pt-2 border-t border-[var(--tb-ln)] space-y-4">
                        {/* Split Method + Check Count */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-[var(--tb-mu)] mb-1.5">
                              {isAr ? 'طريقة التقسيم' : 'Split Method'}
                            </label>
                            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s1)]">
                              {(
                                [
                                  { id: 'equal', label: isAr ? 'متساوي' : 'Equal' },
                                  { id: 'percentage', label: isAr ? 'نسبة %' : 'Percent' },
                                  { id: 'items', label: isAr ? 'أصناف' : 'By Items' },
                                ] as const
                              ).map((m) => (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => setSplitMethod(m.id)}
                                  className={`py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                                    splitMethod === m.id
                                      ? 'bg-emerald-600 text-white'
                                      : 'text-[var(--tb-mu)] hover:text-[var(--tb-tx)]'
                                  }`}
                                >
                                  {m.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor="split-check-count"
                              className="block text-[11px] font-semibold text-[var(--tb-mu)] mb-1.5"
                            >
                              {isAr ? 'عدد الشيكات' : 'Number of Checks'}
                            </label>
                            <div className="flex items-center gap-2">
                              {[2, 3, 4, 5].map((cnt) => (
                                <button
                                  key={cnt}
                                  type="button"
                                  onClick={() => updateSplitCount(cnt)}
                                  className={`flex-1 min-h-[36px] rounded-lg border font-mono-num text-xs font-bold ${
                                    splitCheckCount === cnt
                                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                      : 'border-[var(--tb-ln)] bg-[var(--tb-s1)]'
                                  }`}
                                >
                                  {cnt}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Percentage Inputs */}
                        {splitMethod === 'percentage' && (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-[var(--tb-mu)]">
                                {isAr ? 'نسبة كل شيك (المجموع 100%)' : 'Percentage per check (must sum to 100%)'}
                              </span>
                              <span
                                className={`font-mono-num font-bold ${
                                  Math.abs(pctSum - 100) < 0.05
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {pctSum.toFixed(0)}%
                              </span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                              {splitPercentages.map((pct, idx) => (
                                <div
                                  key={idx}
                                  className="rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-s1)] px-2.5 py-2 flex items-center justify-between gap-2"
                                >
                                  <span className="text-[11px] font-semibold">
                                    {isAr ? `شيك ${idx + 1}` : `Check ${idx + 1}`}
                                  </span>
                                  <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    value={pct}
                                    onChange={(e) => {
                                      const val = Number.parseFloat(e.target.value) || 0;
                                      setSplitPercentages((prev) =>
                                        prev.map((v, i) => (i === idx ? val : v))
                                      );
                                    }}
                                    className="w-16 text-end font-mono-num text-xs font-bold bg-transparent border-b border-[var(--tb-ln)] focus:outline-none focus:border-emerald-500"
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Item Assignments */}
                        {splitMethod === 'items' && (
                          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                            {activeItems.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-s1)] px-3 py-2 text-xs"
                              >
                                <span className="truncate font-medium">
                                  {item.quantity}× {isAr ? item.nameAr : item.name}
                                </span>
                                <select
                                  value={splitItemAssignments[item.id] ?? 0}
                                  onChange={(e) =>
                                    setSplitItemAssignments((prev) => ({
                                      ...prev,
                                      [item.id]: Number.parseInt(e.target.value, 10) || 0,
                                    }))
                                  }
                                  className="rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-bg)] px-2 py-1 text-xs font-semibold"
                                >
                                  {Array.from({ length: splitCheckCount }, (_, idx) => (
                                    <option key={idx} value={idx}>
                                      {isAr ? `شيك ${idx + 1}` : `Check ${idx + 1}`}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Live Preview */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {previewChecks.map((chk) => (
                            <div
                              key={chk.id}
                              className="rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-s1)] px-3 py-2 text-xs"
                            >
                              <div className="text-[11px] text-[var(--tb-mu)]">{chk.label}</div>
                              <div className="font-mono-num font-bold mt-0.5">
                                {formatMoney(chk.amountDue)}
                              </div>
                            </div>
                          ))}
                        </div>

                        <button
                          type="button"
                          disabled={!canApplySplit}
                          onClick={() => {
                            onSplitOrder(
                              activePaymentOrder.id,
                              splitMethod,
                              splitCheckCount,
                              splitPercentages,
                              splitItemAssignments
                            );
                            setShowSplitBuilder(false);
                          }}
                          className="w-full min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-semibold"
                        >
                          {isAr ? 'اعتماد تقسيم الفاتورة' : 'Apply Split Checks'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Existing Split Check Balances Selector */}
                {hasSplit && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-[var(--tb-mu)]">
                        {isAr ? 'الشيكات المقسمة' : 'Split Check Balances'}
                      </h3>
                      {activePaymentOrder.payments.length === 0 && (
                        <button
                          type="button"
                          onClick={() => onResetSplit(activePaymentOrder.id)}
                          className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                        >
                          {isAr ? 'إلغاء التقسيم' : 'Reset split'}
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {balances.checkBalances.map(({ check, paid, remaining }) => {
                        const isSettled = remaining <= 0.01;
                        const isSelected = selectedCheckId === check.id && !isSettled;
                        return (
                          <button
                            key={check.id}
                            type="button"
                            disabled={isSettled}
                            onClick={() => {
                              setSelectedCheckId(check.id);
                              const amtStr = remaining.toFixed(2);
                              setAmountInput(amtStr);
                              setCashTendered(amtStr);
                            }}
                            className={`text-start rounded-xl border p-3.5 transition-colors ${
                              isSettled
                                ? 'border-emerald-500/30 bg-emerald-500/10 opacity-85 cursor-default'
                                : isSelected
                                ? 'border-emerald-500 bg-emerald-500/10'
                                : 'border-[var(--tb-ln)] hover:bg-[var(--tb-s2)]/60'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold">{check.label}</span>
                              <span
                                className={`text-[11px] font-semibold ${
                                  isSettled
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {isSettled
                                  ? isAr
                                    ? 'مدفوع بالكامل'
                                    : 'Settled'
                                  : isAr
                                  ? 'معلق'
                                  : 'Due'}
                              </span>
                            </div>
                            <div className="mt-1.5 flex items-baseline justify-between text-xs font-mono-num">
                              <span className="text-[var(--tb-mu)]">
                                {check.splitMethod === 'percentage' && check.percentage
                                  ? `${check.percentage}%`
                                  : check.splitMethod === 'items'
                                  ? `${check.assignedItemIds.length} ${isAr ? 'أصناف' : 'items'}`
                                  : isAr
                                  ? 'متساوي'
                                  : 'Equal'}
                              </span>
                              <span className="font-bold">
                                {isSettled
                                  ? formatMoney(paid)
                                  : formatMoney(remaining)}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Active Payment Form when balance remains */}
                {balances.remaining > 0.01 ? (
                  <div className="space-y-4 pt-1">
                    <div className="rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-s2)]/40 p-4 flex items-center justify-between gap-4">
                      <div>
                        <span className="text-xs text-[var(--tb-mu)] block">
                          {selectedCheckBalance
                            ? `${isAr ? 'سداد' : 'Paying'} ${selectedCheckBalance.check.label}`
                            : isAr
                            ? 'المبلغ المطلوب الآن'
                            : 'Amount to pay now'}
                        </span>
                        <span className="font-mono-num text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                          {formatMoney(payableNow)}
                        </span>
                      </div>

                      {!hasSplit && (
                        <div className="w-36">
                          <label
                            htmlFor="pay-amount-input"
                            className="block text-[11px] text-[var(--tb-mu)] mb-1"
                          >
                            {isAr ? 'قيمة الدفعة' : 'Payment amount'}
                          </label>
                          <input
                            id="pay-amount-input"
                            type="number"
                            step="0.01"
                            min="0.01"
                            max={maxPayable}
                            value={amountInput}
                            onChange={(e) => {
                              setAmountInput(e.target.value);
                              if (payMethod === 'cash') setCashTendered(e.target.value);
                            }}
                            className="w-full min-h-[38px] px-2.5 rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num text-sm font-bold text-end"
                          />
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'card', label: isAr ? 'بطاقة' : 'Card', icon: CreditCard },
                          { id: 'cash', label: isAr ? 'نقدي' : 'Cash', icon: Banknote },
                          { id: 'wallet', label: isAr ? 'محفظة' : 'Wallet', icon: Smartphone },
                        ] as const
                      ).map((m) => {
                        const Icon = m.icon;
                        const active = payMethod === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setPayMethod(m.id)}
                            className={`min-h-[52px] rounded-xl border flex flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors ${
                              active
                                ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                : 'border-[var(--tb-ln)] hover:bg-[var(--tb-s2)]'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                            <span>{m.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {payMethod === 'cash' && (
                      <div className="space-y-2">
                        <label htmlFor="cash-tendered-input" className="block text-xs font-semibold">
                          {isAr ? 'المبلغ المستلم نقداً' : 'Cash tendered (EGP)'}
                        </label>
                        <input
                          id="cash-tendered-input"
                          type="number"
                          step="0.01"
                          value={cashTendered}
                          onChange={(e) => setCashTendered(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] font-mono-num text-base font-bold"
                        />
                        <div className="flex justify-between text-xs pt-1">
                          <span className="text-[var(--tb-mu)]">
                            {isAr ? 'الباقي للعميل' : 'Change due'}
                          </span>
                          <span className="font-mono-num font-bold text-[var(--tb-tx)]">
                            {formatMoney(changeDue)}
                          </span>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={!canSettle}
                      onClick={() => {
                        const pid = onSettlePayment(
                          activePaymentOrder.id,
                          payMethod,
                          payableNow,
                          payMethod === 'cash' ? tenderedNum : payableNow,
                          selectedCheckBalance?.check.id
                        );
                        if (pid) {
                          setLastSettledPaymentId(pid);
                        }
                      }}
                      className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-sm font-semibold"
                    >
                      {selectedCheckBalance
                        ? isAr
                          ? `تحصيل ${selectedCheckBalance.check.label}`
                          : `Complete ${selectedCheckBalance.check.label}`
                        : isAr
                        ? 'تأكيد التحصيل'
                        : 'Complete Payment'}
                    </button>
                  </div>
                ) : (
                  /* Fully Settled Banner */
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
                      <div>
                        <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                          {isAr ? 'تم تحصيل الفاتورة بالكامل' : 'Order fully settled'}
                        </div>
                        <div className="text-xs text-[var(--tb-mu)] font-mono-num">
                          {activePaymentOrder.invoiceNumber ?? ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {activePaymentOrder.payments.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const targetPay =
                              activePaymentOrder.payments.find(
                                (p) => p.id === lastSettledPaymentId
                              ) ??
                              activePaymentOrder.payments[
                                activePaymentOrder.payments.length - 1
                              ];
                            openReceiptPreview(activePaymentOrder.id, targetPay, false);
                          }}
                          className="min-h-[38px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          <span>{isAr ? 'عرض إيصال 80mm' : 'View 80mm Receipt'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenPaymentModal(null)}
                        className="min-h-[38px] px-3.5 rounded-lg border border-[var(--tb-ln)] text-xs font-semibold hover:bg-[var(--tb-s2)]"
                      >
                        {isAr ? 'إغلاق' : 'Done'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Payment History inside Settlement Modal */}
                {activePaymentOrder.payments.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold text-[var(--tb-mu)] mb-2">
                      {isAr ? 'المدفوعات المسجلة' : 'Payment history'}
                    </h3>
                    <div className="divide-y divide-[var(--tb-ln)] rounded-xl border border-[var(--tb-ln)] overflow-hidden">
                      {activePaymentOrder.payments.map((pay) => {
                        const chkLabel = pay.checkId
                          ? activePaymentOrder.splitChecks?.find((c) => c.id === pay.checkId)?.label
                          : undefined;
                        const alreadyPrinted = Boolean(printedPaymentIds[pay.id]);
                        return (
                          <div
                            key={pay.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <span className="font-semibold">
                                {chkLabel ? `${chkLabel} · ` : ''}
                                {methodLabel(pay.method)}
                              </span>
                              <span className="text-[var(--tb-mu)] font-mono-num ms-2">
                                {pay.paidAt.slice(11, 16)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2.5">
                              <span className="font-mono-num font-bold">
                                {formatMoney(pay.amount)}
                              </span>
                              <button
                                type="button"
                                onClick={() => openReceiptPreview(activePaymentOrder.id, pay)}
                                className="min-h-[30px] px-2.5 rounded-lg border border-[var(--tb-ln)] hover:bg-[var(--tb-s2)] text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <Receipt className="h-3 w-3" />
                                <span>
                                  {alreadyPrinted
                                    ? isAr
                                      ? 'إعادة طباعة'
                                      : 'Reprint'
                                    : isAr
                                    ? 'إيصال'
                                    : 'Receipt'}
                                </span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ========================== 80mm THERMAL RECEIPT & GUEST CHECK PREVIEW ========================== */}
      {thermalPreview && activeThermalOrder && (() => {
        const totals = computeOrderTotals(
          activeThermalOrder.items,
          activeThermalOrder.discountPercentage,
          getOrderFlatDiscount(activeThermalOrder)
        );
        const ruleDiscountAmount = roundMoney(totals.discountAmount - totals.flatDiscountAmount);
        const balances = computeOrderPaymentBalances(
          totals.total,
          activeThermalOrder.payments,
          activeThermalOrder.splitChecks
        );
        const targetPayment =
          (thermalPreview.paymentId
            ? activeThermalOrder.payments.find((p) => p.id === thermalPreview.paymentId)
            : activeThermalOrder.payments[activeThermalOrder.payments.length - 1]) ?? null;
        const targetCheck = targetPayment?.checkId
          ? activeThermalOrder.splitChecks?.find((c) => c.id === targetPayment.checkId) ?? null
          : null;

        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="thermal-preview-title"
          >
            <div className="w-full max-w-md rounded-2xl border border-[var(--tb-ln)] bg-[var(--tb-s1)] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
              {/* Controls Bar */}
              <div className="px-5 py-3.5 border-b border-[var(--tb-ln)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-1 rounded-lg border border-[var(--tb-ln)] bg-[var(--tb-bg)]">
                  {activeThermalOrder.payments.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setThermalPreview((prev) =>
                          prev ? { ...prev, mode: 'payment_receipt' } : prev
                        )
                      }
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                        thermalPreview.mode === 'payment_receipt'
                          ? 'bg-emerald-600 text-white'
                          : 'text-[var(--tb-mu)]'
                      }`}
                    >
                      {isAr ? 'إيصال الدفع' : 'Payment Receipt'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setThermalPreview((prev) =>
                        prev ? { ...prev, mode: 'guest_check' } : prev
                      )
                    }
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                      thermalPreview.mode === 'guest_check'
                        ? 'bg-emerald-600 text-white'
                        : 'text-[var(--tb-mu)]'
                    }`}
                  >
                    {isAr ? 'شيك الضيف' : 'Guest Check'}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>{isAr ? 'طباعة 80mm' : 'Print 80mm'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setThermalPreview(null)}
                    aria-label={isAr ? 'إغلاق' : 'Close'}
                    className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* 80mm Thermal Paper Sheet */}
              <div className="flex-1 overflow-y-auto p-6 bg-zinc-200/70 dark:bg-zinc-950/70 flex justify-center">
                <div
                  dir="ltr"
                  className="w-[304px] bg-white text-zinc-900 px-4 py-5 shadow-lg font-mono text-[12px] leading-relaxed"
                >
                  {/* Brand / Company Header */}
                  <div className="text-center border-b border-dashed border-zinc-400 pb-3">
                    <div id="thermal-preview-title" className="text-base font-extrabold tracking-tight">
                      TallyBox Hospitality
                    </div>
                    <div className="text-[11px] text-zinc-600">
                      {activeBranch.name} ({activeBranch.code})
                    </div>
                    <div className="text-[11px] text-zinc-600">{activeBranch.city}, Egypt</div>
                    <div className="mt-2 font-bold uppercase tracking-widest text-[12px]">
                      {thermalPreview.mode === 'payment_receipt'
                        ? 'Payment Receipt'
                        : 'Guest Check (Proforma)'}
                    </div>
                  </div>

                  {/* REPRINT Stamp (matching TallyBox-APP payment_receipt.html) */}
                  {(thermalPreview.mode === 'payment_receipt'
                    ? thermalPreview.isReprint
                    : activeThermalOrder.guestCheckPrinted) && (
                    <div className="my-2.5 border border-dashed border-zinc-900 py-1 text-center font-bold tracking-[0.2em] text-[11px]">
                      REPRINT
                    </div>
                  )}

                  {/* Metadata Rows */}
                  <div className="py-2.5 border-b border-dashed border-zinc-400 space-y-1 text-[11px]">
                    {thermalPreview.mode === 'payment_receipt' && targetPayment && (
                      <div className="flex justify-between">
                        <span className="text-zinc-600">Receipt No</span>
                        <span className="font-bold">
                          {activeThermalOrder.invoiceNumber ??
                            `RCP-${targetPayment.id.slice(-5).toUpperCase()}`}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-zinc-600">Date &amp; time</span>
                      <span>
                        {(targetPayment?.paidAt ?? activeThermalOrder.createdAt).slice(0, 10)}{' '}
                        {(targetPayment?.paidAt ?? activeThermalOrder.createdAt).slice(11, 16)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-600">Order #</span>
                      <span className="font-bold">{activeThermalOrder.orderNumber}</span>
                    </div>
                    {activeThermalOrder.tableName && (
                      <div className="flex justify-between">
                        <span className="text-zinc-600">Table</span>
                        <span>{activeThermalOrder.tableName}</span>
                      </div>
                    )}
                    {thermalPreview.mode === 'payment_receipt' && targetCheck && (
                      <div className="flex justify-between">
                        <span className="text-zinc-600">Check</span>
                        <span className="font-bold">{targetCheck.label}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-zinc-600">Cashier</span>
                      <span>{activeCashier.name}</span>
                    </div>
                    {activeThermalOrder.customerName && (
                      <div className="flex justify-between">
                        <span className="text-zinc-600">Guest</span>
                        <span>
                          {activeThermalOrder.customerName}
                          {activeThermalOrder.customerTier
                            ? ` (${activeThermalOrder.customerTier.toUpperCase()})`
                            : ''}
                        </span>
                      </div>
                    )}
                    {activeThermalOrder.customerPhone && (
                      <div className="flex justify-between">
                        <span className="text-zinc-600">Phone</span>
                        <span>{activeThermalOrder.customerPhone}</span>
                      </div>
                    )}
                  </div>

                  {thermalPreview.mode === 'guest_check' ? (
                    /* Guest Check Itemized Lines */
                    <>
                      <div className="py-2.5 border-b border-dashed border-zinc-400 space-y-1.5">
                        {activeThermalOrder.items
                          .filter((i) => i.status !== 'voided')
                          .map((item) => {
                            const lineTotal =
                              computeLineUnitTotal(item.unitPrice, item.modifiers) * item.quantity;
                            return (
                              <div key={item.id}>
                                <div className="flex justify-between gap-2">
                                  <span className="font-semibold">
                                    {item.quantity}x {item.name}
                                  </span>
                                  <span>{lineTotal.toFixed(2)}</span>
                                </div>
                                {item.modifiers.length > 0 && (
                                  <div className="text-[10px] text-zinc-600 ps-3">
                                    + {item.modifiers.map((m) => m.name).join(', ')}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                      </div>

                      <div className="py-2.5 border-b border-dashed border-zinc-400 space-y-1 text-[11px]">
                        <div className="flex justify-between">
                          <span>Subtotal</span>
                          <span>{totals.subtotal.toFixed(2)} EGP</span>
                        </div>
                        {ruleDiscountAmount > 0 && (
                          <div className="flex justify-between">
                            <span>Discount ({activeThermalOrder.discountPercentage}%)</span>
                            <span>-{ruleDiscountAmount.toFixed(2)} EGP</span>
                          </div>
                        )}
                        {(activeThermalOrder.promoDiscountAmount ?? 0) > 0 && (
                          <div className="flex justify-between">
                            <span>Promo ({activeThermalOrder.promoCodeText ?? 'PROMO'})</span>
                            <span>-{(activeThermalOrder.promoDiscountAmount ?? 0).toFixed(2)} EGP</span>
                          </div>
                        )}
                        {(activeThermalOrder.pointsDiscountAmount ?? 0) > 0 && (
                          <div className="flex justify-between">
                            <span>Loyalty ({activeThermalOrder.pointsRedeemed ?? 0} pts)</span>
                            <span>-{(activeThermalOrder.pointsDiscountAmount ?? 0).toFixed(2)} EGP</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span>VAT (14%)</span>
                          <span>{totals.vatAmount.toFixed(2)} EGP</span>
                        </div>
                        <div className="flex justify-between pt-1.5 border-t border-zinc-300 text-[13px] font-bold">
                          <span>TOTAL DUE</span>
                          <span>{totals.total.toFixed(2)} EGP</span>
                        </div>
                      </div>
                    </>
                  ) : (
                    /* Payment Receipt Tender & Settlement Block */
                    <>
                      {targetPayment && (
                        <div className="py-2.5 border-b border-dashed border-zinc-400 space-y-1 text-[11px]">
                          <div className="font-bold uppercase text-[10px] text-zinc-600 mb-1">
                            Tender Breakdown
                          </div>
                          <div className="flex justify-between">
                            <span className="capitalize">{targetPayment.method}</span>
                            <span className="font-bold">
                              {(targetPayment.tendered ?? targetPayment.amount).toFixed(2)} EGP
                            </span>
                          </div>
                          <div className="flex justify-between pt-1.5 border-t border-zinc-300 font-bold text-[12px]">
                            <span>Paid now</span>
                            <span>{targetPayment.amount.toFixed(2)} EGP</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Change</span>
                            <span>{(targetPayment.changeDue ?? 0).toFixed(2)} EGP</span>
                          </div>
                        </div>
                      )}

                      <div className="py-2.5 border-b border-dashed border-zinc-400 space-y-1 text-[11px]">
                        {(activeThermalOrder.promoDiscountAmount ?? 0) > 0 && (
                          <div className="flex justify-between">
                            <span>Promo ({activeThermalOrder.promoCodeText ?? 'PROMO'})</span>
                            <span>-{(activeThermalOrder.promoDiscountAmount ?? 0).toFixed(2)} EGP</span>
                          </div>
                        )}
                        {(activeThermalOrder.pointsDiscountAmount ?? 0) > 0 && (
                          <div className="flex justify-between">
                            <span>Points redeemed ({activeThermalOrder.pointsRedeemed ?? 0})</span>
                            <span>-{(activeThermalOrder.pointsDiscountAmount ?? 0).toFixed(2)} EGP</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span>Order total</span>
                          <span>{totals.total.toFixed(2)} EGP</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Total paid</span>
                          <span>{balances.totalPaid.toFixed(2)} EGP</span>
                        </div>
                        <div className="flex justify-between font-bold">
                          <span>Balance remaining</span>
                          <span>{balances.remaining.toFixed(2)} EGP</span>
                        </div>
                      </div>
                    </>
                  )}

                  {/* Thermal Footer */}
                  <div className="pt-3 text-center text-[10px] text-zinc-600 space-y-0.5">
                    {(activeThermalOrder.pointsEarned ?? 0) > 0 && (
                      <div className="font-bold text-zinc-900 pb-1">
                        Loyalty earned: +{activeThermalOrder.pointsEarned} pts
                      </div>
                    )}
                    <div>Thank you for dining with us</div>
                    <div>www.tallybox.org · Powered by TallyBox</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
