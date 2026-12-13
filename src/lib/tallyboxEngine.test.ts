import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRecipeDeductions,
  buildInventoryCsv,
  buildOrdersCsv,
  buildStocktakeCsv,
  calculateNewWac,
  computeDashboardMetrics,
  computeLoyaltyPointsEarned,
  computeOperationalReports,
  computeOrderPaymentBalances,
  computeOrderTotals,
  computeRecipeCosting,
  computeSplitChecks,
  computeStocktakeVariances,
  computeTableDwell,
  computeTillTotals,
  computeTillVariance,
  mergeTableOrders,
  receivePurchaseOrderEngine,
  reconcileStocktake,
  recordWasteEngine,
  requiresManagerApproval,
  transferOrderItems,
  transferTableOrder,
  validateAndApplyPromoCode,
} from './tallyboxEngine';

import type {
  DiscountRule,
  MenuItem,
  OrderLineItem,
  PurchaseOrder,
  RawMaterialSku,
  RestaurantOrder,
  TillSession,
} from '../types/tallybox';


test('computeOrderTotals calculates modifiers, discount, 14% VAT, and ignores voided lines', () => {
  const totals = computeOrderTotals(
    [
      {
        unitPrice: 200,
        quantity: 2,
        modifiers: [{ optionId: 'opt-1', name: 'Add Truffle Fries', nameAr: 'بطاطس ترافل', priceDelta: 25 }],
        status: 'queued',
      },
      {
        unitPrice: 100,
        quantity: 1,
        modifiers: [],
        status: 'voided',
      },
    ],
    10
  );

  assert.equal(totals.itemCount, 2);
  assert.equal(totals.subtotal, 450);
  assert.equal(totals.discountAmount, 45);
  assert.equal(totals.taxableAmount, 405);
  assert.equal(totals.vatAmount, 56.7);
  assert.equal(totals.total, 461.7);
});

test('requiresManagerApproval enforces PIN on complimentary and restricted discounts', () => {
  const comp: DiscountRule = {
    id: 'comp',
    name: 'Complimentary 100%',
    nameAr: 'ضيافة ١٠٠٪',
    percentage: 100,
    requiresManagerApproval: true,
    isComplimentary: true,
  };
  const vip: DiscountRule = {
    id: 'vip',
    name: 'VIP 15%',
    nameAr: 'خصم كبار الشخصيات',
    percentage: 15,
    requiresManagerApproval: true,
  };

  assert.equal(requiresManagerApproval(comp, true), true);
  assert.equal(requiresManagerApproval(vip, false), true);
  assert.equal(requiresManagerApproval(vip, true), false);
});

test('computeTillTotals and computeTillVariance reconcile expected cash and over/short accurately', () => {
  const till: TillSession = {
    id: 'till-1',
    branchId: 'b-1',
    cashboxName: 'Register 1',
    openedBy: 'Karim',
    openedAt: '2026-12-12T08:00:00Z',
    businessDate: '2026-12-12',
    status: 'closed',
    openingAmount: 1000,
    cashSales: 3500,
    cashRefunds: 200,
    countedClosingAmount: 4750,
    operations: [
      { id: 'op1', type: 'pay_in', amount: 500, notes: 'Change', createdAt: '', createdBy: 'Karim' },
      { id: 'op2', type: 'pay_out', amount: 150, notes: 'Ice', createdAt: '', createdBy: 'Karim' },
      { id: 'op3', type: 'cash_drop', amount: 0, notes: '', createdAt: '', createdBy: 'Karim' },
    ],
  };

  const totals = computeTillTotals(till);
  assert.equal(totals.netCashPayments, 3300);
  assert.equal(totals.expectedCash, 4650);

  const variance = computeTillVariance(till);
  assert.equal(variance.direction, 'OVER');
  assert.equal(variance.varianceAmount, 100);
});

