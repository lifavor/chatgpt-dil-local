const {test} = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
class TFile { constructor(path) { this.path=path;this.extension='md';this.basename=path.split('/').pop().replace(/\.md$/,'');this.parent={path:path.includes('/')?path.slice(0,path.lastIndexOf('/')):''}; } }
const originalLoad=Module._load;
Module._load=function(id,...args){ if(id==='obsidian') return {Plugin:class{},MarkdownRenderChild:class{},PluginSettingTab:class{},Setting:class{},Notice:class{},TFile,normalizePath:s=>s.replace(/^\//,'').replace(/\/+/g,'/')};return originalLoad.call(this,id,...args); };
const Plugin=require('../main.js');Module._load=originalLoad;
function setup() {
  const files=new Map(), contents=new Map(), opened=[];
  const vault={
    read:async file=>contents.get(file.path),
    getAbstractFileByPath:path=>files.get(path),
    create:async(path,content)=>{assert.ok(!files.has(path));const f=new TFile(path);files.set(path,f);contents.set(path,content);return f;},
    modify:async(file,content)=>{contents.set(file.path,content);}
  };
  const p=new Plugin();p.data={settings:{},states:{},imports:{}};p.converting=new Set();p.persist=async()=>{};
  p.app={vault,workspace:{getLeaf:()=>({openFile:async f=>opened.push(f.path)})}};
  return {p,vault,contents,opened};
}
test('raw file import preserves source and relative links, opens generated note and deduplicates',async()=>{
  const {p,vault,contents,opened}=setup();
  const source='![local](assets/example.png)\n\n<box><text>移动端 🧪</text></box>';
  const raw=await vault.create('imports/raw.md',source);
  const out=await p.convertFile(raw,true);
  assert.equal(contents.get(raw.path),source);assert.equal(out.path,'imports/raw · DIL.md');
  assert.match(contents.get(out.path),/!\[local\]\(assets\/example.png\)/);
  assert.equal(p.data.imports[raw.path].sourceHash,createHash('sha256').update(source).digest('hex'));
  assert.equal(p.data.imports[raw.path].outputHash,createHash('sha256').update(contents.get(out.path)).digest('hex'));
  assert.deepEqual(opened,[out.path]);
  assert.equal((await p.convertFile(raw,true)).path,out.path);assert.equal(contents.size,2);
});
test('source changes update only unedited generated output',async()=>{
  const {p,vault,contents}=setup();const raw=await vault.create('raw.md','<box>one</box>');
  const out=await p.convertFile(raw);
  await vault.modify(raw,'<box>two</box>');assert.equal((await p.convertFile(raw)).path,out.path);
  assert.match(contents.get(out.path),/<box>two<\/box>/);
  await vault.modify(out,contents.get(out.path)+'\nMy annotation');
  await vault.modify(raw,'<box>three</box>');const next=await p.convertFile(raw);
  assert.notEqual(next.path,out.path);assert.match(contents.get(out.path),/My annotation/);assert.match(contents.get(next.path),/<box>three<\/box>/);
});
test('generated files do not trigger conversion loops and ordinary notes are unchanged',async()=>{
  const {p,vault,contents}=setup();const raw=await vault.create('raw.md',fs.readFileSync('demo/example.md','utf8'));
  const out=await p.convertFile(raw);assert.equal(await p.convertFile(out),undefined);
  const plain=await vault.create('plain.md','# Ordinary\n\nNo diagrams here.');assert.equal(await p.convertFile(plain),undefined);assert.equal(contents.size,3);
});
test('missing uploaded and generated images produce an explicit archive warning',async()=>{
  const {p,vault,contents}=setup();const raw=await vault.create('raw.md','> 📎 Attachment: missing.png (1 KB)\n\n> 🖼️ [Image]\n\n<box>Example</box>');
  const out=await p.convertFile(raw);assert.match(contents.get(out.path),/发现 1 个缺少本地文件的图片附件、1 个仅有占位标记的生成图片/);
});
