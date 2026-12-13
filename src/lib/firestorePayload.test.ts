import test from 'node:test';
import assert from 'node:assert/strict';
import {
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
  FAMILY_CATEGORIES,
} from '../data/seedData';
import {
  LIMITS,
  SAFE_ID_REGEX,
  fromFirestoreAttendanceRecord,
  fromFirestoreCustomer,
  fromFirestoreFamilyCategory,
  fromFirestoreLoyaltyTransaction,
  fromFirestoreMenuItem,
  fromFirestoreOrder,
  fromFirestorePromoCode,
  fromFirestorePurchaseOrder,
  fromFirestoreSku,
  fromFirestoreStaffMember,
  fromFirestoreStocktakeSession,
  fromFirestoreTillSession,
  fromFirestoreWasteRecord,
  sanitizeId,
  stripUndefinedDeep,
  toFirestoreAttendanceRecord,
  toFirestoreCustomer,
  toFirestoreFamilyCategory,
  toFirestoreLoyaltyTransaction,
  toFirestoreMenuItem,
  toFirestoreOrder,
  toFirestorePromoCode,
  toFirestorePurchaseOrder,
  toFirestoreSku,
  toFirestoreStaffMember,
  toFirestoreStocktakeSession,
  toFirestoreTillSession,
  toFirestoreWasteRecord,
} from './firestorePayload';

const TEST_UID = 'uid_sherif_001';

function assertNoUndefined(obj: unknown, path = 'root'): void {
  if (obj === undefined) {
    assert.fail(`Found undefined at ${path}`);
  }
  if (Array.isArray(obj)) {
    obj.forEach((v, idx) => assertNoUndefined(v, `${path}[${idx}]`));
    return;
  }
  if (obj !== null && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      assertNoUndefined(v, `${path}.${k}`);
    }
  }
}

test('sanitizeId enforces safe character set and 128-character cap', () => {
  assert.match(sanitizeId('ord/123..bad!@#'), SAFE_ID_REGEX);
  assert.ok(sanitizeId('x'.repeat(300)).length <= 128);
  assert.match(sanitizeId(''), SAFE_ID_REGEX);
});

test('stripUndefinedDeep removes undefined keys recursively without touching arrays', () => {
  const input = {
    a: 'ok',
    b: undefined,
    nested: { x: 1, y: undefined },
    arr: [{ id: '1', opt: undefined }],
  };
  const out = stripUndefinedDeep(input);
  assert.deepEqual(out, {
    a: 'ok',
    nested: { x: 1 },
    arr: [{ id: '1' }],
  });
});

