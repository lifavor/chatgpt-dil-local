// Serialized and run in the same isolated renderer as the raster capture.
function snapshotSvg(width, height) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const iconLicense = document.getElementById('icon-license');
  if (iconLicense) {
    const metadata = document.createElementNS(svgNS, 'metadata');
    metadata.textContent = JSON.parse(iconLicense.textContent);
    svg.append(metadata);
  }
  const foreignObject = document.createElementNS(svgNS, 'foreignObject');
  foreignObject.setAttribute('width', '100%');
  foreignObject.setAttribute('height', '100%');
  svg.append(foreignObject);

  const wrapper = document.createElement('div');
  wrapper.inert = true;
  const theme = getComputedStyle(document.documentElement);
  const body = getComputedStyle(document.body);
  Object.assign(wrapper.style, {
    boxSizing: 'border-box', width: '100%', height: '100%', padding: body.padding,
    font: body.font, color: body.color, colorScheme: theme.colorScheme,
    backgroundColor: theme.backgroundColor, pointerEvents: 'none',
  });
  wrapper.append(document.querySelector('head > style').cloneNode(true));
  foreignObject.append(wrapper);

  const root = document.getElementById('root');
  const copy = root.cloneNode(true);
  const controls = root.querySelectorAll('input, select, textarea');
  copy.querySelectorAll('input, select, textarea').forEach((control, index) => {
    const current = controls[index];
    if (control.localName === 'select') {
      Array.from(control.options).forEach((option, i) => option.toggleAttribute('selected', current.options[i].selected));
    } else if (control.localName === 'textarea') {
      control.textContent = current.value;
    } else {
      control.setAttribute('value', current.value);
      control.toggleAttribute('checked', current.checked);
    }
  });
  copy.querySelectorAll('script, style, link, meta, iframe, object, embed, audio, video, foreignObject').forEach(node => node.remove());
  for (const node of [copy, ...copy.querySelectorAll('*')]) {
    // Keep embedded raster images and local SVG paint references only.
    for (const attr of [...node.attributes]) {
      const name = attr.localName.toLowerCase();
      const image = name === 'src' && node.localName === 'img' && /^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(attr.value);
      if (/^on/.test(name) || (!image && /^(href|src|srcset|action|formaction|poster|ping|base)$/.test(name)) ||
          (name !== 'style' && /url\((?!\s*['"]?#)/i.test(attr.value))) node.removeAttributeNode(attr);
    }
    if (node.style) {
      for (const property of [...node.style]) {
        if (/url\((?!\s*['"]?#)|image-set\(/i.test(node.style.getPropertyValue(property))) node.style.removeProperty(property);
      }
    }
  }
  wrapper.append(copy);
  return new XMLSerializer().serializeToString(svg);
}

module.exports = { snapshotSvg };
