'use strict';

// A deliberately bounded mathematical grammar. No JavaScript evaluation,
// property access, assignments, or user-defined functions are supported.
function erf(x) {
  if (x === 0) return 0;
  const sign=x<0?-1:1, a=Math.abs(x), t=1/(1+0.3275911*a);
  return sign*(1-(((((1.061405429*t-1.453152027)*t+1.421413741)*t-0.284496736)*t+0.254829592)*t)*Math.exp(-a*a));
}
const FUNCTIONS = {
  erf:{arity:1, fn:erf}, sqrt:{arity:1,fn:Math.sqrt}, abs:{arity:1,fn:Math.abs},
  sin:{arity:1,fn:Math.sin}, cos:{arity:1,fn:Math.cos}, tan:{arity:1,fn:Math.tan},
  exp:{arity:1,fn:Math.exp}, ln:{arity:1,fn:Math.log}, log:{arity:1,fn:Math.log},
  max:{arity:2,fn:Math.max}, min:{arity:2,fn:Math.min}
};
function parseLatex(latex) {
  if (typeof latex!=='string'||latex.length>4096) throw new Error('公式为空或过长');
  let text=latex.trim().replace(/^y\s*=\s*/,'').replace(/\\(?:left|right)\b/g,'')
    .replace(/\\operatorname\{([a-z]+)\}/g,'$1').replace(/\\(?:cdot|times)\b/g,'*').replace(/\\[,!;]/g,'');
  if (text.includes('=')) throw new Error('仅支持 y=f(x) 形式的函数');
  const tokens=[];
  while (text.length) {
    const ws=/^\s+/.exec(text);if(ws){text=text.slice(ws[0].length);continue;}
    const m=/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|^\\[a-zA-Z]+|^[a-zA-Z]+|^[+\-*/^(){},]/.exec(text);
    if(!m)throw new Error('不支持的公式字符');
    tokens.push(m[0].replace(/^\\/,''));text=text.slice(m[0].length);
    if(tokens.length>256)throw new Error('公式过于复杂');
  }
  let at=0,depth=0;
  const take=expected=>{const t=tokens[at++];if(expected&&t!==expected)throw new Error('公式括号或参数不匹配');return t;};
  function group() {
    const open=take();if(open!=='('&&open!=='{')throw new Error('需要公式分组');
    const value=add();take(open==='('?')':'}');return value;
  }
  function primary() {
    if(++depth>48)throw new Error('公式嵌套过深');
    try {
      const t=tokens[at];
      if(t==='('||t==='{')return group();
      take();
      if(t==='x')return {type:'x'};
      if(t==='pi'||t==='e')return {type:'number',value:t==='pi'?Math.PI:Math.E};
      if(t&&/^(?:\d|\.)/.test(t)){const n=Number(t);if(!Number.isFinite(n))throw new Error('非法数字');return {type:'number',value:n};}
      if(t==='frac'){const a=group(),b=group();return {type:'binary',op:'/',a,b};}
      if(Object.hasOwn(FUNCTIONS,t)){
        const args=[];
        if(tokens[at]==='('){take('(');args.push(add());while(tokens[at]===','){take(',');args.push(add());}take(')');}
        else if(tokens[at]==='{')args.push(group());
        else args.push(unary());
        if(args.length!==FUNCTIONS[t].arity)throw new Error('函数参数数量不支持');
        return {type:'call',name:t,args};
      }
      throw new Error('不支持的公式名称：'+String(t));
    } finally {depth--;}
  }
  function power(){let a=primary();if(tokens[at]==='^'){take('^');a={type:'binary',op:'^',a,b:unary()};}return a;}
  function unary(){if(tokens[at]==='+'||tokens[at]==='-'){const op=take();return {type:'unary',op,a:unary()};}return power();}
  const beginsPrimary=t=>t==='('||t==='{'||t==='x'||t==='pi'||t==='e'||t==='frac'||Object.hasOwn(FUNCTIONS,t)||/^\d|^\./.test(t||'');
  function multiply(){let a=unary();while(tokens[at]==='*'||tokens[at]==='/'||beginsPrimary(tokens[at])){const op=tokens[at]==='*'||tokens[at]==='/'?take():'*';a={type:'binary',op,a,b:unary()};}return a;}
  function add(){let a=multiply();while(tokens[at]==='+'||tokens[at]==='-'){const op=take();a={type:'binary',op,a,b:multiply()};}return a;}
  const ast=add();if(at!==tokens.length)throw new Error('公式存在未解析部分');
  function value(node,x){
    if(node.type==='x')return x;if(node.type==='number')return node.value;
    if(node.type==='unary')return (node.op==='-'?-1:1)*value(node.a,x);
    if(node.type==='call')return FUNCTIONS[node.name].fn(...node.args.map(n=>value(n,x)));
    const a=value(node.a,x),b=value(node.b,x);
    return node.op==='+'?a+b:node.op==='-'?a-b:node.op==='*'?a*b:node.op==='/'?a/b:a**b;
  }
  return {ast, evaluate:x=>{if(!Number.isFinite(x))return NaN;return value(ast,x);}};
}
module.exports={parseLatex,erf};
