import { GRID_MIN_TRACK_WIDTH } from '../vendor/renderer/components/layout.js';

export function layoutGrids(root) {
  for (const grid of root.querySelectorAll('.dil-grid[data-dil-columns]')) {
    const declared = Number(grid.dataset.dilColumns);
    const cells = [...grid.children];
    // Balance grids authored as complete rows of uniform cells. Other layouts keep auto-fit.
    if (!Number.isInteger(declared) || declared < 4 || declared % 2 ||
        cells.length < declared || cells.length % declared ||
        cells.some(cell => !cell.classList.contains('dil-grid-item') || cell.style.gridColumn)) continue;

    const width = grid.getBoundingClientRect().width;
    if (!width) continue;
    const columnGap = getComputedStyle(grid).columnGap;
    const amount = parseFloat(columnGap) || 0;
    const gap = columnGap.endsWith('%') ? width * amount / 100 : amount;
    let columns = Math.max(1, Math.min(declared, Math.floor((width + gap) / (GRID_MIN_TRACK_WIDTH + gap))));
    while (declared % columns) columns--;
    grid.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
  }
}
