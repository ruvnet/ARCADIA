// Growing in a worker of its own, so that the page goes on drawing meanwhile (nursery.js speaks to it).
import { work, handed } from './work.js';
self.onmessage = (e) => { const { id, m } = e.data; try { const r = work(m); self.postMessage({ id, r }, handed(m, r)); } catch (err) { self.postMessage({ id, err: String(err?.stack || err).slice(0, 600) }); } };
self.postMessage({ up: true });
