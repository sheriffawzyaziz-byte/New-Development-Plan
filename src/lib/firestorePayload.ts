import type {
  Customer,
  FamilyCategory,
  LoyaltyPointsTransaction,
  MenuItem,
  PromoCode,
  PurchaseOrder,
  RawMaterialSku,
  RestaurantOrder,
  StaffAttendanceRecord,
  StaffMember,
  StocktakeSession,
  TillSession,
  WasteRecord,
} from '../types/tallybox';

// Verbatim constants matching firebase-blueprint.json & firestore.rules
export const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const MAX_ID_LEN = 128;

export const LIMITS = {
  orderItems: 100,
  splitChecks: 20,
  payments: 20,
  printerJobs: 20,
  tillOperations: 100,
  tags: 10,
  favoriteItems: 20,
  modifierGroupIds: 20,
  recipe: 30,
  comboItems: 20,
  purchaseOrderItems: 100,
  stocktakeItems: 100,
} as const;

export function sanitizeId(raw: string | undefined, fallbackPrefix = 'doc'): string {
  const cleaned = (raw ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '-');
  const trimmed = cleaned.slice(0, MAX_ID_LEN);
  if (trimmed.length >= 1 && SAFE_ID_REGEX.test(trimmed)) {
    return trimmed;
  }
  return `${fallbackPrefix}-${Date.now()}`.slice(0, MAX_ID_LEN);
}

export function clampStr(val: string | undefined, maxLen: number): string | undefined {
  if (val === undefined) return undefined;
  return val.slice(0, maxLen);
}

export function clampReqStr(
  val: string | undefined,
  fallback: string,
  maxLen: number,
  minLen = 1
): string {
  const base = (val ?? '').trim();
  const chosen = base.length >= minLen ? base : fallback;
  return chosen.slice(0, maxLen);
}

export function safeNum(
  val: number | undefined,
  fallback = 0,
  min = -Number.MAX_SAFE_INTEGER,
  max = Number.MAX_SAFE_INTEGER
): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, val));
}

export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export interface WorkspaceMetadataDoc {
  id: string;
  ownerId: string;
  name: string;
  seeded: boolean;
  ownerEmail?: string;
  lastSyncedBy?: string;
}

export function toFirestoreOrder(
  order: RestaurantOrder,
  ownerId: string,
  workspaceId: string
): Record<string, unknown> {
  const { createdAt, ...rest } = order;
  return stripUndefinedDeep({
    ...rest,
    id: sanitizeId(order.id, 'ord'),
    ownerId: sanitizeId(ownerId, 'usr'),
    workspaceId: sanitizeId(workspaceId, 'ws'),
    orderNumber: clampReqStr(order.orderNumber, 'TB-000', 40),
    invoiceNumber: clampStr(order.invoiceNumber, 40),
    branchId: sanitizeId(order.branchId, 'branch').slice(0, 64),
    tableId: clampStr(order.tableId, 64),
    tableName: clampStr(order.tableName, 64),
    guestCount: order.guestCount !== undefined ? safeNum(order.guestCount, 1, 0) : undefined,
    customerId: clampStr(order.customerId, 128),
    customerName: clampStr(order.customerName, 120),
    customerPhone: clampStr(order.customerPhone, 40),
    deliveryAddress: clampStr(order.deliveryAddress, 300),
    notes: clampStr(order.notes, 500),
    discountId: clampStr(order.discountId, 64),
    discountName: clampStr(order.discountName, 120),
    discountPercentage: safeNum(order.discountPercentage, 0, 0, 100),
    discountApprovedBy: clampStr(order.discountApprovedBy, 120),
    promoCodeId: clampStr(order.promoCodeId, 128),
    promoCodeText: clampStr(order.promoCodeText, 40),
    promoDiscountAmount:
      order.promoDiscountAmount !== undefined
        ? safeNum(order.promoDiscountAmount, 0, 0)
        : undefined,
    pointsRedeemed:
      order.pointsRedeemed !== undefined ? safeNum(order.pointsRedeemed, 0, 0) : undefined,
    pointsDiscountAmount:
      order.pointsDiscountAmount !== undefined
        ? safeNum(order.pointsDiscountAmount, 0, 0)
        : undefined,
    pointsEarned:
      order.pointsEarned !== undefined ? safeNum(order.pointsEarned, 0, 0) : undefined,
    waiterName: clampReqStr(order.waiterName, 'Cashier', 120),
    businessCreatedAt: clampReqStr(createdAt, new Date().toISOString(), 64),
    returnedAt: clampStr(order.returnedAt, 64),
    returnReason: clampStr(order.returnReason, 300),
    returnApprovedBy: clampStr(order.returnApprovedBy, 120),
    items: (order.items ?? []).slice(0, LIMITS.orderItems),
    splitChecks: order.splitChecks ? order.splitChecks.slice(0, LIMITS.splitChecks) : undefined,
    payments: (order.payments ?? []).slice(0, LIMITS.payments),
    printerJobs: (order.printerJobs ?? []).slice(0, LIMITS.printerJobs),
    guestCheckPrinted: Boolean(order.guestCheckPrinted),
    receiptPrinted: Boolean(order.receiptPrinted),
  });
}