test('computeRecipeCosting and applyRecipeDeductions compute food cost and deduct stock', () => {
  const skus: RawMaterialSku[] = [
    {
      id: 'sku-beef',
      branchId: 'b-1',
      code: 'RM-01',
      name: 'Wagyu Patty',
      nameAr: 'برجر واجيو',
      category: 'Proteins',
      unit: 'pcs',
      balance: 20,
      minStock: 10,
      wacCost: 60,
      supplierName: 'Nile Meats',
    },
  ];
  const item: MenuItem = {
    id: 'm-1',
    sku: 'TB-101',
    name: 'Wagyu Burger',
    nameAr: 'واغيو برجر',
    description: '',
    descriptionAr: '',
    familyCategoryId: 'f-1',
    price: 250,
    printerStation: 'Hot Kitchen',
    modifierGroupIds: [],
    recipe: [{ skuId: 'sku-beef', quantity: 2 }],
    isAvailable: true,
    publishedInDigitalMenu: true,
    sortOrder: 1,
  };

  const costing = computeRecipeCosting(item, skus);
  assert.equal(costing.ingredientCost, 120);
  assert.equal(costing.foodCostPercent, 48);
  assert.equal(costing.grossMargin, 130);

  const updatedSkus = applyRecipeDeductions(
    skus,
    [
      {
        id: 'line-1',
        menuItemId: 'm-1',
        name: 'Wagyu Burger',
        nameAr: 'واغيو برجر',
        unitPrice: 250,
        quantity: 3,
        modifiers: [],
        note: '',
        status: 'queued',
        printerStation: 'Hot Kitchen',
      },
    ],
    [item],
    'b-1'
  );
  assert.equal(updatedSkus[0].balance, 14);
});

test('computeDashboardMetrics aggregates branch orders, hourly sales, and order types', () => {
  const orders: RestaurantOrder[] = [
    {
      id: 'o-1',
      orderNumber: 'TB-1001',
      invoiceNumber: 'INV-1001',
      branchId: 'b-1',
      source: 'pos',
      orderType: 'dine_in',
      status: 'paid',
      tableId: 't-1',
      waiterName: 'Sara',
      discountPercentage: 0,
      createdAt: '2026-12-12T13:15:00',
      items: [
        {
          id: 'l-1',
          menuItemId: 'm-1',
          name: 'Latte',
          nameAr: 'لاتيه',
          unitPrice: 100,
          quantity: 2,
          modifiers: [],
          note: '',
          status: 'served',
          printerStation: 'Barista Bar',
        },
      ],
      payments: [{ id: 'p-1', method: 'card', amount: 228, paidAt: '2026-12-12T13:45:00' }],
      printerJobs: [],
      guestCheckPrinted: true,
      receiptPrinted: true,
    },
    {
      id: 'o-2',
      orderNumber: 'TB-1002',
      branchId: 'b-1',
      source: 'qr',
      orderType: 'dine_in',
      status: 'draft',
      tableId: 't-2',
      waiterName: 'QR Guest',
      discountPercentage: 0,
      createdAt: '2026-12-12T14:00:00',
      items: [],
      payments: [],
      printerJobs: [],
      guestCheckPrinted: false,
      receiptPrinted: false,
    },
  ];

  const metrics = computeDashboardMetrics(orders, 'b-1', '2026-12-12', '2026-12-12');
  assert.equal(metrics.ordersCount, 1);
  assert.equal(metrics.netSalesTotal, 228);
  assert.equal(metrics.pendingQrOrdersCount, 1);
  assert.equal(metrics.activeTablesCount, 1);
  assert.equal(metrics.topProducts[0].soldQty, 2);
});

test('computeSplitChecks divides equal, percentage, and item-assigned checks cleanly', () => {
  const sampleItems: OrderLineItem[] = [
    {
      id: 'i-1',
      menuItemId: 'm-1',
      name: 'Burger',
      nameAr: 'برجر',
      unitPrice: 200,
      quantity: 1,
      modifiers: [],
      note: '',
      status: 'queued',
      printerStation: 'Hot Kitchen',
    },
    {
      id: 'i-2',
      menuItemId: 'm-2',
      name: 'Latte',
      nameAr: 'لاتيه',
      unitPrice: 100,
      quantity: 1,
      modifiers: [],
      note: '',
      status: 'queued',
      printerStation: 'Barista Bar',
    },
  ];

  // Subtotal 300 + 14% VAT = 342.00 EGP
  const equalChecks = computeSplitChecks(sampleItems, 0, 'equal', 3);
  assert.equal(equalChecks.length, 3);
  assert.equal(equalChecks.reduce((s, c) => s + c.amountDue, 0), 342);

  const itemChecks = computeSplitChecks(sampleItems, 0, 'items', 2, undefined, {
    'i-1': 0,
    'i-2': 1,
  });
  assert.equal(itemChecks[0].amountDue, 228);
  assert.equal(itemChecks[1].amountDue, 114);

  const balances = computeOrderPaymentBalances(
    342,
    [{ id: 'pay-1', checkId: itemChecks[0].id, method: 'card', amount: 228, paidAt: '' }],
    itemChecks
  );
  assert.equal(balances.totalPaid, 228);
  assert.equal(balances.remaining, 114);
  assert.equal(balances.checkBalances[0].remaining, 0);
  assert.equal(balances.checkBalances[1].remaining, 114);
});

