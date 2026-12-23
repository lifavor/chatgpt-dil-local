const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const bundle = fs.readFileSync('main.js', 'utf8');

function initializePlugin(isDesktopApp) {
  const module = { exports: {} };
  const obsidian = {
    Plugin: class {}, MarkdownRenderChild: class {}, PluginSettingTab: class {},
    Platform: { isDesktopApp },
  };
  vm.runInNewContext(bundle, {
    module, TextEncoder,
    require(name) {
      assert.equal(name, 'obsidian', `Unexpected native module at plugin startup: ${name}`);
      return obsidian;
    },
  });
  const plugin = new module.exports();
  const commands = [];
  const processors = [];
  plugin.loadData = async () => ({ settings: { exportFormats: ['svg'] }, imports: {}, states: {} });
  plugin.registerMarkdownCodeBlockProcessor = type => processors.push(type);
  plugin.addCommand = command => commands.push(command.id);
  plugin.addSettingTab = () => {};
  plugin.registerEvent = () => {};
  plugin.app = { vault: { on() {} }, workspace: { on() {}, onLayoutReady() {} } };
  return { plugin, commands, processors };
}

test('one release loads without native modules and registers export only on desktop', async () => {
  assert.equal(require('../manifest.json').isDesktopOnly, false);
  for (const isDesktopApp of [false, true]) {
    const { plugin, commands, processors } = initializePlugin(isDesktopApp);
    await plugin.onload();
    assert.deepEqual(processors, ['chatgpt-dil']);
    assert.ok(commands.includes('import-markdown'));
    assert.ok(commands.includes('convert-active'));
    assert.equal(commands.includes('export-diagrams'), isDesktopApp);
    assert.deepEqual(plugin.data.settings.exportFormats, ['svg']);
  }
});
