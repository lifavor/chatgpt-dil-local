'use strict';
const { parse } = require('../vendor/compiler');

// Only DIL-specific roots trigger detection. Ordinary HTML tables, SVG, images,
// links, code samples, and tags in inline code remain ordinary Markdown.
const DIL_ROOT = new Set(['box', 'row', 'column', 'col', 'grid', 'grid-item', 'Chart', 'chart', 'pie-chart', 'segmented-control', 'slider', 'caption', 'text', 'math', 'icon', 'LearningViz', 'Graph', 'WritingBlock', 'Link', 'Cite']);
const SIGNATURE = /<(?:box|row|column|col|grid|Chart|chart|pie-chart|segmented-control|slider|caption|text|math|icon|LearningViz|Graph|WritingBlock|Link|Cite)\b|\{@body\b/;

function protectedRanges(source) {
  const ranges = [];
  const lines = source.match(/[^\n]*\n|[^\n]+$/g) || [];
  let offset = 0, fence = null;
  for (const line of lines) {
    const m = /^ {0,3}(`{3,}|~{3,})(.*)/.exec(line);
    if (!fence && m) fence = { start: offset, char: m[1][0], size: m[1].length };
    else if (fence && m && m[1][0] === fence.char && m[1].length >= fence.size && !m[2].trim()) {
      ranges.push([fence.start, offset + line.length]); fence = null;
    } else if (!fence) {
      for (const code of line.matchAll(/(`+)(?!`)([\s\S]*?)\1(?!`)/g)) ranges.push([offset + code.index, offset + code.index + code[0].length]);
    }
    offset += line.length;
  }
  if (fence) ranges.push([fence.start, source.length]);
  return ranges;
}

function convertMarkdown(source) {
  if (!SIGNATURE.test(source)) return { markdown: source, blocks: 0, diagnostics: [] };
  const rawRoots = parse(source).nodes.filter(n => n.type === 'element' && DIL_ROOT.has(n.name) && n.closed);
  const protectedSpans = protectedRanges(source).filter(([a]) => !rawRoots.some(n => n.pos < a && n.end > a));
  const masked = source.split('');
  for (const [a, b] of protectedSpans) for (let i = a; i < b; i++) if (masked[i] !== '\n' && masked[i] !== '\r') masked[i] = ' ';
  const parsed = parse(masked.join(''));
  const spans = parsed.nodes.filter(n => n.type === 'element' && DIL_ROOT.has(n.name) && n.closed !== false).map(n => ({ start: n.pos, originalStart: n.pos, end: n.end, name:n.name, attrs:n.attrs }));
  // Body declarations apply to a following adjacent visual, never to distant prose.
  for (let i = 0; i < parsed.nodes.length; i++) {
    const n = parsed.nodes[i];
    if (n.type !== 'stmt') continue;
    let j = i + 1;
    while (j < parsed.nodes.length && (parsed.nodes[j].type === 'stmt' || (parsed.nodes[j].type === 'text' && !parsed.nodes[j].value.trim()))) j++;
    const next = parsed.nodes[j];
    const span = next && spans.find(s => s.originalStart === next.pos);
    if (span) span.start = Math.min(span.start, n.pos);
  }
  if (!spans.length) return { markdown: source, blocks: 0, diagnostics: parsed.diagnostics };
  const equations = text => {
    const ranges = protectedRanges(text);
    let result = '', at = 0;
    const math = s => s.replace(/\\\[\s*([\s\S]*?)\s*\\\]/g, (_, x) => '\n$$\n' + x + '\n$$\n').replace(/\\\(([\s\S]*?)\\\)/g, (_, x) => '$' + x + '$');
    for (const [a, b] of ranges) { result += math(text.slice(at, a)) + text.slice(a, b); at = b; }
    return result + math(text.slice(at));
  };
  let result = '', at = 0, blockCount = 0;
  for (const span of spans) {
    const block = source.slice(span.start, span.end);
    if (span.name === 'WritingBlock') {
      result += equations(source.slice(at, span.start)) + '\n' + equations(block.replace(/^<WritingBlock\b[^>]*>/,'').replace(/<\/WritingBlock>$/,'')) + '\n';
      at=span.end; continue;
    }
    if (span.name === 'Link') {
      const attrs=Object.fromEntries(span.attrs.filter(a=>a.kind==='string').map(a=>[a.name,a.value]));
      if (/^https?:\/\//.test(attrs.url || attrs.href || '')) {
        const url=attrs.url||attrs.href, title=(attrs.title||url).replace(/[\[\]]/g,'');
        result += equations(source.slice(at,span.start)) + '[' + title + '](<' + url.replace(/[<>\r\n]/g,'') + '>)';
        at=span.end;continue;
      }
    }
    if (span.name === 'Cite') {
      result += equations(source.slice(at,span.start)) + '（原对话引用标记保存在原始 Markdown 中）';
      at=span.end;continue;
    }
    const fence = '`'.repeat(Math.max(3, ...[...block.matchAll(/`+/g)].map(m => m[0].length + 1)));
    blockCount++;
    result += equations(source.slice(at, span.start)) + '\n' + fence + 'chatgpt-dil\n' + block + '\n' + fence + '\n';
    at = span.end;
  }
  return { markdown: result + equations(source.slice(at)), blocks: blockCount, transformed:spans.length, diagnostics: parsed.diagnostics };
}

module.exports = { convertMarkdown, protectedRanges };
