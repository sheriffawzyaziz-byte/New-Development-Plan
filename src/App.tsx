import React, { useEffect, useMemo, useState } from 'react';
import {
  BRANCHES,
  BUSINESS_DATE,
  CASHIERS,
  DINING_TABLES,
  DISCOUNT_RULES,
  FAMILY_CATEGORIES,
  INITIAL_ATTENDANCE_RECORDS,
  INITIAL_CUSTOMERS,
  INITIAL_LOYALTY_TRANSACTIONS,
  INITIAL_MENU_ITEMS,
  INITIAL_ORDERS,
  INITIAL_PROMO_CODES,
  INITIAL_PURCHASE_ORDERS,
  INITIAL_RAW_SKUS,
  INITIAL_STAFF_MEMBERS,
  INITIAL_STOCKTAKE_SESSIONS,
  INITIAL_TILL_SESSIONS,
  INITIAL_WASTE_RECORDS,
  MAJOR_CATEGORIES,
  MODIFIER_GROUPS,
  TABLE_SECTIONS,
} from './data/seedData';
import type {
  Customer,
  FamilyCategory,
  KitchenItemStatus,
  Locale,
  LoyaltyPointsTransaction,
  MenuItem,
  NavSectionId,
  OrderLineItem,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PrinterStation,
  PromoCode,
  PurchaseOrder,
  PurchaseOrderItem,
  RawMaterialSku,
  RestaurantOrder,
  SplitMethod,
  StaffAttendanceRecord,
  StaffMember,
  StocktakeSession,
  ThemeMode,
  TillOperation,
  TillSession,
  WasteReason,
  WasteRecord,
} from './types/tallybox';
import {
  applyRecipeDeductions,
  computeOrderPaymentBalances,
  computeOrderTotals,
  computeSplitChecks,
  computeStocktakeVariances,
  mergeTableOrders,
  receivePurchaseOrderEngine,
  reconcileStocktake,
  recordWasteEngine,
  roundMoney,
  transferOrderItems,
  transferTableOrder,
} from './lib/tallyboxEngine';

import { AppShell } from './components/AppShell';
import { DashboardView } from './components/DashboardView';
import { PosView } from './components/PosView';
import { TablesView } from './components/TablesView';
import { OrdersView } from './components/OrdersView';
import { MenuStudioView } from './components/MenuStudioView';
import { FinanceTillView } from './components/FinanceTillView';
import { InventoryView } from './components/InventoryView';
import { CrmLoyaltyView } from './components/CrmLoyaltyView';
import { StaffView } from './components/StaffView';
import { DjangoKitView } from './components/DjangoKitView';


function deriveOrderStatus(items: OrderLineItem[], currentStatus: OrderStatus): OrderStatus {
  if (currentStatus === 'paid' || currentStatus === 'voided' || currentStatus === 'returned') {
    return currentStatus;
  }
  const active = items.filter((i) => i.status !== 'voided');
  if (active.length === 0) return 'voided';
  if (active.every((i) => i.status === 'served')) return 'served';
  if (active.every((i) => i.status === 'ready' || i.status === 'served')) return 'ready';
  if (active.some((i) => i.status === 'preparing')) return 'preparing';
  return 'queued';
}

