// Phone: reads a product barcode (EAN-13, UPC-A, EAN-8) from the camera, with no outside library.
// Uses the browser's own BarcodeDetector when there is one; otherwise decodes video frames itself: a few horizontal
// lines through the middle of the picture are turned into bar widths and matched against the EAN tables, and a
// code counts only when its check digit is right and the same code is read twice in a row.

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = L.map((c) => [...c].map((b) => (b === '1' ? '0' : '1')).reverse().join(''));
const R = L.map((c) => [...c].map((b) => (b === '1' ? '0' : '1')).join(''));
const FIRST = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

const toWidths = (pattern) => { const w = []; let run = 1; for (let i = 1; i <= pattern.length; i++) { if (pattern[i] === pattern[i - 1]) run++; else { w.push(run); run = 1; } } return w; };
const TABLE = [];
for (let d = 0; d < 10; d++) { TABLE.push({ d, set: 'L', w: toWidths(L[d]) }, { d, set: 'G', w: toWidths(G[d]) }, { d, set: 'R', w: toWidths(R[d]) }); }

export function checkDigitOk(code) {
  if (!/^\d+$/.test(code) || ![8, 12, 13].includes(code.length)) return false;
  const digits = code.split('').map(Number); const check = digits.pop();
  let sum = 0; digits.reverse().forEach((n, i) => { sum += n * (i % 2 === 0 ? 3 : 1); });
  return (10 - (sum % 10)) % 10 === check;
}

// one digit from 4 bar/space widths (starting with a space for left-hand digits, a bar for right-hand ones)
function digit(ws, sets) {
  const total = ws[0] + ws[1] + ws[2] + ws[3]; let best = null;
  for (const t of TABLE) {
    if (!sets.includes(t.set)) continue;
    let err = 0; for (let i = 0; i < 4; i++) err += Math.abs(ws[i] * 7 / total - t.w[i]);
    if (!best || err < best.err) best = { d: t.d, set: t.set, err };
  }
  return best && best.err < 1.6 ? best : null;
}
const guardOk = (ws, n) => { const u = ws.reduce((a, b) => a + b, 0) / n; return ws.every((w) => w > u * 0.4 && w < u * 1.9); };

function tryEan13(runs, i) {
  // runs[i] is a bar: 3 guard + 24 + 5 middle + 24 + 3 guard = 59 runs
  if (i + 59 > runs.length) return null;
  if (!guardOk(runs.slice(i, i + 3), 3) || !guardOk(runs.slice(i + 27, i + 32), 5) || !guardOk(runs.slice(i + 56, i + 59), 3)) return null;
  const unit = runs.slice(i, i + 59).reduce((a, b) => a + b, 0) / 95;
  if (runs[i - 1] !== undefined && runs[i - 1] < unit * 5) return null; // quiet zone before the code
  let left = ''; let parity = '';
  for (let k = 0; k < 6; k++) { const r = digit(runs.slice(i + 3 + k * 4, i + 7 + k * 4), ['L', 'G']); if (!r) return null; left += r.d; parity += r.set; }
  let right = '';
  for (let k = 0; k < 6; k++) { const r = digit(runs.slice(i + 32 + k * 4, i + 36 + k * 4), ['R']); if (!r) return null; right += r.d; }
  const first = FIRST.indexOf(parity); if (first < 0) return null;
  const code = `${first}${left}${right}`;
  return checkDigitOk(code) ? code : null;
}
function tryEan8(runs, i) {
  // 3 + 16 + 5 + 16 + 3 = 43 runs
  if (i + 43 > runs.length) return null;
  if (!guardOk(runs.slice(i, i + 3), 3) || !guardOk(runs.slice(i + 19, i + 24), 5) || !guardOk(runs.slice(i + 40, i + 43), 3)) return null;
  const unit = runs.slice(i, i + 43).reduce((a, b) => a + b, 0) / 67;
  if (runs[i - 1] !== undefined && runs[i - 1] < unit * 5) return null;
  if (runs[i + 43] !== undefined && runs[i + 43] < unit * 5) return null;
  let code = '';
  for (let k = 0; k < 4; k++) { const r = digit(runs.slice(i + 3 + k * 4, i + 7 + k * 4), ['L']); if (!r) return null; code += r.d; }
  for (let k = 0; k < 4; k++) { const r = digit(runs.slice(i + 24 + k * 4, i + 28 + k * 4), ['R']); if (!r) return null; code += r.d; }
  return checkDigitOk(code) ? code : null;
}