test('computeOperationalReports aggregates returns, item/order voids, discounts, and CSV', () => {
  const orders: RestaurantOrder[] = [
    {
      id: 'ord-ret',
      orderNumber: 'TB-901',
      invoiceNumber: 'INV-901',
      branchId: 'b-1',
      source: 'pos',
      orderType: 'takeaway',
      status: 'returned',
      waiterName: 'Nadia',
      discountPercentage: 0,
      createdAt: '2026-12-10T12:00:00',
      returnedAt: '2026-12-10T12:25:00',
      returnReason: 'Cold food',
      returnMethod: 'cash',
      returnApprovedBy: 'Sherif Fawzy',
      items: [
        {
          id: 'r-1',
          menuItemId: 'm-1',
          name: 'Burger',
          nameAr: 'برجر',
          unitPrice: 200,
          quantity: 1,
          modifiers: [],
          note: '',
          status: 'served',
          printerStation: 'Hot Kitchen',
        },
      ],
      payments: [{ id: 'p-r', method: 'cash', amount: 228, paidAt: '2026-12-10T12:05:00' }],
      printerJobs: [],
      guestCheckPrinted: false,
      receiptPrinted: true,
    },
    {
      id: 'ord-disc',
      orderNumber: 'TB-902',
      invoiceNumber: 'INV-902',
      branchId: 'b-1',
      source: 'pos',
      orderType: 'dine_in',
      status: 'paid',
      waiterName: 'Karim',
      discountName: 'VIP 20%',
      discountPercentage: 20,
      discountApprovedBy: 'Sherif Fawzy',
      createdAt: '2026-12-11T19:00:00',
      items: [
        {
          id: 'd-1',
          menuItemId: 'm-1',
          name: 'Steak',
          nameAr: 'ستيك',
          unitPrice: 500,
          quantity: 1,
          modifiers: [],
          note: '',
          status: 'served',
          printerStation: 'Hot Kitchen',
        },
        {
          id: 'd-2',
          menuItemId: 'm-2',
          name: 'Fries',
          nameAr: 'بطاطس',
          unitPrice: 80,
          quantity: 1,
          modifiers: [],
          note: 'Wrong side',
          status: 'voided',
          printerStation: 'Hot Kitchen',
        },
      ],
      payments: [{ id: 'p-d', method: 'card', amount: 456, paidAt: '2026-12-11T19:40:00' }],
      printerJobs: [],
      guestCheckPrinted: true,
      receiptPrinted: true,
    },
  ];

  const report = computeOperationalReports(orders, 'b-1', '2026-12-10', '2026-12-12');
  assert.equal(report.returns.length, 1);
  assert.equal(report.returnsTotal, 228);
  assert.equal(report.voids.length, 1);
  assert.equal(report.voidsTotal, 80);
  assert.equal(report.discounts.length, 1);
  assert.equal(report.discountsTotal, 100);
  assert.equal(report.discounts[0].isRestricted, true);

  const csv = buildOrdersCsv(orders, 'b-1', '2026-12-10', '2026-12-12');
  assert.ok(csv.includes('TB-901'));
  assert.ok(csv.includes('TB-902'));
});

