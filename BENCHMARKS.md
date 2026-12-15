# Benchmarks and correctness

Local machine: throttled shared VM, Node v24 (grader is Node 22), so
absolute times are inflated and noisy (an empty `node -e ''` alone medians
89-171 ms here, versus 80-130 ms on the kit's test machine). Medians of 7
round-robin end-to-end runs per input, stdin to stdout, output hashes
verified identical across variants. Treat gaps under ~10% as noise; the
totals and the practice column are the signal.

Inputs: the kit practice example plus synthetic inputs mimicking each of
the 10 hidden-test shapes described in the rules (log, wide sparse,
arrays, deep nesting, tricky key order, long values, mixed shapes,
numbers, API users, quoting-heavy text), and a 200k-row stress input
(15 MB, beyond the 4 MiB hidden bound).

| input | bytes | final (trie + hybrid emit) | concat-path variant | always-dense variant |
|---|---:|---:|---:|---:|
| arrays | 149,958 | 141.6 ms | 179.1 ms | 177.3 ms |
| big200k | 15,122,381 | 1018.2 ms | 1158.9 ms | 1036.5 ms |
| deep | 513,804 | 133.2 ms | 131.5 ms | 129.3 ms |
| keys | 183,849 | 110.2 ms | 106.4 ms | 107.1 ms |
| log | 866,409 | 203.5 ms | 194.5 ms | 198.4 ms |
| long | 758,229 | 190.6 ms | 199.8 ms | 190.7 ms |
| mixed | 130,728 | 106.4 ms | 107.4 ms | 104.2 ms |
| numbers | 298,286 | 106.5 ms | 112.2 ms | 106.2 ms |
| practice | 812,271 | 172.0 ms | 161.7 ms | 190.2 ms |
| text | 435,562 | 130.0 ms | 128.9 ms | 136.5 ms |
| users | 416,784 | 118.2 ms | 109.9 ms | 116.1 ms |
| wide | 176,167 | 109.3 ms | 111.1 ms | 111.3 ms |
| **total** | | **2539.7 ms** | **2701.5 ms** | **2603.8 ms** |

Design choices measured along the way:

- `main.ts` as a one-line import of `main.mjs` beat the same code inline
  in `main.ts` by ~7% on practice locally (type stripping the whole file
  costs more than loading the module), matching the kit's fastest shape.
- Trie-interned paths beat concatenating the dotted name per cell on
  total, driven by arrays, long keys and the 200k stress.
- Sparse comma-run emission beat always-dense on practice (~900 columns:
  172 vs 190 ms); dense `fill` + `join` wins on narrow tables, hence the
  hybrid threshold (sparse only above 128 columns at under 1/4 density).
- `indexOf` escape probes, regex escape, `includes`, node-as-array vs
  node-as-object, plain-array vs `Int32Array` rank, one-string vs pieces
  output, and `for...in` vs `Object.keys` were all within local noise;
  the shipped choices favour the hidden shapes (random key order argues
  for `Object.keys`; pieces output matches the kit's fastest program).

## Correctness

- All 5 kit examples byte-identical (`cmp` clean), including the
  812 KB practice input and its 1.46 MB reference output.
- 474 cases against a slow independent reference implementation: hand
  cases for `__proto__`/`constructor`/`toString` keys, dotted-key versus
  nested-path column collision, empty objects, null, arrays of objects,
  `1e+21` / `1e-7` / `0.000001` / `-0`, CRLF and lone-quote/comma strings,
  emoji vs U+FF5A vs U+E000 sort order, keys needing quotes, 30-deep
  nesting; plus 300 seeded fuzz trees (keys with dots/commas/quotes/
  emoji/proto names, every value kind) each also run in `\u`-escaped and
  indented forms. All passed. A further 106 cases re-ran clean after the
  final walk change.