/** Reads one line of grey values (0–255). Returns a code or null. */
export function decodeLine(gray) {
  const n = gray.length; if (n < 100) return null;
  // smooth a little, then threshold against the local middle of light and dark
  const sm = new Float32Array(n);
  for (let x = 0; x < n; x++) sm[x] = (gray[Math.max(0, x - 1)] + 2 * gray[x] + gray[Math.min(n - 1, x + 1)]) / 4;
  const win = Math.max(24, Math.round(n / 12)); const bits = new Uint8Array(n);
  let lo = 255; let hi = 0; for (let x = 0; x < n; x++) { if (sm[x] < lo) lo = sm[x]; if (sm[x] > hi) hi = sm[x]; }
  if (hi - lo < 40) return null;
  for (let x = 0; x < n; x++) {
    let a = 255; let b = 0; for (let k = Math.max(0, x - win); k < Math.min(n, x + win); k += 2) { if (sm[k] < a) a = sm[k]; if (sm[k] > b) b = sm[k]; }
    const mid = b - a < (hi - lo) * 0.25 ? (hi + lo) / 2 : (a + b) / 2;
    bits[x] = sm[x] < mid ? 1 : 0; // 1 = bar
  }
  const runs = []; const kind = []; let run = 1;
  for (let x = 1; x <= n; x++) { if (x < n && bits[x] === bits[x - 1]) run++; else { runs.push(run); kind.push(bits[x - 1]); run = 1; } }
  for (const dir of [1, -1]) {
    const rs = dir === 1 ? runs : [...runs].reverse(); const ks = dir === 1 ? kind : [...kind].reverse();
    for (let i = 1; i < rs.length; i++) {
      if (ks[i] !== 1) continue;
      const c = tryEan13(rs, i) || tryEan8(rs, i);
      if (c) return c.length === 13 && c.startsWith('0') ? c : c; // a UPC-A reads as EAN-13 starting with 0
    }
  }
  return null;
}

/** Reads a picture (ImageData-like: { data, width, height }) along several lines through the middle. */
export function decodeImage(img) {
  const { data, width, height } = img;
  const rows = [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65];
  for (const f of rows) {
    const y = Math.round(height * f); const line = new Uint8Array(width);
    for (let x = 0; x < width; x++) { const o = (y * width + x) * 4; line[x] = (data[o] * 299 + data[o + 1] * 587 + data[o + 2] * 114) / 1000; }
    const c = decodeLine(line); if (c) return c;
  }
  return null;
}

/** Opens the back camera in a sheet-sized box and calls onCode(code) once a code is read twice. Returns stop(). */
export async function startScanner(video, onCode, onError) {
  let stream; let stopped = false; let last = null; let timer = null;
  const stop = () => { stopped = true; clearTimeout(timer); if (stream) stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
  } catch (e) { onError(e && e.name === 'NotAllowedError' ? 'MAYA needs the camera to scan. Allow it in Settings › Safari › Camera (or for this app), or type the barcode numbers instead.' : 'The camera could not start. Type the barcode numbers instead.'); return stop; }
  video.setAttribute('playsinline', ''); video.muted = true; video.srcObject = stream;
  try { await video.play(); } catch { /* iOS starts it on the tap that opened the sheet */ }
  let detector = null;
  try { if ('BarcodeDetector' in globalThis) detector = new globalThis.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] }); } catch { detector = null; }
  const canvas = document.createElement('canvas'); const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const tick = async () => {
    if (stopped) return;
    let code = null;
    try {
      if (video.videoWidth) {
        if (detector) { const found = await detector.detect(video); code = found.map((b) => b.rawValue).find((v) => /^\d{8,14}$/.test(v)) || null; }
        if (!code) {
          // the middle band of the picture, where the guide box is
          const w = Math.min(960, video.videoWidth); const h = Math.round((video.videoHeight / video.videoWidth) * w);
          canvas.width = w; canvas.height = Math.round(h * 0.4);
          ctx.drawImage(video, 0, video.videoHeight * 0.3, video.videoWidth, video.videoHeight * 0.4, 0, 0, w, canvas.height);
          code = decodeImage(ctx.getImageData(0, 0, w, canvas.height));
        }
      }
    } catch { code = null; }
    if (code && code === last) { stop(); onCode(code); return; }
    last = code || last;
    timer = setTimeout(tick, 180);
  };
  tick();
  return stop;
}
