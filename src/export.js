const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const MIN_WIDTH = 900;
const MAX_WIDTH = 2400;
const MAX_HEIGHT = 12000;

function safeStem(name) {
  const stem = [...name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')].slice(0, 90).join('').replace(/[ .]+$/, '');
  return stem || 'DIL';
}

async function writeNew(file, data) {
  const handle = await fs.open(file, 'wx');
  try {
    await handle.writeFile(data);
    await handle.close();
  } catch (error) {
    await handle.close().catch(() => {});
    await fs.unlink(file).catch(() => {});
    throw error;
  }
}

async function writePair(folder, name, html, png) {
  const stem = safeStem(name);
  for (let attempt = 1; ; attempt++) {
    const base = path.join(folder, attempt === 1 ? stem : `${stem} (${attempt})`);
    const htmlPath = base + '.html';
    try {
      await writeNew(htmlPath, html);
    } catch (error) {
      if (error.code === 'EEXIST') continue;
      throw error;
    }
    try {
      await writeNew(base + '.png', png);
      return;
    } catch (error) {
      await fs.unlink(htmlPath);
      if (error.code !== 'EEXIST') throw error;
    }
  }
}

// Runs in a dedicated renderer. No note content or paths are interpolated into this script.
const READ_LAYOUT = `(async () => {
  await document.fonts.ready;
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const root = document.querySelector('#root');
  const error = document.querySelector('#error');
  const overflow = Math.max(0, document.documentElement.scrollWidth - innerWidth,
    ...Array.from(root.querySelectorAll('.dil-formula-scroll'), formula => formula.scrollWidth - formula.clientWidth));
  return {
    width: innerWidth, height: Math.ceil(root.getBoundingClientRect().bottom + 4),
    viewportHeight: innerHeight, overflow,
    ready: document.body.dataset.ready === 'true',
    error: error.hidden ? '' : error.textContent
  };
})()`;

async function capturePng(window, sourceFile) {
  window.setContentSize(MIN_WIDTH, 480);
  await window.loadFile(sourceFile);
  const deadline = Date.now() + 12000;
  let layout;
  do {
    layout = await window.webContents.executeJavaScript(READ_LAYOUT);
    if (layout.error) throw new Error(layout.error);
  } while (!layout.ready && Date.now() < deadline);
  if (!layout.ready) throw new Error('等待 DIL 图渲染超时。');

  while (layout.overflow > 1 && layout.width < MAX_WIDTH) {
    const nextWidth = Math.min(MAX_WIDTH, layout.width + Math.max(200, layout.overflow * 2));
    window.setContentSize(nextWidth, 480);
    const reflow = await window.webContents.executeJavaScript(READ_LAYOUT);
    if (reflow.width <= layout.width) break;
    layout = reflow;
  }
  if (layout.overflow > 1) throw new Error('图表太宽，无法完整截图。');
  if (layout.height > MAX_HEIGHT) throw new Error('图表太高，无法完整截图。');
  window.setContentSize(layout.width, layout.height);
  layout = await window.webContents.executeJavaScript(READ_LAYOUT);
  if (layout.height > layout.viewportHeight + 1) {
    window.setContentSize(layout.width, layout.height);
    layout = await window.webContents.executeJavaScript(READ_LAYOUT);
  }
  if (layout.height > layout.viewportHeight + 1) throw new Error('图表超过本机可截图的高度。');
  const image = await window.webContents.capturePage(
    { x: 0, y: 0, width: layout.width, height: Math.min(layout.height, layout.viewportHeight) },
    { stayHidden: true });
  if (image.isEmpty()) throw new Error('未能生成 PNG 图像。');
  return image.toPNG();
}

async function exportDiagrams({ remote, blocks, basename, defaultPath, renderHtml, progress, isActive }) {
  const selection = await remote.dialog.showOpenDialog(remote.getCurrentWindow(), {
    title: '选择 DIL 图导出文件夹', properties: ['openDirectory', 'createDirectory'], defaultPath,
  });
  if (selection.canceled || !selection.filePaths[0] || !isActive()) return null;

  const folder = selection.filePaths[0];
  const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'obsidian-dil-'));
  const sourceFile = path.join(scratch, 'diagram.html');
  const failures = [];
  let count = 0, window;
  try {
    window = new remote.BrowserWindow({
      show: false, useContentSize: true, enableLargerThanScreen: true,
      width: MIN_WIDTH, height: 480,
      webPreferences: {
        sandbox: true, nodeIntegration: false, contextIsolation: true,
        backgroundThrottling: false, offscreen: true,
      },
    });
    for (const [index, source] of blocks.entries()) {
      if (!isActive()) break;
      progress(index + 1, blocks.length);
      const order = String(index + 1).padStart(String(blocks.length).length, '0');
      const name = `${basename} - DIL ${order}`;
      try {
        const html = renderHtml(source, name);
        await fs.writeFile(sourceFile, html);
        const png = await capturePng(window, sourceFile);
        if (!isActive()) break;
        await writePair(folder, name, html, png);
        count++;
      } catch (error) {
        failures.push({ order, message: error.message || String(error) });
      }
    }
    return { count, failures, folder };
  } finally {
    try {
      window?.destroy();
    } finally {
      await fs.unlink(sourceFile).catch(error => { if (error.code !== 'ENOENT') throw error; });
      await fs.rmdir(scratch);
    }
  }
}

module.exports = { exportDiagrams, writePair };