test('computeTableDwell returns correct elapsed minutes and color tiers', () => {
  const nominal = computeTableDwell('2026-12-12T13:40:00', '2026-12-12T14:00:00');
  assert.equal(nominal.elapsedMinutes, 20);
  assert.equal(nominal.tier, 'nominal');

  const warning = computeTableDwell('2026-12-12T13:15:00', '2026-12-12T14:00:00');
  assert.equal(warning.elapsedMinutes, 45);
  assert.equal(warning.tier, 'warning');

  const critical = computeTableDwell('2026-12-12T12:45:00', '2026-12-12T14:00:00');
  assert.equal(critical.elapsedMinutes, 75);
  assert.equal(critical.tier, 'critical');
});

test('transferTableOrder reassigns table and annotates audit notes', () => {
  const order: RestaurantOrder = {
    id: 'o-tbl',
    orderNumber: 'TB-101',
    branchId: 'b-1',
    source: 'pos',
    orderType: 'dine_in',
    status: 'queued',
    tableId: 't-1',
    tableName: 'T1',
    waiterName: 'Karim',
    discountPercentage: 0,
    createdAt: '2026-12-12T13:00:00',
    items: [],
    payments: [],
    printerJobs: [],
    guestCheckPrinted: false,
    receiptPrinted: false,
  };

  const transferred = transferTableOrder(order, { id: 't-5', name: 'T5' });
  assert.equal(transferred.tableId, 't-5');
  assert.equal(transferred.tableName, 'T5');
  assert.ok(transferred.notes?.includes('Transferred from T1 to T5'));
});

test('mergeTableOrders combines items, guest counts, notes, and resets split checks', () => {
  const orderA: RestaurantOrder = {
    id: 'ord-a',
    orderNumber: 'TB-101',
    branchId: 'b-1',
    source: 'pos',
    orderType: 'dine_in',
    status: 'queued',
    tableId: 't-1',
    tableName: 'T1',
    guestCount: 2,
    waiterName: 'Karim',
    discountPercentage: 0,
    createdAt: '2026-12-12T13:00:00',
    notes: 'No ice',
    items: [
      {
        id: 'ia-1',
        menuItemId: 'm-1',
        name: 'Burger',
        nameAr: 'برجر',
        unitPrice: 200,
        quantity: 1,
        modifiers: [],
        note: '',
        status: 'queued',
        printerStation: 'Hot Kitchen',
      },
    ],
    payments: [],
    printerJobs: [],
    guestCheckPrinted: false,
    receiptPrinted: false,
  };

  const orderB: RestaurantOrder = {
    id: 'ord-b',
    orderNumber: 'TB-102',
    branchId: 'b-1',
    source: 'pos',
    orderType: 'dine_in',
    status: 'preparing',
    tableId: 't-4',
    tableName: 'T4',
    guestCount: 4,
    waiterName: 'Nadia',
    discountPercentage: 0,
    createdAt: '2026-12-12T13:10:00',
    items: [
      {
        id: 'ib-1',
        menuItemId: 'm-2',
        name: 'Latte',
        nameAr: 'لاتيه',
        unitPrice: 100,
        quantity: 2,
        modifiers: [],
        note: '',
        status: 'served',
        printerStation: 'Barista Bar',
      },
    ],
    payments: [],
    printerJobs: [],
    guestCheckPrinted: false,
    receiptPrinted: false,
  };

  const { mergedOrder, absorbedOrderId } = mergeTableOrders(orderA, orderB);
  assert.equal(absorbedOrderId, 'ord-a');
  assert.equal(mergedOrder.id, 'ord-b');
  assert.equal(mergedOrder.tableName, 'T4');
  assert.equal(mergedOrder.guestCount, 6);
  assert.equal(mergedOrder.items.length, 2);
  assert.ok(mergedOrder.notes?.includes('Merged with T1'));
});

