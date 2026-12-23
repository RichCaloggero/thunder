// Checks the lesson "Why does thunder last so long?": the sums in the text, the sounds, and the page.
//   bun test/lesson-check.js
// Add the word wav to also write the sounds to test/output, without ticks.
const fs = require('fs'), path = require('path'), { open, sleep } = require('./browser.js'), lib = require('./thunder-lib.js');
const FILE = 'lessons/why-thunder-lasts.html', html = fs.readFileSync(path.join(__dirname, '..', FILE), 'utf8');
const mod = {}; new Function('module', html.match(/<script>([\s\S]*?)<\/script>/)[1])(Object.assign(mod, { exports: {} }));
const Lesson = mod.exports, text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
let failed = 0, page;
const check = (ok, what) => { if (!ok) failed++; console.log((ok ? 'Pass: ' : 'FAIL: ') + what); };

// 1. Work every figure out again, and look for the sentence that states it.
const c = 342, top = d => Math.hypot(d, 2200), n = v => Math.round(v).toLocaleString('en-GB'), h = r => Math.sqrt(r * r - 1e6);
for (const s of [
  `1,000 divided by 342 is ${(1000 / c).toFixed(1)} seconds`,
  `the top is ${n(top(1000))} metres away`, `${n(top(1000) - 1000)} divided by 342 is ${((top(1000) - 1000) / c).toFixed(1)} seconds`,
  `the top is ${n(top(4000))} metres away`, `${n(top(4000) - 4000)} divided by 342 is ${((top(4000) - 4000) / c).toFixed(1)} seconds`,
  `the lowest ${n(h(1000 + c / 10))} metres`, `the top ${n(2200 - h(top(1000) - c / 10))} metres`, `which takes ${(2200 / c).toFixed(1)} seconds`,
  `${n(top(4000) - 1000)} divided by 342 is ${((top(4000) - 1000) / c).toFixed(1)} seconds`, `The same sum gives ${((top(7000) - 4000) / c).toFixed(1)} seconds`,
  `uses ${Lesson.render('rod', 8000).pops} pieces`, `about ${n(Math.round(6 * c / 10) * 10)} metres away`, `about ${n(Math.round(8 * c / 10) * 10)} metres further`
]) check(text.includes(s), 'the text says "' + s + '"');

// 2. Time each sound from its samples, and list its level so that swells and dips can be seen.
const RATE = 44100, expected = { ends: 4.14, rod: 4.14, farRod: 1.65, cloud: 10.42, farCloud: 9.76 };
for (const name of ['flash', 'ends', 'rod', 'farRod', 'cloud', 'farCloud', 'crooked']) {
  const r = Lesson.render(name, RATE), x = r.samples; let a = 0, b = x.length - 1;
  while (x[a] === 0) a++; while (x[b] === 0) b--;
  const measured = (b - a) / RATE, want = name === 'flash' ? 2.92 : expected[name] || r.lasts;
  const lev = lib.rmsEnv(x.subarray(a, b), RATE, Math.min(0.25, measured / 6), Math.min(0.5, measured / 6)).map(v => Math.round(20 * Math.log10(v)));
  check(Math.abs(measured - want) < 0.03 && x.every(isFinite), `${name}: ${measured.toFixed(2)} s from the samples, ${want.toFixed(2)} s expected. Level each half second or less, dBFS: ${lev.join(' ')}`);
  if (process.argv[2] === 'wav') lib.writeWav(path.join(__dirname, 'output', 'lesson-' + name + '.wav'), x, x, RATE);
}
for (const [d, height] of [[0, 200], [0, 6000], [20000, 200], [20000, 6000]]) {
  const r = Lesson.render('own', RATE, { distance: d, height, ticks: true });
  check(r.samples.every(v => Math.abs(v) < 1) && Math.abs(r.lasts - (Math.hypot(d, height) - d) / c) < 1e-6, `own numbers, distance ${d}, height ${height}: ${r.lasts.toFixed(2)} s`);
}

// 3. Answers: right ones, and each likely slip gets its own hint.
for (const [q, x, want] of [['near', 4.1, /^Yes/], ['near', 4.14, /^Yes/], ['near', 1417, /in metres\. Divide/], ['near', 2417, /distance to the top in metres/], ['near', 2.9, /first sound arrives/],
  ['near', 7.1, /from the top arrives/], ['near', 6.4, /height divided/], ['near', 50, /^Not quite/], ['near', NaN, /^Type a number/],
  ['far', 1.7, /^Yes/], ['far', 1.65, /^Yes/], ['far', 4.1, /answer at 1,000/], ['far', 11.7, /first sound arrives/], ['far', 13.3, /from the top arrives/]])
  check(want.test(Lesson.judge(q, x)), `answer ${x} for "${q}": ${Lesson.judge(q, x)}`);

// 4. The page itself, in a browser, with real key presses.
async function main() {
  page = await open(FILE);
  const run = js => page.run(js), enter = () => page.key('Enter', 'Enter', 13, 0, '\r'), txt = id => run(`document.getElementById('${id}').textContent`);
  const focus = id => run('document.activeElement.id').then(v => v === id);
  check(await run("[...document.querySelectorAll('input')].every(e => e.labels.length === 1)"), 'every input has a label');
  check(await run("[...document.querySelectorAll('button[data-sound]')].every(b => document.getElementById(b.dataset.sound + '-status'))"), 'every sound has a place to report its result');
  check(await run("(() => { let last = 0; return [...document.querySelectorAll('h1,h2,h3')].every(h => { const v = +h.tagName[1], ok = v <= last + 1; last = v; return ok; }); })()"), 'headings are in order');
  await run("document.getElementById('near').focus(); document.getElementById('near').value = '4.1'"); await enter(); await sleep(200);
  check(/^Yes/.test(await txt('near-status')) && await focus('near'), 'Enter checks an answer and keeps focus');
  await run("document.getElementById('dist').focus(); document.getElementById('dist').value = '99999'"); await enter(); await sleep(200);
  check(await run("document.getElementById('dist').value") === '20000' && await focus('dist'), 'Enter plays my channel, corrects the range and keeps focus');
  check(await txt('own-status') === '', 'nothing is announced while a sound plays');
  await enter(); await sleep(100);
  check(await txt('own-status') === 'Stopped.', 'the same request again stops it');
  await run("document.querySelector('[data-sound=rod]').click()"); await sleep(300);
  await run("document.querySelector('[data-sound=farRod]').click()"); await sleep(3500);
  check(/^Finished\. It lasted 1\.7 seconds/.test(await txt('farRod-status')) && await txt('rod-status') === '', 'a new sound replaces the old one, then reports: ' + await txt('farRod-status'));
  check(await run("document.querySelector('main a').href.endsWith('/thunder-synthesiser.html')") && fs.existsSync(path.join(__dirname, '..', 'thunder-synthesiser.html')), 'the link to the synthesizer points at a real file');
  check(!page.errors.length, 'no script errors ' + page.errors.join('; '));
  if (process.argv[2] === 'shot') {
    const s = await page.send('Page.captureScreenshot', { captureBeyondViewport: true, format: 'png' });
    fs.writeFileSync(process.argv[3], Buffer.from(s.data, 'base64'));
  }
}
try { await main(); } catch (e) { failed++; console.log('FAIL: ' + e.message); }
if (page) await page.close();
console.log(failed ? failed + ' checks failed.' : 'All checks passed.');
process.exit(failed ? 1 : 0);
