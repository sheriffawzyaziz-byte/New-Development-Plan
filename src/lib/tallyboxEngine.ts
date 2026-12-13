import type {
  DiningTable,
  DiscountRule,
  MenuItem,
  OrderLineItem,
  OrderType,
  PaymentMethod,
  PaymentRecord,
  PurchaseOrder,
  RawMaterialSku,
  RestaurantOrder,
  SplitCheck,
  SplitMethod,
  StocktakeItemVariance,
  TillSession,
} from '../types/tallybox';


export const VAT_RATE = 0.14;

export interface OrderTotals {
  subtotal: number;
  discountAmount: number;
  flatDiscountAmount: number;
  totalDiscountAmount: number;
  taxableAmount: number;
  vatAmount: number;
  total: number;
  itemCount: number;
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMoney(value: number, currency = 'EGP'): string {
  const formatted = roundMoney(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${formatted} ${currency}`;
}

export function computeLineUnitTotal(
  unitPrice: number,
  modifiers: { priceDelta: number }[]
): number {
  const deltaSum = modifiers.reduce((sum, mod) => sum + mod.priceDelta, 0);
  return roundMoney(unitPrice + deltaSum);
}

export function getOrderFlatDiscount(
  order: Pick<RestaurantOrder, 'promoDiscountAmount' | 'pointsDiscountAmount'>
): number {
  return roundMoney((order.promoDiscountAmount ?? 0) + (order.pointsDiscountAmount ?? 0));
}

export function computeMaxRedeemablePoints(
  customerPointsBalance: number,
  remainingPreTaxAmount: number
): number {
  if (customerPointsBalance <= 0 || remainingPreTaxAmount <= 0) return 0;
  return Math.max(0, Math.min(Math.floor(customerPointsBalance), Math.floor(remainingPreTaxAmount)));
}

export function computeOrderTotals(
  items: Pick<OrderLineItem, 'unitPrice' | 'quantity' | 'modifiers' | 'status'>[],
  discountPercentage = 0,
  flatDiscountAmount = 0
): OrderTotals {
  let subtotal = 0;
  let itemCount = 0;

  for (const item of items) {
    if (item.status === 'voided') continue;
    const unitWithMods = computeLineUnitTotal(item.unitPrice, item.modifiers);
    subtotal += unitWithMods * item.quantity;
    itemCount += item.quantity;
  }

  subtotal = roundMoney(subtotal);
  const clampedDiscount = Math.min(100, Math.max(0, discountPercentage));
  const discountAmount = roundMoney(subtotal * (clampedDiscount / 100));
  const afterPct = roundMoney(Math.max(0, subtotal - discountAmount));
  const appliedFlatDiscount = roundMoney(Math.min(afterPct, Math.max(0, flatDiscountAmount)));
  const totalDiscountAmount = roundMoney(discountAmount + appliedFlatDiscount);
  const taxableAmount = roundMoney(Math.max(0, subtotal - totalDiscountAmount));
  const vatAmount = roundMoney(taxableAmount * VAT_RATE);
  const total = roundMoney(taxableAmount + vatAmount);

  return {
    subtotal,
    discountAmount,
    flatDiscountAmount: appliedFlatDiscount,
    totalDiscountAmount,
    taxableAmount,
    vatAmount,
    total,
    itemCount,
  };
}

export function requiresManagerApproval(
  discount: DiscountRule | undefined,
  canCashierApproveDiscounts: boolean
): boolean {
  if (!discount || discount.percentage === 0) return false;
  if (discount.isComplimentary) return true;
  if (discount.requiresManagerApproval && !canCashierApproveDiscounts) return true;
  return false;
}

export function computeSplitChecks(
  items: OrderLineItem[],
  discountPercentage: number,
  splitMethod: SplitMethod,
  checkCount: number,
  percentages?: number[],
  itemAssignments?: Record<string, number>,
  flatDiscountAmount = 0
): SplitCheck[] {
  const count = Math.max(2, Math.min(20, Math.floor(checkCount)));
  const totals = computeOrderTotals(items, discountPercentage, flatDiscountAmount);
  const activeItems = items.filter((i) => i.status !== 'voided');

  if (splitMethod === 'equal') {
    const totalCents = Math.round(totals.total * 100);
    const baseCents = Math.floor(totalCents / count);
    const remainderCents = totalCents - baseCents * count;
    return Array.from({ length: count }, (_, idx) => {
      const cents = baseCents + (idx < remainderCents ? 1 : 0);
      return {
        id: `chk-${idx + 1}`,
        label: `Check ${idx + 1}`,
        splitMethod: 'equal',
        assignedItemIds: [],
        amountDue: roundMoney(cents / 100),
      };
    });
  }

  if (splitMethod === 'percentage') {
    const rawPct =
      percentages && percentages.length === count
        ? percentages
        : Array.from({ length: count }, () => roundMoney(100 / count));
    const totalCents = Math.round(totals.total * 100);
    let allocatedCents = 0;
    return Array.from({ length: count }, (_, idx) => {
      const pct = rawPct[idx] ?? 0;
      const cents =
        idx === count - 1 ? totalCents - allocatedCents : Math.round((totalCents * pct) / 100);
      allocatedCents += cents;
      return {
        id: `chk-${idx + 1}`,
        label: `Check ${idx + 1}`,
        splitMethod: 'percentage',
        percentage: roundMoney(pct),
        assignedItemIds: [],
        amountDue: roundMoney(Math.max(0, cents) / 100),
      };
    });
  }

  // splitMethod === 'items'
  const buckets = Array.from({ length: count }, (_, idx) => ({
    idx,
    itemIds: [] as string[],
    rawSub: 0,
  }));

  for (const item of activeItems) {
    const checkIdx = Math.min(count - 1, Math.max(0, itemAssignments?.[item.id] ?? 0));
    const lineSub = computeLineUnitTotal(item.unitPrice, item.modifiers) * item.quantity;
    buckets[checkIdx].itemIds.push(item.id);
    buckets[checkIdx].rawSub += lineSub;
  }

  const totalRawSub = buckets.reduce((s, b) => s + b.rawSub, 0);
  const totalCents = Math.round(totals.total * 100);
  let allocatedCents = 0;

  return buckets.map((bucket, idx) => {
    const cents =
      idx === count - 1
        ? totalCents - allocatedCents
        : totalRawSub > 0
        ? Math.round((totalCents * bucket.rawSub) / totalRawSub)
        : 0;
    allocatedCents += cents;
    return {
      id: `chk-${idx + 1}`,
      label: `Check ${idx + 1}`,
      splitMethod: 'items',
      assignedItemIds: bucket.itemIds,
      amountDue: roundMoney(Math.max(0, cents) / 100),
    };
  });
}

export interface CheckBalanceRow {
  check: SplitCheck;
  paid: number;
  remaining: number;
}

export function computeOrderPaymentBalances(
  totalDue: number,
  payments: PaymentRecord[],
  splitChecks?: SplitCheck[]
): {
  totalPaid: number;
  remaining: number;
  checkBalances: CheckBalanceRow[];
} {
  const totalPaid = roundMoney(payments.reduce((sum, p) => sum + p.amount, 0));
  const remaining = roundMoney(Math.max(0, totalDue - totalPaid));
  const checkBalances = (splitChecks ?? []).map((check) => {
    const paid = roundMoney(
      payments.filter((p) => p.checkId === check.id).reduce((s, p) => s + p.amount, 0)
    );
    return {
      check,
      paid,
      remaining: roundMoney(Math.max(0, check.amountDue - paid)),
    };
  });

  return { totalPaid, remaining, checkBalances };
}

export interface TillTotals {
  payIns: number;
  payOuts: number;
  cashDrops: number;
  manualDrawerOpens: number;
  netCashPayments: number;
  expectedCash: number;
}

export function computeTillTotals(session: TillSession): TillTotals {
  let payIns = 0;
  let payOuts = 0;
  let cashDrops = 0;
  let manualDrawerOpens = 0;

  for (const op of session.operations) {
    if (op.type === 'pay_in') payIns += op.amount;
    else if (op.type === 'pay_out') payOuts += op.amount;
    else if (op.type === 'cash_drop') cashDrops += op.amount;
    else if (op.type === 'drawer_open') manualDrawerOpens += 1;
  }

  const netCashPayments = roundMoney(session.cashSales - session.cashRefunds);
  const expectedCash = roundMoney(
    session.openingAmount + netCashPayments + payIns - payOuts - cashDrops
  );

  return {
    payIns: roundMoney(payIns),
    payOuts: roundMoney(payOuts),
    cashDrops: roundMoney(cashDrops),
    manualDrawerOpens,
    netCashPayments,
    expectedCash,
  };
}

export interface TillVarianceResult {
  direction: 'BALANCED' | 'OVER' | 'SHORT' | 'NOT RECORDED';
  varianceAmount: number;
  expectedCash: number;
}

export function computeTillVariance(session: TillSession): TillVarianceResult {
  const { expectedCash } = computeTillTotals(session);
  if (typeof session.countedClosingAmount !== 'number') {
    return { direction: 'NOT RECORDED', varianceAmount: 0, expectedCash };
  }
  const diff = roundMoney(session.countedClosingAmount - expectedCash);
  if (Math.abs(diff) < 0.01) {
    return { direction: 'BALANCED', varianceAmount: 0, expectedCash };
  }
  return {
    direction: diff > 0 ? 'OVER' : 'SHORT',
    varianceAmount: Math.abs(diff),
    expectedCash,
  };
}

export interface RecipeCostingSummary {
  ingredientCost: number;
  foodCostPercent: number;
  grossMargin: number;
}

export function computeRecipeCosting(
  menuItem: MenuItem,
  skus: RawMaterialSku[]
): RecipeCostingSummary {
  const skuMap = new Map(skus.map((s) => [s.id, s]));
  let ingredientCost = 0;

  for (const link of menuItem.recipe) {
    const sku = skuMap.get(link.skuId);
    if (sku) {
      ingredientCost += link.quantity * sku.wacCost;
    }
  }

  ingredientCost = roundMoney(ingredientCost);
  const foodCostPercent =
    menuItem.price > 0 ? roundMoney((ingredientCost / menuItem.price) * 100) : 0;
  const grossMargin = roundMoney(menuItem.price - ingredientCost);

  return {
    ingredientCost,
    foodCostPercent,
    grossMargin,
  };
}

export function applyRecipeDeductions(
  skus: RawMaterialSku[],
  orderItems: OrderLineItem[],
  menuItems: MenuItem[],
  branchId: string
): RawMaterialSku[] {
  const menuMap = new Map(menuItems.map((m) => [m.id, m]));
  const deductions = new Map<string, number>();

  for (const line of orderItems) {
    if (line.status === 'voided') continue;
    const menu = menuMap.get(line.menuItemId);
    if (!menu) continue;
    for (const ing of menu.recipe) {
      deductions.set(ing.skuId, (deductions.get(ing.skuId) ?? 0) + ing.quantity * line.quantity);
    }
  }

  return skus.map((sku) => {
    if (sku.branchId !== branchId) return sku;
    const used = deductions.get(sku.id);
    if (!used) return sku;
    return {
      ...sku,
      balance: Math.max(0, roundMoney(sku.balance - used)),
    };
  });
}

export interface OrderTypeSummary {
  orderType: OrderType;
  orderCount: number;
  ordersPercentage: number;
  salesTotal: number;
  salesPercentage: number;
  averageSale: number;
}

export interface HourlyPoint {
  hour: number;
  label: string;
  amount: number;
  heightPercent: number;
  isPeak: boolean;
}

export interface TopProductRow {
  menuItemId: string;
  name: string;
  nameAr: string;
  soldQty: number;
  netSales: number;
}

export interface PaymentMixRow {
  method: PaymentMethod;
  amount: number;
  sharePercent: number;
}

export interface DashboardMetrics {
  netSalesTotal: number;
  ordersCount: number;
  averageCheck: number;
  voidsTotal: number;
  voidsCount: number;
  voidsPercentage: number;
  openOrdersCount: number;
  activeTablesCount: number;
  pendingQrOrdersCount: number;
  hourlySales: HourlyPoint[];
  topProducts: TopProductRow[];
  orderTypeAnalysis: OrderTypeSummary[];
  paymentMix: PaymentMixRow[];
  recentSales: (RestaurantOrder & { netTotal: number })[];
}

export function computeDashboardMetrics(
  orders: RestaurantOrder[],
  branchId: string | 'all',
  fromDate?: string,
  toDate?: string
): DashboardMetrics {
  const scopedOrders = orders.filter((order) => {
    if (branchId !== 'all' && order.branchId !== branchId) return false;
    const day = order.createdAt.slice(0, 10);
    if (fromDate && day < fromDate) return false;
    if (toDate && day > toDate) return false;
    return true;
  });

  const paidOrders = scopedOrders.filter((o) => o.status === 'paid');
  const openOrders = scopedOrders.filter(
    (o) => o.status !== 'paid' && o.status !== 'voided' && o.status !== 'returned'
  );
  const pendingQrOrdersCount = scopedOrders.filter(
    (o) => o.source === 'qr' && o.status === 'draft'
  ).length;
  const activeTablesSet = new Set(
    openOrders.filter((o) => o.orderType === 'dine_in' && o.tableId).map((o) => o.tableId)
  );

  let netSalesTotal = 0;
  let voidsTotal = 0;
  let voidsCount = 0;

  const hourBuckets = new Map<number, number>();
  const productMap = new Map<string, TopProductRow>();
  const typeBuckets = new Map<OrderType, { count: number; total: number }>([
    ['dine_in', { count: 0, total: 0 }],
    ['takeaway', { count: 0, total: 0 }],
    ['delivery', { count: 0, total: 0 }],
  ]);
  const paymentBuckets = new Map<PaymentMethod, number>([
    ['cash', 0],
    ['card', 0],
    ['wallet', 0],
  ]);

  for (const order of scopedOrders) {
    for (const item of order.items) {
      if (item.status === 'voided') {
        voidsCount += item.quantity;
        voidsTotal += computeLineUnitTotal(item.unitPrice, item.modifiers) * item.quantity;
      }
    }
  }

  const recentSales: (RestaurantOrder & { netTotal: number })[] = [];

  for (const order of paidOrders) {
    const totals = computeOrderTotals(order.items, order.discountPercentage, getOrderFlatDiscount(order));
    netSalesTotal += totals.total;

    const hr = new Date(order.createdAt).getHours();
    hourBuckets.set(hr, (hourBuckets.get(hr) ?? 0) + totals.total);

    const tb = typeBuckets.get(order.orderType);
    if (tb) {
      tb.count += 1;
      tb.total += totals.total;
    }

    for (const pay of order.payments) {
      paymentBuckets.set(pay.method, (paymentBuckets.get(pay.method) ?? 0) + pay.amount);
    }

    const discountMultiplier = 1 - order.discountPercentage / 100;
    for (const item of order.items) {
      if (item.status === 'voided') continue;
      const itemNet =
        computeLineUnitTotal(item.unitPrice, item.modifiers) * item.quantity * discountMultiplier;
      const existing = productMap.get(item.menuItemId);
      if (existing) {
        existing.soldQty += item.quantity;
        existing.netSales = roundMoney(existing.netSales + itemNet);
      } else {
        productMap.set(item.menuItemId, {
          menuItemId: item.menuItemId,
          name: item.name,
          nameAr: item.nameAr,
          soldQty: item.quantity,
          netSales: roundMoney(itemNet),
        });
      }
    }

    recentSales.push({ ...order, netTotal: totals.total });
  }

  netSalesTotal = roundMoney(netSalesTotal);
  voidsTotal = roundMoney(voidsTotal);
  const ordersCount = paidOrders.length;
  const averageCheck = ordersCount > 0 ? roundMoney(netSalesTotal / ordersCount) : 0;
  const voidsPercentage =
    netSalesTotal > 0 ? roundMoney((voidsTotal / netSalesTotal) * 100) : 0;

  // Build hourly bars across 09:00..23:00 (or active hours)
  const hoursRange = Array.from({ length: 14 }, (_, idx) => idx + 9); // 09:00 to 22:00
  const maxHourVal = Math.max(
    1,
    ...hoursRange.map((h) => hourBuckets.get(h) ?? 0)
  );
  const peakAmount = Math.max(...hoursRange.map((h) => hourBuckets.get(h) ?? 0));

  const hourlySales: HourlyPoint[] = hoursRange.map((hour) => {
    const amount = roundMoney(hourBuckets.get(hour) ?? 0);
    return {
      hour,
      label: `${String(hour).padStart(2, '0')}:00`,
      amount,
      heightPercent: amount > 0 ? Math.max(8, Math.round((amount / maxHourVal) * 100)) : 4,
      isPeak: peakAmount > 0 && amount === peakAmount,
    };
  });

  const topProducts = Array.from(productMap.values())
    .sort((a, b) => b.soldQty - a.soldQty || b.netSales - a.netSales)
    .slice(0, 10);

  const orderTypeAnalysis: OrderTypeSummary[] = (['dine_in', 'takeaway', 'delivery'] as OrderType[]).map(
    (orderType) => {
      const bucket = typeBuckets.get(orderType) ?? { count: 0, total: 0 };
      const salesTotal = roundMoney(bucket.total);
      return {
        orderType,
        orderCount: bucket.count,
        ordersPercentage:
          ordersCount > 0 ? roundMoney((bucket.count / ordersCount) * 100) : 0,
        salesTotal,
        salesPercentage:
          netSalesTotal > 0 ? roundMoney((salesTotal / netSalesTotal) * 100) : 0,
        averageSale: bucket.count > 0 ? roundMoney(salesTotal / bucket.count) : 0,
      };
    }
  );

  const totalPayments = Array.from(paymentBuckets.values()).reduce((s, v) => s + v, 0);
  const paymentMix: PaymentMixRow[] = (['card', 'cash', 'wallet'] as PaymentMethod[]).map(
    (method) => {
      const amount = roundMoney(paymentBuckets.get(method) ?? 0);
      return {
        method,
        amount,
        sharePercent: totalPayments > 0 ? roundMoney((amount / totalPayments) * 100) : 0,
      };
    }
  );

  recentSales.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    netSalesTotal,
    ordersCount,
    averageCheck,
    voidsTotal,
    voidsCount,
    voidsPercentage,
    openOrdersCount: openOrders.length,
    activeTablesCount: activeTablesSet.size,
    pendingQrOrdersCount,
    hourlySales,
    topProducts,
    orderTypeAnalysis,
    paymentMix,
    recentSales: recentSales.slice(0, 8),
  };
}

export interface ReturnReportRow {
  orderId: string;
  orderNumber: string;
  invoiceNumber?: string;
  returnedAt: string;
  customerName?: string;
  reason: string;
  method: PaymentMethod;
  approvedBy: string;
  refundAmount: number;
}

export interface VoidReportRow {
  id: string;
  orderId: string;
  orderNumber: string;
  createdAt: string;
  itemName: string;
  itemNameAr: string;
  quantity: number;
  amount: number;
  note: string;
  waiterName: string;
  scope: 'item' | 'order';
}

export interface DiscountReportRow {
  orderId: string;
  orderNumber: string;
  invoiceNumber?: string;
  createdAt: string;
  discountName: string;
  discountPercentage: number;
  subtotal: number;
  discountAmount: number;
  netTotal: number;
  waiterName: string;
  approvedBy?: string;
  isRestricted: boolean;
}

export interface OperationalReportsSummary {
  returns: ReturnReportRow[];
  returnsTotal: number;
  voids: VoidReportRow[];
  voidsTotal: number;
  discounts: DiscountReportRow[];
  discountsTotal: number;
  grossPaidSales: number;
  netPaidSales: number;
  paidOrdersCount: number;
}

export function computeOperationalReports(
  orders: RestaurantOrder[],
  branchId: string | 'all',
  fromDate?: string,
  toDate?: string
): OperationalReportsSummary {
  const scoped = orders.filter((o) => {
    if (branchId !== 'all' && o.branchId !== branchId) return false;
    const day = o.createdAt.slice(0, 10);
    if (fromDate && day < fromDate) return false;
    if (toDate && day > toDate) return false;
    return true;
  });

  const returns: ReturnReportRow[] = [];
  const voids: VoidReportRow[] = [];
  const discounts: DiscountReportRow[] = [];

  let returnsTotal = 0;
  let voidsTotal = 0;
  let discountsTotal = 0;
  let grossPaidSales = 0;
  let netPaidSales = 0;
  let paidOrdersCount = 0;

  for (const order of scoped) {
    const totals = computeOrderTotals(order.items, order.discountPercentage, getOrderFlatDiscount(order));

    if (order.status === 'paid') {
      paidOrdersCount += 1;
      grossPaidSales += totals.subtotal + totals.vatAmount;
      netPaidSales += totals.total;
    }

    if (order.status === 'returned') {
      const refundAmount = totals.total;
      returnsTotal += refundAmount;
      returns.push({
        orderId: order.id,
        orderNumber: order.orderNumber,
        invoiceNumber: order.invoiceNumber,
        returnedAt: order.returnedAt ?? order.createdAt,
        customerName: order.customerName,
        reason: order.returnReason ?? 'Customer return',
        method: order.returnMethod ?? order.payments[0]?.method ?? 'cash',
        approvedBy: order.returnApprovedBy ?? order.waiterName,
        refundAmount,
      });
    }

    if (order.status === 'voided') {
      const rawVoidedSum = order.items.reduce(
        (sum, item) => sum + computeLineUnitTotal(item.unitPrice, item.modifiers) * item.quantity,
        0
      );
      const rounded = roundMoney(rawVoidedSum);
      voidsTotal += rounded;
      voids.push({
        id: `void-ord-${order.id}`,
        orderId: order.id,
        orderNumber: order.orderNumber,
        createdAt: order.createdAt,
        itemName: 'Full Order Voided',
        itemNameAr: 'إلغاء الطلب بالكامل',
        quantity: order.items.reduce((s, i) => s + i.quantity, 0),
        amount: rounded,
        note: order.notes ?? 'Cancelled order',
        waiterName: order.waiterName,
        scope: 'order',
      });
    } else {
      for (const item of order.items) {
        if (item.status !== 'voided') continue;
        const amount = roundMoney(
          computeLineUnitTotal(item.unitPrice, item.modifiers) * item.quantity
        );
        voidsTotal += amount;
        voids.push({
          id: `void-item-${order.id}-${item.id}`,
          orderId: order.id,
          orderNumber: order.orderNumber,
          createdAt: order.createdAt,
          itemName: item.name,
          itemNameAr: item.nameAr,
          quantity: item.quantity,
          amount,
          note: item.note || 'Kitchen / POS void',
          waiterName: order.waiterName,
          scope: 'item',
        });
      }
    }

    if (
      order.discountPercentage > 0 &&
      order.status !== 'voided' &&
      order.status !== 'returned'
    ) {
      discountsTotal += totals.discountAmount;
      discounts.push({
        orderId: order.id,
        orderNumber: order.orderNumber,
        invoiceNumber: order.invoiceNumber,
        createdAt: order.createdAt,
        discountName: order.discountName ?? `${order.discountPercentage}% Discount`,
        discountPercentage: order.discountPercentage,
        subtotal: totals.subtotal,
        discountAmount: totals.discountAmount,
        netTotal: totals.total,
        waiterName: order.waiterName,
        approvedBy: order.discountApprovedBy,
        isRestricted: order.discountPercentage >= 15 || Boolean(order.discountApprovedBy),
      });
    }
  }

  returns.sort((a, b) => b.returnedAt.localeCompare(a.returnedAt));
  voids.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  discounts.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    returns,
    returnsTotal: roundMoney(returnsTotal),
    voids,
    voidsTotal: roundMoney(voidsTotal),
    discounts,
    discountsTotal: roundMoney(discountsTotal),
    grossPaidSales: roundMoney(grossPaidSales),
    netPaidSales: roundMoney(netPaidSales),
    paidOrdersCount,
  };
}

export function buildOrdersCsv(orders: RestaurantOrder[], branchId: string | 'all', fromDate?: string, toDate?: string): string {
  const scoped = orders.filter((o) => {
    if (branchId !== 'all' && o.branchId !== branchId) return false;
    const day = o.createdAt.slice(0, 10);
    if (fromDate && day < fromDate) return false;
    if (toDate && day > toDate) return false;
    return true;
  });

  const headers = [
    'OrderNumber',
    'InvoiceNumber',
    'DateTime',
    'OrderType',
    'Status',
    'Cashier',
    'DiscountPct',
    'Subtotal',
    'DiscountAmount',
    'VAT14',
    'TotalEGP',
  ];

  const rows = scoped.map((o) => {
    const t = computeOrderTotals(o.items, o.discountPercentage, getOrderFlatDiscount(o));
    return [
      o.orderNumber,
      o.invoiceNumber ?? '',
      o.createdAt,
      o.orderType,
      o.status,
      `"${o.waiterName.replace(/"/g, '""')}"`,
      o.discountPercentage.toFixed(1),
      t.subtotal.toFixed(2),
      t.discountAmount.toFixed(2),
      t.vatAmount.toFixed(2),
      t.total.toFixed(2),
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export interface TableDwellInfo {
  elapsedMinutes: number;
  tier: 'nominal' | 'warning' | 'critical';
  label: string;
  labelAr: string;
}

export function computeTableDwell(
  createdAt: string,
  referenceIsoOrTime = '2026-12-12T14:00:00'
): TableDwellInfo {
  const createdDate = new Date(createdAt);
  let refDate: Date;
  if (referenceIsoOrTime.includes('T')) {
    refDate = new Date(referenceIsoOrTime);
  } else {
    const day = createdAt.slice(0, 10);
    refDate = new Date(`${day}T${referenceIsoOrTime}:00`);
  }
  const diffMs = Math.max(0, refDate.getTime() - createdDate.getTime());
  const elapsedMinutes = Math.floor(diffMs / (1000 * 60));

  let tier: 'nominal' | 'warning' | 'critical' = 'nominal';
  let label = `${elapsedMinutes}m · Seated`;
  let labelAr = `${elapsedMinutes} د · جالس`;

  if (elapsedMinutes >= 60) {
    tier = 'critical';
    label = `${elapsedMinutes}m · Long dwell`;
    labelAr = `${elapsedMinutes} د · إقامة متأخرة`;
  } else if (elapsedMinutes >= 35) {
    tier = 'warning';
    label = `${elapsedMinutes}m · In service`;
    labelAr = `${elapsedMinutes} د · في الخدمة`;
  }

  return {
    elapsedMinutes,
    tier,
    label,
    labelAr,
  };
}

export function transferTableOrder(
  order: RestaurantOrder,
  targetTable: { id: string; name: string }
): RestaurantOrder {
  const fromTable = order.tableName ?? 'table';
  return {
    ...order,
    tableId: targetTable.id,
    tableName: targetTable.name,
    notes: order.notes
      ? `${order.notes} [Transferred from ${fromTable} to ${targetTable.name}]`
      : `[Transferred from ${fromTable} to ${targetTable.name}]`,
  };
}

export function mergeTableOrders(
  sourceOrder: RestaurantOrder,
  destinationOrder: RestaurantOrder
): {
  mergedOrder: RestaurantOrder;
  absorbedOrderId: string;
} {
  const sourceName = sourceOrder.tableName ?? sourceOrder.orderNumber;

  const sourceItemsRenamed = sourceOrder.items.map((item, idx) => ({
    ...item,
    id: `${item.id}-m${idx}`,
    note: item.note ? `${item.note} (from ${sourceName})` : `(from ${sourceName})`,
  }));

  const mergedItems = [...destinationOrder.items, ...sourceItemsRenamed];
  const mergedGuestCount = (destinationOrder.guestCount ?? 2) + (sourceOrder.guestCount ?? 2);

  const combinedNotes = [
    destinationOrder.notes,
    `[Merged with ${sourceName}]`,
    sourceOrder.notes,
  ]
    .filter(Boolean)
    .join(' · ');

  const mergedOrder: RestaurantOrder = {
    ...destinationOrder,
    items: mergedItems,
    guestCount: mergedGuestCount,
    notes: combinedNotes,
    payments: [...destinationOrder.payments, ...sourceOrder.payments],
    printerJobs: [...destinationOrder.printerJobs, ...sourceOrder.printerJobs],
    splitChecks: undefined,
  };

  return {
    mergedOrder,
    absorbedOrderId: sourceOrder.id,
  };
}

export function transferOrderItems(
  sourceOrder: RestaurantOrder,
  destinationOrder: RestaurantOrder,
  itemIdsToTransfer: string[]
): {
  updatedSource: RestaurantOrder;
  updatedDestination: RestaurantOrder;
} {
  const transferSet = new Set(itemIdsToTransfer);
  const itemsToMove: OrderLineItem[] = [];
  const remainingSourceItems: OrderLineItem[] = [];

  for (const item of sourceOrder.items) {
    if (transferSet.has(item.id)) {
      itemsToMove.push({
        ...item,
        id: `mvd-${item.id}-${Date.now().toString().slice(-4)}`,
        note: item.note
          ? `${item.note} (from ${sourceOrder.tableName ?? 'table'})`
          : `(from ${sourceOrder.tableName ?? 'table'})`,
      });
    } else {
      remainingSourceItems.push(item);
    }
  }

  const updatedSource: RestaurantOrder = {
    ...sourceOrder,
    items: remainingSourceItems,
    splitChecks: undefined,
  };

  const updatedDestination: RestaurantOrder = {
    ...destinationOrder,
    items: [...destinationOrder.items, ...itemsToMove],
    splitChecks: undefined,
  };

  return {
    updatedSource,
    updatedDestination,
  };
}

export function calculateNewWac(
  currentBalance: number,
  currentWac: number,
  receivedQty: number,
  receivedPrice: number
): number {
  const safeCurrentBal = Math.max(0, currentBalance);
  const totalQty = safeCurrentBal + receivedQty;
  if (totalQty <= 0) {
    return roundMoney(receivedPrice > 0 ? receivedPrice : currentWac);
  }
  const totalVal = safeCurrentBal * currentWac + receivedQty * receivedPrice;
  return roundMoney(totalVal / totalQty);
}

export interface StocktakeVarianceSummary {
  items: StocktakeItemVariance[];
  totalShortValue: number;
  totalOverValue: number;
  netVarianceValue: number;
  shortCount: number;
  overCount: number;
  balancedCount: number;
  countedItemsCount: number;
}

export function computeStocktakeVariances(
  skus: RawMaterialSku[],
  counts: Record<string, number | undefined>
): StocktakeVarianceSummary {
  let totalShortValue = 0;
  let totalOverValue = 0;
  let shortCount = 0;
  let overCount = 0;
  let balancedCount = 0;
  let countedItemsCount = 0;

  const items: StocktakeItemVariance[] = skus.map((sku) => {
    const isCounted = counts[sku.id] !== undefined && Number.isFinite(counts[sku.id]);
    if (isCounted) countedItemsCount += 1;

    const bookBalance = roundMoney(sku.balance);
    const countedBalance = isCounted ? roundMoney(counts[sku.id]!) : bookBalance;
    const varianceQty = roundMoney(countedBalance - bookBalance);
    const varianceValue = roundMoney(varianceQty * sku.wacCost);

    let status: 'balanced' | 'over' | 'short' = 'balanced';
    if (varianceQty > 0.0001) {
      status = 'over';
      overCount += 1;
      totalOverValue += varianceValue;
    } else if (varianceQty < -0.0001) {
      status = 'short';
      shortCount += 1;
      totalShortValue += Math.abs(varianceValue);
    } else {
      balancedCount += 1;
    }

    return {
      skuId: sku.id,
      skuCode: sku.code,
      name: sku.name,
      nameAr: sku.nameAr,
      unit: sku.unit,
      bookBalance,
      countedBalance,
      varianceQty,
      varianceValue,
      wacCost: sku.wacCost,
      status,
    };
  });

  return {
    items,
    totalShortValue: roundMoney(totalShortValue),
    totalOverValue: roundMoney(totalOverValue),
    netVarianceValue: roundMoney(totalOverValue - totalShortValue),
    shortCount,
    overCount,
    balancedCount,
    countedItemsCount,
  };
}

export function reconcileStocktake(
  skus: RawMaterialSku[],
  counts: Record<string, number | undefined>,
  branchId: string
): RawMaterialSku[] {
  return skus.map((sku) => {
    if (sku.branchId !== branchId) return sku;
    const counted = counts[sku.id];
    if (counted === undefined || !Number.isFinite(counted)) return sku;
    return {
      ...sku,
      balance: Math.max(0, roundMoney(counted)),
    };
  });
}

export function receivePurchaseOrderEngine(
  skus: RawMaterialSku[],
  po: PurchaseOrder,
  receivedAtIso?: string
): {
  updatedSkus: RawMaterialSku[];
  updatedPo: PurchaseOrder;
} {
  const itemMap = new Map((po.items ?? []).map((item) => [item.skuId, item]));

  const updatedSkus = skus.map((sku) => {
    if (sku.branchId !== po.branchId) return sku;
    const poItem = itemMap.get(sku.id);
    if (!poItem) return sku;

    const newWac = calculateNewWac(sku.balance, sku.wacCost, poItem.quantity, poItem.unitPrice);
    const newBalance = roundMoney(sku.balance + poItem.quantity);

    return {
      ...sku,
      balance: newBalance,
      wacCost: newWac,
    };
  });

  const updatedPo: PurchaseOrder = {
    ...po,
    status: 'received',
    receivedAt: receivedAtIso ?? new Date().toISOString(),
  };

  return {
    updatedSkus,
    updatedPo,
  };
}

export function recordWasteEngine(
  skus: RawMaterialSku[],
  skuId: string,
  wasteQty: number
): RawMaterialSku[] {
  return skus.map((sku) => {
    if (sku.id !== skuId) return sku;
    return {
      ...sku,
      balance: Math.max(0, roundMoney(sku.balance - wasteQty)),
    };
  });
}

export function buildInventoryCsv(skus: RawMaterialSku[], canViewCosts = true): string {
  const headers = [
    'Code',
    'Name',
    'NameAr',
    'Category',
    'Unit',
    'Balance',
    'ParLevel',
    'ParStatus',
    'Supplier',
    ...(canViewCosts ? ['WAC_Cost_EGP', 'TotalValuation_EGP'] : []),
  ];

  const rows = skus.map((sku) => {
    const isDeficit = sku.balance <= sku.minStock;
    const parStatus = isDeficit ? 'DEFICIT' : 'OK';
    const totalVal = roundMoney(sku.balance * sku.wacCost);

    const baseCols = [
      sku.code,
      `"${sku.name.replace(/"/g, '""')}"`,
      `"${sku.nameAr.replace(/"/g, '""')}"`,
      sku.category,
      sku.unit,
      sku.balance.toFixed(2),
      sku.minStock.toFixed(2),
      parStatus,
      `"${sku.supplierName.replace(/"/g, '""')}"`,
    ];

    if (canViewCosts) {
      baseCols.push(sku.wacCost.toFixed(2), totalVal.toFixed(2));
    }

    return baseCols.join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export function buildStocktakeCsv(
  items: StocktakeItemVariance[],
  sessionNumber = 'AUDIT'
): string {
  const headers = [
    'Session',
    'Code',
    'Name',
    'Unit',
    'BookBalance',
    'CountedBalance',
    'VarianceQty',
    'WAC_Cost_EGP',
    'VarianceValue_EGP',
    'Status',
  ];

  const rows = items.map((item) =>
    [
      sessionNumber,
      item.skuCode,
      `"${item.name.replace(/"/g, '""')}"`,
      item.unit,
      item.bookBalance.toFixed(2),
      item.countedBalance.toFixed(2),
      item.varianceQty.toFixed(2),
      item.wacCost.toFixed(2),
      item.varianceValue.toFixed(2),
      item.status.toUpperCase(),
    ].join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

export function computeLoyaltyPointsEarned(
  orderTotal: number,
  tier: 'bronze' | 'silver' | 'gold' | 'platinum' = 'bronze'
): number {
  const baseRate = 0.1; // 1 point per 10 EGP spent
  const multipliers = {
    bronze: 1.0,
    silver: 1.25,
    gold: 1.5,
    platinum: 2.0,
  };
  const multiplier = multipliers[tier] ?? 1.0;
  return Math.floor(orderTotal * baseRate * multiplier);
}

export function validateAndApplyPromoCode(
  subtotal: number,
  promoCodeText: string,
  availablePromoCodes: {
    code: string;
    isActive: boolean;
    discountType: 'percentage' | 'fixed_amount';
    discountValue: number;
    minOrderAmount?: number;
    maxDiscountAmount?: number;
  }[]
): {
  isValid: boolean;
  discountAmount: number;
  message: string;
} {
  const cleaned = promoCodeText.trim().toUpperCase();
  if (!cleaned) {
    return { isValid: false, discountAmount: 0, message: 'Empty promo code' };
  }

  const promo = availablePromoCodes.find((p) => p.code.toUpperCase() === cleaned && p.isActive);
  if (!promo) {
    return { isValid: false, discountAmount: 0, message: 'Invalid or expired promo code' };
  }

  if (promo.minOrderAmount && subtotal < promo.minOrderAmount) {
    return {
      isValid: false,
      discountAmount: 0,
      message: `Minimum order amount for ${promo.code} is ${promo.minOrderAmount} EGP`,
    };
  }

  let discount = 0;
  if (promo.discountType === 'percentage') {
    discount = roundMoney(subtotal * (promo.discountValue / 100));
    if (promo.maxDiscountAmount && discount > promo.maxDiscountAmount) {
      discount = promo.maxDiscountAmount;
    }
  } else {
    discount = roundMoney(Math.min(subtotal, promo.discountValue));
  }

  return {
    isValid: true,
    discountAmount: discount,
    message: `Promo code ${promo.code} applied successfully`,
  };
}


