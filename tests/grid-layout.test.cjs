const { test } = require('node:test');
const assert = require('node:assert/strict');
const { runInNewContext } = require('node:vm');
const { buildSync } = require('esbuild');

const { text } = buildSync({ entryPoints: ['src/grid-layout.js'], bundle: true, write: false, format: 'cjs' }).outputFiles[0];
const moduleExports = { exports: {} };
runInNewContext(text, { module: moduleExports, getComputedStyle: () => ({ columnGap: '4px' }) });
const { layoutGrids } = moduleExports.exports;

function gridFixture(width, count, span = '') {
  const grid = {
    dataset: { dilColumns: '8' },
    children: Array.from({ length: count }, (_, index) => ({
      classList: { contains: name => name === 'dil-grid-item' },
      style: { gridColumn: index === 0 ? span : '' },
    })),
    getBoundingClientRect: () => ({ width }),
    style: {},
  };
  layoutGrids({ querySelectorAll: () => [grid] });
  return grid.style.gridTemplateColumns;
}

test('16 KV cells keep complete rows when the export viewport narrows', () => {
  assert.equal(gridFixture(1380, 16), 'repeat(8, minmax(0, 1fr))');
  assert.equal(gridFixture(868, 16), 'repeat(4, minmax(0, 1fr))');
  assert.equal(gridFixture(600, 16), 'repeat(2, minmax(0, 1fr))');
  assert.equal(gridFixture(300, 16), 'repeat(1, minmax(0, 1fr))');
});

test('incomplete grids and grids with spans retain their existing auto-fit tracks', () => {
  assert.equal(gridFixture(868, 15), undefined);
  assert.equal(gridFixture(868, 16, 'span 2'), undefined);
});
