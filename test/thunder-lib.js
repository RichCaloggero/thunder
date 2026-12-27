// Shared helpers: load the synthesis core from the HTML page, read and write audio, measure thunder.
// Runs in Bun. Needs ffmpeg on the PATH to decode the MP3 recordings.
const fs = require('fs');

exports.loadCore = function (html) {
  const t = fs.readFileSync(html, 'utf8');
  const m = t.match(/<script>([\s\S]*?)<\/script>/);
  const g = {};
  new Function('self', 'module', m[1])(g, undefined);
  const pm = t.match(/var PRESETS = (\[[\s\S]*?\n\]);/);
  g.ThunderCore.PRESETS = new Function('return ' + pm[1])();
  // the physical controls: nat is the natural range, min and max are what the page accepts
  const gm = t.match(/var GROUPS = (\[[\s\S]*?\n\]);/);
  g.ThunderCore.CONTROLS = new Function('return ' + gm[1])().flatMap(x => x.items).filter(x => x.nat);
  return g.ThunderCore;
};

// Decodes any audio file with ffmpeg to 44.1 kHz stereo.
exports.readAudio = function (file) {
  const r = Bun.spawnSync(['ffmpeg', '-v', 'error', '-i', file, '-ar', '44100', '-ac', '2', '-c:a', 'pcm_f32le', '-f', 'wav', 'pipe:1']);
  if (r.exitCode !== 0) throw new Error('ffmpeg could not decode ' + file + ': ' + r.stderr.toString());
  return parseWav(Buffer.from(r.stdout));
};

function parseWav(b) {           // float32 or int16
  let o = 12, fmt, data;
  while (o + 8 <= b.length) {
    const id = b.toString('latin1', o, o + 4); let n = b.readUInt32LE(o + 4);
    if (n > b.length - o - 8) n = b.length - o - 8;
    if (id === 'fmt ') fmt = { tag: b.readUInt16LE(o + 8), ch: b.readUInt16LE(o + 10), fs: b.readUInt32LE(o + 12), bits: b.readUInt16LE(o + 22) };
    if (id === 'data') data = [o + 8, n];
    o += 8 + n + (n & 1);
  }
  const by = fmt.bits / 8, n = Math.floor(data[1] / (by * fmt.ch)), out = [];
  for (let c = 0; c < 2; c++) {
    const a = new Float32Array(n), cc = Math.min(c, fmt.ch - 1);
    for (let i = 0; i < n; i++) { const p = data[0] + (i * fmt.ch + cc) * by; a[i] = fmt.bits === 32 ? b.readFloatLE(p) : b.readInt16LE(p) / 32768; }
    out.push(a);
  }
  return { fs: fmt.fs, L: out[0], R: out[1] };
}

exports.writeWav = function (file, L, R, rate, peakDb = -3) {
  let pk = 1e-12; for (let i = 0; i < L.length; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  const g = Math.pow(10, peakDb / 20) / pk, n = L.length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(Math.round(L[i] * g * 32767), 44 + i * 4); b.writeInt16LE(Math.round(R[i] * g * 32767), 46 + i * 4); }
  fs.writeFileSync(file, b);
};

function biquad(x, fs, f, type) {
  const w = 2 * Math.PI * f / fs, c = Math.cos(w), al = Math.sin(w) / Math.SQRT2, a0 = 1 + al;
  const b0 = (type === 'lp' ? (1 - c) / 2 : (1 + c) / 2) / a0, b1 = (type === 'lp' ? 1 - c : -(1 + c)) / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0;
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  return y;
}
const band = (x, fs, lo, hi) => biquad(biquad(x, fs, lo, 'hp'), fs, hi, 'lp');
exports.band = band;

