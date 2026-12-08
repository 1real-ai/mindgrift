const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const LANDING_DIR = path.join(ROOT, 'landing');

// Void elements that don't require closing tags
const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
  '!doctype', '!--' // comments and doctype
]);

function checkHtmlTags(html, fileName) {
  const errors = [];
  const stack = [];
  let pos = 0;

  while (pos < html.length) {
    const lt = html.indexOf('<', pos);
    if (lt === -1) break;

    // Skip comments, doctype, CDATA
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      if (end === -1) {
        errors.push(`Unclosed comment starting at ${lt}`);
        break;
      }
      pos = end + 3;
      continue;
    }
    if (html.startsWith('<!', lt)) {
      const end = html.indexOf('>', lt + 2);
      if (end === -1) {
        errors.push(`Unclosed doctype/declaration starting at ${lt}`);
        break;
      }
      pos = end + 1;
      continue;
    }
    if (html.startsWith('<![CDATA[', lt)) {
      const end = html.indexOf(']]>', lt + 9);
      if (end === -1) {
        errors.push(`Unclosed CDATA starting at ${lt}`);
        break;
      }
      pos = end + 3;
      continue;
    }

    const gt = html.indexOf('>', lt + 1);
    if (gt === -1) {
      errors.push(`Unclosed tag starting at ${lt}`);
      break;
    }

    const tagContent = html.slice(lt + 1, gt).trim();
    pos = gt + 1;

    if (!tagContent) continue;

    // Self-closing tag?
    if (tagContent.endsWith('/')) {
      const tagName = tagContent.slice(0, -1).split(/\s+/)[0].toLowerCase();
      if (!VOID_ELEMENTS.has(tagName)) {
        // Self-closing non-void is OK in HTML5 (e.g., <div/>)
      }
      continue;
    }

    // Closing tag?
    if (tagContent.startsWith('/')) {
      const tagName = tagContent.slice(1).split(/\s+/)[0].toLowerCase();
      if (stack.length === 0) {
        errors.push(`Unexpected closing tag </${tagName}> at position ${lt}`);
      } else {
        const expected = stack.pop();
        if (expected !== tagName) {
          errors.push(`Mismatched closing tag: expected </${expected}> but got </${tagName}> at position ${lt}`);
        }
      }
      continue;
    }

    // Opening tag
    const tagName = tagContent.split(/\s+/)[0].toLowerCase();
    if (!VOID_ELEMENTS.has(tagName)) {
      stack.push(tagName);
    }
  }

  if (stack.length > 0) {
    errors.push(`Unclosed tags: ${stack.join(', ')}`);
  }

  return errors;
}

test('landing directory exists', () => {
  assert.ok(fs.existsSync(LANDING_DIR), 'landing/ directory must exist');
});

test('privacy.html exists', () => {
  const privacyPath = path.join(LANDING_DIR, 'privacy.html');
  assert.ok(fs.existsSync(privacyPath), 'landing/privacy.html must exist');
});

test('llms.txt exists and starts with "# mindgrift"', () => {
  const llmsPath = path.join(LANDING_DIR, 'llms.txt');
  assert.ok(fs.existsSync(llmsPath), 'landing/llms.txt must exist');
  const content = fs.readFileSync(llmsPath, 'utf8').trimStart();
  assert.ok(content.startsWith('# mindgrift'), 'llms.txt must start with "# mindgrift"');
});

test('all .html files in landing/ are well-formed (no unclosed tags)', () => {
  const files = fs.readdirSync(LANDING_DIR)
    .filter(f => f.toLowerCase().endsWith('.html'))
    .map(f => path.join(LANDING_DIR, f));

  assert.ok(files.length > 0, 'At least one .html file should exist in landing/');

  for (const file of files) {
    const html = fs.readFileSync(file, 'utf8');
    const errors = checkHtmlTags(html, path.basename(file));
    assert.strictEqual(errors.length, 0, `${path.basename(file)}: ${errors.join('; ')}`);
  }
});