import { mount, FACTORIES } from '../vendor/renderer/index.js';
import { setLucideIcons } from '../vendor/renderer/icons.js';
import katex from 'katex';
import {installSpecialComponents} from './special-components.js';
import { layoutFormulas, setSvgFontSize } from './formula-layout.js';
import { layoutGrids } from './grid-layout.js';

// Extend the MIT replica with the equation and SVG vocabulary in this archive.
FACTORIES.math = (props) => {
  const node = document.createElement('span');
  const content = document.createElement('span');
  node.className = 'dil-formula';
  node.setAttribute('data-d-component', 'math');
  content.className = 'dil-formula-content';
  node.append(content);
  let previousValue, previousInline;
  function update(p) {
    const value = String(p.value ?? '');
    const inline = Boolean(p.inline);
    if (value === previousValue && inline === previousInline) return;
    previousValue = value;
    previousInline = inline;
    node.classList.toggle('dil-formula-display', !inline);
    katex.render(value, content, { throwOnError: false, displayMode: !inline, trust: false });
  }
  update(props);
  return { node, update };
};
for (const tag of ['svg', 'line', 'rect', 'circle', 'path', 'g', 'polyline', 'polygon', 'ellipse', 'defs', 'linearGradient', 'radialGradient', 'stop', 'pattern', 'clipPath', 'mask']) {
  FACTORIES[tag] = (props) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    function update(p) {
      node.setAttribute('data-d-component', tag);
      for (const [key, value] of Object.entries(p)) {
        if (value == null || /^on/i.test(key) || key.startsWith('__') || ['href', 'src', 'style'].includes(key)) continue;
        const attr = ['viewBox', 'preserveAspectRatio', 'gradientUnits', 'gradientTransform', 'patternUnits', 'patternContentUnits', 'patternTransform', 'clipPathUnits', 'maskUnits', 'maskContentUnits'].includes(key) ? key : key.replace(/[A-Z]/g, m => '-' + m.toLowerCase());
        node.setAttribute(attr, String(value));
      }
    }
    update(props);
    return { node, update };
  };
}
FACTORIES.col = FACTORIES.column;
const textFactory = FACTORIES.text;
FACTORIES.text = (props) => {
  if (props.x != null || props.y != null) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    const update = p => {
      setSvgFontSize(node, p.fontSize ?? p['font-size']);
      for (const [key, value] of Object.entries(p)) {
        if (value == null || /^on/i.test(key) || key.startsWith('__') || key === 'style') continue;
        node.setAttribute(key.replace(/[A-Z]/g, m => '-' + m.toLowerCase()), String(value));
      }
    };
    update(props);
    return { node, update };
  }
  return textFactory(props);
};

