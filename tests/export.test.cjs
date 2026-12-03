const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { collectDilBlocks } = require('../src/convert');
const { writePair } = require('../src/export');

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

test('repeated exports preserve existing files and keep each pair on the same suffix', async t => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'dil-export-test-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  await fs.writeFile(path.join(folder, 'note - DIL 1.png'), 'existing');
  await Promise.all([
    writePair(folder, 'note - DIL 1', '<html>first</html>', 'first'),
    writePair(folder, 'note - DIL 1', '<html>second</html>', 'second'),
  ]);
  assert.equal(await fs.readFile(path.join(folder, 'note - DIL 1.png'), 'utf8'), 'existing');
  assert.deepEqual((await fs.readdir(folder)).sort(), [
    'note - DIL 1 (2).html', 'note - DIL 1 (2).png', 'note - DIL 1 (3).html', 'note - DIL 1 (3).png', 'note - DIL 1.png',
  ]);
  for (const suffix of [2, 3]) {
    const base = path.join(folder, `note - DIL 1 (${suffix})`);
    const marker = await fs.readFile(base + '.png', 'utf8');
    assert.equal(await fs.readFile(base + '.html', 'utf8'), `<html>${marker}</html>`);
  }
});