export function fromFirestoreOrder(data: Record<string, unknown>): RestaurantOrder {
  const {
    ownerId: _o,
    workspaceId: _w,
    createdAt: _fsCreated,
    updatedAt: _fsUpdated,
    businessCreatedAt,
    ...rest
  } = data;
  return {
    ...(rest as Omit<RestaurantOrder, 'createdAt' | 'items' | 'payments' | 'printerJobs'>),
    createdAt:
      typeof businessCreatedAt === 'string' && businessCreatedAt.length > 0
        ? businessCreatedAt
        : new Date().toISOString(),
    items: Array.isArray(rest.items) ? (rest.items as RestaurantOrder['items']) : [],
    payments: Array.isArray(rest.payments) ? (rest.payments as RestaurantOrder['payments']) : [],
    printerJobs: Array.isArray(rest.printerJobs)
      ? (rest.printerJobs as RestaurantOrder['printerJobs'])
      : [],
    guestCheckPrinted: Boolean(rest.guestCheckPrinted),
    receiptPrinted: Boolean(rest.receiptPrinted),
  };
}

export function toFirestoreTillSession(
  session: TillSession,
  ownerId: string,
  workspaceId: string
): Record<string, unknown> {
  return stripUndefinedDeep({
    ...session,
    id: sanitizeId(session.id, 'till'),
    ownerId: sanitizeId(ownerId, 'usr'),
    workspaceId: sanitizeId(workspaceId, 'ws'),
    branchId: clampReqStr(session.branchId, 'branch-zamalek', 64),
    cashboxName: clampReqStr(session.cashboxName, 'Register #1', 120),
    openedBy: clampReqStr(session.openedBy, 'Cashier', 120),
    openedAt: clampReqStr(session.openedAt, new Date().toISOString(), 64),
    closedAt: clampStr(session.closedAt, 64),
    businessDate: clampReqStr(session.businessDate, new Date().toISOString().slice(0, 10), 32),
    openingAmount: safeNum(session.openingAmount, 0, 0),
    cashSales: safeNum(session.cashSales, 0, 0),
    cashRefunds: safeNum(session.cashRefunds, 0, 0),
    countedClosingAmount:
      session.countedClosingAmount !== undefined
        ? safeNum(session.countedClosingAmount, 0, 0)
        : undefined,
    operations: (session.operations ?? []).slice(0, LIMITS.tillOperations),
  });
}

export function fromFirestoreTillSession(data: Record<string, unknown>): TillSession {
  const { ownerId: _o, workspaceId: _w, createdAt: _c, updatedAt: _u, ...rest } = data;
  return {
    ...(rest as Omit<TillSession, 'operations'>),
    operations: Array.isArray(rest.operations) ? (rest.operations as TillSession['operations']) : [],
  };
}

