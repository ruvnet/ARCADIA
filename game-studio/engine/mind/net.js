// Small learned minds: dense networks that are trained while a game runs. They run on ruv-FANN compiled to WebAssembly
// (vendor/ruv-fann, the ruv-fann-wasm package) where that can be loaded, and on a plain twin written here where it cannot, so a
// world with a mind in it plays everywhere. Both read and write the package's own description of a network
// ("ruv-fann.dense-layers/1"), so what one has learned the other can use.
//   const N = await createNets();                      N.backend: 'ruv-fann wasm (simd)' | 'ruv-fann wasm' | 'plain'
//   const m = N.make([6, 12, 2], ['Tanh', 'Tanh'], { seed, rows: 32, lr: 0.01, saved });
//   m.run(x) -> Float64Array (the same array each time);  m.train(x, y, rows) -> loss;  m.refresh() after training, before run
//   m.dump() -> { json, steps, loss };  m.free()
export const SCHEMA = 'ruv-fann.dense-layers/1';
const ACT = { Tanh: (v, s) => Math.tanh(s * v), Linear: (v, s) => s * v, Sigmoid: (v, s) => 1 / (1 + Math.exp(-s * v)) };
// the slope of each, given what it put out
const SLOPE = { Tanh: (y, s) => s * (1 - y * y), Linear: (y, s) => s, Sigmoid: (y, s) => s * y * (1 - y) };

function seeded(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 - 0.5; }; }
// a fresh network: small random weights, no bias. sizes [in, hidden..., out]; acts one for each layer after the first
export function denseJson(sizes, acts, seed = 1) {
  const r = seeded(seed);
  return JSON.stringify({ schema: SCHEMA, layers: sizes.slice(1).map((o, k) => { const i = sizes[k], sc = 2.2 / Math.sqrt(i); return { inputs: i, outputs: o, weights: Array.from({ length: i * o }, () => r() * sc), bias: new Array(o).fill(0), activation: acts[k], steepness: 1 }; }) });
}
export const fits = (json, sizes) => { try { const p = JSON.parse(json); return p.schema === SCHEMA && p.layers.length === sizes.length - 1 && p.layers.every((l, k) => l.inputs === sizes[k] && l.outputs === sizes[k + 1] && l.weights.length === l.inputs * l.outputs && l.bias.length === l.outputs && ACT[l.activation]); } catch { return false; } };

// ---- the plain twin: the same sums in JavaScript, with AdamW as the package has it (weights[o * inputs + i]: one row for each output)
function plain(json, o) {
  const L = JSON.parse(json).layers.map((l) => ({ i: l.inputs, o: l.outputs, w: Float64Array.from(l.weights), b: Float64Array.from(l.bias), act: l.activation, s: l.steepness ?? 1, gw: new Float64Array(l.weights.length), gb: new Float64Array(l.bias.length), mw: new Float64Array(l.weights.length), vw: new Float64Array(l.weights.length), mb: new Float64Array(l.bias.length), vb: new Float64Array(l.bias.length), y: new Float64Array(l.outputs), d: new Float64Array(l.outputs) }));
  const out = L[L.length - 1].y, lr = o.lr ?? 0.01, b1 = 0.9, b2 = 0.999, eps = 1e-8, decay = 1e-4; let t = 0;
  const forward = (x, at = 0) => { let a = x, off = at; for (const l of L) { const f = ACT[l.act]; for (let j = 0; j < l.o; j++) { let v = l.b[j]; const w0 = j * l.i; for (let k = 0; k < l.i; k++) v += l.w[w0 + k] * a[off + k]; l.y[j] = f(v, l.s); } a = l.y; off = 0; } return out; };
  return {
    run: (x) => forward(x),
    // mean squared error over the rows; the gradients of it are left ready for step()
    backward(x, y, rows) { const n0 = L[0].i, no = out.length; let loss = 0; for (const l of L) { l.gw.fill(0); l.gb.fill(0); }
      for (let r = 0; r < rows; r++) { forward(x, r * n0); const last = L[L.length - 1];
        for (let j = 0; j < no; j++) { const e = last.y[j] - y[r * no + j]; loss += e * e; last.d[j] = 2 * e / (rows * no) * SLOPE[last.act](last.y[j], last.s); }
        for (let k = L.length - 1; k >= 0; k--) { const l = L[k], below = k > 0 ? L[k - 1] : null;
          for (let j = 0; j < l.o; j++) { const d = l.d[j], w0 = j * l.i; l.gb[j] += d; for (let i = 0; i < l.i; i++) l.gw[w0 + i] += d * (below ? below.y[i] : x[r * n0 + i]); }
          if (below) for (let i = 0; i < below.o; i++) { let s = 0; for (let j = 0; j < l.o; j++) s += l.d[j] * l.w[j * l.i + i]; below.d[i] = s * SLOPE[below.act](below.y[i], below.s); } }
      }
      return loss / (rows * no); },
    step() { t++; const c1 = 1 - Math.pow(b1, t), c2 = 1 - Math.pow(b2, t); for (const l of L) { for (const [p, g, m, v, dec] of [[l.w, l.gw, l.mw, l.vw, decay], [l.b, l.gb, l.mb, l.vb, 0]]) for (let i = 0; i < p.length; i++) { m[i] = b1 * m[i] + (1 - b1) * g[i]; v[i] = b2 * v[i] + (1 - b2) * g[i] * g[i]; p[i] -= lr * ((m[i] / c1) / (Math.sqrt(v[i] / c2) + eps) + dec * p[i]); } } },
    json: () => JSON.stringify({ schema: SCHEMA, layers: L.map((l) => ({ inputs: l.i, outputs: l.o, weights: Array.from(l.w), bias: Array.from(l.b), activation: l.act, steepness: l.s })) }),
  };
}

