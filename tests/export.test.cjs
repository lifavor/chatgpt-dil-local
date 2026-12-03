const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { collectDilBlocks } = require('../src/convert');
const { exportDiagrams, writeFiles } = require('../src/export');

test('collects only actual DIL blocks from mixed Markdown in document order', () => {
  const source = [
    '<box>Raw</box>',
    '',
    '````markdown',
    '```chatgpt-dil',
    '<box>Documentation</box>',
    '```',
    '````',
    '',
    '  ~~~~chatgpt-dil',
    '  <box>Wrapped</box>',
    '  ~~~~~',
    '',
    '```chatgpt-dil',
    '<box>Unclosed block</box>',
  ].join('\r\n');
  assert.deepEqual(collectDilBlocks(source), ['<box>Raw</box>\n', '<box>Wrapped</box>\n']);
});

test('repeated exports preserve existing files and keep selected formats on the same suffix', async t => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'dil-export-test-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  await fs.writeFile(path.join(folder, 'note - DIL 1.png'), 'existing');
  await Promise.all([
    writeFiles(folder, 'note - DIL 1', { html: '<html>first</html>', png: 'first', svg: 'first' }),
    writeFiles(folder, 'note - DIL 1', { html: '<html>second</html>', png: 'second', svg: 'second' }),
  ]);
  assert.equal(await fs.readFile(path.join(folder, 'note - DIL 1.png'), 'utf8'), 'existing');
  assert.deepEqual((await fs.readdir(folder)).sort(), [
    'note - DIL 1 (2).html', 'note - DIL 1 (2).png', 'note - DIL 1 (2).svg',
    'note - DIL 1 (3).html', 'note - DIL 1 (3).png', 'note - DIL 1 (3).svg', 'note - DIL 1.png',
  ]);
  for (const suffix of [2, 3]) {
    const base = path.join(folder, `note - DIL 1 (${suffix})`);
    const marker = await fs.readFile(base + '.png', 'utf8');
    assert.equal(await fs.readFile(base + '.html', 'utf8'), `<html>${marker}</html>`);
    assert.equal(await fs.readFile(base + '.svg', 'utf8'), marker);
  }
});

test('exporting HTML alone writes only HTML without loading an image renderer', async t => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'dil-export-test-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const result = await exportDiagrams({
    remote: { getCurrentWindow() {}, dialog: { showOpenDialog: async () => ({ filePaths: [folder] }) } },
    blocks: ['<box>example</box>'], basename: 'note', formats: ['html'],
    renderHtml: source => source, progress() {}, isActive: () => true,
  });
  assert.deepEqual(result, { count: 1, failures: [], folder });
  assert.deepEqual(await fs.readdir(folder), ['note - DIL 1.html']);
});
