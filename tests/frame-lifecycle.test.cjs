const {test}=require('node:test');
const assert=require('node:assert/strict');
const Module=require('node:module');
const load=Module._load;
Module._load=function(id,...args){if(id==='obsidian')return {Plugin:class{},MarkdownRenderChild:class{},PluginSettingTab:class{}};return load.call(this,id,...args);};
const Plugin=require('../main.js');Module._load=load;

test('scrolling away releases the frame; returning creates a fresh frame seeded with saved widget state',()=>{
  const listeners=new Set();let observer,life;
  global.window={addEventListener:(type,fn)=>listeners.add(fn),removeEventListener:(type,fn)=>listeners.delete(fn)};
  global.IntersectionObserver=class {constructor(fn){this.callback=fn;observer=this;}observe(){}disconnect(){this.closed=true;}};
  const elements=[];
  const el={style:{},createEl(tag){const n={tag,style:{},contentWindow:{},remove(){this.removed=true;}};elements.push(n);return n;},insertBefore(){}};
  const p=new Plugin();p.data={states:{}};p.persist=async()=>{};
  p.renderBlock('<LearningViz type_id="ABSOLUTE_VALUE_DISTANCE" initial_values={{"x":-3}}/>',el,{addChild:c=>{life=c;}});
  assert.equal(elements.filter(n=>n.tag==='iframe').length,0);
  observer.callback([{isIntersecting:true}]);const first=elements.find(n=>n.tag==='iframe');
  const payload=frame=>JSON.parse(/id="payload">([\s\S]*?)<\/script>/.exec(frame.srcdoc)[1]);
  const firstPayload=payload(first);const state={__localComponents:{numberLine:{x:2.5}}};
  for(const fn of listeners)fn({source:first.contentWindow,data:{channel:'obsidian-chatgpt-dil',token:firstPayload.token,type:'state',state}});
  observer.callback([{isIntersecting:false}]);assert.equal(first.removed,true);
  observer.callback([{isIntersecting:true}]);const second=elements.filter(n=>n.tag==='iframe')[1];
  assert.notEqual(first,second);assert.notEqual(payload(second).token,firstPayload.token);assert.deepEqual(payload(second).state,state);
  for(const fn of listeners)fn({source:first.contentWindow,data:{channel:'obsidian-chatgpt-dil',token:firstPayload.token,type:'state',state:{stale:true}}});
  assert.deepEqual(Object.values(p.data.states)[0],state);
  life.onunload();clearTimeout(p.saveTimer);assert.equal(observer.closed,true);assert.equal(second.removed,true);assert.equal(listeners.size,0);
});