export function toFirestoreCustomer(
  customer: Customer,
  ownerId: string,
  workspaceId: string
): Record<string, unknown> {
  return stripUndefinedDeep({
    ...customer,
    id: sanitizeId(customer.id, 'cust'),
    ownerId: sanitizeId(ownerId, 'usr'),
    workspaceId: sanitizeId(workspaceId, 'ws'),
    name: clampReqStr(customer.name, 'Guest', 120),
    nameAr: clampStr(customer.nameAr, 120),
    phone: clampReqStr(customer.phone, '0000', 40, 4),
    email: clampStr(customer.email, 160),
    pointsBalance: safeNum(customer.pointsBalance, 0, 0),
    totalSpend: safeNum(customer.totalSpend, 0, 0),
    ordersCount: safeNum(customer.ordersCount, 0, 0),
    notes: clampStr(customer.notes, 400),
    joinedDate: clampReqStr(customer.joinedDate, new Date().toISOString().slice(0, 10), 32),
    favoriteItems: customer.favoriteItems
      ? customer.favoriteItems.map((s) => s.slice(0, 120)).slice(0, LIMITS.favoriteItems)
      : undefined,
    tags: customer.tags
      ? customer.tags.map((s) => s.slice(0, 60)).slice(0, LIMITS.tags)
      : undefined,
  });
}

export function fromFirestoreCustomer(data: Record<string, unknown>): Customer {
  const { ownerId: _o, workspaceId: _w, createdAt: _c, updatedAt: _u, ...rest } = data;
  return rest as unknown as Customer;
}

export function toFirestorePromoCode(
  promo: PromoCode,
  ownerId: string,
  workspaceId: string
): Record<string, unknown> {
  return stripUndefinedDeep({
    ...promo,
    id: sanitizeId(promo.id, 'promo'),
    ownerId: sanitizeId(ownerId, 'usr'),
    workspaceId: sanitizeId(workspaceId, 'ws'),
    code: clampReqStr(promo.code, 'PROMO', 40),
    name: clampReqStr(promo.name, promo.code, 120),
    nameAr: clampReqStr(promo.nameAr, promo.name || promo.code, 120),
    discountValue: safeNum(promo.discountValue, 0, 0),
    minOrderAmount:
      promo.minOrderAmount !== undefined ? safeNum(promo.minOrderAmount, 0, 0) : undefined,
    maxDiscountAmount:
      promo.maxDiscountAmount !== undefined ? safeNum(promo.maxDiscountAmount, 0, 0) : undefined,
    expiryDate: clampReqStr(promo.expiryDate, '2026-12-31', 32),
    isActive: Boolean(promo.isActive),
    usageCount: safeNum(promo.usageCount, 0, 0),
    maxUsage: promo.maxUsage !== undefined ? safeNum(promo.maxUsage, 0, 0) : undefined,
  });
}

export function fromFirestorePromoCode(data: Record<string, unknown>): PromoCode {
  const { ownerId: _o, workspaceId: _w, createdAt: _c, updatedAt: _u, ...rest } = data;
  return rest as unknown as PromoCode;
}

export function toFirestoreLoyaltyTransaction(
  tx: LoyaltyPointsTransaction,
  ownerId: string,
  workspaceId: string
): Record<string, unknown> {
  const { createdAt, ...rest } = tx;
  return stripUndefinedDeep({
    ...rest,
    id: sanitizeId(tx.id, 'tx'),
    ownerId: sanitizeId(ownerId, 'usr'),
    workspaceId: sanitizeId(workspaceId, 'ws'),
    customerId: clampReqStr(tx.customerId, 'cust', 128),
    customerName: clampReqStr(tx.customerName, 'Guest', 120),
    orderId: clampStr(tx.orderId, 128),
    points: safeNum(tx.points, 0),
    amountEGP: tx.amountEGP !== undefined ? safeNum(tx.amountEGP, 0, 0) : undefined,
    businessCreatedAt: clampReqStr(createdAt, new Date().toISOString(), 64),
    notes: clampStr(tx.notes, 300),
  });
}

