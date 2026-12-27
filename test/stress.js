// Renders random and extreme settings and reports crashes, silence or invalid samples.
//   bun test/stress.js [first random seed] [seconds to run] [extreme]
// Settings stay in the natural range unless "extreme" is given. Then a few controls at a
// time are pushed anywhere up to the limits of the page, and the physics of that is checked.
const lib = require('./thunder-lib.js'), path = require('path');
const TC = lib.loadCore(path.join(__dirname, '..', 'thunder-synthesiser.html'));
const seed = Number(process.argv[2] || 100), budget = Number(process.argv[3] || 45) * 1000;
const extreme = process.argv[4] === 'extreme', LIMITS = {}, FULL = {};
for (const c of TC.CONTROLS) { LIMITS[c.id] = c.nat; FULL[c.id] = [c.min, c.max]; }
if (extreme) {
  const loud = [100, 3000, 20000, 1000000].map(energyKJm => TC.render(Object.assign({}, TC.DEFAULTS, { energyKJm }), 48000).info);
  if (!loud.every((x, i) => !i || (x.peakPa > loud[i - 1].peakPa && x.strike.watts > loud[i - 1].strike.watts))) { console.log('FAILED: more energy is not louder'); process.exit(1); }
  if (TC.vacuumLimit(-1e9) < -101326 || TC.vacuumLimit(-1000) !== -1000) { console.log('FAILED: vacuum limit'); process.exit(1); }
}
const rnd = TC.mulberry32(seed), places = Object.keys(TC.LANDSCAPES);
const cases = [{}, // defaults, everything off, everything at maximum, almost overhead
  { turbulence: 0, reverbAmt: 0, groundRefl: 0, microTort: 0, tortuosityDeg: 0, branches: 0, cloudKm: 0, strokes: 1 },
  { distanceKm: 30, cloudBaseM: 6000, cloudKm: 30, strokes: 6, landscape: 'mountains', reverbAmt: 2, turbulence: 3, branches: 10 },
  { distanceKm: .1, cloudBaseM: 400, cloudKm: 0, strikeType: 'ic' }];
if (extreme) {
  cases.length = 0;
  for (const k in FULL) for (const v of FULL[k]) cases.push({ [k]: v });   // each control alone at each end
  cases.push({ energyKJm: 20000 }, { energyKJm: 20000, distanceKm: .1 });
  for (let i = cases.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cases[i], cases[j]] = [cases[j], cases[i]]; }
}
let bad = 0, n = 0, slowest = 0; const t0 = Date.now();
while ((cases.length && !extreme) || Date.now() - t0 < budget) {
  let p = cases.shift();
  if (!p) {
    p = { strikeType: rnd() < .5 ? 'cg' : 'ic', landscape: places[Math.floor(rnd() * places.length)], seed: 1 + Math.floor(rnd() * 1e8) };
    for (const k in LIMITS) {                      // one time in five at each end of the range
      const [a, b] = LIMITS[k], u = rnd(), v = u < .2 ? a : u > .8 ? b : a + (b - a) * rnd();
      if (extreme && rnd() < .2) { const [c, d] = FULL[k]; p[k] = c + (d - c) * rnd() ** 3; continue; }
      p[k] = k === 'strokes' || k === 'branches' ? Math.round(v) : v;
    }
  }
  n++;
  try {
    const t = Date.now(), o = TC.render(Object.assign({}, TC.DEFAULTS, p), 48000);
    slowest = Math.max(slowest, Date.now() - t);
    if (!(o.info.peakPa > 0) || !o.left.every(Number.isFinite) || !o.right.every(Number.isFinite)) throw new Error('silent or invalid output');
    if (!Object.values(o.info.strike).every(v => v > 0 && Number.isFinite(v))) throw new Error('invalid electrical figures');
  } catch (e) { bad++; console.log('FAILED: ' + e.message + ' with ' + JSON.stringify(p)); }
}
if (extreme && cases.length) console.log(cases.length + ' of the single-control cases were not reached.');
console.log(`${n} settings tried, ${bad} failed. Slowest render ${slowest} ms.`);
process.exit(bad ? 1 : 0);
