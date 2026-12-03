const MIN_SCALE = 0.8;
const WIDTH_TOLERANCE = 0.5;

function fittingScale(viewport) {
  const available = viewport.getBoundingClientRect().width;
  const required = viewport.firstElementChild.getBoundingClientRect().width;
  return available > 0 && required > available + WIDTH_TOLERANCE
    ? Math.max(MIN_SCALE, available / required)
    : 1;
}

export function layoutFormulas(root, settings) {
  const formulas = [...root.querySelectorAll('.dil-formula')];
  const scrollPositions = formulas.map(formula => formula.scrollLeft);
  root.style.removeProperty('--dil-font-scale');
  for (const formula of formulas) {
    formula.classList.remove('dil-formula-scroll');
    formula.style.removeProperty('--dil-formula-scale');
    formula.style.removeProperty('padding-block');
  }

  if (settings?.overflow === 'scale') {
    const scales = formulas.map(fittingScale);
    const blockScale = scales.reduce((smallest, scale) => Math.min(smallest, scale), 1);
    if (blockScale < 1 && settings.scope === 'block-text') {
      root.style.setProperty('--dil-font-scale', blockScale);
    } else {
      formulas.forEach((formula, index) => {
        const scale = settings.scope === 'block-formulas' ? blockScale : scales[index];
        if (scale < 1) formula.style.setProperty('--dil-formula-scale', scale);
      });
    }
  }

  const dimensions = formulas.map(formula => {
    const viewport = formula.getBoundingClientRect();
    const content = formula.firstElementChild.getBoundingClientRect();
    const ink = formula.querySelector('.katex-html')?.getBoundingClientRect() ?? content;
    return {
      wide: content.width > viewport.width + WIDTH_TOLERANCE,
      above: Math.max(0, Math.ceil(viewport.top - ink.top)),
      below: Math.max(0, Math.ceil(ink.bottom - viewport.bottom), formula.scrollHeight - formula.clientHeight),
    };
  });
  formulas.forEach((formula, index) => {
    const { wide, above, below } = dimensions[index];
    if (above || below) formula.style.paddingBlock = `${above}px ${below}px`;
    if (wide) {
      formula.classList.add('dil-formula-scroll');
      if (scrollPositions[index]) formula.scrollLeft = scrollPositions[index];
    }
  });
}

export function setSvgFontSize(node, value) {
  const size = String(value);
  // Relative SVG font sizes already follow the inherited text size.
  node.style.fontSize = /^(?:\d*\.)?\d+(?:px)?$/.test(size)
    ? `calc(${size.endsWith('px') ? size : size + 'px'} * var(--dil-font-scale, 1))`
    : '';
}
