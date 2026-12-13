# TallyBox Firestore Security Specification (Phase 0)

## 1. Data Invariants & Master Source of Truth
1. **Master Gate (`/workspaces/{workspaceId}`)**: Every operational collection (`orders`, `tillSessions`, `customers`, `promoCodes`, `loyaltyTransactions`, `menuItems`, `familyCategories`, `skus`, `purchaseOrders`, `stocktakeSessions`, `wasteRecords`, `staffMembers`, `attendanceRecords`) is a strict subcollection of `/workspaces/{workspaceId}`. Access requires `isSignedIn() && isVerifiedUser() && (isWorkspaceOwner(workspaceId) || isAdmin())`.
2. **Identity Integrity**: Every document `create` enforces `incoming().ownerId == request.auth.uid`, `incoming().workspaceId == workspaceId`, and `exists(/databases/$(database)/documents/workspaces/$(workspaceId))` (for subcollections), ensuring no orphaned or cross-tenant writes.
3. **Immutable Ownership & Creation Time**: On `update`, `ownerId`, `workspaceId`, `id`, and `createdAt` must remain identical (`incoming().ownerId == existing().ownerId`, `incoming().createdAt == existing().createdAt`).
4. **Temporal Integrity**: `createdAt == request.time` on `create` and `updatedAt == request.time` on both `create` and `update`. Business-date display strings are kept in `businessCreatedAt`.
5. **PII Protection**: Customer phone/email (`customers`), staff PIN/phone/rate (`staffMembers`), and delivery addresses/phones (`orders`) can ONLY be `get` or `list` read by the verified workspace owner (`resource.data.ownerId == request.auth.uid`) or verified admin (`isAdmin()`). Never blanket `isSignedIn()`.
6. **Terminal State Locking**: Paid/voided/returned orders cannot be modified except valid `paid -> returned` transition (or `isAdmin()`). Closed till sessions (`status == 'closed'`) and received purchase orders (`status == 'received'`) cannot be mutated (except `isAdmin()`). Loyalty transactions and waste records are append-only logs (no client updates/deletes unless `isAdmin()`).
7. **Strict Key & Bounded Array Guards**: All `create` writes enforce `keys().hasAll(...)` + `keys().hasOnly(...)`; all `update` writes enforce `affectedKeys().hasOnly(...)` per named action branch and bound arrays (`items.size() <= 100`, `payments.size() <= 20`, `tags.size() <= 10`, etc.) and strings (`.size() <= maxLength`).

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Read or write `/workspaces/userA/orders/ord-1` with `auth = null`.
2. **Unverified Email Spoof**: Signed in as `email: "sherif.tallybox@gmail.com"`, `email_verified: false` trying to read/write `/workspaces/userA`.
3. **Cross-Tenant Read (PII Leak)**: `userB` (verified) trying to `get` or `list` `/workspaces/userA/customers/cust-1` or `staffMembers`.
4. **Cross-Tenant Write / Owner Spoofing**: `userB` creating `/workspaces/userB/orders/ord-99` with `ownerId: "userA"` or creating under `/workspaces/userA/orders/ord-99`.
5. **Orphaned Subcollection Write**: `userA` creating `/workspaces/nonexistentWs/orders/ord-1` before `/workspaces/nonexistentWs` exists.
6. **Path Variable Poisoning (1.5KB ID)**: Creating `/workspaces/userA/orders/${'x'.repeat(300)}` or invalid characters (`../bad`).
7. **Shadow / Ghost Field Injection**: Creating/updating a `Customer` with an undeclared field `isSuperVip: true` or `adminBypass: true`.
8. **Client-Forged Timestamp**: Creating an order with `createdAt: Timestamp.fromMillis(0)` instead of `request.time`.
9. **Terminal State Violation (Order)**: Updating an order with `status: 'voided'` back to `'paid'` or changing `items` after `'paid'` (non-admin).
10. **Terminal State Violation (Closed Till)**: Updating `cashSales` or `countedClosingAmount` on a `TillSession` already at `status: 'closed'` (non-admin).
11. **Value Poisoning / Oversized String**: Updating an order `notes` with a 2,000-character string (`maxLength: 500`) or invalid `status: 'hacked'`.
12. **Privilege Escalation**: Authenticated `userB` writing `/admins/userB` to grant themselves `isAdmin()`.