const payload = JSON.parse(document.getElementById('payload').textContent);
setLucideIcons(payload.icons);
const root = document.getElementById('root');
let formulaSettings = payload.formulaLayout;
let layoutRequest = 0;
function scheduleLayout() {
  if (layoutRequest) return;
  layoutRequest = requestAnimationFrame(() => {
    layoutRequest = 0;
    layoutGrids(root);
    layoutFormulas(root, formulaSettings);
  });
}
function applyTheme({ dark, colors }) {
  const mode = dark ? 'dark' : 'light';
  if (root.dataset.dilTheme !== mode) root.dataset.dilTheme = mode;
  for (const name of ['text', 'text-secondary', 'text-tertiary']) {
    const color = colors?.[name];
    const property = '--dil-' + name;
    if (typeof color === 'string' && CSS.supports('color', color)) root.style.setProperty(property, color);
    else root.style.removeProperty(property);
  }
}
applyTheme(payload.theme);
if (payload.standalone) {
  document.title = payload.standalone.title;
  document.documentElement.style.colorScheme = root.dataset.dilTheme;
  const background = payload.theme.colors.background;
  if (typeof background === 'string' && CSS.supports('color', background)) {
    document.documentElement.style.backgroundColor = background;
  }
}
window.addEventListener('message', event => {
  const message = event.data;
  if (event.source !== parent || message?.token !== payload.token) return;
  if (message.channel === 'obsidian-chatgpt-dil-formula-layout') {
    formulaSettings = message.formulaLayout;
    scheduleLayout();
    return;
  }
  if (message.channel !== 'obsidian-chatgpt-dil-theme') return;
  applyTheme(message.theme);
});
const errorBox = document.getElementById('error');
const workerSource = JSON.parse(document.getElementById('worker-source').textContent);
const data = new MessageChannel();
const control = new MessageChannel();
let view;
let worker, workerUrl;
let watchdog;
let latestState = payload.state || {};
const report = obj => parent.postMessage({ channel: 'obsidian-chatgpt-dil', token: payload.token, ...obj }, '*');
installSpecialComponents(FACTORIES,{
  readState:key=>latestState.__localComponents?.[key],
  writeState:(key,state)=>{
    latestState={...latestState,__localComponents:{...latestState.__localComponents,[key]:state}};
    report({type:'state',state:latestState});
  }
});
const resize = () => report({ type: 'height', height: Math.ceil(root.getBoundingClientRect().height + (errorBox.hidden ? 0 : errorBox.getBoundingClientRect().height) + 8) });
const fail = message => { errorBox.hidden = false; errorBox.textContent = message; report({ type: 'error', message }); resize(); };
function failWorker(message) {
  clearTimeout(watchdog);
  worker?.terminate();
  if (!view && payload.compiled.fallbackMarkdown) {
    root.textContent = payload.compiled.fallbackMarkdown;
    root.style.whiteSpace = 'pre-wrap';
  }
  fail(message);
}
const arm = () => {
  clearTimeout(watchdog);
  watchdog = setTimeout(() => failWorker('交互计算超时；源码已保留。'), 4000);
};
data.port1.onmessage = e => {
  const m = e.data;
  if (m.kind === 'snapshot') {
    clearTimeout(watchdog);
    if (m.error) fail(m.error.message);
    if (m.tree) {
      if (!view) view = mount(root, m.tree, { appData: payload.compiled.appData, onMissingComponent: tag => report({ type: 'missing', tag }), onEvent: (fnId, args) => {
        arm(); worker.postMessage({ __dilWorker: true, kind: 'trigger', fnId, args });
      } });
      else view.update(m.tree);
      scheduleLayout();
      document.body.dataset.ready = 'true';
      report({ type: 'ready' });
      resize();
    }
  } else if (m.kind === 'stateChanged') {
    latestState = {...latestState,...m.state,__localComponents:latestState.__localComponents};
    report({ type: 'state', state: latestState });
  } else if (m.kind === 'failure') {
    clearTimeout(watchdog); fail(m.error?.message || '渲染失败');
  }
};
try {
  workerUrl = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
  worker = new Worker(workerUrl, { name: 'chatgpt-dil-offline' });
  worker.addEventListener('error', event => {
    event.preventDefault();
    failWorker('当前环境无法运行 DIL 交互；源码已保留。');
  });
  data.port1.start(); control.port1.start();
  worker.postMessage({ __dilWorker: true, kind: 'initializeControl', protocolVersion: 1 }, [control.port2]);
  arm();
  worker.postMessage({ __dilWorker: true, kind: 'createRunner', protocolVersion: 1, runnerId: payload.token, compiledDil: payload.compiled.code, constants: payload.compiled.constants, appData: payload.compiled.appData, initialState: latestState }, [data.port2]);
} catch {
  failWorker('当前环境无法启动 DIL 交互；源码已保留。');
}
let previousWidth;
new ResizeObserver(([entry]) => {
  resize();
  const width = entry.contentRect.width;
  if (width !== previousWidth) {
    previousWidth = width;
    scheduleLayout();
  }
}).observe(root);
document.fonts.addEventListener('loadingdone', scheduleLayout);
window.addEventListener('pagehide', () => {
  if (layoutRequest) cancelAnimationFrame(layoutRequest);
  clearTimeout(watchdog);
  worker?.terminate();
  if (workerUrl) URL.revokeObjectURL(workerUrl);
});
