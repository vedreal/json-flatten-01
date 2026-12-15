# Fastest Nested JSON Flattener to Dotted CSV

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/vedreal/json-flatten-01/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/vedreal/json-flatten-01/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

Entry for the make.fun bounty "Fastest Nested JSON Flattener to Dotted CSV":
flatten a JSON array of objects into one CSV table, nested plain objects
becoming dotted columns (`user.name`), arrays kept as compact JSON text,
columns sorted in JavaScript's default UTF-16 order, fields quoted only
when they hold a comma, quote, LF or CR, LF after every line.

`node main.ts` reads the single file in `/input` and writes the matching
`/output/<id>.out`; with no `/input` it reads stdin and writes stdout (the
public sample check). `main.ts` is a one-line import of `main.mjs`, the
shape the kit notes timed fastest, since it keeps the bulk of the code out
of Node's type-stripping path.

## How it is fast

- One `JSON.parse` of the whole input (the kit's timings show hand-written
  scanners lose to the native parser).
- A path trie interns dotted column names: each distinct path is built and
  hashed once, after which a cell costs one null-prototype table lookup.
  Leaf nodes resolve their column by full name, so a dotted key (`"a.b"`)
  and the nested path `a -> b` share one column, and `__proto__` /
  `constructor` are ordinary keys.
- Cells are finished during the single walk into two flat parallel arrays
  (column index, CSV field text) plus a row-offset table: no per-row
  objects, no second walk.
- Emission adapts to the table shape: dense tables reuse one array and
  `join(',')`; very wide sparse tables insertion-sort each row's few
  entries by final rank and bridge the gaps with comma runs instead of
  materialising hundreds of empty cells per row.
- Escaping probes with `indexOf` (arrays need only comma/quote probes,
  since compact JSON never holds a literal LF/CR), and the output is built
  as pieces joined once.

See `BENCHMARKS.md` for local timings and correctness coverage.
