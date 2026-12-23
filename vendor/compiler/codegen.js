'use strict';
/**
 * AST → JavaScript, in the shape of the captured artifact:
 *
 *   - every text run goes to a constant pool, referenced as `__dilConstants["n"]`
 *   - every expression is wrapped in `__dilSafe(() => expr, fallback)`, so one bad
 *     expression degrades locally instead of blanking the whole interface
 *   - elements become `__dil.jsx(tag, props, ...children)`
 *
 * Host components are emitted as a *string* tag plus a `__resolutionId` prop. The real
 * compiler emits a bare identifier and injects the resolved function into the sandbox;
 * the replica lets the host renderer resolve the name instead. Same fallback
 * behaviour, far less machinery.
 */
const { SHIMS, kindOf, resolutionId } = require('./components');
const { isExpression } = require('./validate');
const { topLevelIndex } = require('./scanner');

function eachParameters(binding) {
  const comma = topLevelIndex(binding, ',');
  const item = (comma < 0 ? binding : binding.slice(0, comma)).trim();
  const index = comma < 0 ? '' : binding.slice(comma + 1).trim();
  const identifier = /^[A-Za-z_$][\w$]*$/;
  if (!identifier.test(item) && !/^[\[{][\s\S]*[\]}]$/.test(item)) return null;
  if (comma >= 0 && !identifier.test(index)) return null;
  const parameters = index ? item + ', ' + index : item;
  return isExpression(`(${parameters}) => null`) ? parameters : null;
}

/** A JSON-parseable object/array literal can go to the constant pool (no eval). */
function hoistable(expr) {
  const t = expr.trim();
  if (t.length < 24 || !(t.startsWith('[') || t.startsWith('{'))) return false;
  try {
    const v = JSON.parse(t);
    return v != null && typeof v === 'object';
  } catch {
    return false;
  }
}

function createGenerator() {
  const invalid = []; // { code, pos } — fragments replaced because they do not parse
  /** The expression itself, or `fallback` if it is not valid JavaScript. */
  const expr = (code, pos, fallback = 'undefined') => {
    if (isExpression(code)) return code;
    invalid.push({ code: 'invalid_expression', action: 'replaced', pos, snippet: code.slice(0, 80) });
    return fallback;
  };
  const constants = {};
  let constSeq = 0;
  const components = new Set();
  const iconNames = new Set();
  let hasDynamicIcon = false;
  const shims = new Set();
  const resolutions = {};
  let hostSeq = 0;

  const constant = (value) => {
    const key = String(constSeq++);
    constants[key] = value;
    return `__dilConstants[${JSON.stringify(key)}]`;
  };

  const gen = (node) => {
    switch (node.type) {
      case 'text':
        return constant(node.value);
      case 'expr':
        return `__dilSafe(()=>(${expr(node.code, node.pos, 'null')}),null)`;
      case 'if':
        return genIf(node);
      case 'each': {
        // the list is guarded too: a missing array must not take the tree down
        const body = genBranch(node.body);
        const list = expr(node.list, node.pos, '[]');
        const parameters = eachParameters(node.item);
        if (parameters === null) invalid.push({ code: 'invalid_each_binding', pos: node.pos, action: 'replaced' });
        return `__dilSafe(()=>((${list}).map((${parameters ?? 'item'})=>__dilSafe(()=>(${body}),null))),null)`;
      }
      case 'element':
        return genElement(node);
      default:
        return ''; // `stmt` is hoisted, not part of the tree
    }
  };

  const genIf = (node) => {
    let out = 'null';
    for (let i = node.branches.length - 1; i >= 0; i--) {
      const b = node.branches[i];
      const body = genBranch(b.body);
      out = b.cond == null ? body : `(__dilSafe(()=>(${expr(b.cond, node.pos, 'false')}),false))?${body}:${out}`;
    }
    return out;
  };

  const genBranch = (nodes) => {
    const kids = nodes.map(gen).filter(Boolean);
    if (!kids.length) return 'null';
    if (kids.length === 1) return kids[0];
    return `__dil.jsx(__dil.Fragment,null,${kids.join(',')})`;
  };

  /** Can evaluating this attribute throw? JSON literals (`{3}`, `{true}`, `{[…]}`) cannot. */
  const isDynamic = (attr) => {
    if (attr.kind !== 'expr' && attr.kind !== 'raw') return false;
    try {
      JSON.parse(attr.value.trim());
      return false;
    } catch {
      return true;
    }
  };

  const genProp = (attr, kind) => {
    const key = JSON.stringify(attr.name);
    switch (attr.kind) {
      case 'boolean':
        return `${key}:true`;
      case 'string':
        return `${key}:${JSON.stringify(attr.value)}`;
      case 'raw':
        return `${key}:${expr(attr.value, attr.pos)}`;
      default: {
        const value = expr(attr.value.trim() || 'undefined', attr.pos);
        // shim props are evaluated eagerly inside the shim, so guard them like the artifact
        if (kind === 'shim') return `${key}:__dilSafe(()=>(${value}),void 0)`;
        return `${key}:${hoistable(value) ? constant(JSON.parse(value)) : value}`;
      }
    }
  };

  const genElement = (node) => {
    const kind = kindOf(node.name);
    const props = [];
    if (node.name === 'icon') {
      const name = node.attrs.findLast(attr => attr.name === 'name');
      if (name?.kind === 'string') iconNames.add(name.value);
      else if (name?.kind === 'expr' || name?.kind === 'raw') hasDynamicIcon = true;
    }
    if (kind === 'shim') shims.add(node.name);
    if (kind === 'host') {
      components.add(node.name);
      const id = resolutionId(node.name, hostSeq++);
      resolutions[id] = { status: 'resolved', state: {}, componentName: node.name };
      props.push(`"__resolutionId":${constant(id)}`);
    }
    for (const a of node.attrs) props.push(genProp(a, kind));

    const tag = kind === 'shim' ? SHIMS[node.name].fn : JSON.stringify(node.name);
    // The element is the unit of degradation (as in the artifact): it is guarded when
    // anything it evaluates *itself* can throw — a dynamic prop, or an expression
    // child — and those direct expression children are then inlined bare. A failure
    // removes this one element; siblings and ancestors still render.
    const guarded = kind !== 'intrinsic' || node.attrs.some(isDynamic) || node.children.some((c) => c.type === 'expr');
    const kids = node.children
      .map((c) => (guarded && c.type === 'expr' ? `(${expr(c.code, c.pos, 'null')})` : gen(c)))
      .filter(Boolean);
    const call = `__dil.jsx(${[tag, props.length ? `{${props.join(',')}}` : 'null', ...kids].join(',')})`;
    return guarded ? `__dilSafe(()=>(${call}),null)` : call;
  };

  return {
    generate(nodes) {
      return {
        tree: genBranch(nodes),
        constants,
        components: [...components],
        iconNames: hasDynamicIcon ? null : [...iconNames],
        shimSources: [...shims].map((name) => SHIMS[name].source),
        resolutions,
        invalid,
      };
    },
  };
}

module.exports = { createGenerator };
