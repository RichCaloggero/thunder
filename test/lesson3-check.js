// Checks the lesson "Why does distant thunder lose its crack?": the sums in the text, the sounds, and the page.
//   bun test/lesson3-check.js
const fs = require('fs'), path = require('path'), { open, sleep } = require('./browser.js'), lib = require('./thunder-lib.js');
const FILE = 'lessons/why-thunder-loses-its-crack.html', html = fs.readFileSync(path.join(__dirname, '..', FILE), 'utf8');
const mod = { exports: {} }; new Function('module', html.match(/<script>([\s\S]*?)<\/script>/)[1])(mod);
const Lesson = mod.exports, text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
let failed = 0, page;
const check = (ok, what) => { if (!ok) failed++; console.log((ok ? 'Pass: ' : 'FAIL: ') + what); };

// 1. Work every figure out again from the synthesizer's absorption, and look for it in the text.
const synth = lib.loadCore(path.join(__dirname, '..', 'thunder-synthesiser.html')).absorption;
const dB = (f, km, h = 70) => synth(f, 18, h) * km * 1000, left = d => Math.pow(10, -d / 20), n = v => Math.round(v).toLocaleString('en-GB');
let worst = 0; for (const f of [50, 125, 1000, 8000]) for (const h of [1, 10, 70, 100]) worst = Math.max(worst, Math.abs(Lesson.loss(f, h, 1000) / dB(f, 1, h) - 1));
check(worst < 1e-9, 'the lesson and the synthesizer agree on air absorption');
const pct = (f, km) => { const v = 100 * left(dB(f, km)); return v < 5 ? v.toFixed(1) : n(v); };
for (const s of [
  `125 hertz keeps ${pct(125, 1)} per cent`, `2,000 hertz keeps only ${pct(2000, 1)} per cent`, `0.36 times 0.36 is 0.13, which is ${pct(2000, 2)} per cent`, `and ${pct(2000, 4)} per cent after four`,
  `Carry on multiplying by 0.36: ${(100 * 0.36 ** 3).toFixed(1)} per cent`, `Half the pressure is ${n(20 * Math.log10(2))} decibels less`, `36 per cent of the pressure is ${dB(2000, 1).toFixed(1)} decibels less`,
  `which is ${n(dB(2000, 4))} decibels`, `only ${dB(125, 1).toFixed(2)} decibels each kilometre, or ${dB(125, 4).toFixed(1)} over`,
  `That is 3 times 8.8, or ${dB(2000, 3).toFixed(1)} decibels`, `Add them: ${(12 + dB(2000, 3)).toFixed(1)} decibels`, `for the air: ${n(12 + dB(125, 3))} decibels in all`, `ends up ${n(dB(2000, 3) - dB(125, 3))} decibels further down`,
  `125 hertz: ${pct(125, 4)} per cent left`, ...[250, 500, 1000, 2000].map(f => `${n(f)} hertz: ${pct(f, 4)} per cent`), `about 1 part in ${n(Math.round(1 / left(dB(4000, 4)) / 10000) * 10000)}`,
  `60 divided by 8.8 is ${(60 / dB(2000, 1)).toFixed(1)} kilometres`, `is about ${Math.round(60 / dB(125, 1) / 10) * 10} kilometres`, `a 1,000 hertz note loses ${n(dB(1000, 4))} decibels at 70 per cent humidity, but ${n(dB(1000, 4, 10))} decibels at 10 per cent`
]) check(text.includes(s), 'the text says "' + s + '"');
for (const [i, f] of [125, 250, 500, 1000].entries()) {
  const top = +html.match(new RegExp(`M${28 + 50 * i} 180V[\\d.]+Q${28 + 50 * i} ([\\d.]+)`))[1];
  check(Math.abs((180 - top) / 1.5 - 100 * left(dB(f, 4))) < 0.6, `the ${f} hertz bar is ${((180 - top) / 1.5).toFixed(0)} per cent tall`);
}

