const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'manifest.json');

test('manifest.json is valid JSON', () => {
  const content = fs.readFileSync(MANIFEST_PATH, 'utf8');
  assert.doesNotThrow(() => JSON.parse(content), 'manifest.json must be valid JSON');
});

test('manifest has required keys', () => {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const requiredKeys = ['manifest_version', 'name', 'version', 'permissions'];
  for (const key of requiredKeys) {
    assert.ok(Object.prototype.hasOwnProperty.call(manifest, key), `Missing required key: ${key}`);
  }
});

test('manifest_version is 3', () => {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  assert.strictEqual(manifest.manifest_version, 3, 'manifest_version must be 3');
});

test('no http:// permissions (only https:// or Chrome special patterns)', () => {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

  // Check permissions array
  if (Array.isArray(manifest.permissions)) {
    for (const perm of manifest.permissions) {
      if (typeof perm === 'string' && perm.startsWith('http://')) {
        assert.fail(`Found http:// permission: ${perm}`);
      }
    }
  }

  // Check host_permissions array
  if (Array.isArray(manifest.host_permissions)) {
    for (const perm of manifest.host_permissions) {
      if (typeof perm === 'string' && perm.startsWith('http://')) {
        // Allow only special Chrome patterns like <all_urls>, not raw http://
        if (!perm.startsWith('<') && !perm.includes('*://')) {
          assert.fail(`Found raw http:// host_permission: ${perm}`);
        }
      }
    }
  }
});