// Renders random and extreme settings and reports crashes, silence or invalid samples.
//   bun test/stress.js [first random seed] [seconds to run]
const lib = require('./thunder-lib.js'), path = require('path');
const TC = lib.loadCore(path.join(__dirname, '..', 'thunder-synthesiser.html'));
const seed = Number(process.argv[2] || 100), budget = Number(process.argv[3] || 45) * 1000;
const LIMITS = { distanceKm: [.1, 30], energyKJm: [10, 3000], strokes: [1, 6], strokeGapMs: [15, 150], cloudBaseM: [400, 6000], cloudKm: [0, 30],
  tortuosityDeg: [0, 35], branches: [0, 10], microTort: [0, 1], tempC: [-20, 45], humidity: [1, 100], lapseKkm: [-6, 12],
  turbulence: [0, 3], groundRefl: [0, 1], reverbAmt: [0, 2] };
const rnd = TC.mulberry32(seed), places = Object.keys(TC.LANDSCAPES);
const cases = [{}, // defaults, everything off, everything at maximum, almost overhead
  { turbulence: 0, reverbAmt: 0, groundRefl: 0, microTort: 0, tortuosityDeg: 0, branches: 0, cloudKm: 0, strokes: 1 },
  { distanceKm: 30, cloudBaseM: 6000, cloudKm: 30, strokes: 6, landscape: 'mountains', reverbAmt: 2, turbulence: 3, branches: 10 },
  { distanceKm: .1, cloudBaseM: 400, cloudKm: 0, strikeType: 'ic' }];
let bad = 0, n = 0, slowest = 0; const t0 = Date.now();
while (cases.length || Date.now() - t0 < budget) {
  let p = cases.shift();
  if (!p) {
    p = { strikeType: rnd() < .5 ? 'cg' : 'ic', landscape: places[Math.floor(rnd() * places.length)], seed: 1 + Math.floor(rnd() * 1e8) };
    for (const k in LIMITS) {                      // one time in five at each end of the range
      const [a, b] = LIMITS[k], u = rnd(), v = u < .2 ? a : u > .8 ? b : a + (b - a) * rnd();
      p[k] = k === 'strokes' || k === 'branches' ? Math.round(v) : v;
    }
  }
  n++;
  try {
    const t = Date.now(), o = TC.render(Object.assign({}, TC.DEFAULTS, p), 48000);
    slowest = Math.max(slowest, Date.now() - t);
    if (!(o.info.peakPa > 0) || !o.left.every(Number.isFinite) || !o.right.every(Number.isFinite)) throw new Error('silent or invalid output');
  } catch (e) { bad++; console.log('FAILED: ' + e.message + ' with ' + JSON.stringify(p)); }
}
console.log(`${n} settings tried, ${bad} failed. Slowest render ${slowest} ms.`);
process.exit(bad ? 1 : 0);
