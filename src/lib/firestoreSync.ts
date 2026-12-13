import {
  collection,
  deleteField,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  clampStr,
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
  type WorkspaceMetadataDoc,
} from './firestorePayload';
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

export type WorkspaceSubcollection =
  | 'orders'
  | 'tillSessions'
  | 'customers'
  | 'promoCodes'
  | 'loyaltyTransactions'
  | 'menuItems'
  | 'familyCategories'
  | 'skus'
  | 'purchaseOrders'
  | 'stocktakeSessions'
  | 'wasteRecords'
  | 'staffMembers'
  | 'attendanceRecords';

export interface WorkspaceStateSnapshot {
  orders: RestaurantOrder[];
  tillSessions: TillSession[];
  customers: Customer[];
  promoCodes: PromoCode[];
  loyaltyTransactions: LoyaltyPointsTransaction[];
  menuItems: MenuItem[];
  familyCategories: FamilyCategory[];
  skus: RawMaterialSku[];
  purchaseOrders: PurchaseOrder[];
  stocktakeSessions: StocktakeSession[];
  wasteRecords: WasteRecord[];
  staffMembers: StaffMember[];
  attendanceRecords: StaffAttendanceRecord[];
}

export interface WorkspaceSnapshotCallbacks {
  onOrders: (items: RestaurantOrder[]) => void;
  onTillSessions: (items: TillSession[]) => void;
  onCustomers: (items: Customer[]) => void;
  onPromoCodes: (items: PromoCode[]) => void;
  onLoyaltyTransactions: (items: LoyaltyPointsTransaction[]) => void;
  onMenuItems: (items: MenuItem[]) => void;
  onFamilyCategories: (items: FamilyCategory[]) => void;
  onSkus: (items: RawMaterialSku[]) => void;
  onPurchaseOrders: (items: PurchaseOrder[]) => void;
  onStocktakeSessions: (items: StocktakeSession[]) => void;
  onWasteRecords: (items: WasteRecord[]) => void;
  onStaffMembers: (items: StaffMember[]) => void;
  onAttendanceRecords: (items: StaffAttendanceRecord[]) => void;
}

