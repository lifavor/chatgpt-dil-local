const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { buildSync } = require('esbuild');

const { outputFiles: [bundle] } = buildSync({
  entryPoints: ['vendor/renderer/components/text.js'],
  bundle: true,
  format: 'cjs',
  write: false,
});

test('the Agent architecture diagram renders four distinct icons at the authored size', () => {
  const module = { exports: {} };
  const document = {
    createElement: () => ({ style: {}, setAttribute() {} }),
  };
  vm.runInNewContext(bundle.text, { module, document });
  const icon = module.exports.default.icon;
  const render = name => icon({ name, size: 'lg' }).node.innerHTML;
  const fallback = render('unknown-icon');
  const icons = ['brain', 'list-checks', 'wrench', 'refresh-cw'].map(render);

  for (const svg of icons) {
    assert.notEqual(svg, fallback);
    assert.match(svg, /width="20" height="20"/);
  }
  assert.equal(new Set(icons).size, icons.length);
});
