// Checks the lesson "What turns a crackle into a roll?": the sums in the text, the sounds, and the page.
//   bun test/lesson4-check.js
const fs = require('fs'), path = require('path'), { open, sleep } = require('./browser.js'), lib = require('./thunder-lib.js');
const FILE = 'lessons/why-thunder-rolls.html', html = fs.readFileSync(path.join(__dirname, '..', FILE), 'utf8');
const mod = { exports: {} }; new Function('module', html.match(/<script>([\s\S]*?)<\/script>/)[1])(mod);
const Lesson = mod.exports, text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
let failed = 0, page;
const check = (ok, what) => { if (!ok) failed++; console.log((ok ? 'Pass: ' : 'FAIL: ') + what); };

// 1. The sums. loops() is the program printed in step 3.
function loops(sound, response) { const r = new Array(sound.length + response.length - 1).fill(0); for (let i = 0; i < sound.length; i++) for (let j = 0; j < response.length; j++) r[i + j] += sound[i] * response[j]; return r; }
const hand = loops([2, 1], [4, 2, 1]), n = 8 * 44100, size = 2 ** Math.ceil(Math.log2(2 * n)), fast = 2 * size / 2 * Math.log2(size) * 4 + 4 * size;
check(hand.join() === '8,8,4,1', 'two claps in the valley give ' + hand.join(', '));
for (const s of [`The whole result is ${hand.join(', ')}`, `has ${n.toLocaleString('en-GB')} samples`, `about ${Math.round(n * n / 1e9)} billion`, `22 times 0.8 is ${(22 * 0.8).toFixed(1)}`, `17.6 times 2 is ${(22 * 0.8 * 2).toFixed(1)} milliseconds`,
  `about ${Math.round(Lesson.pulseSeconds(4000) * 1000)} milliseconds long after 4 kilometres`]) check(text.includes(s), 'the text says "' + s + '"');
check(Math.abs(Lesson.blurTime(4) - 0.0352) < 1e-9 && Math.abs(35.2 / (Lesson.pulseSeconds(4000) * 1000) - 5) < 0.3, 'the blur is 35 milliseconds, about five times the pulse');
check(n * n / fast > 1000, `the fast way needs about ${Math.round(n * n / fast)} times fewer multiplications`);
const rnd = (k) => Array.from({ length: k }, (v, i) => Math.sin(i * i * 1.7 + k)), a = rnd(700), b = rnd(333), slow = loops(a, b), quick = Lesson.convolve(a, b);
check(quick.length === slow.length && slow.every((v, i) => Math.abs(v - quick[i]) < 1e-4) && loops([2, 1], [4, 2, 1]).every((v, i) => Math.abs(v - Lesson.convolve([2, 1], [4, 2, 1])[i]) < 1e-6), 'the fast convolution gives the same answers as the two loops');
const synth = lib.loadCore(path.join(__dirname, '..', 'thunder-synthesiser.html')).absorption;
check([50, 500, 5000].every(f => Math.abs(Lesson.loss(f, 1000) / (synth(f, 18, 70) * 1000) - 1) < 1e-9), 'the lesson and the synthesizer agree on air absorption');