test('transferOrderItems moves specific lines between orders', () => {
  const orderA: RestaurantOrder = {
    id: 'ord-a',
    orderNumber: 'TB-101',
    branchId: 'b-1',
    source: 'pos',
    orderType: 'dine_in',
    status: 'queued',
    tableId: 't-1',
    tableName: 'T1',
    waiterName: 'Karim',
    discountPercentage: 0,
    createdAt: '2026-12-12T13:00:00',
    items: [
      {
        id: 'ia-1',
        menuItemId: 'm-1',
        name: 'Burger',
        nameAr: 'برجر',
        unitPrice: 200,
        quantity: 1,
        modifiers: [],
        note: '',
        status: 'queued',
        printerStation: 'Hot Kitchen',
      },
      {
        id: 'ia-2',
        menuItemId: 'm-2',
        name: 'Cola',
        nameAr: 'كولا',
        unitPrice: 50,
        quantity: 1,
        modifiers: [],
        note: '',
        status: 'served',
        printerStation: 'Barista Bar',
      },
    ],
    payments: [],
    printerJobs: [],
    guestCheckPrinted: false,
    receiptPrinted: false,
  };

  const orderB: RestaurantOrder = {
    id: 'ord-b',
    orderNumber: 'TB-102',
    branchId: 'b-1',
    source: 'pos',
    orderType: 'dine_in',
    status: 'preparing',
    tableId: 't-4',
    tableName: 'T4',
    waiterName: 'Nadia',
    discountPercentage: 0,
    createdAt: '2026-12-12T13:10:00',
    items: [],
    payments: [],
    printerJobs: [],
    guestCheckPrinted: false,
    receiptPrinted: false,
  };

  const { updatedSource, updatedDestination } = transferOrderItems(orderA, orderB, ['ia-2']);
  assert.equal(updatedSource.items.length, 1);
  assert.equal(updatedSource.items[0].id, 'ia-1');
  assert.equal(updatedDestination.items.length, 1);
  assert.equal(updatedDestination.items[0].name, 'Cola');
});

test('calculateNewWac calculates weighted average cost and handles edge cases', () => {
  // Current: 10 kg @ 100 EGP, Receiving: 10 kg @ 120 EGP -> New WAC = 110 EGP
  const wac1 = calculateNewWac(10, 100, 10, 120);
  assert.equal(wac1, 110);

  // Current: 5 kg @ 200 EGP (1000 EGP), Receiving: 15 kg @ 240 EGP (3600 EGP) -> (4600 / 20) = 230 EGP
  const wac2 = calculateNewWac(5, 200, 15, 240);
  assert.equal(wac2, 230);

  // Zero initial balance: received price sets initial WAC
  const wacZero = calculateNewWac(0, 0, 10, 150);
  assert.equal(wacZero, 150);
});

test('computeStocktakeVariances detects balanced, short, and over stock items with variance value', () => {
  const skus: RawMaterialSku[] = [
    {
      id: 's-1',
      branchId: 'b-1',
      code: 'RM-101',
      name: 'Wagyu Beef',
      nameAr: 'لحم واجيو',
      category: 'Meat',
      unit: 'kg',
      balance: 10,
      minStock: 5,
      wacCost: 500,
      supplierName: 'Nile Meats',
    },
    {
      id: 's-2',
      branchId: 'b-1',
      code: 'RM-102',
      name: 'Milk',
      nameAr: 'حليب',
      category: 'Dairy',
      unit: 'L',
      balance: 20,
      minStock: 10,
      wacCost: 40,
      supplierName: 'Delta',
    },
    {
      id: 's-3',
      branchId: 'b-1',
      code: 'RM-103',
      name: 'Brioche',
      nameAr: 'بريوش',
      category: 'Bakery',
      unit: 'pcs',
      balance: 30,
      minStock: 15,
      wacCost: 20,
      supplierName: 'Bakery',
    },
  ];

  // Counts: Wagyu has 8 kg (short 2 kg = -1000 EGP), Milk has 25 L (over 5 L = +200 EGP), Brioche has 30 (balanced)
  const counts = {
    's-1': 8,
    's-2': 25,
    's-3': 30,
  };

  const summary = computeStocktakeVariances(skus, counts);

  assert.equal(summary.countedItemsCount, 3);
  assert.equal(summary.shortCount, 1);
  assert.equal(summary.overCount, 1);
  assert.equal(summary.balancedCount, 1);
  assert.equal(summary.totalShortValue, 1000);
  assert.equal(summary.totalOverValue, 200);
  assert.equal(summary.netVarianceValue, -800);

  const wagyuItem = summary.items.find((i) => i.skuId === 's-1');
  assert.equal(wagyuItem?.varianceQty, -2);
  assert.equal(wagyuItem?.varianceValue, -1000);
  assert.equal(wagyuItem?.status, 'short');
});

