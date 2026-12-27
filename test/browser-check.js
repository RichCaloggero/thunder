// Opens the synthesizer in headless Edge or Chrome and drives it with real key presses.
// Checks labels, every preset, and that Alt+G plays without moving focus.
//   bun test/browser-check.js
const { open, sleep } = require('./browser.js');
let failed = 0, page;
const check = (ok, what) => { if (!ok) failed++; console.log((ok ? 'Pass: ' : 'FAIL: ') + what); };
const run = js => page.run(js), altG = () => page.key('g', 'KeyG', 71, 1);
const status = () => run("document.getElementById('status').textContent");
const playing = () => run("document.getElementById('stop').getAttribute('aria-disabled') === 'false'");
async function finished() { for (let i = 0; i < 300; i++) { const s = await status(); if (/^Generated|failed/.test(s)) return s; await sleep(50); } return 'timed out'; }

async function main() {
  page = await open('thunder-synthesiser.html');
  check(await run("[...document.querySelectorAll('#params input, #params select')].every(e => e.labels.length && document.getElementById(e.getAttribute('aria-describedby')))"), 'every control has a label and a hint');
  check(await run("document.getElementById('levelMode').value") === 'phys', 'level mode starts as physical');

  // Alt+G from several places, watching for any focus movement at all
  await run("window.moves = 0; addEventListener('focusin', () => moves++); addEventListener('focusout', () => moves++)");
  for (const id of ['humidity', 'landscape', 'includeDelay', 'gen', 'replay', 'stop']) {
    await run(`document.getElementById('${id}').focus(); moves = 0; document.getElementById('status').textContent = ''`);
    await altG(); const s = await finished(); await sleep(100);
    check(/^Generated/.test(s) && await playing() && await run("document.activeElement.id") === id && await run('moves') === 0, `Alt+G from "${id}" plays and leaves focus there`);
  }
  await run("document.getElementById('stop').focus(); document.getElementById('stop').click()");
  check(!await playing() && await run('document.activeElement.id') === 'stop', 'Stop stops, and keeps focus');
  await run("document.getElementById('humidity').focus(); document.getElementById('humidity').value = '5000'; document.getElementById('status').textContent = ''");
  await altG(); let said = await finished();
  check(await run("document.getElementById('humidity').value") === '1000' && /humidity.*limited to 1000/.test(said), 'a value past the limit is brought into range, and the status says so');
  await run("document.querySelectorAll('#presets button')[1].click(); document.getElementById('energyKJm').value = '20000'");
  await altG(); said = await finished();
  check(await run("document.getElementById('energyKJm').value") === '20000' && /Beyond the natural range: Energy/.test(said), 'energy of 20000 is accepted and reported as beyond the natural range');
  check(/420 thousand amps, .* volts, .* watts/.test(said) && /limited, .*lower the output gain by \d+/.test(said), 'status gives amps, volts and watts, and says how far to lower the gain');
  console.log('  ' + said + '\n  ' + (await run("[...document.querySelectorAll('#strike dt')].map(d => d.textContent + ': ' + d.nextSibling.textContent).join('\\n  ')")));
  check(/Natural range 1 to 100; accepts 0 to 1000/.test(await run("document.getElementById('humidity-hint').textContent")), 'hints give both ranges');

  const names = await run("[...document.querySelectorAll('#presets button')].map(b => b.textContent)");
  for (let i = 0; i < names.length; i++) {
    await run(`document.querySelectorAll('#presets button')[${i}].click()`);
    await altG(); const s = await finished();
    check(/^Generated/.test(s) && await playing(), names[i] + '. ' + (s.match(/Estimated peak.*?dBFS\./) || [s])[0] + (/very quiet/.test(s) ? ' Quiet warning given.' : '') + (/soft limited/.test(s) ? ' Soft limited.' : ''));
  }
  check(!page.errors.length, 'no script errors ' + page.errors.join('; '));
}
try { await main(); } catch (e) { failed++; console.log('FAIL: ' + e.message); }
if (page) await page.close();
console.log(failed ? failed + ' checks failed.' : 'All checks passed.');
process.exit(failed ? 1 : 0);
