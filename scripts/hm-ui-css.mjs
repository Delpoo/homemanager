// Rewrites the interface's stylesheet (src/hm-ui/styles.css, written for a page of its own) for the panel's shadow
// root. The panel is a box inside Home Assistant, not the window:
// - the theme is the host's data-theme attribute, never the system's colour scheme;
// - widths are the panel's: a ResizeObserver puts the thresholds the panel's width meets in .hm-doc[data-maxw]
//   and 1 % of that width in --hm-vw (src/hm-ui/host/host.ts);
// - a fixed box is placed on the panel, not on the window: the host puts the panel's left and top edges in --hm-x
//   and --hm-y, so `inset: 0` covers the panel and `left: 50%` is the panel's middle, as on the mockup's page;
// - html and body are .hm-doc, the element that plays the page inside the shadow root.
// Used by the build (scripts/build.mjs) and by tests/hm-ui/css.test.mjs.

const DARK = ':host([data-theme="dark"])';

/** Splits CSS text into rules and at-rules with their blocks. Comments must already be gone. */
export function parseBlocks(text) {
  const items = [];
  let i = 0;
  for (;;) {
    while (i < text.length && /\s/.test(text[i])) i++;
    if (i >= text.length) break;
    const open = text.indexOf('{', i);
    const semi = text.indexOf(';', i);
    if (semi >= 0 && (open < 0 || semi < open)) {
      // a statement at-rule (@import, @charset…)
      items.push({ raw: text.slice(i, semi + 1).trim() });
      i = semi + 1;
      continue;
    }
    if (open < 0) throw new Error('css: text without a block: ' + text.slice(i, i + 60));
    let depth = 1;
    let j = open + 1;
    while (depth && j < text.length) {
      const c = text[j];
      if (c === '"' || c === "'") {
        const end = text.indexOf(c, j + 1);
        if (end < 0) throw new Error('css: unclosed string');
        j = end;
      } else if (c === '{') depth++;
      else if (c === '}') depth--;
      j++;
    }
    if (depth) throw new Error('css: unclosed block: ' + text.slice(i, i + 60));
    items.push({ head: text.slice(i, open).trim(), body: text.slice(open + 1, j - 1) });
    i = j;
  }
  return items;
}

/** Splits a selector list on its top-level commas. */
export function splitSelectors(head) {
  const out = [];
  let depth = 0;
  let from = 0;
  for (let k = 0; k < head.length; k++) {
    const c = head[k];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && !depth) {
      out.push(head.slice(from, k).trim());
      from = k + 1;
    }
  }
  out.push(head.slice(from).trim());
  return out.filter(Boolean);
}

/** `42vw` → `calc(var(--hm-vw) * 42)`: 1 % of the panel's width. */
export const panelVw = body =>
  body.replace(/(^|[^\w.-])(\d*\.?\d+)vw\b/g, (_, pre, n) => `${pre}calc(var(--hm-vw) * ${n})`);

