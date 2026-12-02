const { Plugin, MarkdownRenderChild, PluginSettingTab, Setting, Notice, TFile, normalizePath } = require('obsidian');
const crypto = require('node:crypto');
const { compile } = require('../vendor/compiler');
const { convertMarkdown } = require('./convert');
const BUNDLE = require('../frame-bundle.json');
const hash = s => crypto.createHash('sha256').update(s).digest('hex');
const inertJson = value => JSON.stringify(value).replace(/</g, '\\u003c');
const DEFAULTS = { autoImport: true, openConverted: true, importFolder: 'ChatGPT 导入' };

function frameHtml(source, state, token) {
  const c = compile(source);
  const payload = { compiled: { code: c.code, constants: c.constants, appData: c.appData }, state, token };
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; worker-src blob: data:; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'"><style>${BUNDLE.css}</style></head><body><div id="error" hidden></div><div id="root" class="dil-root"></div><script type="application/json" id="payload">${inertJson(payload)}</script><script type="application/json" id="worker-source">${inertJson(BUNDLE.worker)}</script><script>${BUNDLE.js.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
}

module.exports = class ChatGPTDil extends Plugin {
  async onload() {
    const stored = await this.loadData() || {};
    // Accept the 0.1.0 state-only store without losing an existing slider value.
    this.data = stored.settings ? stored : { settings: {...DEFAULTS}, states: stored, imports: {} };
    this.data.settings = {...DEFAULTS, ...this.data.settings};
    this.data.states ||= {}; this.data.imports ||= {};
    this.pending = new Map(); this.converting = new Set(); this.loaded = true;
    this.registerMarkdownCodeBlockProcessor('chatgpt-dil', (source, el, ctx) => this.renderBlock(source, el, ctx));
    this.addSettingTab(new DilSettings(this.app, this));
    this.addCommand({ id: 'import-markdown', name: 'Import ChatGPT Markdown / 导入 Markdown', callback: () => this.pickMarkdown() });
    this.addCommand({ id: 'convert-active', name: 'Convert current note / 转换当前笔记', checkCallback: checking => {
      const file = this.app.workspace.getActiveFile();
      if (!file || file.extension !== 'md') return false;
      if (!checking) void this.convertFile(file, true, true).catch(e => this.showError(e));
      return true;
    }});
    this.registerEvent(this.app.vault.on('create', file => { if (this.app.workspace.layoutReady) this.queueImport(file); }));
    this.registerEvent(this.app.vault.on('modify', file => { if (this.app.workspace.getActiveFile()?.path === file.path) this.queueImport(file); }));
    this.registerEvent(this.app.workspace.on('file-open', file => this.queueImport(file)));
    this.app.workspace.onLayoutReady(() => this.queueImport(this.app.workspace.getActiveFile()));
  }

  queueImport(file) {
    if (!this.loaded || !this.data.settings.autoImport || !(file instanceof TFile) || file.extension !== 'md') return;
    clearTimeout(this.pending.get(file.path));
    const timer = setTimeout(() => {
      this.pending.delete(file.path);
      if (this.loaded) void this.convertFile(file, this.data.settings.openConverted).catch(e => this.showError(e));
    }, 600);
    this.pending.set(file.path, timer);
  }

  async persist() { await this.saveData(this.data); }
  showError(e) { console.error('ChatGPT DIL Local', e); new Notice('ChatGPT DIL: ' + (e.message || String(e))); }

  async convertFile(file, open = false, explicit = false) {
    if (this.converting.has(file.path)) return;
    this.converting.add(file.path);
    try {
      const original = await this.app.vault.read(file);
      if (/^---\r?\n[\s\S]*?^chatgpt_dil_generated: true\s*$/m.test(original)) return;
      const sourceHash = hash(original);
      const prev = this.data.imports[file.path];
      if (prev?.sourceHash === sourceHash && prev.formatVersion === 2) {
        const existing = this.app.vault.getAbstractFileByPath(prev.output);
        if (existing instanceof TFile) { if (open) await this.app.workspace.getLeaf(false).openFile(existing, {state:{mode:'preview'}}); return existing; }
      }
      const result = convertMarkdown(original);
      if (!result.blocks && !result.transformed) { if (explicit) new Notice('未发现未转换的 DIL 图表。已转换的 chatgpt-dil 代码块可直接查看。'); return; }
      let markdown = result.markdown;
      // Some exporters include attachment names only. Embed an image only when
      // its actual local file exists next to the note, avoiding broken guesses.
      let missingAttachments=0;
      markdown = markdown.replace(/^(> ?)?(?:📎 )?Attachment: (.+?\.(?:png|jpe?g|gif|webp|svg)) \([^\n]*\)\s*$/gim, (line, quote, name) => {
        const dest = this.app.vault.getAbstractFileByPath(normalizePath((file.parent?.path || '') + '/' + name));
        if (!(dest instanceof TFile)) missingAttachments++;
        return dest instanceof TFile ? line + '\n\n![[' + name + ']]\n' : line;
      });
      const imagePlaceholders=(original.match(/🖼️\s*\[Image\]/g)||[]).length;
      const warning=missingAttachments||imagePlaceholders ? `> [!warning] 图片未完整导出\n> 发现 ${missingAttachments} 个缺少本地文件的图片附件、${imagePlaceholders} 个仅有占位标记的生成图片。Markdown 没有携带实际图像，请另行下载；这些图片尚未恢复。\n\n` : '';
      const content = `---\nchatgpt_dil_generated: true\nchatgpt_dil_source: ${JSON.stringify(file.path)}\n---\n\n> [!info] ChatGPT 本地交互归档\n> 已识别 ${result.blocks} 个 DIL 图块。原始 Markdown 保留在 [[${file.path.replace(/\.md$/,'')}]]；兼容渲染的外观可能与官网不同。\n\n` + warning + markdown;
      let output;
      const existing = prev && this.app.vault.getAbstractFileByPath(prev.output);
      if (existing instanceof TFile && hash(await this.app.vault.read(existing)) === prev.outputHash) {
        await this.app.vault.modify(existing, content); output = existing;
      } else {
        const stem = (file.parent?.path ? file.parent.path + '/' : '') + file.basename + ' · DIL';
        let name = stem + '.md', n = 2;
        while (this.app.vault.getAbstractFileByPath(name)) name = stem + ' ' + n++ + '.md';
        output = await this.app.vault.create(normalizePath(name), content);
      }
      this.data.imports[file.path] = {sourceHash, output: output.path, outputHash: hash(content), formatVersion:2};
      await this.persist();
      new Notice(`已识别 ${result.blocks} 个 DIL 图块：${output.basename}`);
      if (open) await this.app.workspace.getLeaf(false).openFile(output, {state:{mode:'preview'}});
      return output;
    } finally { this.converting.delete(file.path); }
  }

  pickMarkdown() {
    const input = document.createElement('input'); input.type = 'file'; input.accept = '.md,.markdown,text/markdown'; input.multiple = true;
    input.addEventListener('change', () => {
      void (async () => {
        const folder = normalizePath(this.data.settings.importFolder.trim() || 'ChatGPT 导入');
        if (folder.startsWith('/') || folder.split('/').includes('..') || folder.split('/').some(p => p.startsWith('.'))) throw new Error('请选择仓库内的普通导入文件夹。');
        let partial = '';
        for (const part of folder.split('/')) { partial = partial ? partial + '/' + part : part; if (!this.app.vault.getAbstractFileByPath(partial)) await this.app.vault.createFolder(partial); }
        for (const selected of Array.from(input.files || [])) {
          const content = await selected.text();
          const stem = selected.name.replace(/\.(md|markdown)$/i, '').replace(/[\\/:*?"<>|]/g, '-') || 'ChatGPT';
          let name = folder + '/' + stem + '.md', n = 2;
          while (this.app.vault.getAbstractFileByPath(name)) name = folder + '/' + stem + ' ' + n++ + '.md';
          const file = await this.app.vault.create(name, content);
          const converted = await this.convertFile(file, true, true);
          if (!converted) await this.app.workspace.getLeaf(false).openFile(file);
        }
      })().catch(e => this.showError(e));
    }, {once:true});
    input.click();
  }

  renderBlock(source, el, ctx) {
    const key = hash(source), missing = new Set();
    let token,frame,height=220;
    const hostWindow = el.ownerDocument.defaultView;
    const workspace = this.app.workspace;
    const syncTheme = () => {
      if (!frame) return;
      const styles = hostWindow.getComputedStyle(el);
      frame.contentWindow?.postMessage({
        channel: 'obsidian-chatgpt-dil-theme',
        token,
        colors: {
          text: styles.getPropertyValue('--text-normal').trim(),
          'text-secondary': styles.getPropertyValue('--text-muted').trim(),
          'text-tertiary': styles.getPropertyValue('--text-faint').trim(),
        },
      }, '*');
    };
    const themeChanged = workspace.on('css-change', syncTheme);
    const themeObserver = new hostWindow.MutationObserver(syncTheme);
    const status = el.createEl('div', {cls:'chatgpt-dil-status', text:'正在本地渲染交互图…'});
    const handler = e => {
      const m = e.data;
      if (!frame || e.source !== frame.contentWindow || m?.channel !== 'obsidian-chatgpt-dil' || m.token !== token) return;
      if (m.type === 'height' && Number.isFinite(m.height)) { height=Math.min(5000, Math.max(60, m.height + 6));frame.style.height=height+'px';el.style.minHeight=height+'px'; }
      if (m.type === 'ready') {
        syncTheme();
        status.hidden = missing.size === 0;
      }
      if (m.type === 'state' && m.state && typeof m.state === 'object') {
        this.data.states[key] = m.state;
        clearTimeout(this.saveTimer); this.saveTimer = setTimeout(() => { void this.persist().catch(e=>console.error(e)); }, 400);
      }
      if (m.type === 'missing') { missing.add(m.tag); status.hidden=false; status.textContent='尚不支持的组件：' + [...missing].join('、') + '。源码仍保留在代码块中。'; }
      if (m.type === 'error') { status.hidden=false; status.className='chatgpt-dil-error'; status.textContent='渲染失败：' + m.message; }
    };
    hostWindow.addEventListener('message', handler);
    el.style.minHeight=height+'px';
    const observer=new IntersectionObserver(entries=>{
      for (const entry of entries) {
        if (entry.isIntersecting && !frame) {
          token=crypto.randomBytes(16).toString('hex');
          frame=el.createEl('iframe',{cls:'chatgpt-dil-frame',attr:{sandbox:'allow-scripts',title:'ChatGPT 离线交互图',referrerpolicy:'no-referrer'}});
          frame.style.height=height+'px';el.insertBefore(frame,status);
          missing.clear();status.hidden=false;status.textContent='正在本地渲染交互图…';
          try {
            frame.addEventListener('load', syncTheme, {once:true});
            frame.srcdoc=frameHtml(source, this.data.states[key], token);
            const options = { attributes: true, attributeFilter: ['class'] };
            themeObserver.observe(el.ownerDocument.body, options);
            themeObserver.observe(el.ownerDocument.documentElement, options);
          }
          catch(e) { status.textContent='无法编译图表：'+e.message;status.className='chatgpt-dil-error'; }
        } else if (!entry.isIntersecting && frame) {
          themeObserver.disconnect();
          frame.remove();frame=null;status.hidden=true;
        }
      }
    },{rootMargin:'500px'});
    observer.observe(el);
    class Lifetime extends MarkdownRenderChild {
      onunload() {
        observer.disconnect();
        themeObserver.disconnect();
        workspace.offref(themeChanged);
        hostWindow.removeEventListener('message', handler);
        frame?.remove();
        frame = null;
      }
    }
    ctx.addChild(new Lifetime(el));
  }

  onunload() {
    this.loaded=false; clearTimeout(this.saveTimer);
    for (const timer of this.pending.values()) clearTimeout(timer);
    void this.persist().catch(e => console.error(e));
  }
};

class DilSettings extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin=plugin; }
  display() {
    const el=this.containerEl; el.empty();
    el.createEl('p',{text:'导入或打开包含 DIL 标签的 Markdown 后，自动生成并打开同目录的「· DIL」笔记。原文件保留；已手动编辑的生成笔记不会被覆盖。图片需随 Markdown 一起放入仓库。'});
    new Setting(el).setName('自动识别导入的 Markdown').setDesc('处理新导入或打开的笔记，不批量改写已有仓库。').addToggle(t=>t.setValue(this.plugin.data.settings.autoImport).onChange(async v=>{this.plugin.data.settings.autoImport=v;await this.plugin.persist();}));
    new Setting(el).setName('自动打开交互版').addToggle(t=>t.setValue(this.plugin.data.settings.openConverted).onChange(async v=>{this.plugin.data.settings.openConverted=v;await this.plugin.persist();}));
    new Setting(el).setName('文件选择器的导入文件夹').setDesc('相对于当前仓库。直接拖入仓库的文件仍保存在其原目录。').addText(t=>t.setValue(this.plugin.data.settings.importFolder).onChange(async v=>{this.plugin.data.settings.importFolder=v;await this.plugin.persist();}));
  }
}
