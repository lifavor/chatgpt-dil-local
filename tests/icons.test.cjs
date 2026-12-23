const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { buildSync } = require('esbuild');
const { compile } = require('../vendor/compiler');
const { icons: lucideIcons } = require('../frame-bundle.json');

const { outputFiles: [bundle] } = buildSync({
  stdin: {
    contents: `export { default as text } from './vendor/renderer/components/text.js';
      export { setLucideIcons } from './vendor/renderer/icons.js';`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'cjs',
  write: false,
});

function createIconRenderer(icons = {}) {
  const module = { exports: {} };
  const document = {
    createElement: () => ({ style: {}, setAttribute() {} }),
  };
  vm.runInNewContext(bundle.text, { module, document });
  module.exports.setLucideIcons(icons);
  return name => module.exports.text.icon({ name, size: 'lg' }).node.innerHTML;
}

test('the Agent architecture diagram renders four distinct icons at the authored size', () => {
  const render = createIconRenderer();
  const fallback = render('unknown-icon');
  const icons = ['brain', 'list-checks', 'wrench', 'refresh-cw'].map(render);

  for (const svg of icons) {
    assert.notEqual(svg, fallback);
    assert.match(svg, /width="20" height="20"/);
  }
  assert.equal(new Set(icons).size, icons.length);
});

test('Lucide extends the named icon library and keeps existing icons and fallback', () => {
  const bundled = createIconRenderer(lucideIcons);
  const original = createIconRenderer();
  assert.ok(Object.keys(lucideIcons).length > 2000);
  assert.ok(bundled('atom').includes(lucideIcons.atom));
  assert.ok(bundled('rocket').includes(lucideIcons.rocket));
  assert.equal(bundled('brain'), original('brain'));
  assert.equal(bundled('unknown-icon'), original('unknown-icon'));
  assert.equal(bundled('__proto__'), original('unknown-icon'));
});

test('the compiler collects literal icon names and flags names computed at runtime', () => {
  assert.deepEqual(compile('<box><text>atom</text></box>').iconNames, []);
  assert.deepEqual(compile('<box><icon name="atom"/>{#if true}<icon name="rocket"/><icon name="atom"/>{/if}</box>').iconNames, ['atom', 'rocket']);
  assert.equal(compile('<box>{#each ["atom", "rocket"] as name}<icon name={name}/>{/each}</box>').iconNames, null);
});