export async function getWorkspaceMetadata(
  uid: string
): Promise<WorkspaceMetadataDoc | null> {
  const path = `workspaces/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'workspaces', uid));
    if (!snap.exists()) return null;
    return snap.data() as WorkspaceMetadataDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function seedWorkspaceToCloud(
  uid: string,
  ownerEmail: string | null | undefined,
  snapshot: WorkspaceStateSnapshot
): Promise<void> {
  const safeUid = sanitizeId(uid, 'usr');
  const workspacePath = `workspaces/${safeUid}`;

  try {
    const existingSnap = await getDoc(doc(db, 'workspaces', safeUid));
    if (existingSnap.exists() && existingSnap.data()?.seeded === true) {
      return;
    }

    if (!existingSnap.exists()) {
      await setDoc(doc(db, 'workspaces', safeUid), {
        id: safeUid,
        ownerId: safeUid,
        name: 'TallyBox Cloud Workspace',
        seeded: false,
        ...(ownerEmail ? { ownerEmail: clampStr(ownerEmail, 160) } : {}),
        ...(ownerEmail ? { lastSyncedBy: clampStr(ownerEmail, 120) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const entries: { sub: WorkspaceSubcollection; id: string; payload: Record<string, unknown> }[] =
      [
        ...snapshot.orders.map((o) => ({
          sub: 'orders' as const,
          id: sanitizeId(o.id, 'ord'),
          payload: toFirestoreOrder(o, safeUid, safeUid),
        })),
        ...snapshot.tillSessions.map((t) => ({
          sub: 'tillSessions' as const,
          id: sanitizeId(t.id, 'till'),
          payload: toFirestoreTillSession(t, safeUid, safeUid),
        })),
        ...snapshot.customers.map((c) => ({
          sub: 'customers' as const,
          id: sanitizeId(c.id, 'cust'),
          payload: toFirestoreCustomer(c, safeUid, safeUid),
        })),
        ...snapshot.promoCodes.map((p) => ({
          sub: 'promoCodes' as const,
          id: sanitizeId(p.id, 'promo'),
          payload: toFirestorePromoCode(p, safeUid, safeUid),
        })),
        ...snapshot.loyaltyTransactions.map((tx) => ({
          sub: 'loyaltyTransactions' as const,
          id: sanitizeId(tx.id, 'tx'),
          payload: toFirestoreLoyaltyTransaction(tx, safeUid, safeUid),
        })),
        ...snapshot.menuItems.map((m) => ({
          sub: 'menuItems' as const,
          id: sanitizeId(m.id, 'item'),
          payload: toFirestoreMenuItem(m, safeUid, safeUid),
        })),
        ...snapshot.familyCategories.map((cat) => ({
          sub: 'familyCategories' as const,
          id: sanitizeId(cat.id, 'fam'),
          payload: toFirestoreFamilyCategory(cat, safeUid, safeUid),
        })),
        ...snapshot.skus.map((s) => ({
          sub: 'skus' as const,
          id: sanitizeId(s.id, 'sku'),
          payload: toFirestoreSku(s, safeUid, safeUid),
        })),
        ...snapshot.purchaseOrders.map((po) => ({
          sub: 'purchaseOrders' as const,
          id: sanitizeId(po.id, 'po'),
          payload: toFirestorePurchaseOrder(po, safeUid, safeUid),
        })),
        ...snapshot.stocktakeSessions.map((stk) => ({
          sub: 'stocktakeSessions' as const,
          id: sanitizeId(stk.id, 'stk'),
          payload: toFirestoreStocktakeSession(stk, safeUid, safeUid),
        })),
        ...snapshot.wasteRecords.map((w) => ({
          sub: 'wasteRecords' as const,
          id: sanitizeId(w.id, 'wst'),
          payload: toFirestoreWasteRecord(w, safeUid, safeUid),
        })),
        ...snapshot.staffMembers.map((st) => ({
          sub: 'staffMembers' as const,
          id: sanitizeId(st.id, 'staff'),
          payload: toFirestoreStaffMember(st, safeUid, safeUid),
        })),
        ...snapshot.attendanceRecords.map((att) => ({
          sub: 'attendanceRecords' as const,
          id: sanitizeId(att.id, 'att'),
          payload: toFirestoreAttendanceRecord(att, safeUid, safeUid),
        })),
      ];

    // Commit in <= 400 operation batches
    const CHUNK_SIZE = 400;
    for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
      const chunk = entries.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const entry of chunk) {
        const ref = doc(db, 'workspaces', safeUid, entry.sub, entry.id);
        batch.set(ref, {
          ...entry.payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    await updateDoc(doc(db, 'workspaces', safeUid), {
      seeded: true,
      ...(ownerEmail ? { lastSyncedBy: clampStr(ownerEmail, 120) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, workspacePath);
  }
}

export function subscribeWorkspaceCollections(
  uid: string,
  callbacks: WorkspaceSnapshotCallbacks
): () => void {
  const safeUid = sanitizeId(uid, 'usr');
  const unsubscribers: Unsubscribe[] = [];

  const subConfigs: {
    sub: WorkspaceSubcollection;
    onData: (docs: Record<string, unknown>[]) => void;
  }[] = [
    {
      sub: 'orders',
      onData: (docs) =>
        callbacks.onOrders(
          docs
            .map(fromFirestoreOrder)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        ),
    },
    {
      sub: 'tillSessions',
      onData: (docs) =>
        callbacks.onTillSessions(
          docs
            .map(fromFirestoreTillSession)
            .sort((a, b) => b.openedAt.localeCompare(a.openedAt))
        ),
    },
    {
      sub: 'customers',
      onData: (docs) =>
        callbacks.onCustomers(
          docs
            .map(fromFirestoreCustomer)
            .sort((a, b) => b.totalSpend - a.totalSpend)
        ),
    },
    {
      sub: 'promoCodes',
      onData: (docs) => callbacks.onPromoCodes(docs.map(fromFirestorePromoCode)),
    },
    {
      sub: 'loyaltyTransactions',
      onData: (docs) =>
        callbacks.onLoyaltyTransactions(
          docs
            .map(fromFirestoreLoyaltyTransaction)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        ),
    },
    {
      sub: 'menuItems',
      onData: (docs) =>
        callbacks.onMenuItems(
          docs.map(fromFirestoreMenuItem).sort((a, b) => a.sortOrder - b.sortOrder)
        ),
    },
    {
      sub: 'familyCategories',
      onData: (docs) =>
        callbacks.onFamilyCategories(
          docs
            .map(fromFirestoreFamilyCategory)
            .sort((a, b) => a.sortOrder - b.sortOrder)
        ),
    },
    {
      sub: 'skus',
      onData: (docs) =>
        callbacks.onSkus(
          docs.map(fromFirestoreSku).sort((a, b) => a.code.localeCompare(b.code))
        ),
    },
    {
      sub: 'purchaseOrders',
      onData: (docs) =>
        callbacks.onPurchaseOrders(
          docs
            .map(fromFirestorePurchaseOrder)
            .sort((a, b) => b.poNumber.localeCompare(a.poNumber))
        ),
    },
    {
      sub: 'stocktakeSessions',
      onData: (docs) =>
        callbacks.onStocktakeSessions(
          docs
            .map(fromFirestoreStocktakeSession)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        ),
    },
    {
      sub: 'wasteRecords',
      onData: (docs) =>
        callbacks.onWasteRecords(
          docs
            .map(fromFirestoreWasteRecord)
            .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
        ),
    },
    {
      sub: 'staffMembers',
      onData: (docs) =>
        callbacks.onStaffMembers(
          docs.map(fromFirestoreStaffMember).sort((a, b) => a.name.localeCompare(b.name))
        ),
    },
    {
      sub: 'attendanceRecords',
      onData: (docs) =>
        callbacks.onAttendanceRecords(
          docs
            .map(fromFirestoreAttendanceRecord)
            .sort((a, b) => b.clockInTime.localeCompare(a.clockInTime))
        ),
    },
  ];

  for (const cfg of subConfigs) {
    const colPath = `workspaces/${safeUid}/${cfg.sub}`;
    const q = query(
      collection(db, 'workspaces', safeUid, cfg.sub),
      where('ownerId', '==', safeUid),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Record<string, unknown>),
        }));
        cfg.onData(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, colPath);
      }
    );
    unsubscribers.push(unsub);
  }

  return () => {
    for (const unsub of unsubscribers) {
      unsub();
    }
  };
}

export async function createWorkspaceDoc(
  uid: string,
  sub: WorkspaceSubcollection,
  docId: string,
  payload: Record<string, unknown>
): Promise<void> {
  const safeUid = sanitizeId(uid, 'usr');
  const safeDocId = sanitizeId(docId);
  const path = `workspaces/${safeUid}/${sub}/${safeDocId}`;
  try {
    await setDoc(doc(db, 'workspaces', safeUid, sub, safeDocId), {
      ...stripUndefinedDeep(payload),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWorkspaceDoc(
  uid: string,
  sub: WorkspaceSubcollection,
  docId: string,
  fields: Record<string, unknown>,
  deleteKeys: string[] = []
): Promise<void> {
  const safeUid = sanitizeId(uid, 'usr');
  const safeDocId = sanitizeId(docId);
  const path = `workspaces/${safeUid}/${sub}/${safeDocId}`;
  const cleaned = stripUndefinedDeep(fields);
  const patch: Record<string, unknown> = {
    ...cleaned,
    updatedAt: serverTimestamp(),
  };
  for (const key of deleteKeys) {
    patch[key] = deleteField();
  }
  try {
    await updateDoc(doc(db, 'workspaces', safeUid, sub, safeDocId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
