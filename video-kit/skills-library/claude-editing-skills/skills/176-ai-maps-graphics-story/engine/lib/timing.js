// timing.js: turns the voice's word times into helpers for story.js.
//   T('north')       start of line "north"          T('north.3')  start of word 3 (from 0) of that line
//   T('north', .4)   0.4 s after it                 T.end('north') / T.end('north.3')  end of the line / word
//   T.w('north', 'Iceland')  start of the first word in that line that begins with "Iceland"
export function timing(words) {
  const lines = {}; for (const w of words) (lines[w.line] ??= []).push(w);
  const pick = (ref) => { const [id, n] = String(ref).split('.'); const L = lines[id]; if (!L) throw new Error(`no line "${id}" in words.json`); return n === undefined ? L : [L[Math.min(+n, L.length - 1)]]; };
  const T = (ref, plus = 0) => pick(ref)[0].s + plus;
  T.end = (ref, plus = 0) => { const L = pick(ref); return L[L.length - 1].e + plus; };
  T.w = (id, word, plus = 0) => { const L = lines[id]; const k = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, ''); const w = L.find((x) => k(x.w).startsWith(k(word))); if (!w) throw new Error(`no word "${word}" in line "${id}"`); return w.s + plus; };
  T.lines = lines; T.words = words; T.last = words.length ? words[words.length - 1].e : 0;
  return T;
}
