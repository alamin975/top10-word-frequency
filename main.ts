// Top-10 word frequency, fastest: one byte scan, FNV-1a hash, open-addressing
// table over the input buffer (start/length/count/hash per slot). Probes always
// compare the full word bytes, so hash collisions (incl. engineered pairs) and
// long words count correctly; counts are Int32 (pass 65,535). Top 10 kept by
// insertion, ties by ascending byte order compared directly on the buffer.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir).find((f) => f.endsWith('.in'));
const buf = readFileSync(inDir + '/' + name);
const n = buf.length;

let cap = 1 << 15;
while (cap < n / 24 && cap < 1 << 16) cap <<= 1;
let mask = cap - 1;
let starts = new Int32Array(cap).fill(-1);
let lens = new Int32Array(cap);
let cnts = new Int32Array(cap);
let hashes = new Int32Array(cap);
let used = 0;

let i = 0;
while (i < n) {
  let c = buf[i];
  if (c < 97 || c > 122) { i++; continue; }
  const st = i;
  let h = 2166136261 | 0;
  do {
    h = Math.imul(h ^ c, 16777619);
    i++;
    c = i < n ? buf[i] : 0;
  } while (c >= 97 && c <= 122);
  const len = i - st;
  let idx = (h ^ (h >>> 16)) & mask;
  for (;;) {
    const s0 = starts[idx];
    if (s0 < 0) {
      starts[idx] = st; lens[idx] = len; cnts[idx] = 1; hashes[idx] = h;
      if (++used > cap * 0.6) {
        const os = starts, ol = lens, oc = cnts, oh = hashes;
        cap <<= 1; mask = cap - 1;
        starts = new Int32Array(cap).fill(-1);
        lens = new Int32Array(cap); cnts = new Int32Array(cap); hashes = new Int32Array(cap);
        for (let j = 0; j < os.length; j++) {
          if (os[j] < 0) continue;
          let k = (oh[j] ^ (oh[j] >>> 16)) & mask;
          while (starts[k] >= 0) k = (k + 1) & mask;
          starts[k] = os[j]; lens[k] = ol[j]; cnts[k] = oc[j]; hashes[k] = oh[j];
        }
      }
      break;
    }
    if (hashes[idx] === h && lens[idx] === len) {
      let eq = true;
      for (let k = 0; k < len; k++) if (buf[s0 + k] !== buf[st + k]) { eq = false; break; }
      if (eq) { cnts[idx]++; break; }
    }
    idx = (idx + 1) & mask;
  }
}

// Byte-order compare of the words in slots a and b (prefix word first).
function cmpWord(a, b) {
  const la = lens[a], lb = lens[b], sa = starts[a], sb = starts[b];
  const m = la < lb ? la : lb;
  for (let k = 0; k < m; k++) {
    const d = buf[sa + k] - buf[sb + k];
    if (d) return d;
  }
  return la - lb;
}

const top = [];
for (let j = 0; j < cap; j++) {
  if (starts[j] < 0) continue;
  const c = cnts[j];
  if (top.length === 10) {
    const last = top[9];
    if (c < cnts[last] || (c === cnts[last] && cmpWord(j, last) >= 0)) continue;
  }
  let p = top.length < 10 ? top.length : 9;
  while (p > 0) {
    const q = top[p - 1];
    if (c > cnts[q] || (c === cnts[q] && cmpWord(j, q) < 0)) { top[p] = q; p--; }
    else break;
  }
  top[p] = j;
  if (top.length > 10) top.length = 10;
}

let out = '';
for (const j of top) out += buf.toString('latin1', starts[j], starts[j] + lens[j]) + ' ' + cnts[j] + '\n';
writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', out);