// 2. The sounds.
const RATE = 44100, rms = x => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length), top = x => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), m = {};
const measure = x => { const p = new Float32Array(x.length + RATE); p.set(x, RATE / 2); return lib.measure(p, p, RATE, ''); };
for (const [name, o] of [['clap'], ['claps'], ['valley'], ['land'], ['blur'], ...[1, 2, 3, 4, 5].map(k => ['build' + k]), ...[[1, 0.2], [1, 10], [3000, 0.2], [3000, 10]].map(([echoes, seconds]) => ['own', { echoes, seconds }])]) {
  const t = Date.now(), r = Lesson.render(name, 48000, o), took = Date.now() - t; r.parts = Lesson.render(name, RATE, o).parts;
  check(top(r.samples) > 0.1 && top(r.samples) <= 0.9001 && r.samples.every(isFinite) && took < 2000, `${name}${o ? ' ' + o.echoes + ' echoes, ' + o.seconds + ' s' : ''}: ${(r.samples.length / 48000).toFixed(1)} s, peak ${top(r.samples).toFixed(2)}, average level of each part ${r.parts.map(p => rms(p).toFixed(3)).join(', ')}, made in ${took} ms`);
  if (/land|build/.test(name)) m[name] = r.parts.map(measure);
  if (name === 'claps') { const h = [0, 0.5, 1, 1.5].map(s => top(r.parts[0].subarray(s * RATE, s * RATE + 900))); check(h.every((v, i) => Math.abs(v / h[3] - hand[i]) < 0.02), 'the claps you hear have strengths ' + h.map(v => (v / h[3]).toFixed(1)).join(', ')); }
}
check(m.land[0].rep > 0.5 && m.land[1].rep < 0.25, `regular echoes repeat (score ${m.land[0].rep}) and random ones do not (${m.land[1].rep})`);
const gaps = [2, 4, 5].map(k => m['build' + k][0].gapP5), spiky = [1, 2, 4, 5].map(k => m['build' + k][0].kurtMed), high = [2, 3].map(k => +m['build' + k][0].oct.split(' ')[6]);
check(spiky.every((v, i) => !i || v < spiky[i - 1]), 'spikiness falls as thunder is built (plain noise is 3): ' + spiky.join(', '));
check(gaps[2] > gaps[0] + 1, 'the land fills the gaps between pulses, dB: ' + gaps.join(', '));
check(high[1] < high[0] - 10, 'the air removes high notes, 1280 to 2560 Hz, dB: ' + high.join(', '));
check(m.build5[0].rep < 0.2, 'the finished thunder does not repeat, score ' + m.build5[0].rep);

// 3. Answers: right ones, and each likely slip gets its own hint.
for (const [q, x, want] of [['third', 4, /^Yes/], ['third', 2, /one clap alone/], ['third', 3, /without scaling/], ['third', 6, /which echo/], ['third', 8, /half a second/], ['third', 1, /last number/], ['third', 5, /wrong echo/], ['third', 20, /^Not quite/], ['third', NaN, /^Type/],
  ['fade', 35, /^Yes/], ['fade', 35.2, /^Yes/], ['fade', 70.4, /square root/], ['fade', 44, /0\.8/], ['fade', 17.6, /1 kilometre/], ['fade', 88, /not 4 itself/], ['fade', 5, /^Not quite/]])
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
  for (const [id, v] of [['third', 4], ['fade', 35]]) {
    await run(`document.getElementById('${id}').focus(); document.getElementById('${id}').value = '${v}'`); await enter(); await sleep(150);
    check(/^Yes/.test(await txt(id + '-status')) && await focus(id), `Enter checks "${id}" and keeps focus`);
  }
  for (const s of ['claps', 'valley', 'land', 'blur', 'build1', 'build2', 'build3', 'build4', 'build5']) { await run(`document.querySelector('[data-sound=${s}]').click()`); await sleep(60); }
  await run("document.querySelector('[data-sound=clap]').click()"); await sleep(2200);
  check(await txt('clap-status') === 'Finished.' && await txt('build5-status') === '', 'each new sound replaces the last');
  await run("document.getElementById('echoes').focus(); document.getElementById('echoes').value = '99999'"); await enter(); await sleep(300);
  check(await run("document.getElementById('echoes').value") === '3000' && await focus('echoes') && await txt('own-status') === '', 'Enter plays my land, corrects the range, keeps focus and stays quiet');
  await enter(); await sleep(100);
  check(await txt('own-status') === 'Stopped.', 'the same request again stops it');
  await run("document.getElementById('echoes').value = '5'; document.getElementById('seconds').value = '1'"); await enter(); await sleep(2800);
  check(await txt('own-status') === 'Finished. That is about 5.0 echoes in each second.' && await focus('echoes'), 'then reports: ' + await txt('own-status'));
  const links = await run("[...document.querySelectorAll('a')].map(a => a.getAttribute('href'))");
  check(links.every(l => fs.existsSync(path.join(__dirname, '..', 'lessons', l))), 'links point at real files: ' + links.join(', '));
  check(!page.errors.length, 'no script errors ' + page.errors.join('; '));
  if (process.argv[2] === 'shot') {
    const s = await page.send('Page.captureScreenshot', { captureBeyondViewport: true, format: 'png', clip: { x: 0, y: 0, width: 760, height: 2300, scale: 0.8 } });
    fs.writeFileSync(process.argv[3], Buffer.from(s.data, 'base64'));
  }
}
try { await main(); } catch (err) { failed++; console.log('FAIL: ' + err.message); }
if (page) await page.close();
console.log(failed ? failed + ' checks failed.' : 'All checks passed.');
process.exit(failed ? 1 : 0);
