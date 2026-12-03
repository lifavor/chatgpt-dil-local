'use strict';
const { parse } = require('../vendor/compiler');

// Only DIL-specific roots trigger detection. Ordinary HTML tables, SVG, images,
// links, code samples, and tags in inline code remain ordinary Markdown.
const DIL_ROOT = new Set(['box', 'row', 'column', 'col', 'grid', 'grid-item', 'Chart', 'chart', 'pie-chart', 'segmented-control', 'slider', 'caption', 'text', 'math', 'icon', 'LearningViz', 'Graph', 'WritingBlock', 'Link', 'Cite', 'CodeBlock']);
const SIGNATURE = /<(?:box|row|column|col|grid|Chart|chart|pie-chart|segmented-control|slider|caption|text|math|icon|LearningViz|Graph|WritingBlock|Link|Cite|CodeBlock)\b|\{@body\b/;

function markdownFence(language, body) {
  let size = 3;
  for (const run of body.matchAll(/`+/g)) size = Math.max(size, run[0].length + 1);
  const fence = '`'.repeat(size);
  return '\n' + fence + language + '\n' + body + '\n' + fence + '\n';
}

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
    const firstLineEnd = text.indexOf('\n');
    const newline = text[firstLineEnd - 1] === '\r' ? '\r\n' : '\n';
    const math = (s, start) => s.replace(/\\\[\s*([\s\S]*?)\s*\\\]|\\\(([\s\S]*?)\\\)/g,
      (match, display, inline, offset) => {
        if (inline !== undefined) return '$' + inline + '$';
        const position = start + offset;
        const lineStart = position === 0 ? 0 : text.lastIndexOf('\n', position - 1) + 1;
        const before = /^ {0,3}$/.test(text.slice(lineStart, position)) ? '' : newline;
        const after = /^[ \t]*(?:\r?\n|$)/.test(text.slice(position + match.length)) ? '' : newline;
        return before + '$$' + newline + display + newline + '$$' + after;
      });
    for (const [a, b] of ranges) { result += math(text.slice(at, a), at) + text.slice(a, b); at = b; }
    return result + math(text.slice(at), at);
  };
  let result = '', at = 0, blockCount = 0;
  for (const span of spans) {
    const block = source.slice(span.start, span.end);
    if (span.name === 'CodeBlock') {
      const language = span.attrs.find(a => a.name === 'language' && a.kind === 'string')?.value || '';
      const body = source.slice(span.originalStart, span.end)
        .replace(/^<CodeBlock\b(?:"[^"]*"|'[^']*'|[^'">])*>[ \t]*(?:\r?\n)?/, '')
        .replace(/(?:\r?\n[ \t]*)?<\/CodeBlock>$/, '');
      result += equations(source.slice(at, span.originalStart)) + markdownFence(/^[\w+-]+$/.test(language) ? language.toLowerCase() : '', body);
      at = span.end;
      continue;
    }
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
    blockCount++;
    result += equations(source.slice(at, span.start)) + markdownFence('chatgpt-dil', block);
    at = span.end;
  }
  return { markdown: result + equations(source.slice(at)), blocks: blockCount, transformed:spans.length, diagnostics: parsed.diagnostics };
}

function collectDilBlocks(source) {
  const { markdown } = convertMarkdown(source.replace(/\r\n?/g, '\n'));
  return protectedRanges(markdown).flatMap(([start, end]) => {
    const fence = /^ {0,3}(`{3,}|~{3,})[ \t]*chatgpt-dil(?:[ \t][^\n]*)?\n/i.exec(markdown.slice(start, end));
    if (!fence) return [];
    const lineStart = markdown.lastIndexOf('\n', end - (markdown[end - 1] === '\n' ? 2 : 1)) + 1;
    const closing = markdown.slice(lineStart, end).trim();
    if (closing.length < fence[1].length || [...closing].some(char => char !== fence[1][0])) return [];
    const indent = /^ */.exec(fence[0])[0].length;
    const body = markdown.slice(start + fence[0].length, lineStart);
    return [indent ? body.replace(new RegExp(`^ {1,${indent}}`, 'gm'), '') : body];
  }).filter(body => body.trim());
}

module.exports = { convertMarkdown, collectDilBlocks, protectedRanges };