// 2. Measure the sounds from their samples.
const RATE = 44100, rms = x => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length), sounds = {};
const strength = (x, hz) => { let a = 0, b = 0; for (let i = 0; i < x.length; i++) { a += x[i] * Math.cos(2 * Math.PI * hz * i / RATE); b += x[i] * Math.sin(2 * Math.PI * hz * i / RATE); } return a * a + b * b; };
// a narrow band, because over 16 km the loss changes noticeably even within a few per cent of a frequency
const near = (x, hz) => { let s = 0; for (let f = hz * 0.99; f < hz * 1.01; f += hz / 1000) s += strength(x, f); return s; };
for (const [name, o] of [['spread'], ['high'], ['low'], ['thunder'], ['dry'], ...[[0, 70], [20000, 1], [20000, 100]].map(([distance, humidity]) => ['own', { distance, humidity }])]) {
  const r = sounds[name] = Lesson.render(name, RATE, o), pk = r.samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  check(pk > 0.1 && pk <= 0.901 && r.samples.every(isFinite), `${name}${o ? ' ' + o.distance + ' m, ' + o.humidity + ' per cent' : ''}: ${(r.samples.length / RATE).toFixed(1)} s, peak ${pk.toFixed(2)}, average level of each part ${r.parts.map(p => rms(p).toFixed(4)).join(', ')}`);
}
for (const [name, f] of [['high', 2000], ['low', 125]]) check(Math.abs(20 * Math.log10(rms(sounds[name].parts[0]) / rms(sounds[name].parts[4])) - dB(f, 4)) < 0.1, `the last ${f} hertz beep is ${dB(f, 4).toFixed(1)} decibels below the first`);
// high against low within one sound, compared with the same balance at the channel
const tilt = x => 10 * Math.log10(near(x, 125) / near(x, 1000)), base = tilt(sounds.thunder.parts[0]);
for (const [i, km] of [[1, 1], [2, 4], [3, 16]]) { const got = tilt(sounds.thunder.parts[i]) - base, want = dB(1000, km) - dB(125, km); check(Math.abs(got - want) < 1.5, `thunder through ${km} km: 1,000 hertz falls ${got.toFixed(1)} decibels further than 125 hertz, ${want.toFixed(1)} expected`); }
check(tilt(sounds.dry.parts[1]) > tilt(sounds.dry.parts[0]) + 20, 'dry air is much duller than damp air');

// 3. Answers: right ones, and each likely slip gets its own hint.
for (const [q, x, want] of [['left', 13, /^Yes/], ['left', 12.96, /^Yes/], ['left', 0.13, /fraction/], ['left', 0, /twice/], ['left', 18, /half of 36/], ['left', 72, /added/], ['left', 64, /takes away/], ['left', 50, /^Not quite/], ['left', NaN, /^Type/],
  ['total', 38, /^Yes/], ['total', 38.4, /^Yes/], ['total', 26.4, /air alone/], ['total', 12, /spreading alone/], ['total', 47, /only 3 more/], ['total', 35, /no spreading/], ['total', 32.4, /one doubling/], ['total', 44.4, /each doubling/], ['total', 5, /^Not quite/]])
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
  for (const [id, v] of [['left', 13], ['total', 38]]) {
    await run(`document.getElementById('${id}').focus(); document.getElementById('${id}').value = '${v}'`); await enter(); await sleep(150);
    check(/^Yes/.test(await txt(id + '-status')) && await focus(id), `Enter checks "${id}" and keeps focus`);
  }
  for (const s of ['spread', 'low', 'thunder', 'dry']) { await run(`document.querySelector('[data-sound=${s}]').click()`); await sleep(60); }
  await run("document.querySelector('[data-sound=high]').click()"); await sleep(5200);
  check(await txt('high-status') === 'Finished.' && await txt('dry-status') === '', 'each new sound replaces the last');
  await run("document.getElementById('dist').focus(); document.getElementById('dist').value = '99999'"); await enter(); await sleep(300);
  check(await run("document.getElementById('dist').value") === '20000' && await focus('dist') && await txt('own-status') === '', 'Enter plays my air, corrects the range, keeps focus and stays quiet');
  await enter(); await sleep(100);
  check(await txt('own-status') === 'Stopped.', 'the same request again stops it');
  await run("document.getElementById('dist').value = '4000'"); await enter(); await sleep(3500);
  check(/took 1\.4 decibels from 125 hertz, 10\.5 decibels from 500 hertz, 35\.2 decibels from 2,000 hertz/.test(await txt('own-status')) && await focus('dist'), 'then reports: ' + await txt('own-status'));
  const links = await run("[...document.querySelectorAll('a')].map(a => a.getAttribute('href'))");
  check(links.every(l => fs.existsSync(path.join(__dirname, '..', 'lessons', l))), 'links point at real files: ' + links.join(', '));
  check(!page.errors.length, 'no script errors ' + page.errors.join('; '));
  if (process.argv[2] === 'shot') {
    const y = await run("document.querySelector('figure').getBoundingClientRect().top + scrollY - 60");
    const s = await page.send('Page.captureScreenshot', { captureBeyondViewport: true, format: 'png', clip: { x: 0, y, width: 760, height: 900, scale: 1 } });
    fs.writeFileSync(process.argv[3], Buffer.from(s.data, 'base64'));
  }
}
try { await main(); } catch (err) { failed++; console.log('FAIL: ' + err.message); }
if (page) await page.close();
console.log(failed ? failed + ' checks failed.' : 'All checks passed.');
process.exit(failed ? 1 : 0);