export function fromFirestoreLoyaltyTransaction(
  data: Record<string, unknown>
): LoyaltyPointsTransaction {
  const {
    ownerId: _o,
    workspaceId: _w,
    createdAt: _fsCreated,
    updatedAt: _fsUpdated,
    businessCreatedAt,
    ...rest
  } = data;
  return {
    ...(rest as Omit<LoyaltyPointsTransaction, 'createdAt'>),
    createdAt:
      typeof businessCreatedAt === 'string' && businessCreatedAt.length > 0
        ? businessCreatedAt
        : new Date().toISOString(),
  };
}

export function toFirestoreMenuItem(
  item: MenuItem,
  ownerId: string,
  workspaceId: string
): Record<string, unknown> {
  return stripUndefinedDeep({
    ...item,
    id: sanitizeId(item.id, 'item'),
    ownerId: sanitizeId(ownerId, 'usr'),
    workspaceId: sanitizeId(workspaceId, 'ws'),
    sku: clampReqStr(item.sku, 'SKU-01', 40),
    name: clampReqStr(item.name, 'Menu Item', 120),
    nameAr: clampReqStr(item.nameAr, item.name, 120),
    description: (item.description ?? '').slice(0, 400),
    descriptionAr: (item.descriptionAr ?? '').slice(0, 400),
    familyCategoryId: clampReqStr(item.familyCategoryId, 'fam-mains', 64),
    price: safeNum(item.price, 0, 0),
    modifierGroupIds: (item.modifierGroupIds ?? [])
      .map((s) => s.slice(0, 64))
      .slice(0, LIMITS.modifierGroupIds),
    recipe: (item.recipe ?? []).slice(0, LIMITS.recipe),
    isAvailable: Boolean(item.isAvailable),
    imageUrl: clampStr(item.imageUrl, 400),
    comboItems: item.comboItems
      ? item.comboItems.map((s) => s.slice(0, 120)).slice(0, LIMITS.comboItems)
      : undefined,
    publishedInDigitalMenu: Boolean(item.publishedInDigitalMenu),
    sortOrder: safeNum(item.sortOrder, 0),
  });
}

export function fromFirestoreMenuItem(data: Record<string, unknown>): MenuItem {
  const { ownerId: _o, workspaceId: _w, createdAt: _c, updatedAt: _u, ...rest } = data;
  return {
    ...(rest as Omit<MenuItem, 'modifierGroupIds' | 'recipe'>),
    modifierGroupIds: Array.isArray(rest.modifierGroupIds)
      ? (rest.modifierGroupIds as string[])
      : [],
    recipe: Array.isArray(rest.recipe) ? (rest.recipe as MenuItem['recipe']) : [],
  };
}

export function toFirestoreFamilyCategory(
  cat: FamilyCategory,
  ownerId: string,
  workspaceId: string
): Record<string, unknown> {
  return stripUndefinedDeep({
    ...cat,
    id: sanitizeId(cat.id, 'fam'),
    ownerId: sanitizeId(ownerId, 'usr'),
    workspaceId: sanitizeId(workspaceId, 'ws'),
    majorCategoryId: clampReqStr(cat.majorCategoryId, 'maj-kitchen', 64),
    name: clampReqStr(cat.name, 'Category', 120),
    nameAr: clampReqStr(cat.nameAr, cat.name, 120),
    sortOrder: safeNum(cat.sortOrder, 0),
  });
}

export function fromFirestoreFamilyCategory(data: Record<string, unknown>): FamilyCategory {
  const { ownerId: _o, workspaceId: _w, createdAt: _c, updatedAt: _u, ...rest } = data;
  return rest as unknown as FamilyCategory;
}

