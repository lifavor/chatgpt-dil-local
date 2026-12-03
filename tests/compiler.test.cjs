const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {convertMarkdown}=require('../src/convert');
const {compile}=require('../vendor/compiler');
const katex=require('katex');
function treeOfSynthetic(source) {
  const c=compile(source);let tree;
  const DIL={useConstants:()=>c.constants,useAppData:f=>f(c.appData),useState:v=>[v,()=>{}],jsx:(tag,props,...children)=>typeof tag==='function'?tag(props):{tag,props,children},render:t=>{tree=t;}};
  vm.runInNewContext(c.code,{DIL,__dil:DIL});return {c,tree};
}
test('nested state and derived values retain their authored initial output',()=>{
  const {c,tree}=treeOfSynthetic('<box>{@body const [p,setP]=DIL.useState(0.3)}{@body const loss=-Math.log(p)}<text>{p.toFixed(2)}</text><text>{loss.toFixed(3)}</text></box>');
  assert.equal(c.diagnostics.length,0);assert.deepEqual(c.stateKeys,['p']);
  assert.match(JSON.stringify(tree),/0.30/);assert.match(JSON.stringify(tree),/1.204/);
});

test('bold Markdown around DIL expressions includes their evaluated text', () => {
  const source = '<box>{#each [1,2] as n}<box>**C{n}** and `**C{n}**`</box>{/each}</box>';
  const { c, tree } = treeOfSynthetic(source);
  assert.deepEqual(c.diagnostics, []);
  const cards = tree.children.flat();
  assert.deepEqual(JSON.parse(JSON.stringify(cards.map(card => card.children.filter(child => child?.tag)
    .map(child => [child.tag, child.children.join('')])))), [
    [['bold', 'C1'], ['code', '**C{n}**']],
    [['bold', 'C2'], ['code', '**C{n}**']],
  ]);
});

test('a DIL card keeps inline code tags within their Markdown list item', () => {
  const { c, tree } = treeOfSynthetic('<box>说明。\n\n支持：\n- `&lt;box&gt;`、`&lt;row&gt;`、`&lt;grid&gt;` 等布局\n- 图表、公式、卡片\n</box>');
  assert.deepEqual(c.diagnostics, []);
  const [description, intro, list] = tree.children;
  assert.equal(description.tag, 'text');
  assert.equal(intro.children[0], '支持：');
  assert.equal(list.tag, 'list');
  assert.deepEqual(JSON.parse(JSON.stringify(list.children.map(item => item.tag))), ['list-item', 'list-item']);
  const firstBullet = list.children[0].children[0].children;
  assert.deepEqual(JSON.parse(JSON.stringify(firstBullet.filter(part => part?.tag).map(code => code.children[0]))), ['<box>', '<row>', '<grid>']);
  assert.equal(firstBullet.at(-1), ' 等布局');
});
test('LaTeX braces in a layout become actual equations, including inline mode',()=>{
  const {c,tree}=treeOfSynthetic('<box>\\[H_{\\text{out}}=\\frac{8-3}{1}+1=6\\] and \\(x_{i}\\)</box>');
  assert.equal(c.diagnostics.length,0);const children=tree.children.filter(x=>x?.tag==='math');
  assert.equal(children.length,2);assert.equal(children[0].props.inline,false);assert.equal(children[1].props.inline,true);
  assert.equal(children[0].props.value,'H_{\\text{out}}=\\frac{8-3}{1}+1=6');
});

test('quoted DIL math values decode one escaping layer and match delimited LaTeX', () => {
  const source = String.raw`<box>
    <math block value="Z^{joint}=[Z^a_{4:7}+B^a;\\ Z^b_{0:3}+B^b]"/>
    <math block value="C_1^{Comp}=\\sum_{j=4}^{7}S_j^a\\odot C_j^a"/>
    \[C_1^{Comp}=\sum_{j=4}^{7}S_j^a\odot C_j^a\]
    <math block value="\begin{aligned}a&=b\\\\ c&=d\end{aligned}"/>
  </box>`;
  const {c, tree} = treeOfSynthetic(source);
  assert.deepEqual(c.diagnostics, []);
  const [joint, quoted, delimited, aligned] = tree.children.filter(node => node?.tag === 'math');
  assert.equal(joint.props.value, String.raw`Z^{joint}=[Z^a_{4:7}+B^a;\ Z^b_{0:3}+B^b]`);
  assert.equal(quoted.props.value, delimited.props.value);
  const html = katex.renderToString(quoted.props.value, {displayMode: true, throwOnError: true});
  assert.match(html, /<mo>∑<\/mo>/);
  assert.match(html, /<mo>⊙<\/mo>/);
  assert.equal(aligned.props.value, String.raw`\begin{aligned}a&=b\\ c&=d\end{aligned}`);
});

test('the exported CSA tables render every cell, including zero', () => {
  const markdown = convertMarkdown(fs.readFileSync('demo/deepseek-v4-csa.md', 'utf8')).markdown;
  const blocks = [...markdown.matchAll(/^```chatgpt-dil\r?\n([\s\S]*?)\r?\n^```\r?$/gm)].map(m => m[1]);
  const {c, tree} = treeOfSynthetic(blocks.find(block => block.includes('真正被压缩的内容')));
  assert.deepEqual(c.diagnostics, []);
  const bodies = tree.children.filter(node => node?.tag === 'table').map(table =>
    table.children.flat().filter(node => node?.tag === 'table-row').slice(1).map(row =>
      row.children.map(cell => cell.children[0]),
    ),
  );
  assert.deepEqual(JSON.parse(JSON.stringify(bodies)), [
    [['T1',0.2,0.7,0.3], ['T2',0.8,0.1,0.5], ['T3',0.3,0.9,0.2], ['T4',0.5,0.4,0.8]],
    [['T1',3,0,0], ['T2',1,0,1], ['T3',0,3,0], ['T4',0,1,3]],
  ]);
});

test('raw indexed table rows bind both the item and index', () => {
  const {c, tree} = treeOfSynthetic('<table>{#each ["T1","T2"] as t,i}<table-row><table-cell>{t}</table-cell><table-cell>{[3,0][i]}</table-cell></table-row>{/each}</table>');
  assert.deepEqual(c.diagnostics, []);
  const rows = tree.children.flat().map(row => row.children.map(cell => cell.children[0]));
  assert.deepEqual(JSON.parse(JSON.stringify(rows)), [['T1', 3], ['T2', 0]]);
});

test('indexed destructuring and tag examples work inside DIL', () => {
  const {c, tree} = treeOfSynthetic('<box>`<row>` and `&lt;box&gt;`{#each [[4,5]] as [a,b], i}<text>{a+b+i}</text>{/each}</box>');
  assert.deepEqual(c.diagnostics, []);
  const nodes = tree.children.flat().filter(node => node?.tag);
  assert.deepEqual(JSON.parse(JSON.stringify(nodes.map(node => [node.tag, node.children[0]]))), [
    ['code','<row>'], ['code','<box>'], ['text',9],
  ]);
});