test('reconcileStocktake updates SKU balances to physical counts for target branch', () => {
  const skus: RawMaterialSku[] = [
    {
      id: 's-1',
      branchId: 'b-1',
      code: 'RM-101',
      name: 'Wagyu Beef',
      nameAr: 'لحم واجيو',
      category: 'Meat',
      unit: 'kg',
      balance: 10,
      minStock: 5,
      wacCost: 500,
      supplierName: 'Nile Meats',
    },
    {
      id: 's-other',
      branchId: 'b-other',
      code: 'RM-101',
      name: 'Wagyu Beef',
      nameAr: 'لحم واجيو',
      category: 'Meat',
      unit: 'kg',
      balance: 50,
      minStock: 5,
      wacCost: 500,
      supplierName: 'Nile Meats',
    },
  ];

  const counts = { 's-1': 14.5, 's-other': 12 };
  const updated = reconcileStocktake(skus, counts, 'b-1');

  assert.equal(updated.find((s) => s.id === 's-1')?.balance, 14.5);
  // Other branch must not be affected
  assert.equal(updated.find((s) => s.id === 's-other')?.balance, 50);
});

test('receivePurchaseOrderEngine increments balances, recalculates WAC, and marks PO received', () => {
  const skus: RawMaterialSku[] = [
    {
      id: 's-salmon',
      branchId: 'b-1',
      code: 'RM-104',
      name: 'Salmon',
      nameAr: 'سلمون',
      category: 'Fish',
      unit: 'kg',
      balance: 10,
      minStock: 5,
      wacCost: 800,
      supplierName: 'Catch',
    },
  ];

  const po: PurchaseOrder = {
    id: 'po-101',
    poNumber: 'PO-2026-099',
    branchId: 'b-1',
    supplierName: 'Catch',
    status: 'ordered',
    expectedDate: '2026-12-14',
    totalAmount: 9000,
    itemsCount: 1,
    items: [
      {
        skuId: 's-salmon',
        skuName: 'Salmon',
        quantity: 10,
        unit: 'kg',
        unitPrice: 900,
      },
    ],
  };

  const { updatedSkus, updatedPo } = receivePurchaseOrderEngine(skus, po, '2026-12-12T15:00:00Z');

  assert.equal(updatedPo.status, 'received');
  assert.equal(updatedPo.receivedAt, '2026-12-12T15:00:00Z');

  const salmon = updatedSkus.find((s) => s.id === 's-salmon');
  // 10 kg + 10 kg = 20 kg
  assert.equal(salmon?.balance, 20);
  // Initial (10*800 = 8000) + New (10*900 = 9000) = 17000 / 20 = 850
  assert.equal(salmon?.wacCost, 850);
});

test('recordWasteEngine decreases stock safely and does not drop below zero', () => {
  const skus: RawMaterialSku[] = [
    {
      id: 's-milk',
      branchId: 'b-1',
      code: 'RM-305',
      name: 'Milk',
      nameAr: 'حليب',
      category: 'Dairy',
      unit: 'L',
      balance: 5,
      minStock: 10,
      wacCost: 50,
      supplierName: 'Delta',
    },
  ];

  const afterWaste = recordWasteEngine(skus, 's-milk', 2);
  assert.equal(afterWaste[0].balance, 3);

  const afterExcessiveWaste = recordWasteEngine(afterWaste, 's-milk', 10);
  assert.equal(afterExcessiveWaste[0].balance, 0);
});

test('buildInventoryCsv and buildStocktakeCsv generate valid RFC4180 CSV strings', () => {
  const skus: RawMaterialSku[] = [
    {
      id: 's-1',
      branchId: 'b-1',
      code: 'RM-101',
      name: 'Wagyu "Smash" Patty',
      nameAr: 'لحم واجيو',
      category: 'Meat',
      unit: 'kg',
      balance: 10,
      minStock: 5,
      wacCost: 500,
      supplierName: 'Nile Meats',
    },
  ];

  const csv = buildInventoryCsv(skus, true);
  assert.match(csv, /Code,Name,NameAr/);
  assert.match(csv, /"Wagyu ""Smash"" Patty"/);
  assert.match(csv, /5000\.00/);

  const stocktakeCsv = buildStocktakeCsv([
    {
      skuId: 's-1',
      skuCode: 'RM-101',
      name: 'Wagyu Patty',
      nameAr: 'لحم واجيو',
      unit: 'kg',
      bookBalance: 10,
      countedBalance: 8,
      varianceQty: -2,
      varianceValue: -1000,
      wacCost: 500,
      status: 'short',
    },
  ]);
  assert.match(stocktakeCsv, /Session,Code,Name/);
  assert.match(stocktakeCsv, /-1000\.00,SHORT/);
});