export default function App() {
  const [locale, setLocale] = useState<Locale>(() => {
    try {
      const saved = localStorage.getItem('tallybox-locale');
      return saved === 'ar' || saved === 'en' ? saved : 'en';
    } catch {
      return 'en';
    }
  });

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('store-theme');
      return saved === 'light' || saved === 'dark' ? saved : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [activeNav, setActiveNav] = useState<NavSectionId>('dashboard');
  const [activeBranchId, setActiveBranchId] = useState<string>(BRANCHES[0].id);
  const [activeCashierId, setActiveCashierId] = useState<string>(CASHIERS[0].id);

  const [orders, setOrders] = useState<RestaurantOrder[]>(INITIAL_ORDERS);
  const [tillSessions, setTillSessions] = useState<TillSession[]>(INITIAL_TILL_SESSIONS);
  const [menuItems, setMenuItems] = useState<MenuItem[]>(INITIAL_MENU_ITEMS);
  const [familyCategories, setFamilyCategories] = useState<FamilyCategory[]>(FAMILY_CATEGORIES);
  const [skus, setSkus] = useState<RawMaterialSku[]>(INITIAL_RAW_SKUS);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(INITIAL_PURCHASE_ORDERS);
  const [stocktakeSessions, setStocktakeSessions] = useState<StocktakeSession[]>(INITIAL_STOCKTAKE_SESSIONS);
  const [wasteRecords, setWasteRecords] = useState<WasteRecord[]>(INITIAL_WASTE_RECORDS);
  const [customers, setCustomers] = useState<Customer[]>(INITIAL_CUSTOMERS);
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>(INITIAL_PROMO_CODES);
  const [loyaltyTransactions, setLoyaltyTransactions] = useState<LoyaltyPointsTransaction[]>(INITIAL_LOYALTY_TRANSACTIONS);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>(INITIAL_STAFF_MEMBERS);
  const [attendanceRecords, setAttendanceRecords] = useState<StaffAttendanceRecord[]>(INITIAL_ATTENDANCE_RECORDS);

  // Contextual navigation & modal triggers
  const [preselectedTableId, setPreselectedTableId] = useState<string | null>(null);
  const [addingToOrderId, setAddingToOrderId] = useState<string | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [paymentOrderId, setPaymentOrderId] = useState<string | null>(null);
  const [studioPreviewTableId, setStudioPreviewTableId] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.dataset.theme = theme;
    try {
      localStorage.setItem('store-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = locale;
    root.dir = locale === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem('tallybox-locale', locale);
    } catch {
      // ignore
    }
  }, [locale]);

  const activeCashier = CASHIERS.find((c) => c.id === activeCashierId) ?? CASHIERS[0];

  const activeTillForBranch = useMemo(
    () => tillSessions.find((t) => t.branchId === activeBranchId && t.status === 'open'),
    [tillSessions, activeBranchId]
  );

  const branchOpenOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.branchId === activeBranchId &&
          o.status !== 'paid' &&
          o.status !== 'voided' &&
          o.status !== 'returned'
      ),
    [orders, activeBranchId]
  );

  const pendingQrCount = branchOpenOrders.filter(
    (o) => o.source === 'qr' && o.status === 'draft'
  ).length;

  const lowStockCount = skus.filter(
    (s) => s.branchId === activeBranchId && s.balance <= s.minStock
  ).length;

  const addingToOrder = orders.find((o) => o.id === addingToOrderId) ?? null;

  const handleSubmitPosOrder = (payload: {
    orderType: OrderType;
    tableId?: string;
    guestCount?: number;
    customerName?: string;
    deliveryAddress?: string;
    notes?: string;
    discountId: string;
    discountName?: string;
    discountPercentage: number;
    items: OrderLineItem[];
  }): string => {
    const table = payload.tableId
      ? DINING_TABLES.find((tb) => tb.id === payload.tableId)
      : undefined;
    const nowTime = new Date().toTimeString().slice(0, 5);
    const stations = Array.from(new Set(payload.items.map((i) => i.printerStation)));
    const newId = `ord-${Date.now()}`;
    const nextNum = 1044 + orders.length;

    const newOrder: RestaurantOrder = {
      id: newId,
      orderNumber: `TB-${nextNum}`,
      branchId: activeBranchId,
      source: 'pos',
      orderType: payload.orderType,
      status: 'queued',
      tableId: table?.id,
      tableName: table?.name,
      guestCount: payload.guestCount,
      customerName: payload.customerName,
      deliveryAddress: payload.deliveryAddress,
      notes: payload.notes,
      discountId: payload.discountId,
      discountName: payload.discountName,
      discountPercentage: payload.discountPercentage,
      waiterName: activeCashier.name,
      createdAt: `${BUSINESS_DATE}T${nowTime}:00`,
      items: payload.items,
      payments: [],
      printerJobs: stations.map((station, idx) => ({
        id: `pj-${Date.now()}-${idx}`,
        station,
        status: 'printed',
        printedAt: nowTime,
      })),
      guestCheckPrinted: false,
      receiptPrinted: false,
    };

    setOrders((prev) => [newOrder, ...prev]);
    setPreselectedTableId(null);
    return newId;
  };

  const handleAddItemsToExistingOrder = (orderId: string, newItems: OrderLineItem[]) => {
    const nowTime = new Date().toTimeString().slice(0, 5);
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const mergedItems = [...order.items, ...newItems];
        return {
          ...order,
          items: mergedItems,
          status: deriveOrderStatus(mergedItems, order.status),
          printerJobs: [
            ...order.printerJobs,
            ...Array.from(new Set(newItems.map((i) => i.printerStation))).map((station, idx) => ({
              id: `pj-add-${Date.now()}-${idx}`,
              station,
              status: 'printed' as const,
              printedAt: nowTime,
            })),
          ],
        };
      })
    );
    setAddingToOrderId(null);
    setActiveNav('orders');
    setSelectedOrderId(orderId);
  };

  const handleApproveQrOrder = (orderId: string) => {
    const nowTime = new Date().toTimeString().slice(0, 5);
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const updatedItems: OrderLineItem[] = order.items.map((item) => ({
          ...item,
          status: 'queued',
        }));
        const stations = Array.from(new Set(updatedItems.map((i) => i.printerStation)));
        return {
          ...order,
          status: 'queued',
          items: updatedItems,
          printerJobs: stations.map((station, idx) => ({
            id: `pj-qr-${Date.now()}-${idx}`,
            station,
            status: 'printed',
            printedAt: nowTime,
          })),
        };
      })
    );
  };

  const handleUpdateItemStatus = (
    orderId: string,
    itemId: string,
    newStatus: KitchenItemStatus
  ) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const updatedItems = order.items.map((item) =>
          item.id === itemId ? { ...item, status: newStatus } : item
        );
        return {
          ...order,
          items: updatedItems,
          status: deriveOrderStatus(updatedItems, order.status),
        };
      })
    );
  };

  const handleVoidItem = (orderId: string, itemId: string) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const updatedItems = order.items.map((item) =>
          item.id === itemId ? { ...item, status: 'voided' as const } : item
        );
        return {
          ...order,
          items: updatedItems,
          status: deriveOrderStatus(updatedItems, order.status),
        };
      })
    );
  };

  const handleVoidOrder = (orderId: string) => {
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId
          ? {
              ...order,
              status: 'voided',
              items: order.items.map((i) => ({ ...i, status: 'voided' })),
            }
          : order
      )
    );
  };

  const handleRetryPrinterJob = (orderId: string, jobId: string) => {
    const nowTime = new Date().toTimeString().slice(0, 5);
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId
          ? {
              ...order,
              printerJobs: order.printerJobs.map((j) =>
                j.id === jobId ? { ...j, status: 'printed', printedAt: nowTime } : j
              ),
            }
          : order
      )
    );
  };

  const handlePrintGuestCheck = (orderId: string) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, guestCheckPrinted: true } : o))
    );
  };

  const handleSplitOrder = (
    orderId: string,
    splitMethod: SplitMethod,
    checkCount: number,
    percentages?: number[],
    itemAssignments?: Record<string, number>
  ) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId || order.payments.length > 0) return order;
        const checks = computeSplitChecks(
          order.items,
          order.discountPercentage,
          splitMethod,
          checkCount,
          percentages,
          itemAssignments
        );
        return {
          ...order,
          splitChecks: checks,
        };
      })
    );
  };

  const handleResetSplit = (orderId: string) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId || order.payments.length > 0) return order;
        const { splitChecks: _removed, ...rest } = order;
        return rest;
      })
    );
  };

  const handleBumpKdsOrder = (orderId: string, stationFilter: PrinterStation | 'all') => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const activeStationItems = order.items.filter(
          (i) =>
            i.status !== 'voided' &&
            i.status !== 'served' &&
            (stationFilter === 'all' || i.printerStation === stationFilter)
        );
        const hasPendingOrPrep = activeStationItems.some(
          (i) => i.status === 'pending' || i.status === 'queued' || i.status === 'preparing'
        );
        const updatedItems = order.items.map((item) => {
          if (item.status === 'voided' || item.status === 'served') return item;
          if (stationFilter !== 'all' && item.printerStation !== stationFilter) return item;
          if (hasPendingOrPrep) {
            if (item.status === 'pending' || item.status === 'queued' || item.status === 'preparing') {
              return { ...item, status: 'ready' as const };
            }
            return item;
          }
          if (item.status === 'ready') {
            return { ...item, status: 'served' as const };
          }
          return item;
        });
        return {
          ...order,
          items: updatedItems,
          status: deriveOrderStatus(updatedItems, order.status),
        };
      })
    );
  };

  const handleSettlePayment = (
    orderId: string,
    method: PaymentMethod,
    amountToPay: number,
    tendered: number,
    checkId?: string
  ): string | null => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) return null;

    const totals = computeOrderTotals(targetOrder.items, targetOrder.discountPercentage);
    const currentBalances = computeOrderPaymentBalances(
      totals.total,
      targetOrder.payments,
      targetOrder.splitChecks
    );
    const maxPayable =
      checkId && targetOrder.splitChecks
        ? currentBalances.checkBalances.find((c) => c.check.id === checkId)?.remaining ??
          currentBalances.remaining
        : currentBalances.remaining;

    const appliedAmount = roundMoney(Math.min(maxPayable, Math.max(0, amountToPay)));
    if (appliedAmount <= 0) return null;

    const nowTime = new Date().toTimeString().slice(0, 5);
    const paymentId = `pay-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newPayment = {
      id: paymentId,
      checkId,
      method,
      amount: appliedAmount,
      tendered: method === 'cash' ? roundMoney(Math.max(appliedAmount, tendered)) : appliedAmount,
      changeDue: method === 'cash' ? Math.max(0, roundMoney(tendered - appliedAmount)) : 0,
      paidAt: `${BUSINESS_DATE}T${nowTime}:00`,
    };

    const nextPayments = [...targetOrder.payments, newPayment];
    const nextBalances = computeOrderPaymentBalances(
      totals.total,
      nextPayments,
      targetOrder.splitChecks
    );
    const isFullyPaid = nextBalances.remaining <= 0.01;

    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const invoiceNumber = order.invoiceNumber ?? `INV-${2050 + prev.length}`;
        return {
          ...order,
          status: isFullyPaid ? 'paid' : order.status,
          invoiceNumber: isFullyPaid ? invoiceNumber : order.invoiceNumber,
          receiptPrinted: true,
          items: isFullyPaid
            ? order.items.map((i) => (i.status === 'voided' ? i : { ...i, status: 'served' }))
            : order.items,
          payments: nextPayments,
        };
      })
    );

    // Deduct recipe ingredients once the order is fully settled
    if (isFullyPaid) {
      setSkus((prevSkus) =>
        applyRecipeDeductions(prevSkus, targetOrder.items, menuItems, targetOrder.branchId)
      );
    }

    // Add cash payment to open till if settled in cash
    if (method === 'cash') {
      setTillSessions((prevTills) =>
        prevTills.map((till) =>
          till.branchId === targetOrder.branchId && till.status === 'open'
            ? { ...till, cashSales: roundMoney(till.cashSales + appliedAmount) }
            : till
        )
      );
    }

    return paymentId;
  };

  const handleReturnOrder = (orderId: string, reason: string, method: PaymentMethod) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder || targetOrder.status !== 'paid') return;
    const totals = computeOrderTotals(targetOrder.items, targetOrder.discountPercentage);
    const nowTime = new Date().toTimeString().slice(0, 5);

    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId
          ? {
              ...order,
              status: 'returned',
              returnedAt: `${BUSINESS_DATE}T${nowTime}:00`,
              returnReason: reason.trim() || 'Customer return',
              returnMethod: method,
              returnApprovedBy: activeCashier.name,
            }
          : order
      )
    );

    if (method === 'cash') {
      setTillSessions((prevTills) =>
        prevTills.map((till) =>
          till.branchId === targetOrder.branchId && till.status === 'open'
            ? { ...till, cashRefunds: roundMoney(till.cashRefunds + totals.total) }
            : till
        )
      );
    }
  };

  const handleSubmitQrGuestOrder = (tableId: string, items: OrderLineItem[]) => {
    const table = DINING_TABLES.find((tb) => tb.id === tableId);
    const nowTime = new Date().toTimeString().slice(0, 5);
    const nextNum = 1044 + orders.length;
    const qrOrder: RestaurantOrder = {
      id: `ord-qr-${Date.now()}`,
      orderNumber: `QR-${nextNum}`,
      branchId: table?.branchId ?? activeBranchId,
      source: 'qr',
      orderType: 'dine_in',
      status: 'draft',
      tableId: table?.id,
      tableName: table?.name,
      guestCount: table?.capacity ?? 2,
      customerName: table ? `Table ${table.name} Guest` : 'QR Guest',
      discountPercentage: 0,
      waiterName: 'QR Table Menu',
      createdAt: `${BUSINESS_DATE}T${nowTime}:00`,
      items,
      payments: [],
      printerJobs: [],
      guestCheckPrinted: false,
      receiptPrinted: false,
    };
    setOrders((prev) => [qrOrder, ...prev]);
  };

  const handleOpenNewTill = (cashboxName: string, openingAmount: number) => {
    const nowTime = new Date().toTimeString().slice(0, 5);
    const newSession: TillSession = {
      id: `till-${Date.now()}`,
      branchId: activeBranchId,
      cashboxName,
      openedBy: activeCashier.name,
      openedAt: `${BUSINESS_DATE}T${nowTime}:00`,
      businessDate: BUSINESS_DATE,
      status: 'open',
      openingAmount,
      cashSales: 0,
      cashRefunds: 0,
      operations: [],
    };
    setTillSessions((prev) => [newSession, ...prev]);
  };

  const handleRecordTillOperation = (
    tillId: string,
    opType: TillOperation['type'],
    amount: number,
    notes: string
  ) => {
    const nowTime = new Date().toTimeString().slice(0, 5);
    const newOp: TillOperation = {
      id: `op-${Date.now()}`,
      type: opType,
      amount,
      notes,
      createdAt: `${BUSINESS_DATE}T${nowTime}:00`,
      createdBy: activeCashier.name,
    };
    setTillSessions((prev) =>
      prev.map((t) =>
        t.id === tillId ? { ...t, operations: [...t.operations, newOp] } : t
      )
    );
  };

  const handleCloseTill = (tillId: string, countedCash: number) => {
    const nowTime = new Date().toTimeString().slice(0, 5);
    setTillSessions((prev) =>
      prev.map((t) =>
        t.id === tillId
          ? {
              ...t,
              status: 'closed',
              closedAt: `${BUSINESS_DATE}T${nowTime}:00`,
              countedClosingAmount: countedCash,
            }
          : t
      )
    );
  };

  const handleTransferTable = (orderId: string, targetTableId: string) => {
    const targetTable = DINING_TABLES.find((tb) => tb.id === targetTableId);
    if (!targetTable) return;
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId ? transferTableOrder(order, targetTable) : order
      )
    );
  };

  const handleMergeTables = (sourceOrderId: string, destinationOrderId: string) => {
    const sourceOrder = orders.find((o) => o.id === sourceOrderId);
    const destinationOrder = orders.find((o) => o.id === destinationOrderId);
    if (!sourceOrder || !destinationOrder || sourceOrderId === destinationOrderId) return;

    const { mergedOrder } = mergeTableOrders(sourceOrder, destinationOrder);

    setOrders((prev) =>
      prev.map((order) => {
        if (order.id === destinationOrderId) {
          return mergedOrder;
        }
        if (order.id === sourceOrderId) {
          return {
            ...order,
            status: 'voided' as const,
            tableId: undefined,
            tableName: undefined,
            notes: `[Merged into ${destinationOrder.orderNumber} (${destinationOrder.tableName ?? 'table'})]`,
            items: order.items.map((i) => ({ ...i, status: 'voided' as const })),
          };
        }
        return order;
      })
    );
  };

  const handleTransferItems = (
    sourceOrderId: string,
    destinationOrderId: string,
    itemIdsToTransfer: string[]
  ) => {
    const sourceOrder = orders.find((o) => o.id === sourceOrderId);
    const destinationOrder = orders.find((o) => o.id === destinationOrderId);
    if (!sourceOrder || !destinationOrder || itemIdsToTransfer.length === 0) return;

    const { updatedSource, updatedDestination } = transferOrderItems(
      sourceOrder,
      destinationOrder,
      itemIdsToTransfer
    );

    setOrders((prev) =>
      prev.map((order) => {
        if (order.id === sourceOrderId) {
          if (updatedSource.items.length === 0) {
            return {
              ...updatedSource,
              status: 'voided' as const,
              tableId: undefined,
              tableName: undefined,
              notes: `[All items moved to ${destinationOrder.tableName ?? destinationOrder.orderNumber}]`,
            };
          }
          return updatedSource;
        }
        if (order.id === destinationOrderId) {
          return updatedDestination;
        }
        return order;
      })
    );
  };

  const handleAdjustStock = (skuId: string, mode: 'restock' | 'waste' | 'set', qty: number) => {
    setSkus((prev) =>
      prev.map((sku) => {
        if (sku.id !== skuId) return sku;
        const nextBalance =
          mode === 'restock'
            ? roundMoney(sku.balance + qty)
            : mode === 'waste'
            ? Math.max(0, roundMoney(sku.balance - qty))
            : roundMoney(qty);
        return { ...sku, balance: nextBalance };
      })
    );
  };

  const handleApplyStocktake = (
    counts: Record<string, number | undefined>,
    sessionNotes: string,
    auditorName: string
  ) => {
    const branchSkus = skus.filter((s) => s.branchId === activeBranchId);
    const varianceSummary = computeStocktakeVariances(branchSkus, counts);
    const nowIso = new Date().toISOString();
    const sessionNum = `STK-2026-${String(stocktakeSessions.length + 2).padStart(3, '0')}`;

    const newSession: StocktakeSession = {
      id: `stk-${Date.now()}`,
      sessionNumber: sessionNum,
      branchId: activeBranchId,
      createdAt: nowIso,
      auditorName: auditorName.trim() || activeCashier.name,
      notes: sessionNotes.trim() || undefined,
      totalVarianceValue: varianceSummary.netVarianceValue,
      shortCount: varianceSummary.shortCount,
      overCount: varianceSummary.overCount,
      balancedCount: varianceSummary.balancedCount,
      items: varianceSummary.items,
    };

    setStocktakeSessions((prev) => [newSession, ...prev]);
    setSkus((prev) => reconcileStocktake(prev, counts, activeBranchId));
  };

  const handleCreatePurchaseOrder = (payload: {
    supplierName: string;
    expectedDate: string;
    notes?: string;
    items: PurchaseOrderItem[];
  }) => {
    const totalAmount = roundMoney(
      payload.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
    );
    const nextNum = `PO-2026-${String(purchaseOrders.length + 86).padStart(3, '0')}`;
    const newPo: PurchaseOrder = {
      id: `po-${Date.now()}`,
      poNumber: nextNum,
      branchId: activeBranchId,
      supplierName: payload.supplierName,
      status: 'ordered',
      expectedDate: payload.expectedDate,
      totalAmount,
      itemsCount: payload.items.length,
      items: payload.items,
      notes: payload.notes,
    };
    setPurchaseOrders((prev) => [newPo, ...prev]);
  };

  const handleReceivePO = (poId: string) => {
    const targetPo = purchaseOrders.find((p) => p.id === poId);
    if (!targetPo) return;
    const nowIso = new Date().toISOString();
    const { updatedSkus, updatedPo } = receivePurchaseOrderEngine(skus, targetPo, nowIso);
    setSkus(updatedSkus);
    setPurchaseOrders((prev) =>
      prev.map((po) => (po.id === poId ? updatedPo : po))
    );
  };

  const handleRecordWaste = (
    skuId: string,
    quantity: number,
    reason: WasteReason,
    notes?: string
  ) => {
    const sku = skus.find((s) => s.id === skuId);
    if (!sku || quantity <= 0) return;
    const totalLoss = roundMoney(quantity * sku.wacCost);
    const nowIso = new Date().toISOString();

    const newWasteRecord: WasteRecord = {
      id: `wst-${Date.now()}`,
      branchId: activeBranchId,
      skuId: sku.id,
      skuName: sku.name,
      skuNameAr: sku.nameAr,
      quantity,
      unit: sku.unit,
      unitCost: sku.wacCost,
      totalLoss,
      reason,
      notes: notes?.trim() || undefined,
      recordedAt: nowIso,
      recordedBy: activeCashier.name,
    };

    setWasteRecords((prev) => [newWasteRecord, ...prev]);
    setSkus((prev) => recordWasteEngine(prev, skuId, quantity));
  };

  const handleReorderFamily = (familyId: string, direction: 'up' | 'down') => {
    setFamilyCategories((prev) => {
      const sorted = [...prev].sort((a, b) => a.sortOrder - b.sortOrder);
      const idx = sorted.findIndex((f) => f.id === familyId);
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (idx < 0 || targetIdx < 0 || targetIdx >= sorted.length) return prev;
      const temp = sorted[idx].sortOrder;
      sorted[idx] = { ...sorted[idx], sortOrder: sorted[targetIdx].sortOrder };
      sorted[targetIdx] = { ...sorted[targetIdx], sortOrder: temp };
      return sorted;
    });
  };



  const handleAddCustomer = (payload: Omit<Customer, 'id' | 'joinedDate' | 'pointsBalance' | 'totalSpend' | 'ordersCount'>) => {
    const newCust: Customer = {
      id: `cust-${Date.now()}`,
      ...payload,
      pointsBalance: 100, // welcome bonus points
      totalSpend: 0,
      ordersCount: 0,
      joinedDate: new Date().toISOString().slice(0, 10),
    };
    setCustomers((prev) => [newCust, ...prev]);
  };

  const handleAddPromoCode = (payload: Omit<PromoCode, 'id' | 'usageCount' | 'isActive'>) => {
    const newPromo: PromoCode = {
      id: `promo-${Date.now()}`,
      ...payload,
      isActive: true,
      usageCount: 0,
    };
    setPromoCodes((prev) => [newPromo, ...prev]);
  };

  const handleTogglePromoActive = (promoId: string) => {
    setPromoCodes((prev) =>
      prev.map((p) => (p.id === promoId ? { ...p, isActive: !p.isActive } : p))
    );
  };

  const handleAdjustLoyaltyPoints = (customerId: string, pointsDelta: number, notes: string) => {
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) return;
    const nextBalance = Math.max(0, cust.pointsBalance + pointsDelta);

    setCustomers((prev) =>
      prev.map((c) => (c.id === customerId ? { ...c, pointsBalance: nextBalance } : c))
    );

    const nowIso = new Date().toISOString();
    const newTx: LoyaltyPointsTransaction = {
      id: `tx-${Date.now()}`,
      customerId: cust.id,
      customerName: cust.name,
      type: pointsDelta >= 0 ? 'earned' : 'redeemed',
      points: pointsDelta,
      createdAt: nowIso,
      notes,
    };
    setLoyaltyTransactions((prev) => [newTx, ...prev]);
  };

  const handleClockIn = (staffId: string, pin: string): boolean => {
    const staff = staffMembers.find((s) => s.id === staffId);
    if (!staff || staff.pin !== pin) return false;

    const nowIso = new Date().toISOString();
    const nowTime = nowIso.replace('T', ' ').slice(0, 16);

    setStaffMembers((prev) =>
      prev.map((s) =>
        s.id === staffId ? { ...s, status: 'clocked_in', lastClockIn: nowTime } : s
      )
    );

    const newRecord: StaffAttendanceRecord = {
      id: `att-${Date.now()}`,
      staffId: staff.id,
      staffName: staff.name,
      branchId: activeBranchId,
      clockInTime: nowTime,
      status: 'clocked_in',
      notes: 'Shift clock-in',
    };

    setAttendanceRecords((prev) => [newRecord, ...prev]);
    return true;
  };

  const handleClockOut = (staffId: string, pin: string): boolean => {
    const staff = staffMembers.find((s) => s.id === staffId);
    if (!staff || staff.pin !== pin) return false;

    const nowIso = new Date().toISOString();
    const nowTime = nowIso.replace('T', ' ').slice(0, 16);

    setStaffMembers((prev) =>
      prev.map((s) => (s.id === staffId ? { ...s, status: 'clocked_out' } : s))
    );

    setAttendanceRecords((prev) =>
      prev.map((rec) => {
        if (rec.staffId === staffId && rec.status === 'clocked_in') {
          const inTime = new Date(rec.clockInTime).getTime();
          const outTime = new Date(nowTime).getTime();
          const diffHrs = Math.max(0.25, (outTime - inTime) / (1000 * 60 * 60));
          return {
            ...rec,
            clockOutTime: nowTime,
            totalHours: Number(diffHrs.toFixed(2)),
            status: 'clocked_out',
          };
        }
        return rec;
      })
    );
    return true;
  };

  const handleAddStaffMember = (payload: {
    name: string;
    nameAr: string;
    role: StaffMember['role'];
    roleAr: string;
    pin: string;
    phone: string;
    hourlyRate: number;
    branchId: string;
  }) => {
    const newStaff: StaffMember = {
      id: `staff-${Date.now()}`,
      ...payload,
      status: 'clocked_out',
    };
    setStaffMembers((prev) => [newStaff, ...prev]);
  };


  return (
    <AppShell
      activeNav={activeNav}
      onNavigate={(nav) => {
        if (nav !== 'pos') setAddingToOrderId(null);
        setActiveNav(nav);
      }}
      locale={locale}
      onToggleLocale={() => setLocale((l) => (l === 'en' ? 'ar' : 'en'))}
      theme={theme}
      onToggleTheme={() => setTheme((tMode) => (tMode === 'dark' ? 'light' : 'dark'))}
      branches={BRANCHES}
      activeBranchId={activeBranchId}
      onSelectBranch={(bid) => {
        setActiveBranchId(bid);
        setPreselectedTableId(null);
      }}
      cashiers={CASHIERS}
      activeCashier={activeCashier}
      onSwitchCashier={(cid) => setActiveCashierId(cid)}
      pendingQrCount={pendingQrCount}
      lowStockCount={lowStockCount}
      openOrdersCount={branchOpenOrders.length}
    >
      {activeNav === 'dashboard' && (
        <DashboardView
          locale={locale}
          branches={BRANCHES}
          activeBranchId={activeBranchId}
          orders={orders}
          tillSessions={tillSessions}
          skus={skus}
          canViewCosts={activeCashier.canViewCosts}
          onNavigate={setActiveNav}
          onOpenOrderDetail={(oid) => {
            setActiveNav('orders');
            setSelectedOrderId(oid);
          }}
        />
      )}

      {activeNav === 'pos' && (
        <PosView
          locale={locale}
          activeBranchId={activeBranchId}
          activeCashier={activeCashier}
          cashiers={CASHIERS}
          hasOpenTill={activeTillForBranch}
          majorCategories={MAJOR_CATEGORIES}
          familyCategories={familyCategories}
          menuItems={menuItems}
          modifierGroups={MODIFIER_GROUPS}
          discounts={DISCOUNT_RULES}
          tables={DINING_TABLES}
          openOrders={orders}
          preselectedTableId={preselectedTableId}
          addingToOrder={addingToOrder}
          onCancelAddToOrder={() => setAddingToOrderId(null)}
          onOpenTillScreen={() => setActiveNav('finance')}
          onSubmitOrder={handleSubmitPosOrder}
          onAddItemsToExistingOrder={handleAddItemsToExistingOrder}
          onRequestPayment={(oid) => {
            setActiveNav('orders');
            setPaymentOrderId(oid);
          }}
        />
      )}

      {activeNav === 'tables' && (
        <TablesView
          locale={locale}
          activeBranchId={activeBranchId}
          sections={TABLE_SECTIONS}
          tables={DINING_TABLES}
          orders={orders}
          onStartTableOrder={(tableId) => {
            setPreselectedTableId(tableId);
            setAddingToOrderId(null);
            setActiveNav('pos');
          }}
          onAddItemsToTable={(orderId) => {
            setAddingToOrderId(orderId);
            setActiveNav('pos');
          }}
          onOpenOrderDetail={(orderId) => {
            setSelectedOrderId(orderId);
            setActiveNav('orders');
          }}
          onTakePayment={(orderId) => {
            setPaymentOrderId(orderId);
            setActiveNav('orders');
          }}
          onOpenCustomerQrMenu={(tableId) => {
            setStudioPreviewTableId(tableId);
            setActiveNav('menu');
          }}
          onTransferTable={handleTransferTable}
          onMergeTables={handleMergeTables}
          onTransferItems={handleTransferItems}
        />
      )}

      {activeNav === 'orders' && (
        <OrdersView
          locale={locale}
          activeBranch={BRANCHES.find((b) => b.id === activeBranchId) ?? BRANCHES[0]}
          activeCashier={activeCashier}
          orders={orders}
          selectedOrderId={selectedOrderId}
          paymentOrderId={paymentOrderId}
          onSelectOrder={setSelectedOrderId}
          onOpenPaymentModal={setPaymentOrderId}
          onAddItemsToOrder={(orderId) => {
            setAddingToOrderId(orderId);
            setActiveNav('pos');
          }}
          onApproveQrOrder={handleApproveQrOrder}
          onUpdateItemStatus={handleUpdateItemStatus}
          onBumpKdsOrder={handleBumpKdsOrder}
          onVoidItem={handleVoidItem}
          onVoidOrder={handleVoidOrder}
          onRetryPrinterJob={handleRetryPrinterJob}
          onPrintGuestCheck={handlePrintGuestCheck}
          onSplitOrder={handleSplitOrder}
          onResetSplit={handleResetSplit}
          onSettlePayment={handleSettlePayment}
          onReturnOrder={handleReturnOrder}
        />
      )}

      {activeNav === 'menu' && (
        <MenuStudioView
          locale={locale}
          activeBranchId={activeBranchId}
          majorCategories={MAJOR_CATEGORIES}
          familyCategories={familyCategories}
          menuItems={menuItems}
          skus={skus}
          tables={DINING_TABLES}
          canViewCosts={activeCashier.canViewCosts}
          initialPreviewTableId={studioPreviewTableId}
          onToggleItemAvailability={(itemId) =>
            setMenuItems((prev) =>
              prev.map((m) => (m.id === itemId ? { ...m, isAvailable: !m.isAvailable } : m))
            )
          }
          onToggleDigitalPublish={(itemId) =>
            setMenuItems((prev) =>
              prev.map((m) =>
                m.id === itemId
                  ? { ...m, publishedInDigitalMenu: !m.publishedInDigitalMenu }
                  : m
              )
            )
          }
          onReorderFamily={handleReorderFamily}
          onSubmitQrGuestOrder={handleSubmitQrGuestOrder}
        />
      )}

      {activeNav === 'finance' && (
        <FinanceTillView
          locale={locale}
          activeBranchId={activeBranchId}
          branches={BRANCHES}
          activeCashier={activeCashier}
          tillSessions={tillSessions}
          orders={orders}
          openOrdersForBranch={branchOpenOrders}
          onOpenNewTill={handleOpenNewTill}
          onRecordTillOperation={handleRecordTillOperation}
          onCloseTill={handleCloseTill}
          onOpenOrderDetail={(orderId) => {
            setSelectedOrderId(orderId);
            setActiveNav('orders');
          }}
        />
      )}

      {activeNav === 'inventory' && (
        <InventoryView
          locale={locale}
          activeBranchId={activeBranchId}
          skus={skus}
          purchaseOrders={purchaseOrders}
          stocktakeSessions={stocktakeSessions}
          wasteRecords={wasteRecords}
          canViewCosts={activeCashier.canViewCosts}
          activeCashierName={activeCashier.name}
          onAdjustStock={handleAdjustStock}
          onApplyStocktake={handleApplyStocktake}
          onCreatePurchaseOrder={handleCreatePurchaseOrder}
          onReceivePurchaseOrder={handleReceivePO}
          onRecordWaste={handleRecordWaste}
        />
      )}

      {activeNav === 'crm' && (
        <CrmLoyaltyView
          locale={locale}
          activeBranchId={activeBranchId}
          customers={customers}
          promoCodes={promoCodes}
          loyaltyTransactions={loyaltyTransactions}
          orders={orders}
          onAddCustomer={handleAddCustomer}
          onAddPromoCode={handleAddPromoCode}
          onTogglePromoActive={handleTogglePromoActive}
          onAdjustLoyaltyPoints={handleAdjustLoyaltyPoints}
        />
      )}

      {activeNav === 'staff' && (
        <StaffView
          locale={locale}
          activeBranchId={activeBranchId}
          staffMembers={staffMembers}
          attendanceRecords={attendanceRecords}
          onClockIn={handleClockIn}
          onClockOut={handleClockOut}
          onAddStaffMember={handleAddStaffMember}
        />
      )}



      {activeNav === 'django_kit' && <DjangoKitView locale={locale} theme={theme} />}
    </AppShell>
  );
}
