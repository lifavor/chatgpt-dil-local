'use strict';
/**
 * Markdown lowering — prose text runs → DIL elements, as the real compiler does:
 *
 *   ## 标题                 → <title size="lg">
 *   段落 **粗体** 文字       → <text>段落 <bold>粗体</bold> 文字</text>
 *   1. 第一项 / - 一项      → <list marker="number"> <list-item><text>…</text></list-item>
 *   `code`                 → <code>
 *
 * (Captured evidence: `## 这个示例体现了什么？` compiles to `__dil.jsx("title",
 * {"size":"lg"},…)` and `**收入渠道结构**` to `__dil.jsx("text",null,__dil.jsx("bold",…))`.)
 *
 * Only text that sits *between* blocks is lowered; text inside a component is left
 * as-is except for inline `**bold**`. Lowering happens on the AST, after parsing, so
 * the parser and its diagnostics are untouched.
 */

const HEADING = /^(#{1,6})\s+(.*)$/;
const ORDERED = /^\d+[.)]\s+(.*)$/;
const BULLET = /^[-*+]\s+(.*)$/;
const RULE = /^(-{3,}|\*{3,}|_{3,})$/;
const FENCE = /^```[\w-]*$/;

/** Inline markdown → array of text nodes and `bold` / `code` elements. */
function inline(text, pos, readParts = value => value ? [{ type: 'text', value, pos }] : []) {
  const out = [];
  const re = /\*\*([^*]+)\*\*|`([^`]+)`/g;
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    out.push(...readParts(text.slice(last, m.index)));
    const name = m[1] != null ? 'bold' : 'code';
    out.push(el(name, readParts(m[1] ?? m[2]), pos));
    last = re.lastIndex;
  }
  out.push(...readParts(text.slice(last)));
  return out;
}

// Carry inline code and DIL expressions through Markdown parsing as opaque tokens.
function lowerInlineRun(nodes, document = false) {
  const pos = nodes[0].pos;
  const literal = nodes.filter(node => node.type === 'text').map(node => node.value).join('');
  let marker = '\ue000\ue001';
  while (literal.includes(marker)) marker = '\ue000' + marker;
  let text = '';
  const values = [];
  for (const node of nodes) {
    if (node.type !== 'text') {
      text += marker + values.length + marker;
      values.push(node);
    } else {
      text += document ? node.value.replace(/\s*\n\s*/g, ' ') : node.value;
    }
  }
  const parseInline = value => inline(value, pos, prose => prose.split(marker).flatMap((part, index) => {
    if (index % 2) return [values[Number(part)]];
    return part ? [{ type: 'text', value: part, pos }] : [];
  }));
  return !document && hasBlockSyntax(text) ? lowerBlock(text, pos, parseInline) : parseInline(text);
}

function el(name, children, pos, attrs = []) {
  return { type: 'element', name, attrs, children, pos, end: pos, closed: true, synthetic: true };
}

const attr = (name, value) => ({ name, kind: 'string', value });

/**
 * Lower one prose text run into block elements. Consecutive non-blank lines form a
 * paragraph; list items group into one list; headings and rules stand alone.
 */
function lowerBlock(text, pos, parseInline = value => inline(value, pos)) {
  const out = [];
  let para = [];
  let list = null;

  const flushPara = () => {
    if (para.length) out.push(el('text', parseInline(para.join(' ')), pos));
    para = [];
  };
  const flushList = () => {
    if (list) out.push(list.node);
    list = null;
  };

  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) { flushPara(); flushList(); continue; }
    if (FENCE.test(line)) { flushPara(); flushList(); continue; } // ```html around the markup

    let m;
    if ((m = HEADING.exec(line))) {
      flushPara(); flushList();
      const size = m[1].length <= 2 ? 'lg' : 'md';
      out.push(el('title', parseInline(m[2]), pos, [attr('size', size)]));
    } else if (RULE.test(line)) {
      flushPara(); flushList();
      out.push(el('divider', [], pos));
    } else if ((m = ORDERED.exec(line)) || (m = BULLET.exec(line))) {
      flushPara();
      const marker = ORDERED.test(line) ? 'number' : 'bullet';
      if (!list || list.marker !== marker) {
        flushList();
        list = { marker, node: el('list', [], pos, marker === 'number' ? [attr('marker', 'number')] : []) };
      }
      list.node.children.push(el('list-item', [el('text', parseInline(m[1]), pos)], pos));
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return out;
}

/**
 * Walk the AST.
 *
 *   document level  (root, and if/each bodies at root) — prose becomes blocks
 *   inside elements — only inline `**bold**` / `code` is lowered, and only when the
 *                     run has block syntax on its own lines is it split into blocks.
 *                     Wrapping every run would break `count: {n}`, whose text and
 *                     expression must stay one flow inside a flex container.
 */
function lowerMarkdown(nodes, { document = true } = {}) {
  if (document) return lowerDocument(nodes);
  const out = [];
  let run = [];
  const flush = () => {
    if (run.length) out.push(...lowerInlineRun(run));
    run = [];
  };
  for (const n of nodes) {
    if (n.type === 'expr' || n.inlineCode || (n.type === 'text' && !n.raw)) {
      run.push(n);
      continue;
    }
    flush();
    out.push(n.type === 'text' ? n : lowerChildren(n, false));
  }
  flush();
  return out;
}

/**
 * At document level, a paragraph can be several AST nodes: `本月 {n} 次` is text +
 * expr + text. Gather each run of inline nodes up to a blank line or a block node,
 * lower the text parts, and keep the expressions in place inside one `<text>`.
 */
function lowerDocument(nodes) {
  const out = [];
  let run = [];

  const flushRun = () => {
    if (!run.length) return;
    const hasExpr = run.some((n) => n.type === 'expr');
    if (!hasExpr) {
      // pure prose: full block lowering on the concatenated text
      out.push(...lowerBlock(run.map((n) => n.value).join(''), run[0].pos));
    } else {
      out.push(el('text', lowerInlineRun(run, true), run[0].pos));
    }
    run = [];
  };

  for (const n of nodes) {
    if (n.type === 'expr') { run.push(n); continue; }
    if (n.type === 'text') {
      // a blank line ends the paragraph; split the text there
      const pieces = n.value.split(/\n\s*\n/);
      pieces.forEach((piece, i) => {
        if (i > 0) flushRun();
        if (hasBlockSyntax(piece)) { flushRun(); out.push(...lowerBlock(piece, n.pos)); return; }
        if (/\S/.test(piece)) run.push({ ...n, value: piece });
      });
      continue;
    }
    flushRun();
    out.push(lowerChildren(n, true));
  }
  flushRun();
  return out;
}

function lowerChildren(n, document) {
  if (n.type === 'if') return { ...n, branches: n.branches.map((b) => ({ ...b, body: lowerMarkdown(b.body, { document }) })) };
  if (n.type === 'each') return { ...n, body: lowerMarkdown(n.body, { document }) };
  if (n.type === 'element' && !n.synthetic) return { ...n, children: lowerMarkdown(n.children, { document: false }) };
  return n;
}

/** A line that is a heading, list item or rule on its own. */
function hasBlockSyntax(value) {
  return value.split('\n').some((l) => {
    const t = l.trim();
    return HEADING.test(t) || ORDERED.test(t) || BULLET.test(t);
  });
}

module.exports = { lowerMarkdown, inline };
