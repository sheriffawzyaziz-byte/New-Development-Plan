import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const blueprint = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8')
);
const rulesText = fs.readFileSync(
  path.resolve(process.cwd(), 'firestore.rules'),
  'utf8'
);

test('firestore.rules uses rules_version 2 and opens with default-deny catch-all', () => {
  assert.match(rulesText, /^rules_version\s*=\s*'2';/);
  const docMatchIdx = rulesText.indexOf('match /databases/{database}/documents');
  const catchAllIdx = rulesText.indexOf('match /{document=**}');
  assert.ok(docMatchIdx !== -1 && catchAllIdx > docMatchIdx, 'Default deny block must be inside documents match');
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('every collection declared in firebase-blueprint.json has an explicit match block and validation helper', () => {
  const firestorePaths = Object.keys(blueprint.firestore);
  assert.equal(firestorePaths.length, 15);

  const expectedSubcollections = [
    'orders',
    'tillSessions',
    'customers',
    'promoCodes',
    'loyaltyTransactions',
    'menuItems',
    'familyCategories',
    'skus',
    'purchaseOrders',
    'stocktakeSessions',
    'wasteRecords',
    'staffMembers',
    'attendanceRecords',
  ];

  assert.ok(rulesText.includes('match /admins/{userId}'));
  assert.ok(rulesText.includes('match /workspaces/{workspaceId}'));
  for (const sub of expectedSubcollections) {
    assert.ok(
      rulesText.includes(`match /${sub}/{`),
      `Missing match block for subcollection: ${sub}`
    );
  }
});

test('Dirty Dozen security invariants: no blanket reads, email_verified mandated, strict timestamps, immutable fields, and terminal state locks', () => {
  // 1 & 2: Email verification + Master Gate
  assert.ok(rulesText.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesText.includes('isWorkspaceOwner(workspaceId)'));
  assert.ok(!/allow\s+(read|get|list)\s*:\s*if\s+(true|isSignedIn\(\))\s*;/.test(rulesText));

  // 3 & 4 & 8: List rules enforce resource.data.ownerId == request.auth.uid
  const listMatches = rulesText.match(/allow list:[^;]+;/g) ?? [];
  assert.ok(listMatches.length >= 14, 'Expected explicit allow list rules across workspace collections');
  for (const listRule of listMatches) {
    if (!listRule.includes('isAdmin()')) {
      assert.fail(`List rule missing admin/owner scoping: ${listRule}`);
    }
    if (!listRule.includes('resource.data.ownerId == request.auth.uid') && !listRule.includes('if isAdmin()')) {
      assert.fail(`Dirty Dozen #3/#8 violation - allow list must evaluate resource.data.ownerId: ${listRule}`);
    }
  }

  // 6: Path Variable Hardening (ID regex + 128 char cap)
  assert.ok(rulesText.includes("id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\\\-]+$')"));

  // 7: Strict keys hasAll + hasOnly + affectedKeys().hasOnly
  assert.ok(rulesText.includes('data.keys().hasAll('));
  assert.ok(rulesText.includes('data.keys().hasOnly('));
  assert.ok(rulesText.includes('affectedKeys().hasOnly('));

  // 8: Temporal integrity request.time + immutable createdAt/ownerId/workspaceId/id
  assert.ok(rulesText.includes('incoming().createdAt == request.time'));
  assert.ok(rulesText.includes('incoming().updatedAt == request.time'));
  assert.ok(rulesText.includes('incoming().ownerId == existing().ownerId'));
  assert.ok(rulesText.includes('incoming().workspaceId == existing().workspaceId'));
  assert.ok(rulesText.includes('incoming().createdAt == existing().createdAt'));

  // 9 & 10: Terminal state locking on orders, tills, purchase orders, attendance
  assert.ok(rulesText.includes("existing().status != 'voided'"));
  assert.ok(rulesText.includes("existing().status != 'returned'"));
  assert.ok(rulesText.includes("existing().status != 'closed'"));
  assert.ok(rulesText.includes("existing().status != 'received'"));
  assert.ok(rulesText.includes("existing().status != 'clocked_out'"));

  // 12: Privilege escalation prevention on /admins
  assert.match(rulesText, /match \/admins\/\{userId\}[\s\S]*allow create, update, delete: if false;/);

  // Context safety: no incoming() or request.resource inside allow get/list/delete
  const readDeleteLines = rulesText.match(/allow\s+(get|list|delete):[^;]+;/g) ?? [];
  for (const stmt of readDeleteLines) {
    assert.ok(!stmt.includes('incoming()') && !stmt.includes('request.resource'), `Null ref risk in ${stmt}`);
  }
});
