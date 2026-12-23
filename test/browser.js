// Opens a page of this project in headless Edge or Chrome, for the browser checks.
//   const page = await open('thunder-synthesiser.html');
// page.run(js) evaluates JavaScript in the page, page.key(...) presses a real key,
// page.errors collects script errors, page.close() ends the browser it started.
const fs = require('fs'), path = require('path'), os = require('os'), { pathToFileURL } = require('url');
const sleep = ms => new Promise(r => setTimeout(r, ms));
exports.sleep = sleep;

exports.open = async function (file) {
  const browser = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(fs.existsSync);
  if (!browser) throw Error('No Edge or Chrome found.');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thunder-'));
  const proc = Bun.spawn([browser, '--headless', '--disable-gpu', '--no-first-run', '--mute-audio', '--remote-debugging-port=0',
    '--user-data-dir=' + dir, pathToFileURL(path.join(__dirname, '..', file)).href], { stdout: 'ignore', stderr: 'ignore' });
  let ws, nextId = 0; const waiting = {}, errors = [];
  const close = async () => {
    proc.kill(); await proc.exited; await sleep(500);
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) { console.log('Temporary folder left at ' + dir); }
  };
  const send = (method, params = {}) => new Promise((res, rej) => { waiting[++nextId] = m => m.error ? rej(Error(m.error.message)) : res(m.result); ws.send(JSON.stringify({ id: nextId, method, params })); });
  const run = async js => { const r = await send('Runtime.evaluate', { expression: js, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception.description); return r.result.value; };
  // modifiers: 1 is Alt. text is what the key types, if anything.
  const key = async (key, code, keyCode, modifiers = 0, text) => {
    await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', modifiers, key, code, text, windowsVirtualKeyCode: keyCode });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', modifiers, key, code, windowsVirtualKeyCode: keyCode });
  };
  try {
    let port; for (let i = 0; i < 100 && !port; i++) { await sleep(100); try { port = fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch (e) {} }
    let tab; for (let i = 0; i < 50 && !tab; i++) { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && t.url.startsWith('file:')); if (!tab) await sleep(100); }
    ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception.description); else if (waiting[m.id]) { waiting[m.id](m); delete waiting[m.id]; } };
    await send('Runtime.enable'); await sleep(300);
  } catch (e) { await close(); throw e; }
  return { run, key, send, errors, close };
};
