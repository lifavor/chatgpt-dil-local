/** Layout: box / row / column / grid / card / divider / spacer. */
import { el, cls, space, length, justifyToken, applyCommon } from '../dom.js';

export const GRID_MIN_TRACK_WIDTH = 160;

const RADIUS_TOKENS = new Set(['xs', 'sm', 'md', 'lg', 'xl', '2xl', 'full']);
const CORNERS = ['topLeft', 'topRight', 'bottomRight', 'bottomLeft'];

function isGradient(value) {
  const start = /^(?:repeating-)?(?:linear|radial|conic)-gradient\(/i.exec(value);
  if (!start || /[\\'"]|\/\*/.test(value)) return false;
  // Accept one gradient function, including nested colors, without image layers.
  let depth = 1;
  for (let index = start[0].length; index < value.length; index++) {
    if (value[index] === '(') depth++;
    if (value[index] === ')') {
      depth--;
      if (depth === 0) return index === value.length - 1;
    }
  }
  return false;
}

function applyBackground(node, value) {
  const background = typeof value === 'string' ? value.trim() : '';
  node.style.backgroundColor = background && CSS.supports('background-color', background) ? background : '';
  node.style.backgroundImage = background && isGradient(background) && CSS.supports('background-image', background) ? background : '';
}

function cornerRadius(value) {
  if (RADIUS_TOKENS.has(value)) return `var(--dil-radius-${value})`;
  const size = length(value);
  return /^\S+$/.test(size) && CSS.supports('border-radius', size) ? size : '0';
}

/** The flex containers share one implementation; only the default direction differs. */
function flexBox(direction) {
  return (props) => {
    const node = el('div');
    function update(p) {
      applyCommon(node, p);
      node.className = cls(
        `dil-box dil-${direction}`,
        [p.border, 'dil-border'],
        [typeof p.radius === 'string', `dil-radius-${p.radius}`],
        [p.background, `dil-bg-${p.background}`],
        [p.align, `dil-align-${p.align}`],
        [p.justify, `dil-justify-${justifyToken(p.justify)}`],
        [p.wrap, 'dil-wrap'],
        [p.flex, 'dil-flex'],
        [p.clip, 'dil-clip']
      );
      node.style.gap = space(p.gap);
      node.style.padding = space(p.padding);
      node.style.flex = p.flex && p.flex !== true ? String(p.flex) : '';
      const size = direction === 'column' ? p.size : undefined;
      if (p.width == null && size != null) node.style.width = length(size);
      node.style.height = length(p.height ?? size);
      node.style.borderRadius = p.radius && typeof p.radius === 'object'
        ? CORNERS.map(corner => cornerRadius(p.radius[corner])).join(' ')
        : '';
      applyBackground(node, p.background);
    }
    update(props);
    return { node, update };
  };
}

export default {
  box: flexBox('column'),
  column: flexBox('column'),
  row: flexBox('row'),
  // Keep prompt cards readable offline. Starting a new ChatGPT turn needs the original host.
  pressable: flexBox('column'),

  grid(props) {
    const node = el('div', 'dil-grid');
    function update(p) {
      applyCommon(node, p);
      const cols = Number(p.columns) || 2;
      node.dataset.dilColumns = cols;
      // collapse to one column on narrow screens: auto-fit with a floor per column
      node.style.gridTemplateColumns = `repeat(auto-fit, minmax(min(100%, max(${GRID_MIN_TRACK_WIDTH}px, calc((100% - ${cols - 1} * var(--gap, 12px)) / ${cols}))), 1fr))`;
      node.style.setProperty('--gap', space(p.gap) || '12px');
      node.style.gap = space(p.gap) || '12px';
    }
    update(props);
    return { node, update };
  },

  'grid-item'(props) {
    const node = el('div', 'dil-grid-item');
    function update(p) {
      applyCommon(node, p);
      node.className = cls('dil-grid-item',
        [p.border, 'dil-border'],
        [p.radius, `dil-radius-${p.radius}`],
        [p.background, `dil-bg-${p.background}`],
        [p.align, `dil-align-${p.align}`]);
      node.style.gridColumn = p.span ? `span ${p.span}` : '';
      node.style.padding = space(p.padding);
      node.style.gap = space(p.gap);
      applyBackground(node, p.background);
    }
    update(props);
    return { node, update };
  },

  card(props) {
    const node = el('div');
    function update(p) {
      applyCommon(node, p);
      node.className = cls('dil-card', [p.background, `dil-bg-${p.background}`]);
      applyBackground(node, p.background);
      node.style.gap = space(p.gap);
      node.style.padding = space(p.padding);
    }
    update(props);
    return { node, update };
  },

  divider(props) {
    const node = el('hr');
    function update(p) {
      applyCommon(node, p);
      node.className = cls('dil-divider', [p.color === 'subtle', 'dil-divider-subtle']);
    }
    update(props);
    return { node, update };
  },

  spacer(props) {
    const node = el('div', 'dil-spacer');
    return { node, update: (p) => applyCommon(node, p) };
  },
};
