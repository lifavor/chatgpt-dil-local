const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { buildSync } = require('esbuild');

const { outputFiles: [bundle] } = buildSync({
  entryPoints: ['vendor/renderer/components/layout.js'],
  bundle: true,
  format: 'cjs',
  write: false,
});

test('KV legend swatches and page segments keep their authored dimensions and decoration', () => {
  const module = { exports: {} };
  const document = { createElement: () => ({ style: {}, setAttribute() {} }) };
  const CSS = { supports: (property, value) => property === 'background-image' || value === '#528BD0' };
  vm.runInNewContext(bundle.text, { module, document, CSS });
  const gradient = 'repeating-linear-gradient(135deg, rgb(213, 221, 230) 0 2px, #F5F7FA 2px 5px)';
  const { node, update } = module.exports.default.box({ size: '10px', radius: 'xs', background: gradient });
  assert.equal(node.style.width, '10px');
  assert.equal(node.style.height, '10px');
  assert.equal(node.style.backgroundImage, gradient);
  assert.match(node.className, /\bdil-radius-xs\b/);

  update({ size: 10, width: '30px', height: 12, radius: { topRight: 'sm', bottomRight: 'sm' }, background: '#528BD0' });
  assert.equal(node.style.width, '30px');
  assert.equal(node.style.height, '12px');
  assert.equal(node.style.borderRadius, '0 var(--dil-radius-sm) var(--dil-radius-sm) 0');
  assert.equal(node.style.backgroundColor, '#528BD0');
  assert.equal(node.style.backgroundImage, '');

  update({ background: `${gradient}, url(example.png)` });
  assert.equal(node.style.width, '');
  assert.equal(node.style.height, '');
  assert.equal(node.style.borderRadius, '');
  assert.equal(node.style.backgroundColor, '');
  assert.equal(node.style.backgroundImage, '');
});