test('all 13 seed collections convert cleanly to Firestore payloads and round-trip back to domain shapes', () => {
  for (const order of INITIAL_ORDERS) {
    const doc = toFirestoreOrder(order, TEST_UID, TEST_UID);
    assertNoUndefined(doc, `order:${order.id}`);
    assert.equal(doc.ownerId, TEST_UID);
    assert.equal(doc.workspaceId, TEST_UID);
    assert.equal(doc.businessCreatedAt, order.createdAt);
    const back = fromFirestoreOrder(doc);
    assert.equal(back.id, order.id);
    assert.equal(back.createdAt, order.createdAt);
    assert.equal(back.items.length, order.items.length);
  }

  for (const till of INITIAL_TILL_SESSIONS) {
    const doc = toFirestoreTillSession(till, TEST_UID, TEST_UID);
    assertNoUndefined(doc, `till:${till.id}`);
    const back = fromFirestoreTillSession(doc);
    assert.equal(back.id, till.id);
    assert.equal(back.openingAmount, till.openingAmount);
  }

  for (const cust of INITIAL_CUSTOMERS) {
    const doc = toFirestoreCustomer(cust, TEST_UID, TEST_UID);
    assertNoUndefined(doc, `cust:${cust.id}`);
    const back = fromFirestoreCustomer(doc);
    assert.equal(back.phone, cust.phone);
  }

  for (const promo of INITIAL_PROMO_CODES) {
    const doc = toFirestorePromoCode(promo, TEST_UID, TEST_UID);
    assertNoUndefined(doc, `promo:${promo.id}`);
    const back = fromFirestorePromoCode(doc);
    assert.equal(back.code, promo.code);
  }

  for (const tx of INITIAL_LOYALTY_TRANSACTIONS) {
    const doc = toFirestoreLoyaltyTransaction(tx, TEST_UID, TEST_UID);
    assertNoUndefined(doc, `tx:${tx.id}`);
    assert.equal(doc.businessCreatedAt, tx.createdAt);
    const back = fromFirestoreLoyaltyTransaction(doc);
    assert.equal(back.createdAt, tx.createdAt);
  }

  for (const item of INITIAL_MENU_ITEMS) {
    const doc = toFirestoreMenuItem(item, TEST_UID, TEST_UID);
    assertNoUndefined(doc, `menu:${item.id}`);
    const back = fromFirestoreMenuItem(doc);
    assert.equal(back.sku, item.sku);
  }

  for (const fam of FAMILY_CATEGORIES) {
    const doc = toFirestoreFamilyCategory(fam, TEST_UID, TEST_UID);
    assertNoUndefined(doc, `fam:${fam.id}`);
    const back = fromFirestoreFamilyCategory(doc);
    assert.equal(back.sortOrder, fam.sortOrder);
  }

  for (const sku of INITIAL_RAW_SKUS) {
    const doc = toFirestoreSku(sku, TEST_UID, TEST_UID);
    assertNoUndefined(doc, `sku:${sku.id}`);
    const back = fromFirestoreSku(doc);
    assert.equal(back.wacCost, sku.wacCost);
  }

  for (const po of INITIAL_PURCHASE_ORDERS) {
    const doc = toFirestorePurchaseOrder(po, TEST_UID, TEST_UID);
    assertNoUndefined(doc, `po:${po.id}`);
    const back = fromFirestorePurchaseOrder(doc);
    assert.equal(back.poNumber, po.poNumber);
  }

  for (const stk of INITIAL_STOCKTAKE_SESSIONS) {
    const doc = toFirestoreStocktakeSession(stk, TEST_UID, TEST_UID);
    assertNoUndefined(doc, `stk:${stk.id}`);
    assert.equal(doc.businessCreatedAt, stk.createdAt);
    const back = fromFirestoreStocktakeSession(doc);
    assert.equal(back.createdAt, stk.createdAt);
  }

  for (const w of INITIAL_WASTE_RECORDS) {
    const doc = toFirestoreWasteRecord(w, TEST_UID, TEST_UID);
    assertNoUndefined(doc, `wst:${w.id}`);
    const back = fromFirestoreWasteRecord(doc);
    assert.equal(back.totalLoss, w.totalLoss);
  }

  for (const st of INITIAL_STAFF_MEMBERS) {
    const doc = toFirestoreStaffMember(st, TEST_UID, TEST_UID);
    assertNoUndefined(doc, `staff:${st.id}`);
    const back = fromFirestoreStaffMember(doc);
    assert.equal(back.pin, st.pin);
  }

  for (const att of INITIAL_ATTENDANCE_RECORDS) {
    const doc = toFirestoreAttendanceRecord(att, TEST_UID, TEST_UID);
    assertNoUndefined(doc, `att:${att.id}`);
    const back = fromFirestoreAttendanceRecord(doc);
    assert.equal(back.clockInTime, att.clockInTime);
  }
});

test('payload sanitizers enforce blueprint string maxLength and array bounds', () => {
  const oversizedOrder = {
    ...INITIAL_ORDERS[0],
    notes: 'N'.repeat(1200),
    discountPercentage: 180,
    items: Array.from({ length: 150 }, (_, idx) => ({
      ...INITIAL_ORDERS[0].items[0],
      id: `li-${idx}`,
    })),
  };

  const doc = toFirestoreOrder(oversizedOrder, TEST_UID, TEST_UID);
  assert.equal((doc.notes as string).length, 500);
  assert.equal(doc.discountPercentage, 100);
  assert.equal((doc.items as unknown[]).length, LIMITS.orderItems);

  const oversizedCustomer = {
    ...INITIAL_CUSTOMERS[0],
    phone: '12',
    tags: Array.from({ length: 25 }, (_, i) => `tag-${i}`),
    pointsBalance: -50,
  };
  const cDoc = toFirestoreCustomer(oversizedCustomer, TEST_UID, TEST_UID);
  assert.equal(cDoc.phone, '0000');
  assert.equal((cDoc.tags as unknown[]).length, LIMITS.tags);
  assert.equal(cDoc.pointsBalance, 0);
});
