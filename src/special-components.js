import {parseLatex} from './math-expressions.js';
import {setSvgFontSize} from './formula-layout.js';

const svgNS='http://www.w3.org/2000/svg';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const fmt=n=>Number.isFinite(n)?Number(n.toFixed(3)).toString():'未定义';
function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;}
function svg(tag,attrs={},text){const n=document.createElementNS(svgNS,tag);for(const [k,v]of Object.entries(attrs))n.setAttribute(k,String(v));if(attrs['font-size']!=null)setSvgFontSize(n,attrs['font-size']);if(text!=null)n.textContent=text;return n;}
function shell(title){const n=el('section',null,'local-widget');n.append(el('strong',title));return n;}
function unsupported(name,detail,ctx){ctx.onMissingComponent?.(name);const node=shell('尚不支持的 '+name);node.append(el('p',detail));return {node,update(){}};}

export function installSpecialComponents(factories,{readState,writeState}) {
  factories.LearningViz=(props,ctx)=>{
    if(props.type_id!=='ABSOLUTE_VALUE_DISTANCE')return unsupported('LearningViz',`未知 type_id：${props.type_id}。原始参数已保留。`,ctx);
    const key='LearningViz:'+(props.__resolutionId||'absolute-distance');
    const initial=Number.isFinite(Number(props.initial_values?.x))?Number(props.initial_values.x):0;
    if(Math.abs(initial)>10000)return unsupported('LearningViz','初始值超出当前数轴范围，原始参数已保留。',ctx);
    let x=Number.isFinite(readState(key)?.x)?readState(key).x:initial;
    const limit=Math.min(10000,Math.max(6,Math.ceil(Math.abs(initial))+2));x=clamp(x,-limit,limit);
    const node=shell('绝对值：数轴位置与到零点的距离');
    const intro=el('p','拖动数轴上的点或滑块，观察位置 x 与距离 |x|。');
    const graph=svg('svg',{viewBox:'0 0 720 180',role:'img','aria-label':'绝对值交互数轴',class:'local-plot'});
    const slider=el('input');slider.type='range';slider.min=-limit;slider.max=limit;slider.step='0.1';slider.setAttribute('aria-label','数轴位置 x');
    const output=el('output',null,'local-value');output.setAttribute('aria-live','polite');
    const note=el('small','依据导出的 ABSOLUTE_VALUE_DISTANCE 参数在本地重建。外观与原网页可能不同。');
    node.append(intro,graph,slider,output,note);
    const px=v=>50+(v+limit)/(2*limit)*620;
    function draw(){
      slider.value=String(x);output.textContent=`x = ${fmt(x)}；|x| = ${fmt(Math.abs(x))}；到零点的距离 = ${fmt(Math.abs(x))}`;
      graph.replaceChildren();
      graph.append(svg('line',{x1:50,y1:58,x2:670,y2:58,stroke:'#8b93a2','stroke-width':2}));
      for(let i=0;i<=12;i++){const v=-limit+i*limit/6,p=px(v);graph.append(svg('line',{x1:p,y1:52,x2:p,y2:65,stroke:'#9ca3af'}),svg('text',{x:p,y:84,'text-anchor':'middle','font-size':12,fill:'#677080'},fmt(v)));}
      graph.append(svg('line',{x1:px(0),y1:58,x2:px(x),y2:58,stroke:'#4389d9','stroke-width':5}),svg('circle',{cx:px(x),cy:58,r:10,fill:'#4389d9'}),svg('text',{x:px(x),y:28,'text-anchor':'middle',fill:'#2463a7','font-size':15},'x = '+fmt(x)),svg('line',{x1:px(0),y1:122,x2:px(Math.abs(x)),y2:122,stroke:'#c48a32','stroke-width':5}),svg('circle',{cx:px(0),cy:122,r:4,fill:'#c48a32'}),svg('text',{x:360,y:158,'text-anchor':'middle',fill:'#926221','font-size':15},'距离 |x| = '+fmt(Math.abs(x))));
    }
    function change(value){x=Math.round(clamp(Number(value),-limit,limit)*10)/10;draw();writeState(key,{x});}
    slider.addEventListener('input',()=>change(slider.value));
    const fromPointer=e=>{const r=graph.getBoundingClientRect();change(((e.clientX-r.left)/r.width*720-50)/620*2*limit-limit);};
    graph.addEventListener('pointerdown',e=>{graph.setPointerCapture(e.pointerId);fromPointer(e);});
    graph.addEventListener('pointermove',e=>{if(graph.hasPointerCapture(e.pointerId))fromPointer(e);});
    graph.addEventListener('pointerup',e=>{if(graph.hasPointerCapture(e.pointerId))graph.releasePointerCapture(e.pointerId);});
    draw();return {node,update(){}};
  };

  factories.Graph=(props,ctx)=>{
    if(!Array.isArray(props.expressions)||props.expressions.length<1||props.expressions.length>12)return unsupported('Graph','表达式列表为空或数量超出支持范围。',ctx);
    let curves;
    try {curves=props.expressions.map((expr,i)=>{
      const compact=expr.latex.replace(/\s/g,'').replace(/^y=/,'');
      const label=compact===String.raw`x\frac{1+\operatorname{erf}(x/\sqrt{2})}{2}`?'GELU':/^(?:\\)?max\(0,x\)$/.test(compact)?'ReLU':'函数 '+(i+1);
      return {source:expr.latex,fn:parseLatex(expr.latex).evaluate,label,color:['#367fc6','#d38737','#46a77e','#ab64c5'][i%4]};
    });}
    catch(e){return unsupported('Graph','公式超出当前安全解析范围：'+e.message,ctx);}
    const key='Graph:'+(props.__resolutionId||'functions');
    const stored=readState(key);let range=Number.isFinite(stored?.range)?clamp(stored.range,0.05,10000):4;
    const node=shell('函数图：'+curves.map(c=>c.label).join(' / '));
    const graph=svg('svg',{viewBox:'0 0 720 340',role:'img','aria-label':'交互函数图',class:'local-plot'});
    const toolbar=el('div',null,'local-toolbar'),inspect=el('output',null,'local-value'),legend=el('div',null,'local-legend');
    const inspectSlider=el('input');inspectSlider.type='range';inspectSlider.setAttribute('aria-label','查看函数位置 x');
    const lines=svg('g'),crosshair=svg('g');graph.append(lines,crosshair);
    const note=el('small','按导出的公式离线采样绘制。移动指针或滑块查看数值；erf 使用数值近似。');
    node.append(toolbar,legend,graph,inspectSlider,inspect,note);
    for(const c of curves){const label=el('label'),check=el('input');check.type='checkbox';check.checked=stored?.visibility?.[c.source]!==false;c.visible=check.checked;check.setAttribute('aria-label','显示 '+c.label);label.style.color=c.color;label.append(check,document.createTextNode(c.label));label.title=c.source;legend.append(label);check.addEventListener('change',()=>{c.visible=check.checked;draw();save();});}
    function save(){writeState(key,{range,visibility:Object.fromEntries(curves.map(c=>[c.source,c.visible]))});}
    let yMin,yMax;
    const xPixel=x=>54+(x+range)/(2*range)*644;
    const yPixel=y=>300-(y-yMin)/(yMax-yMin)*272;
    function inspectAt(x){inspectSlider.value=String(x);crosshair.replaceChildren();const values=curves.filter(c=>c.visible).map(c=>({c,y:c.fn(x)}));inspect.textContent='x = '+fmt(x)+'；'+values.map(({c,y})=>c.label+' = '+fmt(y)).join('；');crosshair.append(svg('line',{x1:xPixel(x),y1:28,x2:xPixel(x),y2:300,stroke:'#a0a6b0','stroke-dasharray':'3 3'}));for(const {c,y}of values)if(Number.isFinite(y)&&y>=yMin&&y<=yMax)crosshair.append(svg('circle',{cx:xPixel(x),cy:yPixel(y),r:4,fill:c.color}));}
    function draw(){
      lines.replaceChildren();crosshair.replaceChildren();
      const samples=curves.filter(c=>c.visible).map(c=>({c,points:Array.from({length:401},(_,i)=>{const x=-range+2*range*i/400;return {x,y:c.fn(x)};})}));
      const ys=[0,...samples.flatMap(s=>s.points.map(p=>p.y).filter(y=>Number.isFinite(y)&&Math.abs(y)<1e12))];
      const lo=Math.min(...ys),hi=Math.max(...ys),pad=Math.max((hi-lo)*0.13,0.2);yMin=lo-pad;yMax=hi+pad;
      for(let i=0;i<=8;i++){const x=-range+2*range*i/8;lines.append(svg('line',{x1:xPixel(x),y1:28,x2:xPixel(x),y2:300,stroke:'#e5e7eb'}),svg('text',{x:xPixel(x),y:322,'text-anchor':'middle','font-size':11,fill:'#667080'},fmt(x)));}
      for(let i=0;i<=5;i++){const y=yMin+(yMax-yMin)*i/5;lines.append(svg('line',{x1:54,y1:yPixel(y),x2:698,y2:yPixel(y),stroke:'#e5e7eb'}),svg('text',{x:48,y:yPixel(y)+4,'text-anchor':'end','font-size':11,fill:'#667080'},fmt(y)));}
      lines.append(svg('line',{x1:xPixel(0),y1:28,x2:xPixel(0),y2:300,stroke:'#9199a5'}),svg('line',{x1:54,y1:yPixel(0),x2:698,y2:yPixel(0),stroke:'#9199a5'}));
      for(const {c,points}of samples){let d='',prev=null;for(const p of points){if(!Number.isFinite(p.y)||p.y<yMin||p.y>yMax){prev=null;continue;}const jump=prev&&Math.abs(yPixel(p.y)-yPixel(prev.y))>240;d+=(prev&&!jump?' L':' M')+xPixel(p.x).toFixed(2)+' '+yPixel(p.y).toFixed(2);prev=p;}lines.append(svg('path',{d,fill:'none',stroke:c.color,'stroke-width':2.8,'data-curve':c.label}));}
      inspectSlider.min=String(-range);inspectSlider.max=String(range);inspectSlider.step=String(range/200);node.dataset.range=String(range);inspectAt(0);
    }
    for(const [name,factor]of [['放大',1/1.5],['缩小',1.5],['重置',0]]){const button=el('button',name);button.type='button';toolbar.append(button);button.addEventListener('click',()=>{range=factor?clamp(range*factor,0.05,10000):4;draw();save();});}
    const inspectPointer = e => {const r=graph.getBoundingClientRect(),pixel=(e.clientX-r.left)/r.width*720;inspectAt(clamp((pixel-54)/644*2*range-range,-range,range));};
    graph.addEventListener('pointerdown', inspectPointer);
    graph.addEventListener('pointermove', inspectPointer);
    inspectSlider.addEventListener('input',()=>inspectAt(Number(inspectSlider.value)));
    draw();return {node,update(){}};
  };
}