function rmsEnv(x, fs, win, hop) {
  const w = Math.round(win * fs), h = Math.round(hop * fs), e = [];
  const cs = new Float64Array(x.length + 1); for (let i = 0; i < x.length; i++) cs[i + 1] = cs[i] + x[i] * x[i];
  for (let i = 0; i + w <= x.length; i += h) e.push(Math.sqrt((cs[i + w] - cs[i]) / w) + 1e-12);
  return e;
}
exports.rmsEnv = rmsEnv;
const pct = (a, p) => { const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const db = v => 20 * Math.log10(v);

const BANDS = [[20, 40], [40, 80], [80, 160], [160, 320], [320, 640], [640, 1280], [1280, 2560], [2560, 5120]];
exports.BANDS = BANDS;

// Everything is measured on the event only: from onset to where the 0.4 s envelope is 30 dB down (or floor+6).
exports.measure = function (L, R, fs, label) {
  const m = new Float32Array(L.length); for (let i = 0; i < m.length; i++) m[i] = 0.5 * (L[i] + R[i]);
  const x = band(m, fs, 25, 6000);
  const slow = rmsEnv(x, fs, 0.4, 0.05), pk = Math.max(...slow), floor = pct(slow, 0.03), ip = slow.indexOf(pk);
  const th = Math.max(pk * Math.pow(10, -30 / 20), Math.min(floor * 2, pk * 0.3));
  let a = ip, b = ip; while (a > 0 && slow[a - 1] > th) a--; while (b < slow.length - 1 && slow[b + 1] > th) b++;
  const h = Math.round(0.05 * fs), i0 = a * h, i1 = Math.min(x.length, b * h + Math.round(0.4 * fs)), ev = x.subarray(i0, i1);

  // Pulse separation: short-time level against its own local average, 40-1000 Hz.
  const y = band(m, fs, 40, 1000).subarray(i0, i1);
  const f5 = rmsEnv(y, fs, 0.008, 0.004), dev = [];
  for (let i = 0; i < f5.length; i++) {
    let s = 0, n = 0; for (let j = Math.max(0, i - 37); j <= Math.min(f5.length - 1, i + 37); j++) { s += f5[j] * f5[j]; n++; }
    dev.push(Math.max(-20, db(f5[i] / Math.sqrt(s / n))));
  }
  const mean = dev.reduce((p, q) => p + q, 0) / dev.length;
  const sd = Math.sqrt(dev.reduce((p, q) => p + (q - mean) ** 2, 0) / dev.length);
  // Local kurtosis in 250 ms windows: Gaussian noise gives 3; isolated pulses give far more.
  const W = Math.round(0.25 * fs), ks = [];
  for (let i = 0; i + W <= y.length; i += W >> 1) { let s2 = 0, s4 = 0; for (let j = i; j < i + W; j++) { const q = y[j] * y[j]; s2 += q; s4 += q * q; } ks.push(W * s4 / (s2 * s2 + 1e-30)); }
  // Tone balance: octave bands relative to the loudest.
  const lt = BANDS.map(([lo, hi]) => { const q = band(m, fs, lo, hi).subarray(i0, i1); let s = 0; for (let i = 0; i < q.length; i++) s += q[i] * q[i]; return Math.sqrt(s / q.length); });
  const mx = Math.max(...lt);
  // Repetition: strongest peak of the spectrally whitened autocorrelation, lags 30 to 900 ms.
  // An echo or a copied stroke gives a high peak; sound that never repeats stays low.
  const dec4 = 16, z = biquad(biquad(m, fs, 1000, 'lp'), fs, 1000, 'lp'), nz = Math.min(1 << 15, Math.floor((i1 - i0) / dec4)), M = 1 << 16;
  const zr = new Float64Array(M), zi = new Float64Array(M); for (let i = 0; i < nz; i++) zr[i] = z[i0 + i * dec4];
  FFT(zr, zi); const pw = zr.map((v, i) => v * v + zi[i] * zi[i]), cs2 = new Float64Array(M + 1); for (let i = 0; i < M; i++) cs2[i + 1] = cs2[i] + pw[i];
  for (let i = 0; i < M; i++) { const a2 = Math.max(0, i - 400), b2 = Math.min(M, i + 400), hz = Math.min(i, M - i) * fs / dec4 / M; zr[i] = hz > 30 && hz < 800 ? pw[i] / ((cs2[b2] - cs2[a2]) / (b2 - a2) + 1e-30) : 0; zi[i] = 0; }
  FFT(zr, zi); let rep = 0, repLag = 0; for (let l = Math.round(.03 * fs / dec4); l < .9 * fs / dec4; l++) { const v = Math.abs(zr[l] / zr[0]); if (v > rep) { rep = v; repLag = l * dec4 / fs * 1000; } }
  // Slow level curve: dB relative to peak, at 1 s steps after the peak.
  const dec = []; for (let t = 0; t <= 14; t++) { const k = ip + Math.round(t / 0.05); if (k < slow.length) dec.push(Math.round(db(slow[k] / pk))); }
  // Slow roll: spread of the 150 ms level around a 2 s trend.
  const mid = rmsEnv(ev, fs, 0.15, 0.05).map(db), roll = [];
  for (let i = 0; i < mid.length; i++) { let s = 0, n = 0; for (let j = Math.max(0, i - 20); j <= Math.min(mid.length - 1, i + 20); j++) { s += mid[j]; n++; } roll.push((mid[i] - s / n) ** 2); }
  let lr = 0, ll = 0, rr = 0; for (let i = i0; i < i1; i++) { lr += L[i] * R[i]; ll += L[i] * L[i]; rr += R[i] * R[i]; }
  return {
    label, rep: +rep.toFixed(3), repLag: Math.round(repLag), durS: +((i1 - i0) / fs).toFixed(1), riseS: +((ip - a) * 0.05).toFixed(2),
    pulseSd: +sd.toFixed(2), gapP5: +pct(dev, 0.05).toFixed(1), spikeP99: +pct(dev, 0.99).toFixed(1),
    kurtMed: +pct(ks, 0.5).toFixed(2), kurtP90: +pct(ks, 0.9).toFixed(1),
    rollSd: +Math.sqrt(roll.reduce((p, q) => p + q, 0) / roll.length).toFixed(2),
    oct: lt.map(v => Math.round(db(v / mx))).join(' '), dec: dec.join(' '),
    corr: +(lr / Math.sqrt(ll * rr + 1e-30)).toFixed(2), i0, i1
  };
};

exports.print = function (r) {
  console.log([
    r.label,
    '  Duration above the noise: ' + r.durS + ' s, loudest ' + r.riseS + ' s after the start',
    '  Repetition score: ' + r.rep + ', at a lag of ' + r.repLag + ' ms',
    '  Depth of gaps between pulses: ' + r.gapP5 + ' dB',
    '  Spikiness (kurtosis; plain noise is 3): typical ' + r.kurtMed + ', spikiest tenth ' + r.kurtP90,
    '  Level of octave bands in dB, 20-40 Hz up to 2560-5120 Hz: ' + r.oct,
    '  Level each second after the peak, dB: ' + r.dec,
    '  Left-right correlation: ' + r.corr, ''
  ].join('\n'));
};

function FFT(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let h = 1; h < n; h <<= 1) for (let k = 0; k < h; k++) { const wr = Math.cos(Math.PI * k / h), wi = -Math.sin(Math.PI * k / h); for (let i = k; i < n; i += 2 * h) { const q = i + h, xr = re[q] * wr - im[q] * wi, xi = re[q] * wi + im[q] * wr; re[q] = re[i] - xr; im[q] = im[i] - xi; re[i] += xr; im[i] += xi; } } }
