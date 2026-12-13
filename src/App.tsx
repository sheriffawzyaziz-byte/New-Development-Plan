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
  CustomerTier,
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
  computeLoyaltyPointsEarned,
  computeOrderPaymentBalances,
  computeOrderTotals,
  computeSplitChecks,
  computeStocktakeVariances,
  getOrderFlatDiscount,
  mergeTableOrders,
  receivePurchaseOrderEngine,
  reconcileStocktake,
  recordWasteEngine,
  roundMoney,
  transferOrderItems,
  transferTableOrder,
} from './lib/tallyboxEngine';

import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInWithGoogle, signOutFirebase } from './lib/firebase';
import {
  createWorkspaceDoc,
  getWorkspaceMetadata,
  seedWorkspaceToCloud,
  subscribeWorkspaceCollections,
  updateWorkspaceDoc,
} from './lib/firestoreSync';
import {
  toFirestoreAttendanceRecord,
  toFirestoreCustomer,
  toFirestoreLoyaltyTransaction,
  toFirestoreOrder,
  toFirestorePromoCode,
  toFirestorePurchaseOrder,
  toFirestoreStaffMember,
  toFirestoreStocktakeSession,
  toFirestoreTillSession,
  toFirestoreWasteRecord,
} from './lib/firestorePayload';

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

  // Cloud Sync & Auth state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudWorkspaceSeeded, setCloudWorkspaceSeeded] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudAuthError, setCloudAuthError] = useState<string | null>(null);
  const [cloudFatalError, setCloudFatalError] = useState<Error | null>(null);

  if (cloudFatalError) {
    throw cloudFatalError;
  }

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

  // Auth state observer & workspace existence check
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      setCloudAuthError(null);
      if (!user) {
        setCloudWorkspaceSeeded(false);
        return;
      }
      void getWorkspaceMetadata(user.uid)
        .then((meta) => {
          setCloudWorkspaceSeeded(Boolean(meta?.seeded));
        })
        .catch((err) => {
          setCloudFatalError(err instanceof Error ? err : new Error(String(err)));
        });
    });
    return unsubscribeAuth;
  }, []);

  // Real-time bounded collection sync once authenticated & workspace initialized
  const cloudUid = firebaseUser?.uid ?? null;
  useEffect(() => {
    if (!authReady || !cloudUid || !cloudWorkspaceSeeded) return;
    const unsubscribeCollections = subscribeWorkspaceCollections(cloudUid, {
      onOrders: setOrders,
      onTillSessions: setTillSessions,
      onCustomers: setCustomers,
      onPromoCodes: setPromoCodes,
      onLoyaltyTransactions: setLoyaltyTransactions,
      onMenuItems: setMenuItems,
      onFamilyCategories: setFamilyCategories,
      onSkus: setSkus,
      onPurchaseOrders: setPurchaseOrders,
      onStocktakeSessions: setStocktakeSessions,
      onWasteRecords: setWasteRecords,
      onStaffMembers: setStaffMembers,
      onAttendanceRecords: setAttendanceRecords,
    });
    return unsubscribeCollections;
  }, [authReady, cloudUid, cloudWorkspaceSeeded]);

  const cloudActive = Boolean(authReady && cloudUid && cloudWorkspaceSeeded);

  const runCloudWrite = (task: (uid: string) => Promise<void>) => {
    if (!cloudActive || !cloudUid) return;
    void task(cloudUid).catch((err) => {
      setCloudFatalError(err instanceof Error ? err : new Error(String(err)));
    });
  };

  const handleSignInGoogle = async () => {
    setCloudAuthError(null);
    setCloudSyncing(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setCloudAuthError(msg);
    } finally {
      setCloudSyncing(false);
    }
  };

  const handleSignOutCloud = async () => {
    setCloudAuthError(null);
    setCloudSyncing(true);
    try {
      await signOutFirebase();
      setCloudWorkspaceSeeded(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setCloudAuthError(msg);
    } finally {
      setCloudSyncing(false);
    }
  };

  const handleSeedWorkspaceToCloud = async () => {
    if (!firebaseUser) return;
    setCloudAuthError(null);
    setCloudSyncing(true);
    try {
      await seedWorkspaceToCloud(firebaseUser.uid, firebaseUser.email, {
        orders,
        tillSessions,
        customers,
        promoCodes,
        loyaltyTransactions,
        menuItems,
        familyCategories,
        skus,
        purchaseOrders,
        stocktakeSessions,
        wasteRecords,
        staffMembers,
        attendanceRecords,
      });
      setCloudWorkspaceSeeded(true);
    } catch (err) {
      setCloudFatalError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setCloudSyncing(false);
    }
  };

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
    customerId?: string;
    customerName?: string;
    customerPhone?: string;
    customerTier?: CustomerTier;
    deliveryAddress?: string;
    notes?: string;
    discountId: string;
    discountName?: string;
    discountPercentage: number;
    promoCodeId?: string;
    promoCodeText?: string;
    promoDiscountAmount?: number;
    pointsRedeemed?: number;
    pointsDiscountAmount?: number;
    items: OrderLineItem[];
  }): string => {
    const table = payload.tableId
      ? DINING_TABLES.find((tb) => tb.id === payload.tableId)
      : undefined;
    const nowTime = new Date().toTimeString().slice(0, 5);
    const nowIso = `${BUSINESS_DATE}T${nowTime}:00`;
    const stations = Array.from(new Set(payload.items.map((i) => i.printerStation)));
    const newId = `ord-${Date.now()}`;
    const nextNum = 1044 + orders.length;
    const orderNumber = `TB-${nextNum}`;

    const newOrder: RestaurantOrder = {
      id: newId,
      orderNumber,
      branchId: activeBranchId,
      source: 'pos',
      orderType: payload.orderType,
      status: 'queued',
      tableId: table?.id,
      tableName: table?.name,
      guestCount: payload.guestCount,
      customerId: payload.customerId,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      customerTier: payload.customerTier,
      deliveryAddress: payload.deliveryAddress,
      notes: payload.notes,
      discountId: payload.discountId,
      discountName: payload.discountName,
      discountPercentage: payload.discountPercentage,
      promoCodeId: payload.promoCodeId,
      promoCodeText: payload.promoCodeText,
      promoDiscountAmount: payload.promoDiscountAmount,
      pointsRedeemed: payload.pointsRedeemed,
      pointsDiscountAmount: payload.pointsDiscountAmount,
      waiterName: activeCashier.name,
      createdAt: nowIso,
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

    const promoToUpdate = payload.promoCodeId
      ? promoCodes.find((p) => p.id === payload.promoCodeId)
      : undefined;
    if (promoToUpdate) {
      setPromoCodes((prev) =>
        prev.map((p) =>
          p.id === promoToUpdate.id ? { ...p, usageCount: p.usageCount + 1 } : p
        )
      );
    }

    let redeemedCust: Customer | undefined;
    let redeemTx: LoyaltyPointsTransaction | undefined;
    if (payload.customerId && payload.pointsRedeemed && payload.pointsRedeemed > 0) {
      const redeemed = payload.pointsRedeemed;
      redeemedCust = customers.find((c) => c.id === payload.customerId);
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === payload.customerId
            ? { ...c, pointsBalance: Math.max(0, c.pointsBalance - redeemed) }
            : c
        )
      );
      redeemTx = {
        id: `tx-red-${Date.now()}`,
        customerId: payload.customerId!,
        customerName: payload.customerName ?? 'Guest',
        orderId: newId,
        type: 'redeemed',
        points: -redeemed,
        amountEGP: payload.pointsDiscountAmount ?? redeemed,
        createdAt: nowIso,
        notes: `Redeemed ${redeemed} pts on ${orderNumber}`,
      };
      setLoyaltyTransactions((prev) => [redeemTx!, ...prev]);
    }

    runCloudWrite(async (uid) => {
      await createWorkspaceDoc(uid, 'orders', newOrder.id, toFirestoreOrder(newOrder, uid, uid));
      if (promoToUpdate) {
        await updateWorkspaceDoc(uid, 'promoCodes', promoToUpdate.id, {
          usageCount: promoToUpdate.usageCount + 1,
        });
      }
      if (redeemedCust && payload.pointsRedeemed && redeemTx) {
        await updateWorkspaceDoc(uid, 'customers', redeemedCust.id, {
          pointsBalance: Math.max(0, redeemedCust.pointsBalance - payload.pointsRedeemed),
        });
        await createWorkspaceDoc(
          uid,
          'loyaltyTransactions',
          redeemTx.id,
          toFirestoreLoyaltyTransaction(redeemTx, uid, uid)
        );
      }
    });

    return newId;
  };

  const handleAddItemsToExistingOrder = (orderId: string, newItems: OrderLineItem[]) => {
    const nowTime = new Date().toTimeString().slice(0, 5);
    const target = orders.find((o) => o.id === orderId);
    if (target) {
      const mergedItems = [...target.items, ...newItems];
      const nextStatus = deriveOrderStatus(mergedItems, target.status);
      const nextPrinterJobs = [
        ...target.printerJobs,
        ...Array.from(new Set(newItems.map((i) => i.printerStation))).map((station, idx) => ({
          id: `pj-add-${Date.now()}-${idx}`,
          station,
          status: 'printed' as const,
          printedAt: nowTime,
        })),
      ];
      setOrders((prev) =>
        prev.map((order) =>
          order.id === orderId
            ? {
                ...order,
                items: mergedItems,
                status: nextStatus,
                printerJobs: nextPrinterJobs,
              }
            : order
        )
      );
      runCloudWrite((uid) =>
        updateWorkspaceDoc(uid, 'orders', orderId, {
          items: mergedItems,
          status: nextStatus,
          printerJobs: nextPrinterJobs,
        })
      );
    }
    setAddingToOrderId(null);
    setActiveNav('orders');
    setSelectedOrderId(orderId);
  };

  const handleApproveQrOrder = (orderId: string) => {
    const nowTime = new Date().toTimeString().slice(0, 5);
    const target = orders.find((o) => o.id === orderId);
    if (!target) return;
    const updatedItems: OrderLineItem[] = target.items.map((item) => ({
      ...item,
      status: 'queued',
    }));
    const stations = Array.from(new Set(updatedItems.map((i) => i.printerStation)));
    const nextPrinterJobs = stations.map((station, idx) => ({
      id: `pj-qr-${Date.now()}-${idx}`,
      station,
      status: 'printed' as const,
      printedAt: nowTime,
    }));
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId
          ? {
              ...order,
              status: 'queued',
              items: updatedItems,
              printerJobs: nextPrinterJobs,
            }
          : order
      )
    );
    runCloudWrite((uid) =>
      updateWorkspaceDoc(uid, 'orders', orderId, {
        status: 'queued',
        items: updatedItems,
        printerJobs: nextPrinterJobs,
      })
    );
  };

  const handleUpdateItemStatus = (
    orderId: string,
    itemId: string,
    newStatus: KitchenItemStatus
  ) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target) return;
    const updatedItems = target.items.map((item) =>
      item.id === itemId ? { ...item, status: newStatus } : item
    );
    const nextStatus = deriveOrderStatus(updatedItems, target.status);
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId ? { ...order, items: updatedItems, status: nextStatus } : order
      )
    );
    runCloudWrite((uid) =>
      updateWorkspaceDoc(uid, 'orders', orderId, {
        items: updatedItems,
        status: nextStatus,
      })
    );
  };

  const handleVoidItem = (orderId: string, itemId: string) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target) return;
    const updatedItems = target.items.map((item) =>
      item.id === itemId ? { ...item, status: 'voided' as const } : item
    );
    const nextStatus = deriveOrderStatus(updatedItems, target.status);
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId ? { ...order, items: updatedItems, status: nextStatus } : order
      )
    );
    runCloudWrite((uid) =>
      updateWorkspaceDoc(uid, 'orders', orderId, {
        items: updatedItems,
        status: nextStatus,
      })
    );
  };

  const handleVoidOrder = (orderId: string) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target) return;
    const voidedItems = target.items.map((i) => ({ ...i, status: 'voided' as const }));
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId
          ? {
              ...order,
              status: 'voided',
              items: voidedItems,
            }
          : order
      )
    );

    let refundCust: Customer | undefined;
    let refundTx: LoyaltyPointsTransaction | undefined;
    if (target.customerId && target.pointsRedeemed && target.pointsRedeemed > 0) {
      const refundedPts = target.pointsRedeemed;
      refundCust = customers.find((c) => c.id === target.customerId);
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === target.customerId
            ? { ...c, pointsBalance: c.pointsBalance + refundedPts }
            : c
        )
      );
      refundTx = {
        id: `tx-void-${Date.now()}`,
        customerId: target.customerId,
        customerName: target.customerName ?? 'Guest',
        orderId: target.id,
        type: 'adjusted',
        points: refundedPts,
        createdAt: new Date().toISOString(),
        notes: `Refunded ${refundedPts} redeemed pts after voiding ${target.orderNumber}`,
      };
      setLoyaltyTransactions((prev) => [refundTx!, ...prev]);
    }

    runCloudWrite(async (uid) => {
      await updateWorkspaceDoc(uid, 'orders', orderId, {
        status: 'voided',
        items: voidedItems,
      });
      if (refundCust && target.pointsRedeemed && refundTx) {
        await updateWorkspaceDoc(uid, 'customers', refundCust.id, {
          pointsBalance: refundCust.pointsBalance + target.pointsRedeemed,
        });
        await createWorkspaceDoc(
          uid,
          'loyaltyTransactions',
          refundTx.id,
          toFirestoreLoyaltyTransaction(refundTx, uid, uid)
        );
      }
    });
  };

  const handleRetryPrinterJob = (orderId: string, jobId: string) => {
    const nowTime = new Date().toTimeString().slice(0, 5);
    const target = orders.find((o) => o.id === orderId);
    if (!target) return;
    const nextJobs = target.printerJobs.map((j) =>
      j.id === jobId ? { ...j, status: 'printed' as const, printedAt: nowTime } : j
    );
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId ? { ...order, printerJobs: nextJobs } : order
      )
    );
    runCloudWrite((uid) =>
      updateWorkspaceDoc(uid, 'orders', orderId, { printerJobs: nextJobs })
    );
  };

  const handlePrintGuestCheck = (orderId: string) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, guestCheckPrinted: true } : o))
    );
    runCloudWrite((uid) =>
      updateWorkspaceDoc(uid, 'orders', orderId, { guestCheckPrinted: true })
    );
  };

  const handleSplitOrder = (
    orderId: string,
    splitMethod: SplitMethod,
    checkCount: number,
    percentages?: number[],
    itemAssignments?: Record<string, number>
  ) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target || target.payments.length > 0) return;
    const checks = computeSplitChecks(
      target.items,
      target.discountPercentage,
      splitMethod,
      checkCount,
      percentages,
      itemAssignments,
      getOrderFlatDiscount(target)
    );
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId && order.payments.length === 0
          ? { ...order, splitChecks: checks }
          : order
      )
    );
    runCloudWrite((uid) =>
      updateWorkspaceDoc(uid, 'orders', orderId, { splitChecks: checks })
    );
  };

  const handleResetSplit = (orderId: string) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target || target.payments.length > 0) return;
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId || order.payments.length > 0) return order;
        const { splitChecks: _removed, ...rest } = order;
        return rest;
      })
    );
    runCloudWrite((uid) =>
      updateWorkspaceDoc(uid, 'orders', orderId, {}, ['splitChecks'])
    );
  };

  const handleBumpKdsOrder = (orderId: string, stationFilter: PrinterStation | 'all') => {
    const target = orders.find((o) => o.id === orderId);
    if (!target) return;
    const activeStationItems = target.items.filter(
      (i) =>
        i.status !== 'voided' &&
        i.status !== 'served' &&
        (stationFilter === 'all' || i.printerStation === stationFilter)
    );
    const hasPendingOrPrep = activeStationItems.some(
      (i) => i.status === 'pending' || i.status === 'queued' || i.status === 'preparing'
    );
    const updatedItems = target.items.map((item) => {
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
    const nextStatus = deriveOrderStatus(updatedItems, target.status);
    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId ? { ...order, items: updatedItems, status: nextStatus } : order
      )
    );
    runCloudWrite((uid) =>
      updateWorkspaceDoc(uid, 'orders', orderId, {
        items: updatedItems,
        status: nextStatus,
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

    const totals = computeOrderTotals(
      targetOrder.items,
      targetOrder.discountPercentage,
      getOrderFlatDiscount(targetOrder)
    );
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
    const nowIso = `${BUSINESS_DATE}T${nowTime}:00`;
    const paymentId = `pay-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newPayment = {
      id: paymentId,
      checkId,
      method,
      amount: appliedAmount,
      tendered: method === 'cash' ? roundMoney(Math.max(appliedAmount, tendered)) : appliedAmount,
      changeDue: method === 'cash' ? Math.max(0, roundMoney(tendered - appliedAmount)) : 0,
      paidAt: nowIso,
    };

    const nextPayments = [...targetOrder.payments, newPayment];
    const nextBalances = computeOrderPaymentBalances(
      totals.total,
      nextPayments,
      targetOrder.splitChecks
    );
    const isFullyPaid = nextBalances.remaining <= 0.01;

    const attachedCust = targetOrder.customerId
      ? customers.find((c) => c.id === targetOrder.customerId)
      : undefined;
    const earnedPts =
      isFullyPaid && attachedCust && !targetOrder.pointsEarned
        ? computeLoyaltyPointsEarned(totals.total, attachedCust.tier)
        : 0;

    const invoiceNumber = isFullyPaid
      ? targetOrder.invoiceNumber ?? `INV-${2050 + orders.length}`
      : targetOrder.invoiceNumber;
    const nextItems = isFullyPaid
      ? targetOrder.items.map((i) => (i.status === 'voided' ? i : { ...i, status: 'served' as const }))
      : targetOrder.items;
    const nextStatus: OrderStatus = isFullyPaid ? 'paid' : targetOrder.status;
    const nextPointsEarned = earnedPts > 0 ? earnedPts : targetOrder.pointsEarned;

    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId
          ? {
              ...order,
              status: nextStatus,
              invoiceNumber,
              pointsEarned: nextPointsEarned,
              receiptPrinted: true,
              items: nextItems,
              payments: nextPayments,
            }
          : order
      )
    );

    const nextSkus = isFullyPaid
      ? applyRecipeDeductions(skus, targetOrder.items, menuItems, targetOrder.branchId)
      : skus;
    const changedSkus = isFullyPaid
      ? nextSkus.filter((nextSku, idx) => nextSku.balance !== skus[idx]?.balance)
      : [];

    let earnTx: LoyaltyPointsTransaction | undefined;
    if (isFullyPaid) {
      setSkus(nextSkus);

      if (attachedCust) {
        setCustomers((prev) =>
          prev.map((c) =>
            c.id === attachedCust.id
              ? {
                  ...c,
                  pointsBalance: c.pointsBalance + earnedPts,
                  totalSpend: roundMoney(c.totalSpend + totals.total),
                  ordersCount: c.ordersCount + 1,
                }
              : c
          )
        );
        if (earnedPts > 0) {
          earnTx = {
            id: `tx-earn-${Date.now()}`,
            customerId: attachedCust.id,
            customerName: attachedCust.name,
            orderId: targetOrder.id,
            type: 'earned',
            points: earnedPts,
            amountEGP: totals.total,
            createdAt: nowIso,
            notes: `Earned on ${targetOrder.orderNumber} (${attachedCust.tier} tier)`,
          };
          setLoyaltyTransactions((prev) => [earnTx!, ...prev]);
        }
      }
    }

    const openTillForOrder =
      method === 'cash'
        ? tillSessions.find((t) => t.branchId === targetOrder.branchId && t.status === 'open')
        : undefined;
    if (openTillForOrder) {
      const nextCashSales = roundMoney(openTillForOrder.cashSales + appliedAmount);
      setTillSessions((prevTills) =>
        prevTills.map((till) =>
          till.id === openTillForOrder.id ? { ...till, cashSales: nextCashSales } : till
        )
      );
    }

    runCloudWrite(async (uid) => {
      await updateWorkspaceDoc(uid, 'orders', orderId, {
        status: nextStatus,
        invoiceNumber,
        pointsEarned: nextPointsEarned,
        receiptPrinted: true,
        items: nextItems,
        payments: nextPayments,
      });
      for (const s of changedSkus) {
        await updateWorkspaceDoc(uid, 'skus', s.id, { balance: s.balance });
      }
      if (isFullyPaid && attachedCust) {
        await updateWorkspaceDoc(uid, 'customers', attachedCust.id, {
          pointsBalance: attachedCust.pointsBalance + earnedPts,
          totalSpend: roundMoney(attachedCust.totalSpend + totals.total),
          ordersCount: attachedCust.ordersCount + 1,
        });
        if (earnTx) {
          await createWorkspaceDoc(
            uid,
            'loyaltyTransactions',
            earnTx.id,
            toFirestoreLoyaltyTransaction(earnTx, uid, uid)
          );
        }
      }
      if (openTillForOrder) {
        await updateWorkspaceDoc(uid, 'tillSessions', openTillForOrder.id, {
          cashSales: roundMoney(openTillForOrder.cashSales + appliedAmount),
        });
      }
    });

    return paymentId;
  };

  const handleReturnOrder = (orderId: string, reason: string, method: PaymentMethod) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder || targetOrder.status !== 'paid') return;
    const totals = computeOrderTotals(
      targetOrder.items,
      targetOrder.discountPercentage,
      getOrderFlatDiscount(targetOrder)
    );
    const nowTime = new Date().toTimeString().slice(0, 5);
    const returnedAt = `${BUSINESS_DATE}T${nowTime}:00`;
    const returnReason = reason.trim() || 'Customer return';

    setOrders((prev) =>
      prev.map((order) =>
        order.id === orderId
          ? {
              ...order,
              status: 'returned',
              returnedAt,
              returnReason,
              returnMethod: method,
              returnApprovedBy: activeCashier.name,
            }
          : order
      )
    );

    const openTillForOrder =
      method === 'cash'
        ? tillSessions.find((t) => t.branchId === targetOrder.branchId && t.status === 'open')
        : undefined;
    if (openTillForOrder) {
      setTillSessions((prevTills) =>
        prevTills.map((till) =>
          till.id === openTillForOrder.id
            ? { ...till, cashRefunds: roundMoney(till.cashRefunds + totals.total) }
            : till
        )
      );
    }

    runCloudWrite(async (uid) => {
      await updateWorkspaceDoc(uid, 'orders', orderId, {
        status: 'returned',
        returnedAt,
        returnReason,
        returnMethod: method,
        returnApprovedBy: activeCashier.name,
      });
      if (openTillForOrder) {
        await updateWorkspaceDoc(uid, 'tillSessions', openTillForOrder.id, {
          cashRefunds: roundMoney(openTillForOrder.cashRefunds + totals.total),
        });
      }
    });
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
    runCloudWrite((uid) =>
      createWorkspaceDoc(uid, 'orders', qrOrder.id, toFirestoreOrder(qrOrder, uid, uid))
    );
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
    runCloudWrite((uid) =>
      createWorkspaceDoc(
        uid,
        'tillSessions',
        newSession.id,
        toFirestoreTillSession(newSession, uid, uid)
      )
    );
  };

  const handleRecordTillOperation = (
    tillId: string,
    opType: TillOperation['type'],
    amount: number,
    notes: string
  ) => {
    const targetTill = tillSessions.find((t) => t.id === tillId);
    if (!targetTill) return;
    const nowTime = new Date().toTimeString().slice(0, 5);
    const newOp: TillOperation = {
      id: `op-${Date.now()}`,
      type: opType,
      amount,
      notes,
      createdAt: `${BUSINESS_DATE}T${nowTime}:00`,
      createdBy: activeCashier.name,
    };
    const nextOps = [...targetTill.operations, newOp];
    setTillSessions((prev) =>
      prev.map((t) => (t.id === tillId ? { ...t, operations: nextOps } : t))
    );
    runCloudWrite((uid) =>
      updateWorkspaceDoc(uid, 'tillSessions', tillId, { operations: nextOps })
    );
  };

  const handleCloseTill = (tillId: string, countedCash: number) => {
    const nowTime = new Date().toTimeString().slice(0, 5);
    const closedAt = `${BUSINESS_DATE}T${nowTime}:00`;
    setTillSessions((prev) =>
      prev.map((t) =>
        t.id === tillId
          ? {
              ...t,
              status: 'closed',
              closedAt,
              countedClosingAmount: countedCash,
            }
          : t
      )
    );
    runCloudWrite((uid) =>
      updateWorkspaceDoc(uid, 'tillSessions', tillId, {
        status: 'closed',
        closedAt,
        countedClosingAmount: countedCash,
      })
    );
  };

  const handleTransferTable = (orderId: string, targetTableId: string) => {
    const targetTable = DINING_TABLES.find((tb) => tb.id === targetTableId);
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetTable || !targetOrder) return;
    const updated = transferTableOrder(targetOrder, targetTable);
    setOrders((prev) => prev.map((order) => (order.id === orderId ? updated : order)));
    runCloudWrite((uid) =>
      updateWorkspaceDoc(uid, 'orders', orderId, {
        tableId: updated.tableId,
        tableName: updated.tableName,
        notes: updated.notes,
      })
    );
  };

  const handleMergeTables = (sourceOrderId: string, destinationOrderId: string) => {
    const sourceOrder = orders.find((o) => o.id === sourceOrderId);
    const destinationOrder = orders.find((o) => o.id === destinationOrderId);
    if (!sourceOrder || !destinationOrder || sourceOrderId === destinationOrderId) return;

    const { mergedOrder } = mergeTableOrders(sourceOrder, destinationOrder);
    const voidedSourceNotes = `[Merged into ${destinationOrder.orderNumber} (${destinationOrder.tableName ?? 'table'})]`;
    const voidedSourceItems = sourceOrder.items.map((i) => ({ ...i, status: 'voided' as const }));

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
            notes: voidedSourceNotes,
            items: voidedSourceItems,
          };
        }
        return order;
      })
    );

    runCloudWrite(async (uid) => {
      await updateWorkspaceDoc(
        uid,
        'orders',
        destinationOrderId,
        {
          items: mergedOrder.items,
          guestCount: mergedOrder.guestCount,
          notes: mergedOrder.notes,
          payments: mergedOrder.payments,
          printerJobs: mergedOrder.printerJobs,
        },
        destinationOrder.splitChecks ? ['splitChecks'] : []
      );
      await updateWorkspaceDoc(
        uid,
        'orders',
        sourceOrderId,
        {
          status: 'voided',
          notes: voidedSourceNotes,
          items: voidedSourceItems,
        },
        ['tableId', 'tableName']
      );
    });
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
    const emptied = updatedSource.items.length === 0;
    const emptyNotes = `[All items moved to ${destinationOrder.tableName ?? destinationOrder.orderNumber}]`;

    setOrders((prev) =>
      prev.map((order) => {
        if (order.id === sourceOrderId) {
          if (emptied) {
            return {
              ...updatedSource,
              status: 'voided' as const,
              tableId: undefined,
              tableName: undefined,
              notes: emptyNotes,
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

    runCloudWrite(async (uid) => {
      if (emptied) {
        await updateWorkspaceDoc(
          uid,
          'orders',
          sourceOrderId,
          {
            items: updatedSource.items,
            status: 'voided',
            notes: emptyNotes,
          },
          ['tableId', 'tableName', ...(sourceOrder.splitChecks ? ['splitChecks'] : [])]
        );
      } else {
        await updateWorkspaceDoc(
          uid,
          'orders',
          sourceOrderId,
          { items: updatedSource.items },
          sourceOrder.splitChecks ? ['splitChecks'] : []
        );
      }
      await updateWorkspaceDoc(
        uid,
        'orders',
        destinationOrderId,
        { items: updatedDestination.items },
        destinationOrder.splitChecks ? ['splitChecks'] : []
      );
    });
  };

  const handleAdjustStock = (skuId: string, mode: 'restock' | 'waste' | 'set', qty: number) => {
    const targetSku = skus.find((s) => s.id === skuId);
    if (!targetSku) return;
    const nextBalance =
      mode === 'restock'
        ? roundMoney(targetSku.balance + qty)
        : mode === 'waste'
        ? Math.max(0, roundMoney(targetSku.balance - qty))
        : roundMoney(qty);

    setSkus((prev) =>
      prev.map((sku) => (sku.id === skuId ? { ...sku, balance: nextBalance } : sku))
    );
    runCloudWrite((uid) =>
      updateWorkspaceDoc(uid, 'skus', skuId, { balance: nextBalance })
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

    const nextSkus = reconcileStocktake(skus, counts, activeBranchId);
    const changedSkus = nextSkus.filter((nextSku, idx) => nextSku.balance !== skus[idx]?.balance);

    setStocktakeSessions((prev) => [newSession, ...prev]);
    setSkus(nextSkus);

    runCloudWrite(async (uid) => {
      await createWorkspaceDoc(
        uid,
        'stocktakeSessions',
        newSession.id,
        toFirestoreStocktakeSession(newSession, uid, uid)
      );
      for (const s of changedSkus) {
        await updateWorkspaceDoc(uid, 'skus', s.id, { balance: s.balance });
      }
    });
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
    runCloudWrite((uid) =>
      createWorkspaceDoc(uid, 'purchaseOrders', newPo.id, toFirestorePurchaseOrder(newPo, uid, uid))
    );
  };

  const handleReceivePO = (poId: string) => {
    const targetPo = purchaseOrders.find((p) => p.id === poId);
    if (!targetPo) return;
    const nowIso = new Date().toISOString();
    const { updatedSkus, updatedPo } = receivePurchaseOrderEngine(skus, targetPo, nowIso);
    const changedSkus = updatedSkus.filter(
      (nextSku, idx) =>
        nextSku.balance !== skus[idx]?.balance || nextSku.wacCost !== skus[idx]?.wacCost
    );
    setSkus(updatedSkus);
    setPurchaseOrders((prev) =>
      prev.map((po) => (po.id === poId ? updatedPo : po))
    );
    runCloudWrite(async (uid) => {
      await updateWorkspaceDoc(uid, 'purchaseOrders', poId, {
        status: 'received',
        receivedAt: updatedPo.receivedAt,
      });
      for (const s of changedSkus) {
        await updateWorkspaceDoc(uid, 'skus', s.id, {
          balance: s.balance,
          wacCost: s.wacCost,
        });
      }
    });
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

    const nextSkus = recordWasteEngine(skus, skuId, quantity);
    const updatedSku = nextSkus.find((s) => s.id === skuId);

    setWasteRecords((prev) => [newWasteRecord, ...prev]);
    setSkus(nextSkus);

    runCloudWrite(async (uid) => {
      await createWorkspaceDoc(
        uid,
        'wasteRecords',
        newWasteRecord.id,
        toFirestoreWasteRecord(newWasteRecord, uid, uid)
      );
      if (updatedSku) {
        await updateWorkspaceDoc(uid, 'skus', skuId, { balance: updatedSku.balance });
      }
    });
  };

  const handleReorderFamily = (familyId: string, direction: 'up' | 'down') => {
    const sorted = [...familyCategories].sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = sorted.findIndex((f) => f.id === familyId);
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || targetIdx < 0 || targetIdx >= sorted.length) return;
    const firstOrder = sorted[idx].sortOrder;
    const secondOrder = sorted[targetIdx].sortOrder;
    const firstId = sorted[idx].id;
    const secondId = sorted[targetIdx].id;

    sorted[idx] = { ...sorted[idx], sortOrder: secondOrder };
    sorted[targetIdx] = { ...sorted[targetIdx], sortOrder: firstOrder };
    setFamilyCategories(sorted);

    runCloudWrite(async (uid) => {
      await updateWorkspaceDoc(uid, 'familyCategories', firstId, { sortOrder: secondOrder });
      await updateWorkspaceDoc(uid, 'familyCategories', secondId, { sortOrder: firstOrder });
    });
  };

  const handleAddCustomer = (
    payload: Omit<Customer, 'id' | 'joinedDate' | 'pointsBalance' | 'totalSpend' | 'ordersCount'>
  ): Customer => {
    const newCust: Customer = {
      id: `cust-${Date.now()}`,
      ...payload,
      pointsBalance: 100, // welcome bonus points
      totalSpend: 0,
      ordersCount: 0,
      joinedDate: new Date().toISOString().slice(0, 10),
    };
    setCustomers((prev) => [newCust, ...prev]);
    runCloudWrite((uid) =>
      createWorkspaceDoc(uid, 'customers', newCust.id, toFirestoreCustomer(newCust, uid, uid))
    );
    return newCust;
  };

  const handleAddPromoCode = (payload: Omit<PromoCode, 'id' | 'usageCount' | 'isActive'>) => {
    const newPromo: PromoCode = {
      id: `promo-${Date.now()}`,
      ...payload,
      isActive: true,
      usageCount: 0,
    };
    setPromoCodes((prev) => [newPromo, ...prev]);
    runCloudWrite((uid) =>
      createWorkspaceDoc(uid, 'promoCodes', newPromo.id, toFirestorePromoCode(newPromo, uid, uid))
    );
  };

  const handleTogglePromoActive = (promoId: string) => {
    const target = promoCodes.find((p) => p.id === promoId);
    if (!target) return;
    const nextActive = !target.isActive;
    setPromoCodes((prev) =>
      prev.map((p) => (p.id === promoId ? { ...p, isActive: nextActive } : p))
    );
    runCloudWrite((uid) =>
      updateWorkspaceDoc(uid, 'promoCodes', promoId, { isActive: nextActive })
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

    runCloudWrite(async (uid) => {
      await updateWorkspaceDoc(uid, 'customers', customerId, { pointsBalance: nextBalance });
      await createWorkspaceDoc(
        uid,
        'loyaltyTransactions',
        newTx.id,
        toFirestoreLoyaltyTransaction(newTx, uid, uid)
      );
    });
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

    runCloudWrite(async (uid) => {
      await updateWorkspaceDoc(uid, 'staffMembers', staffId, {
        status: 'clocked_in',
        lastClockIn: nowTime,
      });
      await createWorkspaceDoc(
        uid,
        'attendanceRecords',
        newRecord.id,
        toFirestoreAttendanceRecord(newRecord, uid, uid)
      );
    });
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

    const openRecs = attendanceRecords.filter(
      (rec) => rec.staffId === staffId && rec.status === 'clocked_in'
    );
    const updatedAttMap = new Map<string, { clockOutTime: string; totalHours: number }>();
    for (const rec of openRecs) {
      const inTime = new Date(rec.clockInTime).getTime();
      const outTime = new Date(nowTime).getTime();
      const diffHrs = Math.max(0.25, (outTime - inTime) / (1000 * 60 * 60));
      updatedAttMap.set(rec.id, {
        clockOutTime: nowTime,
        totalHours: Number(diffHrs.toFixed(2)),
      });
    }

    setAttendanceRecords((prev) =>
      prev.map((rec) => {
        const upd = updatedAttMap.get(rec.id);
        if (!upd) return rec;
        return {
          ...rec,
          clockOutTime: upd.clockOutTime,
          totalHours: upd.totalHours,
          status: 'clocked_out',
        };
      })
    );

    runCloudWrite(async (uid) => {
      await updateWorkspaceDoc(uid, 'staffMembers', staffId, { status: 'clocked_out' });
      for (const [recId, upd] of updatedAttMap.entries()) {
        await updateWorkspaceDoc(uid, 'attendanceRecords', recId, {
          clockOutTime: upd.clockOutTime,
          totalHours: upd.totalHours,
          status: 'clocked_out',
        });
      }
    });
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
    runCloudWrite((uid) =>
      createWorkspaceDoc(uid, 'staffMembers', newStaff.id, toFirestoreStaffMember(newStaff, uid, uid))
    );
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
      cloudAuthReady={authReady}
      cloudUserEmail={firebaseUser?.email ?? null}
      cloudUserDisplayName={firebaseUser?.displayName ?? null}
      cloudWorkspaceSeeded={cloudWorkspaceSeeded}
      cloudSyncing={cloudSyncing}
      cloudAuthError={cloudAuthError}
      onSignInGoogle={handleSignInGoogle}
      onSignOut={handleSignOutCloud}
      onSeedWorkspaceToCloud={handleSeedWorkspaceToCloud}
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
          customers={customers}
          promoCodes={promoCodes}
          preselectedTableId={preselectedTableId}
          addingToOrder={addingToOrder}
          onCancelAddToOrder={() => setAddingToOrderId(null)}
          onOpenTillScreen={() => setActiveNav('finance')}
          onQuickAddCustomer={handleAddCustomer}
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
          onToggleItemAvailability={(itemId) => {
            const target = menuItems.find((m) => m.id === itemId);
            if (!target) return;
            const nextAvail = !target.isAvailable;
            setMenuItems((prev) =>
              prev.map((m) => (m.id === itemId ? { ...m, isAvailable: nextAvail } : m))
            );
            runCloudWrite((uid) =>
              updateWorkspaceDoc(uid, 'menuItems', itemId, { isAvailable: nextAvail })
            );
          }}
          onToggleDigitalPublish={(itemId) => {
            const target = menuItems.find((m) => m.id === itemId);
            if (!target) return;
            const nextPub = !target.publishedInDigitalMenu;
            setMenuItems((prev) =>
              prev.map((m) =>
                m.id === itemId ? { ...m, publishedInDigitalMenu: nextPub } : m
              )
            );
            runCloudWrite((uid) =>
              updateWorkspaceDoc(uid, 'menuItems', itemId, {
                publishedInDigitalMenu: nextPub,
              })
            );
          }}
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
