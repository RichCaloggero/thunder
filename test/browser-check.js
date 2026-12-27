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

  // Groups: collapsible, named, and remembered. Real Tab and Enter keys, and the names the browser gives a screen reader.
  const open_ = () => run("[...document.querySelectorAll('#params details')].map(d => d.open ? 1 : 0).join('')");
  const at = () => run("document.activeElement.id || document.activeElement.textContent");
  check(await open_() === '10000', 'only the first group starts open');
  await run("document.querySelectorAll('#params summary')[0].focus()");
  await page.key('Tab', 'Tab', 9); check(await at() === 'strikeType', 'Tab goes from an open group heading to its first control');
  await run("document.querySelectorAll('#params summary')[1].focus()");
  await page.key('Tab', 'Tab', 9); check(await at() === 'Atmosphere', 'Tab skips the controls of a closed group');
  await page.key('Enter', 'Enter', 13, 0, '\r'); await sleep(200);
  check(await open_() === '10100' && await at() === 'Atmosphere', 'Enter opens a group and keeps focus on its heading');
  await run('location.reload()'); await sleep(1500);
  check(await open_() === '10100', 'open groups are remembered after a reload');
  await run("document.querySelectorAll('#params details').forEach(d => d.open = true)"); await sleep(200);
  const names5 = 'Discharge,Channel geometry,Atmosphere,Landscape,Output';
  const tree = (await page.send('Accessibility.getFullAXTree')).nodes.filter(n => !n.ignored && n.role && n.name);
  const named = role => tree.filter(n => n.role.value === role && names5.split(',').includes(n.name.value)).map(n => n.name.value).join();
  check(named('group') === names5, 'every group is exposed with its name, once');
  check(named('heading') === names5, 'every group name is exposed as a heading');

  // Seeds, Alt+R and Alt+A, all pressed from a parameter, watching for any focus movement
  const altR = () => page.key('r', 'KeyR', 82, 1), altA = () => page.key('a', 'KeyA', 65, 1);
  const seed = () => run("document.getElementById('seed').value"), clear = () => run("document.getElementById('status').textContent = ''");
  const boxOn = () => run("document.getElementById('newSeed').checked");
  const still = () => run("document.activeElement.id === 'humidity' && moves === 0");
  const gen = async () => { await clear(); await altG(); return finished(); };
  await run("window.moves = 0; document.getElementById('humidity').focus(); addEventListener('focusin', () => moves++); addEventListener('focusout', () => moves++)");
  check(!await boxOn(), '"New seed each time" starts off');
  await altA(); check(/Nothing to play again/.test(await status()) && !await playing() && await still(), 'Alt+A before any generation says there is nothing to play');
  const s0 = await seed(); let g = await gen(); await gen();
  check(await seed() === s0 && g.includes('. Seed ' + s0 + '. '), 'off: two generations keep the same seed, and the status gives it');
  await run("document.getElementById('stop').click()");
  await altA(); check(await playing() && await status() === 'Playing again.' && await still(), 'Alt+A plays again and leaves focus alone');
  await altR(); check(await boxOn() && /: on\./.test(await status()) && await still(), 'Alt+R turns the checkbox on, says so, and leaves focus alone');
  g = await gen(); const s1 = await seed(); await gen(); const s2 = await seed();
  check(new Set([s0, s1, s2]).size === 3 && g.includes('New seed ' + s1 + '. '), 'on: each generation has a new seed, and the status gives it');
  await altA(); check(await seed() === s2, 'playing again does not change the seed');
  await altR(); check(!await boxOn() && (await status()).includes('Keeping seed ' + s2), 'Alt+R turns it off and keeps the last seed');
  await gen(); check(await seed() === s2 && await still(), 'off again: the last strike is kept');
  await run("document.querySelectorAll('#presets button')[0].click()"); check(await seed() === s2, 'a preset leaves the seed alone');
  await run("document.getElementById('seedBtn').click()"); check(await seed() !== s2, 'the New random seed button changes it once');
  check(await run("document.getElementById('newSeed').labels.length === 1 && !!document.getElementById('newSeed-hint')"), 'the checkbox has a label and a hint');

  // Alt+G from several places, watching for any focus movement at all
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
