const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {convertMarkdown} = require('../src/convert');
const {compile} = require('../vendor/compiler');

test('imports independent visual blocks and preserves ordinary Markdown and state declarations',()=>{
  const original=fs.readFileSync('demo/example.md','utf8');
  const result=convertMarkdown(original);
  assert.equal(result.blocks,4);
  assert.match(result.markdown,/\$L=-\\log\(p\)\$/);
  assert.match(result.markdown,/```html\r?\n<box>This is a code sample/);
  assert.match(result.markdown,/```chatgpt-dil\n\{@body const \[prob,setProb\]/);
  for(const m of result.markdown.matchAll(/```chatgpt-dil\n([\s\S]*?)\n```/g)) assert.equal(compile(m[1]).diagnostics.length,0);
});
test('existing fences are not double converted',()=>{
  const first=convertMarkdown(fs.readFileSync('demo/example.md','utf8'));
  const second=convertMarkdown(first.markdown);
  assert.equal(second.blocks,0); assert.equal(second.markdown,first.markdown);
});

test('display math preserves spacing between blocks and puts inline delimiters on separate lines', () => {
  const sourceLines = ['它们的计算关系是：', '', '\\[', 'C^a=HW^{aKV}', '\\]', '',
    '\\[C^b=HW^{bKV}\\]', '', '下一个 \\[Z^a=HW^{aZ}\\] 公式', '', '<box>\\[x\\]</box>'];
  const expectedLines = ['它们的计算关系是：', '', '$$', 'C^a=HW^{aKV}', '$$', '',
    '$$', 'C^b=HW^{bKV}', '$$', '', '下一个 ', '$$', 'Z^a=HW^{aZ}', '$$', ' 公式', ''];
  for (const newline of ['\n', '\r\n']) {
    const { markdown } = convertMarkdown(sourceLines.join(newline));
    const fence = '\n```chatgpt-dil\n<box>\\[x\\]</box>';
    assert.equal(markdown.slice(0, markdown.indexOf(fence)), expectedLines.join(newline) + newline);
  }
});
test('ordinary HTML, inline code, and fenced examples never activate',()=>{
  for(const source of ['<table><tr><td>ordinary</td></tr></table>','Example: `<box>hello</box>`','~~~html\n<box>hello</box>\n~~~','```js\nconst code = "<box>sample</box>";\n```']) {
    const result=convertMarkdown(source); assert.equal(result.blocks,0); assert.equal(result.markdown,source);
  }
});
test('an unclosed component is left intact',()=>{
  const source='Before\n\n<box>incomplete'; const result=convertMarkdown(source);
  assert.equal(result.blocks,0);assert.equal(result.markdown,source);
});
test('fences inside components are escaped by a longer outer fence',()=>{
  const source='<box><code>```js\nexample\n```</code></box>';
  assert.match(convertMarkdown(source).markdown,/````chatgpt-dil/);
});
test('sibling state statements stay with their own next component',()=>{
  const source='{@body const [x,setX] = DIL.useState(1)}\n<box><text>{x}</text></box>\n\nprose\n\n{@body const [y,setY] = DIL.useState(2)}\n<box><text>{y}</text></box>';
  const r=convertMarkdown(source);assert.equal(r.blocks,2);
  const blocks=[...r.markdown.matchAll(/```chatgpt-dil\n([\s\S]*?)\n```/g)].map(m=>m[1]);
  assert.match(blocks[0],/const \[x/);assert.doesNotMatch(blocks[0],/const \[y/);
  assert.match(blocks[1],/const \[y/);
});
test('document wrappers preserve text; unsupported host widgets retain visible fenced source',()=>{
  const source='<WritingBlock id="a" variant="document"># Full document\n\nText with `code`.</WritingBlock>\n<Graph expressions={[]}/>';
  const r=convertMarkdown(source);assert.match(r.markdown,/# Full document/);assert.doesNotMatch(r.markdown,/<WritingBlock/);assert.match(r.markdown,/```chatgpt-dil\n<Graph/);
});

test('the exported CSA demo needs no conversion and its DIL blocks compile', () => {
  const example = fs.readFileSync('demo/deepseek-v4-csa.md', 'utf8');
  const result = convertMarkdown(example);
  assert.equal(result.blocks, 0);
  assert.deepEqual(result.diagnostics, []);
  assert.equal(result.markdown, example);
  assert.match(example, /^```mermaid\r?\nflowchart TB[\s\S]*?^```\r?$/m);
  const blocks = [...example.matchAll(/^```chatgpt-dil\r?\n([\s\S]*?)\r?\n^```\r?$/gm)];
  assert.equal(blocks.length, 3);
  for (const block of blocks) {
    assert.deepEqual(compile(block[1]).diagnostics, []);
  }
});

test('raw ChatGPT CodeBlock imports as native Mermaid', () => {
  const source = '<CodeBlock language="mermaid" editable>\nflowchart TB\n  A["input<br/>H"] --> B["output"]\n</CodeBlock>';
  const result = convertMarkdown(source);
  assert.equal(result.blocks, 0);
  assert.equal(result.transformed, 1);
  assert.equal(result.markdown.trim(), '```mermaid\nflowchart TB\n  A["input<br/>H"] --> B["output"]\n```');
});