export function toFirestoreSku(
  sku: RawMaterialSku,
  ownerId: string,
  workspaceId: string
): Record<string, unknown> {
  return stripUndefinedDeep({
    ...sku,
    id: sanitizeId(sku.id, 'sku'),
    ownerId: sanitizeId(ownerId, 'usr'),
    workspaceId: sanitizeId(workspaceId, 'ws'),
    branchId: clampReqStr(sku.branchId, 'branch-zamalek', 64),
    code: clampReqStr(sku.code, 'RM-01', 40),
    name: clampReqStr(sku.name, 'Ingredient', 120),
    nameAr: clampReqStr(sku.nameAr, sku.name, 120),
    category: clampReqStr(sku.category, 'Pantry', 80),
    balance: safeNum(sku.balance, 0, 0),
    minStock: safeNum(sku.minStock, 0, 0),
    wacCost: safeNum(sku.wacCost, 0, 0),
    supplierName: clampReqStr(sku.supplierName, 'Supplier', 120),
  });
}

export function fromFirestoreSku(data: Record<string, unknown>): RawMaterialSku {
  const { ownerId: _o, workspaceId: _w, createdAt: _c, updatedAt: _u, ...rest } = data;
  return rest as unknown as RawMaterialSku;
}

export function toFirestorePurchaseOrder(
  po: PurchaseOrder,
  ownerId: string,
  workspaceId: string
): Record<string, unknown> {
  return stripUndefinedDeep({
    ...po,
    id: sanitizeId(po.id, 'po'),
    ownerId: sanitizeId(ownerId, 'usr'),
    workspaceId: sanitizeId(workspaceId, 'ws'),
    poNumber: clampReqStr(po.poNumber, 'PO-2026-001', 40),
    branchId: clampReqStr(po.branchId, 'branch-zamalek', 64),
    supplierName: clampReqStr(po.supplierName, 'Supplier', 120),
    expectedDate: clampReqStr(po.expectedDate, new Date().toISOString().slice(0, 10), 32),
    totalAmount: safeNum(po.totalAmount, 0, 0),
    itemsCount: safeNum(po.itemsCount, 0, 0),
    items: po.items ? po.items.slice(0, LIMITS.purchaseOrderItems) : undefined,
    notes: clampStr(po.notes, 400),
    receivedAt: clampStr(po.receivedAt, 64),
  });
}

export function fromFirestorePurchaseOrder(data: Record<string, unknown>): PurchaseOrder {
  const { ownerId: _o, workspaceId: _w, createdAt: _c, updatedAt: _u, ...rest } = data;
  return rest as unknown as PurchaseOrder;
}

export function toFirestoreStocktakeSession(
  session: StocktakeSession,
  ownerId: string,
  workspaceId: string
): Record<string, unknown> {
  const { createdAt, ...rest } = session;
  return stripUndefinedDeep({
    ...rest,
    id: sanitizeId(session.id, 'stk'),
    ownerId: sanitizeId(ownerId, 'usr'),
    workspaceId: sanitizeId(workspaceId, 'ws'),
    sessionNumber: clampReqStr(session.sessionNumber, 'STK-2026-001', 40),
    branchId: clampReqStr(session.branchId, 'branch-zamalek', 64),
    businessCreatedAt: clampReqStr(createdAt, new Date().toISOString(), 64),
    auditorName: clampReqStr(session.auditorName, 'Auditor', 120),
    notes: clampStr(session.notes, 400),
    totalVarianceValue: safeNum(session.totalVarianceValue, 0),
    shortCount: safeNum(session.shortCount, 0, 0),
    overCount: safeNum(session.overCount, 0, 0),
    balancedCount: safeNum(session.balancedCount, 0, 0),
    items: (session.items ?? []).slice(0, LIMITS.stocktakeItems),
  });
}

export function fromFirestoreStocktakeSession(
  data: Record<string, unknown>
): StocktakeSession {
  const {
    ownerId: _o,
    workspaceId: _w,
    createdAt: _fsCreated,
    updatedAt: _fsUpdated,
    businessCreatedAt,
    ...rest
  } = data;
  return {
    ...(rest as Omit<StocktakeSession, 'createdAt' | 'items'>),
    createdAt:
      typeof businessCreatedAt === 'string' && businessCreatedAt.length > 0
        ? businessCreatedAt
        : new Date().toISOString(),
    items: Array.isArray(rest.items) ? (rest.items as StocktakeSession['items']) : [],
  };
}

