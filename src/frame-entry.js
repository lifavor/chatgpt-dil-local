import { mount, FACTORIES } from '../vendor/renderer/index.js';
import katex from 'katex';
import {installSpecialComponents} from './special-components.js';

// Extend the MIT replica with the equation and SVG vocabulary in this archive.
FACTORIES.math = (props) => {
  const node = document.createElement('span');
  function update(p) {
    node.setAttribute('data-d-component', 'math');
    katex.render(String(p.value ?? ''), node, { throwOnError: false, displayMode: !p.inline, trust: false });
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
const root = document.getElementById('root');
window.addEventListener('message', event => {
  const theme = event.data;
  if (event.source !== parent || theme?.channel !== 'obsidian-chatgpt-dil-theme' || theme.token !== payload.token) return;
  for (const name of ['text', 'text-secondary', 'text-tertiary']) {
    const color = theme.colors?.[name];
    const property = '--dil-' + name;
    if (typeof color === 'string' && CSS.supports('color', color)) root.style.setProperty(property, color);
    else root.style.removeProperty(property);
  }
});
const errorBox = document.getElementById('error');
const workerSource = JSON.parse(document.getElementById('worker-source').textContent);
const workerUrl = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
const worker = new Worker(workerUrl, { name: 'chatgpt-dil-offline' });
const data = new MessageChannel();
const control = new MessageChannel();
let view;
let watchdog;
let latestState = payload.state || {};
let firstSnapshot = false;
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
const arm = () => { clearTimeout(watchdog); watchdog = setTimeout(() => { worker.terminate(); fail('交互计算超时；源码已保留。'); }, 4000); };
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
      firstSnapshot = true;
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
data.port1.start(); control.port1.start();
worker.postMessage({ __dilWorker: true, kind: 'initializeControl', protocolVersion: 1 }, [control.port2]);
arm();
worker.postMessage({ __dilWorker: true, kind: 'createRunner', protocolVersion: 1, runnerId: payload.token, compiledDil: payload.compiled.code, constants: payload.compiled.constants, appData: payload.compiled.appData, initialState: latestState }, [data.port2]);
new ResizeObserver(resize).observe(root);
window.addEventListener('pagehide', () => { clearTimeout(watchdog); worker.terminate(); URL.revokeObjectURL(workerUrl); });
