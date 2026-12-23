const {test}=require('node:test');
const assert=require('node:assert/strict');
const Module=require('node:module');
const load=Module._load;
Module._load=function(id,...args){if(id==='obsidian')return {Plugin:class{},MarkdownRenderChild:class{},PluginSettingTab:class{}};return load.call(this,id,...args);};
const Plugin=require('../main.js');Module._load=load;

test('scrolling away releases the frame; returning creates a fresh frame seeded with saved widget state',()=>{
  const listeners=new Set(), workspaceEvents=new Map(), messages=[];
  let observer,life,themeObserver;
  let dark=true;
  let colors={'--text-normal':'#eee','--text-muted':'#aaa','--text-faint':'#888'};
  const hostWindow={
    addEventListener:(type,fn)=>listeners.add(fn),
    removeEventListener:(type,fn)=>listeners.delete(fn),
    getComputedStyle:()=>({getPropertyValue:key=>colors[key]}),
    MutationObserver:class {constructor(fn){this.callback=fn;themeObserver=this;}observe(){}disconnect(){this.closed=true;}},
  };
  global.IntersectionObserver=class {constructor(fn){this.callback=fn;observer=this;}observe(){}disconnect(){this.closed=true;}};
  const elements=[];
  const el={style:{},ownerDocument:{defaultView:hostWindow,body:{classList:{contains:name=>name==='theme-dark'&&dark}},documentElement:{}},createEl(tag){
    const n={tag,style:{},contentWindow:{postMessage(message){messages.push(message);}},addEventListener(){},remove(){this.removed=true;}};
    elements.push(n);return n;
  },insertBefore(){}};
  const p=new Plugin();p.data={states:{},settings:{formulaOverflow:'scroll',formulaScaleScope:'formula'}};p.persist=async()=>{};
  p.app={workspace:{on(type,fn){workspaceEvents.set(type,fn);return type;},offref(type){workspaceEvents.delete(type);}}};
  p.renderBlock('<LearningViz type_id="ABSOLUTE_VALUE_DISTANCE" initial_values={{"x":-3}}/>',el,{addChild:c=>{life=c;}});
  assert.equal(elements.filter(n=>n.tag==='iframe').length,0);
  observer.callback([{isIntersecting:true}]);const first=elements.find(n=>n.tag==='iframe');
  const payload=frame=>JSON.parse(/id="payload">([\s\S]*?)<\/script>/.exec(frame.srcdoc)[1]);
  const firstPayload=payload(first);const state={__localComponents:{numberLine:{x:2.5}}};
  assert.deepEqual(firstPayload.formulaLayout,{overflow:'scroll',scope:'formula'});
  assert.deepEqual(firstPayload.icons,{});
  assert.deepEqual(firstPayload.theme,{dark:true,colors:{text:'#eee','text-secondary':'#aaa','text-tertiary':'#888'}});
  for(const fn of listeners)fn({source:first.contentWindow,data:{channel:'obsidian-chatgpt-dil',token:firstPayload.token,type:'ready'}});
  assert.deepEqual(messages.at(-1),{channel:'obsidian-chatgpt-dil-theme',token:firstPayload.token,theme:firstPayload.theme});
  dark=false;
  colors={'--text-normal':'#222','--text-muted':'#555','--text-faint':'#777'};
  themeObserver.callback();
  assert.deepEqual(messages.at(-1).theme,{dark:false,colors:{text:'#222','text-secondary':'#555','text-tertiary':'#777'}});
  p.data.settings.formulaOverflow='scale';
  p.data.settings.formulaScaleScope='block-formulas';
  workspaceEvents.get('chatgpt-dil-local:formula-layout-changed')();
  assert.deepEqual(messages.at(-1),{channel:'obsidian-chatgpt-dil-formula-layout',token:firstPayload.token,formulaLayout:{overflow:'scale',scope:'block-formulas'}});
  for(const fn of listeners)fn({source:first.contentWindow,data:{channel:'obsidian-chatgpt-dil',token:firstPayload.token,type:'state',state}});
  observer.callback([{isIntersecting:false}]);assert.equal(first.removed,true);
  observer.callback([{isIntersecting:true}]);const second=elements.filter(n=>n.tag==='iframe')[1];
  assert.notEqual(first,second);assert.notEqual(payload(second).token,firstPayload.token);assert.deepEqual(payload(second).state,state);
  assert.equal(payload(second).theme.dark,false);
  assert.deepEqual(payload(second).formulaLayout,{overflow:'scale',scope:'block-formulas'});
  workspaceEvents.get('css-change')();
  assert.equal(messages.at(-1).token,payload(second).token);
  for(const fn of listeners)fn({source:first.contentWindow,data:{channel:'obsidian-chatgpt-dil',token:firstPayload.token,type:'state',state:{stale:true}}});
  assert.deepEqual(Object.values(p.data.states)[0],state);
  life.onunload();clearTimeout(p.saveTimer);assert.equal(observer.closed,true);assert.equal(second.removed,true);assert.equal(listeners.size,0);
  assert.equal(workspaceEvents.size,0);assert.equal(themeObserver.closed,true);
});
