// Start Chrome on whichever machine this is: the rented one with a graphics card (CARD=1), where the first adapter a fresh browser asks
// for comes back empty and has to be asked for until it works; or this one, which draws in software.
import puppeteer from 'puppeteer-core'; import http from 'node:http';
export const CARD = !!process.env.CARD;
export const ARGS = ['--no-sandbox', '--enable-unsafe-webgpu', ...(CARD ? ['--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface'] : ['--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan']), '--ignore-gpu-blocklist'];
export async function launch(o = {}) {
  const b = await puppeteer.launch({ headless: true, protocolTimeout: 900000, ...o, args: [...ARGS, ...(o.args || [])], executablePath: '/usr/bin/google-chrome' });
  if (CARD) { const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end('<p>warm'); }); await new Promise((k) => srv.listen(0, '127.0.0.1', k));
    const p = await b.newPage(); await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.evaluate(async () => { for (let i = 0; i < 40; i++) { if (await navigator.gpu?.requestAdapter({ featureLevel: 'compatibility' }).catch(() => null)) return; await new Promise((r) => setTimeout(r, 100)); } }); await p.close(); srv.close(); }
  return b;
}
