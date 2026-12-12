import test from 'node:test';
import assert from 'node:assert/strict';
import { DJANGO_BUNDLE_FILES } from './djangoBundle';
import { buildZipArchive, crc32 } from './zipBuilder';

test('DJANGO_BUNDLE_FILES contains 12 complete Django + Bootstrap 5 integration files', () => {
  assert.equal(DJANGO_BUNDLE_FILES.length, 12);
  const paths = new Set(DJANGO_BUNDLE_FILES.map((f) => f.path));
  assert.equal(paths.size, 12);

  for (const file of DJANGO_BUNDLE_FILES) {
    assert.ok(file.content.trim().length > 100, `Expected substantial content for ${file.path}`);
  }

  const tokens = DJANGO_BUNDLE_FILES.find((f) => f.id === 'tokens-css');
  assert.ok(tokens?.content.includes('[data-bs-theme="dark"]'));
  assert.ok(tokens?.content.includes('--tb-bg:'));
  assert.ok(tokens?.content.includes('--bs-primary:'));

  const base = DJANGO_BUNDLE_FILES.find((f) => f.id === 'base-html');
  assert.ok(base?.content.includes('bootstrap.rtl.min.css'));
  assert.ok(base?.content.includes('{% block content %}{% endblock %}'));

  const pos = DJANGO_BUNDLE_FILES.find((f) => f.id === 'pos-html');
  assert.ok(pos?.content.includes('{% csrf_token %}'));
});

test('crc32 matches standard IEEE 802.3 checksum for ASCII input', () => {
  const bytes = new TextEncoder().encode('123456789');
  assert.equal(crc32(bytes), 0xcbf43926);
});

test('buildZipArchive produces valid PKZIP binary containing all Django bundle entries', () => {
  const archive = buildZipArchive(
    DJANGO_BUNDLE_FILES.map((f) => ({ path: f.path, content: f.content }))
  );

  // Starts with Local File Header PK\x03\x04
  assert.equal(archive[0], 0x50);
  assert.equal(archive[1], 0x4b);
  assert.equal(archive[2], 0x03);
  assert.equal(archive[3], 0x04);

  // Ends with EOCD PK\x05\x06 (22 bytes from end)
  const eocdOffset = archive.length - 22;
  assert.equal(archive[eocdOffset], 0x50);
  assert.equal(archive[eocdOffset + 1], 0x4b);
  assert.equal(archive[eocdOffset + 2], 0x05);
  assert.equal(archive[eocdOffset + 3], 0x06);

  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const entryCount = view.getUint16(eocdOffset + 8, true);
  assert.equal(entryCount, DJANGO_BUNDLE_FILES.length);

  // Confirm paths appear in the archive directory
  const decoded = new TextDecoder().decode(archive);
  assert.ok(decoded.includes('static/css/tallybox-tokens.css'));
  assert.ok(decoded.includes('templates/base.html'));
  assert.ok(decoded.includes('templates/finance/till_reports.html'));
});
