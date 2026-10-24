const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parseLatex,erf}=require('../src/math-expressions');
test('the exported GELU and ReLU formulas retain their numerical meaning',()=>{
  const gelu=parseLatex(String.raw`y=x\frac{1+\operatorname{erf}(x/\sqrt{2})}{2}`).evaluate;
  const relu=parseLatex(String.raw`y=\max(0,x)`).evaluate;
  for(const [x,expected]of [[-3,-0.004049694],[-1,-0.158655254],[0,0],[1,0.841344746],[3,2.995950306]])assert.ok(Math.abs(gelu(x)-expected)<3e-7);
  assert.equal(relu(-1),0);assert.equal(relu(3),3);
  assert.ok(Math.abs(erf(1)-0.84270079295)<2e-7);assert.equal(erf(0),0);
});
test('mathematical precedence, implicit multiplication and groups',()=>{
  for(const [source,x,y]of [['y=-x^2',3,-9],['y=2x+1',2,5],['y=2^{3^2}',0,512],[String.raw`y=\frac{1}{1+x^2}`,2,0.2],[String.raw`y=\sqrt{x}`,9,3]])assert.equal(parseLatex(source).evaluate(x),y);
});
test('JavaScript, assignments and unknown functions are rejected rather than evaluated',()=>{
  for(const source of ['y=fetch(x)','y=globalThis','y=x.constructor','y=Function(x)','y=(x=2)','y=constructor(x)','y=process.exit(0)',String.raw`y=\int x dx`])assert.throws(()=>parseLatex(source));
  assert.throws(()=>parseLatex('('.repeat(60)+'x'+')'.repeat(60)));
  assert.throws(()=>parseLatex('x'.repeat(5000)));
  assert.ok(Number.isNaN(parseLatex('y=x').evaluate(Infinity)));
});
