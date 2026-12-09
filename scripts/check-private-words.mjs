// Looks for a private list of words in files that are about to be published.
//   node scripts/check-private-words.mjs <list> <file or folder>...
// The list is never part of the repository: it is passed by path. One entry per line; '#' starts a
// comment. An entry matches as a case-insensitive substring; with the prefix 'w:' it matches as a
// whole word, case-sensitive (for short or common words). Exits with 1 and prints file:line for
// every hit, without printing the matched word itself.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const [listPath, ...targets] = process.argv.slice(2);
if (!listPath || !targets.length) {
  console.error('usage: node scripts/check-private-words.mjs <list> <file or folder>...');
  process.exit(2);
}

const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const entries = readFileSync(listPath, 'utf8')
  .split(/\r?\n/)
  .map(l => l.trim())
  .filter(l => l && !l.startsWith('#'));
const tests = entries.map((e, n) =>
  e.startsWith('w:')
    ? { n, re: new RegExp(`(?<![\\p{L}\\p{N}_])${escape(e.slice(2))}(?![\\p{L}\\p{N}_])`, 'u') }
    : { n, re: new RegExp(escape(e), 'i') },
);

const SKIP = new Set(['node_modules', '.git', '.work']);
const TEXT = /\.(m?[jt]sx?|json|css|html?|md|py|ya?ml|txt|svg)$/i;
function* walk(p) {
  const st = statSync(p);
  if (st.isFile()) {
    yield p;
    return;
  }
  for (const name of readdirSync(p)) {
    if (SKIP.has(name)) continue;
    const q = path.join(p, name);
    if (statSync(q).isDirectory()) yield* walk(q);
    else if (TEXT.test(name)) yield q;
  }
}

let hits = 0;
let files = 0;
for (const t of targets) {
  for (const f of walk(t)) {
    files++;
    const lines = readFileSync(f, 'utf8').split('\n');
    lines.forEach((line, i) => {
      for (const { n, re } of tests) {
        if (re.test(line)) {
          hits++;
          console.log(`${f}:${i + 1}: entry #${n + 1}`);
        }
      }
    });
  }
}
console.log(`${files} files, ${entries.length} entries, ${hits} hits`);
process.exit(hits ? 1 : 0);
