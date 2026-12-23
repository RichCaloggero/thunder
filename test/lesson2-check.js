// Checks the lesson "Why is thunder so deep?": the sums in the text, the sounds, and the page.
//   bun test/lesson2-check.js
const fs = require('fs'), path = require('path'), { open, sleep } = require('./browser.js');
const FILE = 'lessons/why-thunder-is-deep.html', html = fs.readFileSync(path.join(__dirname, '..', FILE), 'utf8');
const mod = { exports: {} }; new Function('module', html.match(/<script>([\s\S]*?)<\/script>/)[1])(mod);
const Lesson = mod.exports, text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
let failed = 0, page;
const check = (ok, what) => { if (!ok) failed++; console.log((ok ? 'Pass: ' : 'FAIL: ') + what); };

// 1. Work every figure out again, without using the lesson's own code, and look for it in the text.
const R = kJ => Math.sqrt(kJ * 1000 / 101325 / Math.PI), ms = kJ => 2000 * R(kJ) / 342, st = d => 1 + 0.25 * Math.log(1 + d / (100 * R(100)));
const n = v => Math.round(v).toLocaleString('en-GB');
for (const s of [
  `100,000 divided by 101,325, or ${(1e5 / 101325).toFixed(3)} cubic metres`, `0.987 divided by 3.14 is ${(0.987 / 3.14).toFixed(3)}`,
  `The square root of 0.314 is ${Math.sqrt(0.314).toFixed(2)}, so the radius is ${R(100).toFixed(2)} metres`,
  `2 times 0.56 is ${(2 * R(100)).toFixed(2)} metres`, `is ${(ms(100) / 1000).toFixed(5)} seconds`, `get ${ms(100).toFixed(2)} milliseconds`, `1,000 divided by 3.28 is ${n(1000 / ms(100))} hertz`,
  ...[25, 100, 400].map(e => `${e} kilojoules per metre: ${ms(e).toFixed(1)} milliseconds, ${n(1000 / ms(e))} hertz`),
  ...[1000, 4000, 16000].map(d => `At ${n(d)} metres it is ${st(d).toFixed(2)} times as long: ${n(1000 / ms(100) / st(d))} hertz`),
  `is about ${(2 / 101325 / Math.PI).toFixed(7)}`, `the radius is ${(R(0.002) * 1000).toFixed(1)} millimetres`, `in about ${ms(0.002).toFixed(3)} milliseconds`, `about ${n(Math.round(1 / ms(0.002)) * 1000)} hertz`
]) check(text.includes(s), 'the text says "' + s + '"');
check(Math.abs(st(4000) - st(1000) - 0.34) < 0.006 && Math.abs(st(16000) - st(4000) - 0.34) < 0.006, 'each fourfold distance adds about 0.34 to the stretch');

// 2. Measure the sounds from their samples.
const RATE = 44100;
function strength(x, hz) { let a = 0, b = 0; for (let i = 0; i < x.length; i++) { a += x[i] * Math.cos(2 * Math.PI * hz * i / RATE); b += x[i] * Math.sin(2 * Math.PI * hz * i / RATE); } return Math.hypot(a, b); }
function strongest(x, lo, hi, step) { let best = 0, at = 0; for (let f = lo; f <= hi; f += step) { const s = strength(x, f); if (s > best) { best = s; at = f; } } return at; }
const rms = x => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
const single = Lesson.render('pair', RATE).parts;
check([[0, 1], [1, 10]].every(([i, m]) => Math.abs(strongest(single[i], 100 / m, 2000 / m, 5 / m) * m / 1000 - 0.667) < 0.05), 'one pulse is strongest at about two thirds of its frequency: ' + strongest(single[1], 10, 200, 0.5) + ' Hz for the 100 Hz pulse');
for (const [name, i, hz] of [['rows', 0, 1000], ['rows', 1, 100], ['four', 0, 250], ['scatter', 0, 1000 / ms(100)]]) {
  const f = strongest(Lesson.render(name, RATE).parts[i], hz * 0.4, hz * 2.6, 1);
  check(Math.abs(f - hz) < 2, `row in "${name}" sounds at ${Math.round(f)} Hz, ${Math.round(hz)} expected`);
}
// average frequency, weighted by energy, up to 3,000 Hz: scattered pulses must get deeper in the right order
const centre = x => { let a = 0, b = 0; for (let f = 20; f < 3000; f += 7) { const s = strength(x, f) ** 2; a += s; b += s * f; } return b / a; };
const e = Lesson.render('energies', RATE).parts.map(centre), t = Lesson.render('travel', RATE).parts.map(centre);
check(e[0] > 1.5 * e[1] && e[1] > 1.5 * e[2] && t[0] > 1.5 * t[1], `average frequency falls with energy (${e.map(n).join(', ')} Hz) and with distance (${t.map(n).join(', ')} Hz)`);
for (const [name, o] of [['pair'], ['rows'], ['four'], ['scatter'], ['energies'], ['travel'], ...[[10, 0], [10, 20000], [3000, 0], [3000, 20000]].map(([energy, distance]) => ['own', { energy, distance }])]) {
  const r = Lesson.render(name, RATE, o), pk = r.samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  check(pk > 0.1 && pk <= 0.901 && r.samples.every(isFinite), `${name}${o ? ' ' + o.energy + ' kJ, ' + o.distance + ' m' : ''}: ${(r.samples.length / RATE).toFixed(1)} s, peak ${pk.toFixed(2)}, average level of each part ${r.parts.map(p => rms(p).toFixed(3)).join(', ')}`);
}