// html and body, as type selectors (not .sym-body or [data-body])
const PAGE = /(^|[\s,>+~(])(html|body)(?=$|[\s,.:#[>+~)])/g;

/** In a rule with `position: fixed`: `inset: 0` covers the panel, `left: N%` is N % of the panel from its left edge. */
export const panelFixed = body => {
  if (!/(^|[;{\s])position:\s*fixed\b/.test(body)) return body;
  const out = body
    .replace(/(^|;)(\s*)inset:\s*0(?:px)?\s*(?=;|$)/g, '$1$2inset: var(--hm-y, 0px) 0 0 var(--hm-x, 0px)')
    .replace(
      /(^|;)(\s*)left:\s*(\d*\.?\d+)%/g,
      (_, a, sp, n) => `${a}${sp}left: calc(var(--hm-x, 0px) + var(--hm-vw) * ${n})`,
    );
  if (/(^|;)\s*(top|right|bottom|inset):[^;]*\d%/.test(out))
    throw new Error('css: a fixed box placed in % of the window');
  return out;
};

function rewriteSelector(sel, ctx) {
  let s = sel.trim();
  let host = null;
  // either quote: the stylesheet is formatted with single ones, the mockup wrote double ones
  const root = s.match(/^:root((?::not\(\[data-theme=(["'])light\2\]\))|(?:\[data-theme=(["'])(dark|light)\3\]))?/);
  if (root) {
    if (root[1] && root[1].startsWith(':not'))
      host = DARK; // only meaningful inside prefers-color-scheme: dark
    else if (root[4]) host = `:host([data-theme="${root[4]}"])`;
    else host = ctx.dark ? DARK : ':host';
    s = s.slice(root[0].length).trim();
  }
  // a theme test left over would land on every element below the host (it once painted all of it dark)
  if (s.includes('data-theme')) throw new Error('css: a theme test the rewriter does not know: ' + sel.trim());
  s = s.replace(PAGE, (_, pre) => pre + '.hm-doc');
  const attrs =
    ctx.maxw.map(n => `[data-maxw~="${n}"]`).join('') + ctx.minw.map(n => `:not([data-maxw~="${n}"])`).join('');
  if (attrs) {
    // the width test sits on .hm-doc: the root's own rules move down to it
    if (s.startsWith('.hm-doc')) s = '.hm-doc' + attrs + s.slice('.hm-doc'.length);
    else s = ('.hm-doc' + attrs + ' ' + s).trim();
    if (host === ':host') host = null;
  }
  if (!host && ctx.dark) host = DARK;
  return host ? (s ? host + ' ' + s : host) : s;
}

function rewriteItems(items, ctx, out) {
  for (const it of items) {
    if (it.raw) {
      out.push(it.raw);
      continue;
    }
    const { head, body } = it;
    if (head.startsWith('@media')) {
      const q = head.slice(6).trim();
      let m;
      if (/^\(prefers-color-scheme:\s*dark\)$/.test(q)) rewriteItems(parseBlocks(body), { ...ctx, dark: true }, out);
      else if (/^\(prefers-color-scheme:\s*light\)$/.test(q))
        continue; // the light theme is the plain rules
      else if ((m = q.match(/^\(max-width:\s*(\d+(?:\.\d+)?)px\)$/))) {
        ctx.thresholds.add(Number(m[1]));
        rewriteItems(parseBlocks(body), { ...ctx, maxw: [...ctx.maxw, m[1]] }, out);
      } else if ((m = q.match(/^\(min-width:\s*(\d+(?:\.\d+)?)px\)$/))) {
        ctx.thresholds.add(Number(m[1]));
        rewriteItems(parseBlocks(body), { ...ctx, minw: [...ctx.minw, m[1]] }, out);
      } else if (/width|height|color-scheme|orientation|aspect/.test(q))
        throw new Error('css: media query not handled: ' + q);
      else {
        const inner = [];
        rewriteItems(parseBlocks(body), ctx, inner);
        out.push(`@media ${q} {\n${inner.join('\n')}\n}`);
      }
    } else if (head.startsWith('@supports') || head.startsWith('@container')) {
      // a container query measures its own box, inside the panel as on a page: it stays
      const inner = [];
      rewriteItems(parseBlocks(body), ctx, inner);
      out.push(`${head} {\n${inner.join('\n')}\n}`);
    } else if (head.startsWith('@keyframes') || head.startsWith('@font-face')) out.push(`${head} {${panelVw(body)}}`);
    else if (head.startsWith('@')) throw new Error('css: at-rule not handled: ' + head);
    else
      out.push(
        `${splitSelectors(head)
          .map(s => rewriteSelector(s, ctx))
          .join(', ')} {${panelFixed(panelVw(body))}}`,
      );
  }
}

/** Returns the stylesheet for the shadow root and the width thresholds the host must measure. */
export function rewriteCss(css) {
  if (/\/\*/.test(css)) throw new Error('css: comments must be removed first');
  const ctx = { dark: false, maxw: [], minw: [], thresholds: new Set() };
  const out = ['[hidden] {display: none !important}', 'img {max-width: 100%}'];
  rewriteItems(parseBlocks(css), ctx, out);
  const text = out.join('\n') + '\n';
  if (/@media[^{]*(max|min)-width/.test(text)) throw new Error('css: a width media query is left');
  if (/(^|[^\w.-])\d*\.?\d+vw\b/.test(text)) throw new Error('css: a vw unit is left');
  if (/:root\b/.test(text)) throw new Error('css: a :root selector is left');
  return { css: text, thresholds: [...ctx.thresholds].sort((a, b) => a - b) };
}