export function toFirestoreWasteRecord(
  record: WasteRecord,
  ownerId: string,
  workspaceId: string
): Record<string, unknown> {
  return stripUndefinedDeep({
    ...record,
    id: sanitizeId(record.id, 'wst'),
    ownerId: sanitizeId(ownerId, 'usr'),
    workspaceId: sanitizeId(workspaceId, 'ws'),
    branchId: clampReqStr(record.branchId, 'branch-zamalek', 64),
    skuId: clampReqStr(record.skuId, 'sku', 128),
    skuName: clampReqStr(record.skuName, 'SKU', 120),
    skuNameAr: clampReqStr(record.skuNameAr, record.skuName, 120),
    quantity: safeNum(record.quantity, 0.01, 0.0001),
    unit: clampReqStr(record.unit, 'kg', 16),
    unitCost: safeNum(record.unitCost, 0, 0),
    totalLoss: safeNum(record.totalLoss, 0, 0),
    notes: clampStr(record.notes, 300),
    recordedAt: clampReqStr(record.recordedAt, new Date().toISOString(), 64),
    recordedBy: clampReqStr(record.recordedBy, 'Staff', 120),
  });
}

export function fromFirestoreWasteRecord(data: Record<string, unknown>): WasteRecord {
  const { ownerId: _o, workspaceId: _w, createdAt: _c, updatedAt: _u, ...rest } = data;
  return rest as unknown as WasteRecord;
}

export function toFirestoreStaffMember(
  staff: StaffMember,
  ownerId: string,
  workspaceId: string
): Record<string, unknown> {
  return stripUndefinedDeep({
    ...staff,
    id: sanitizeId(staff.id, 'staff'),
    ownerId: sanitizeId(ownerId, 'usr'),
    workspaceId: sanitizeId(workspaceId, 'ws'),
    name: clampReqStr(staff.name, 'Staff Member', 120),
    nameAr: clampReqStr(staff.nameAr, staff.name, 120),
    roleAr: clampReqStr(staff.roleAr, staff.role, 120),
    pin: clampReqStr(staff.pin, '0000', 12, 4),
    branchId: clampReqStr(staff.branchId, 'branch-zamalek', 64),
    phone: clampReqStr(staff.phone, '0000', 40, 4),
    hourlyRate: safeNum(staff.hourlyRate, 0, 0),
    lastClockIn: clampStr(staff.lastClockIn, 64),
  });
}

export function fromFirestoreStaffMember(data: Record<string, unknown>): StaffMember {
  const { ownerId: _o, workspaceId: _w, createdAt: _c, updatedAt: _u, ...rest } = data;
  return rest as unknown as StaffMember;
}

export function toFirestoreAttendanceRecord(
  rec: StaffAttendanceRecord,
  ownerId: string,
  workspaceId: string
): Record<string, unknown> {
  return stripUndefinedDeep({
    ...rec,
    id: sanitizeId(rec.id, 'att'),
    ownerId: sanitizeId(ownerId, 'usr'),
    workspaceId: sanitizeId(workspaceId, 'ws'),
    staffId: clampReqStr(rec.staffId, 'staff', 128),
    staffName: clampReqStr(rec.staffName, 'Staff', 120),
    branchId: clampReqStr(rec.branchId, 'branch-zamalek', 64),
    clockInTime: clampReqStr(rec.clockInTime, new Date().toISOString(), 64),
    clockOutTime: clampStr(rec.clockOutTime, 64),
    totalHours: rec.totalHours !== undefined ? safeNum(rec.totalHours, 0, 0) : undefined,
    notes: clampStr(rec.notes, 300),
  });
}

export function fromFirestoreAttendanceRecord(
  data: Record<string, unknown>
): StaffAttendanceRecord {
  const { ownerId: _o, workspaceId: _w, createdAt: _c, updatedAt: _u, ...rest } = data;
  return rest as unknown as StaffAttendanceRecord;
}