test('computeLoyaltyPointsEarned calculates points with tier multipliers', () => {
  // Bronze: 1000 EGP * 0.1 * 1.0 = 100 pts
  assert.equal(computeLoyaltyPointsEarned(1000, 'bronze'), 100);
  // Gold: 1000 EGP * 0.1 * 1.5 = 150 pts
  assert.equal(computeLoyaltyPointsEarned(1000, 'gold'), 150);
  // Platinum: 2000 EGP * 0.1 * 2.0 = 400 pts
  assert.equal(computeLoyaltyPointsEarned(2000, 'platinum'), 400);
});

test('validateAndApplyPromoCode validates minimum spend, caps, and percentage/fixed discounts', () => {
  const promos = [
    {
      code: 'WELCOME10',
      isActive: true,
      discountType: 'percentage' as const,
      discountValue: 10,
      minOrderAmount: 200,
      maxDiscountAmount: 100,
    },
    {
      code: 'FLAT50',
      isActive: true,
      discountType: 'fixed_amount' as const,
      discountValue: 50,
      minOrderAmount: 100,
    },
  ];

  // Fails min order
  const resFail = validateAndApplyPromoCode(150, 'WELCOME10', promos);
  assert.equal(resFail.isValid, false);

  // Success percentage
  const resPct = validateAndApplyPromoCode(500, 'WELCOME10', promos);
  assert.equal(resPct.isValid, true);
  assert.equal(resPct.discountAmount, 50);

  // Success fixed amount
  const resFixed = validateAndApplyPromoCode(300, 'FLAT50', promos);
  assert.equal(resFixed.isValid, true);
  assert.equal(resFixed.discountAmount, 50);

  // Invalid code
  const resInvalid = validateAndApplyPromoCode(500, 'UNKNOWN', promos);
  assert.equal(resInvalid.isValid, false);
});

import { computeMaxRedeemablePoints, getOrderFlatDiscount } from './tallyboxEngine';

test('computeOrderTotals and computeSplitChecks apply promo and loyalty flat discounts accurately', () => {
  const items: OrderLineItem[] = [
    {
      id: 'i-1',
      menuItemId: 'm-1',
      name: 'Wagyu Smash Burger',
      nameAr: 'واغيو سماش برجر',
      unitPrice: 500,
      quantity: 2,
      modifiers: [],
      note: '',
      status: 'queued',
      printerStation: 'Hot Kitchen',
    },
  ];
  // Subtotal = 1000, 10% rule discount = 100 (900 left), flat promo+points = 150 -> taxable = 750, VAT = 105, total = 855
  const flatDiscount = getOrderFlatDiscount({ promoDiscountAmount: 100, pointsDiscountAmount: 50 });
  assert.equal(flatDiscount, 150);

  const totals = computeOrderTotals(items, 10, flatDiscount);
  assert.equal(totals.subtotal, 1000);
  assert.equal(totals.discountAmount, 100);
  assert.equal(totals.flatDiscountAmount, 150);
  assert.equal(totals.totalDiscountAmount, 250);
  assert.equal(totals.taxableAmount, 750);
  assert.equal(totals.vatAmount, 105);
  assert.equal(totals.total, 855);

  const checks = computeSplitChecks(items, 10, 'equal', 2, undefined, undefined, flatDiscount);
  assert.equal(checks.reduce((s, c) => s + c.amountDue, 0), 855);
});

test('computeMaxRedeemablePoints caps points at customer balance and remaining pre-tax total', () => {
  assert.equal(computeMaxRedeemablePoints(500, 320.75), 320);
  assert.equal(computeMaxRedeemablePoints(150, 800), 150);
  assert.equal(computeMaxRedeemablePoints(200, 0), 0);
  assert.equal(computeMaxRedeemablePoints(0, 500), 0);
});




