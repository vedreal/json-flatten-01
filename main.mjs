// Fastest Nested JSON Flattener to Dotted CSV (make.fun entry).
// main.ts is a one-line import of this file: the kit's timings put that
// shape first, keeping the bulk of the code out of type stripping.
//
//   1. One JSON.parse of the whole input (hand scanners lose to it).
//   2. A path trie interns dotted column names: a repeated path costs one
//      null-prototype table lookup instead of building and hashing the
//      whole dotted string. Leaf nodes resolve their column by full name,
//      so "a.b" and a->b share a column and __proto__ is an ordinary key.
//   3. Cells finish during the walk into two flat parallel arrays (column
//      index, CSV field text) plus row offsets. No per-row objects.
//   4. Columns sort with default sort() (UTF-16 order). Dense tables emit
//      via a reusable array + join; wide sparse tables insertion-sort each
//      row's few entries by rank and bridge gaps with comma runs.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

let inPath = null;
let outPath = null;
try {
  const names = readdirSync('/input');
  if (names.length !== 0) {
    inPath = '/input/' + names[0];
    outPath = '/output/' + (names[0].endsWith('.in') ? names[0].slice(0, -3) + '.out' : names[0] + '.out');
  }
} catch {}
const rows = JSON.parse(readFileSync(inPath === null ? 0 : inPath, 'utf8'));

// Quote exactly when the field holds a comma, quote, LF or CR.
function esc(s) {
  if (s.indexOf(',') < 0 && s.indexOf('"') < 0 && s.indexOf('\n') < 0 && s.indexOf('\r') < 0) return s;
  return '"' + s.replaceAll('"', '""') + '"';
}
// Compact JSON array text never holds a literal LF/CR: two probes suffice.
function escArr(s) {
  if (s.indexOf(',') < 0 && s.indexOf('"') < 0) return s;
  return '"' + s.replaceAll('"', '""') + '"';
}

const colNames = [];
const colIndex = Object.create(null);
const entryCol = [];
const entryVal = [];
const rowStart = new Array(rows.length + 1);

// Trie node: [children (null-proto table), column index or -1, full name].
const root = [Object.create(null), -1, ''];

function walk(obj, node) {
  const children = node[0];
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const v = obj[k];
    let child = children[k];
    if (child === undefined) {
      child = [Object.create(null), -1, node[2] === '' ? k : node[2] + '.' + k];
      children[k] = child;
    }
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      walk(v, child); // nested plain object; {} adds no column
    } else {
      let idx = child[1];
      if (idx < 0) {
        idx = colIndex[child[2]];
        if (idx === undefined) {
          idx = colNames.length;
          colNames.push(child[2]);
          colIndex[child[2]] = idx;
        }
        child[1] = idx;
      }
      entryCol.push(idx);
      const t = typeof v;
      entryVal.push(
        t === 'string' ? esc(v)
        : v === null ? ''
        : t === 'object' ? escArr(JSON.stringify(v))
        : String(v)); // number in JSON.stringify form, or boolean
    }
  }
}

for (let r = 0; r < rows.length; r++) {
  rowStart[r] = entryCol.length;
  walk(rows[r], root);
}
rowStart[rows.length] = entryCol.length;

const cols = colNames.length;
let out;
if (cols === 0) {
  out = '\n'.repeat(rows.length + 1);
} else {
  const sorted = colNames.slice().sort();
  const rank = new Array(cols);
  const header = new Array(cols);
  for (let i = 0; i < cols; i++) {
    rank[colIndex[sorted[i]]] = i;
    header[i] = esc(sorted[i]);
  }
  const pieces = [header.join(',')];
  if (cols > 128 && entryCol.length < cols * rows.length / 4) {
    // Sparse: insertion-sort each row's entries by rank in place, then
    // bridge gaps with comma runs. Seeding prev = 0 makes the commas
    // before an entry one formula (rank for the first, rank-prev after)
    // and gives an empty row its cols-1 commas from the tail run.
    for (let r = 0; r < rows.length; r++) {
      const s = rowStart[r];
      const e = rowStart[r + 1];
      for (let i = s + 1; i < e; i++) {
        const c = entryCol[i];
        const rc = rank[c];
        if (rc < rank[entryCol[i - 1]]) {
          const val = entryVal[i];
          let j = i - 1;
          while (j >= s && rank[entryCol[j]] > rc) {
            entryCol[j + 1] = entryCol[j];
            entryVal[j + 1] = entryVal[j];
            j--;
          }
          entryCol[j + 1] = c;
          entryVal[j + 1] = val;
        }
      }
      let line = '';
      let prev = 0;
      for (let i = s; i < e; i++) {
        const rc = rank[entryCol[i]];
        line += ','.repeat(rc - prev) + entryVal[i];
        prev = rc;
      }
      pieces.push(line + ','.repeat(cols - 1 - prev));
    }
  } else {
    const row = new Array(cols);
    for (let r = 0; r < rows.length; r++) {
      row.fill('');
      for (let i = rowStart[r]; i < rowStart[r + 1]; i++) {
        row[rank[entryCol[i]]] = entryVal[i];
      }
      pieces.push(row.join(','));
    }
  }
  out = pieces.join('\n') + '\n';
}

if (outPath === null) process.stdout.write(out);
else writeFileSync(outPath, out);