// 3. Answers: right ones, and each likely slip gets its own hint.
for (const [q, x, want] of [['hertz', 250, /^Yes/], ['hertz', 0.25, /whole second/], ['hertz', 4000, /multiplied/], ['radius', 0.56, /^Yes/], ['radius', 0.5605, /^Yes/], ['radius', 0.6, /^Yes/],
  ['radius', 0.314, /radius squared/], ['radius', 0.99, /area itself/], ['radius', 1.12, /half/], ['radius', 7, /^Not quite/], ['length', 3.3, /^Yes/], ['length', 3.28, /^Yes/], ['length', 1.6, /centre to the edge/],
  ['length', 0.0033, /in seconds/], ['length', 305, /frequency/], ['times', 4, /^Yes/], ['times', 2, /1\.4 times/], ['times', 1.4, /other way/], ['times', 8, /^Not quite/], ['times', NaN, /^Type/]])
  check(want.test(Lesson.judge(q, x)), `answer ${x} for "${q}": ${Lesson.judge(q, x)}`);

// 4. The page itself, in a browser, with real key presses.
async function main() {
  page = await open(FILE);
  const run = js => page.run(js), enter = () => page.key('Enter', 'Enter', 13, 0, '\r'), txt = id => run(`document.getElementById('${id}').textContent`);
  const focus = id => run('document.activeElement.id').then(v => v === id);
  check(await run("[...document.querySelectorAll('input')].every(e => e.labels.length === 1)"), 'every input has a label');
  check(await run("[...document.querySelectorAll('button[data-sound]')].every(b => document.getElementById(b.dataset.sound + '-status'))"), 'every sound has a place to report its result');
  check(await run("(() => { let last = 0; return [...document.querySelectorAll('h1,h2,h3')].every(h => { const v = +h.tagName[1], ok = v <= last + 1; last = v; return ok; }); })()"), 'headings are in order');
  check(await run("[...document.querySelectorAll('svg')].every(s => s.getAttribute('aria-hidden') === 'true' && s.closest('figure').querySelector('figcaption').textContent.trim())"), 'every picture is hidden from screen readers and has a figcaption');
  for (const [id, v] of [['hertz', 250], ['radius', 0.56], ['length', 3.3], ['times', 4]]) {
    await run(`document.getElementById('${id}').focus(); document.getElementById('${id}').value = '${v}'`); await enter(); await sleep(150);
    check(/^Yes/.test(await txt(id + '-status')) && await focus(id), `Enter checks "${id}" and keeps focus`);
  }
  for (const s of ['pair', 'rows', 'scatter', 'energies', 'travel']) { await run(`document.querySelector('[data-sound=${s}]').click()`); await sleep(60); }
  await run("document.querySelector('[data-sound=four]').click()"); await sleep(2200);
  check(await txt('four-status') === 'Finished.' && await txt('travel-status') === '', 'each new sound replaces the last');
  await run("document.getElementById('dist').focus(); document.getElementById('dist').value = '99999'"); await enter(); await sleep(200);
  check(await run("document.getElementById('dist').value") === '20000' && await focus('dist') && await txt('own-status') === '', 'Enter plays my pulses, corrects the range, keeps focus and stays quiet');
  await enter(); await sleep(100);
  check(await txt('own-status') === 'Stopped.', 'the same request again stops it');
  await run("document.getElementById('dist').value = '4000'"); await enter(); await sleep(3200);
  check(/0\.56 metres, pulse 6\.8 milliseconds, frequency 147 hertz/.test(await txt('own-status')) && await focus('dist'), 'then reports: ' + await txt('own-status'));
  const links = await run("[...document.querySelectorAll('main a')].map(a => a.getAttribute('href'))");
  check(links.every(l => fs.existsSync(path.join(__dirname, '..', 'lessons', l))), 'links point at real files: ' + links.join(', '));
  check(!page.errors.length, 'no script errors ' + page.errors.join('; '));
  if (process.argv[2] === 'shot') {
    const s = await page.send('Page.captureScreenshot', { captureBeyondViewport: true, format: 'png', clip: { x: 0, y: 0, width: 760, height: 3300, scale: 0.6 } });
    fs.writeFileSync(process.argv[3], Buffer.from(s.data, 'base64'));
  }
}
try { await main(); } catch (err) { failed++; console.log('FAIL: ' + err.message); }
if (page) await page.close();
console.log(failed ? failed + ' checks failed.' : 'All checks passed.');
process.exit(failed ? 1 : 0);