export async function createNets(o = {}) {
  const N = { backend: 'plain', wasm: false, error: '' }; let B = null;
  if (o.wasm !== false) { try { const R = await (o.load ? o.load() : import('../../vendor/ruv-fann/src/index.js').then((m) => m.loadWasm({ simd: o.simd ?? 'auto' }))); B = R.bindings; N.backend = R.backend === 'wasm-simd' ? 'ruv-fann wasm (simd)' : 'ruv-fann wasm'; N.wasm = true; } catch (err) { N.error = String(err?.message || err).slice(0, 200); B = null; } }
  // one mind: a network that can be taught, and asked
  N.make = (sizes, acts, p = {}) => {
    const rows = p.rows || 32, lr = p.lr ?? 0.01, saved = p.saved && p.saved.json && fits(p.saved.json, sizes) ? p.saved : null, start = saved ? saved.json : denseJson(sizes, acts, p.seed ?? 1);
    const m = { sizes, rows, steps: saved ? saved.steps | 0 : 0, loss: saved ? +saved.loss || 0 : 0, out: new Float64Array(sizes[sizes.length - 1]), backend: N.backend };
    const smooth = (l) => { if (!Number.isFinite(l)) return m.loss; m.steps++; m.loss = m.steps < 8 ? l : m.loss + (l - m.loss) * 0.06; return l; };
    if (B) {
      const net = B.WasmTrainableNetwork.from_dense_layers_json(start, rows); net.configure_adamw(lr, 0.9, 0.999, 1e-8, 1e-4); let prep = net.prepare();
      m.run = (x) => { prep.run_into(x, m.out); return m.out; };
      m.train = (x, y, n) => { const l = net.mse_backward(x, y, n); if (Number.isFinite(l)) net.adamw_step(); return smooth(l); };
      m.refresh = () => { const old = prep; prep = net.prepare(); try { old.free(); } catch { /* already gone */ } };
      m.json = () => net.to_dense_layers_json(); m.free = () => { try { prep.free(); net.free(); } catch { /* already gone */ } };
    } else {
      const net = plain(start, { lr });
      m.run = (x) => { const y = net.run(x); for (let i = 0; i < y.length; i++) m.out[i] = y[i]; return m.out; };
      m.train = (x, y, n) => { const l = net.backward(x, y, n); if (Number.isFinite(l)) net.step(); return smooth(l); };
      m.refresh = () => {}; m.json = () => net.json(); m.free = () => {};
    }
    // what it has learned, small enough to keep in a world: seven figures of each number
    m.dump = () => ({ json: JSON.stringify(JSON.parse(m.json()), (k, v) => (typeof v === 'number' ? +v.toPrecision(7) : v)), steps: m.steps, loss: +m.loss.toPrecision(5) });
    return m;
  };
  return N;
}
