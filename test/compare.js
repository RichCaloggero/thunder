// Measures the recordings and the synthesizer with the same ruler.
//   bun test/compare.js recordings         measure the real recordings
//   bun test/compare.js presets [seed]     render all presets to test/output and measure them
//   bun test/compare.js distances          render one flash at 1, 2, 3 and 5 km, with and without the landscape
//   bun test/compare.js presets 7 old.html measure another version of the page
const lib = require('./thunder-lib.js'), fs = require('fs'), path = require('path');
const mode = process.argv[2], page = path.resolve(process.argv[4] || path.join(__dirname, '..', 'thunder-synthesiser.html'));
const out = path.join(__dirname, 'output'), RATE = 44100;

function render(TC, params, name, label) {
  const t0 = Date.now(), r = TC.render(Object.assign({}, TC.DEFAULTS, params), RATE), ms = Date.now() - t0;
  fs.mkdirSync(out, { recursive: true });
  lib.writeWav(path.join(out, name + '.wav'), r.left, r.right, RATE);
  lib.print(lib.measure(r.left, r.right, RATE, `${label} (rendered in ${ms} ms, estimated peak ${r.info.peakSPL.toFixed(0)} dB SPL)`));
}

if (mode === 'recordings') {
  const dir = path.join(__dirname, 'recordings');
  for (const f of fs.readdirSync(dir).filter(f => /\.(mp3|wav|ogg|flac)$/i.test(f)).sort()) {
    const w = lib.readAudio(path.join(dir, f)), r = lib.measure(w.L, w.R, w.fs, f);
    r.label += ` (measured from ${(r.i0 / w.fs).toFixed(1)} to ${(r.i1 / w.fs).toFixed(1)} s)`;
    lib.print(r);
  }
} else if (mode === 'presets') {
  const TC = lib.loadCore(page), seed = Number(process.argv[3] || 20260724);
  for (const pr of TC.PRESETS) render(TC, Object.assign({}, pr.p, { seed }), pr.name.toLowerCase().replace(/[^a-z]+/g, '-') + '-' + seed, pr.name);
} else if (mode === 'distances') {
  const TC = lib.loadCore(page), base = TC.PRESETS.find(p => p.name === 'A few kilometres away').p;
  for (const d of [1, 2, 3, 5]) for (const reverbAmt of [1, 0])
    render(TC, Object.assign({}, base, { distanceKm: d, reverbAmt, seed: 11 }), `distance-${d}km-${reverbAmt ? 'landscape' : 'free-field'}`, `${d} km, ${reverbAmt ? 'with' : 'without'} landscape`);
} else console.log('Usage: bun test/compare.js recordings | presets [seed] [page.html] | distances');
