// Arcadia in a desktop window (Electron: Mac, Windows, Linux).
// The web build (tools/build_web.mjs -> dist/web) is handed to the window through a scheme of its own, so that the page's modules
// and fetches work as they do on a web server, and nothing is read from anywhere but the build's own folder.
const { app, BrowserWindow, protocol, net, shell } = require('electron');
const path = require('node:path'); const { pathToFileURL } = require('node:url');

const WEB = app.isPackaged ? path.join(process.resourcesPath, 'web') : path.resolve(__dirname, '../../dist/web');
protocol.registerSchemesAsPrivileged([{ scheme: 'arcadia', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
if (process.platform === 'linux') { app.commandLine.appendSwitch('enable-unsafe-webgpu'); app.commandLine.appendSwitch('enable-features', 'Vulkan'); }      // WebGPU is not yet on by default there; without it the page draws with WebGL 2

app.whenReady().then(() => {
  protocol.handle('arcadia', (request) => {
    let rel = decodeURIComponent(new URL(request.url).pathname); if (rel === '/' || rel === '') rel = '/index.html';
    const file = path.normalize(path.join(WEB, rel)); if (file !== WEB && !file.startsWith(WEB + path.sep)) return new Response('Not here', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  const win = new BrowserWindow({ width: 1360, height: 860, minWidth: 420, minHeight: 560, backgroundColor: '#070b09', title: 'Arcadia', autoHideMenuBar: true, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  // a link out of the studio (Pulse Studio, say) opens in the person's own browser, never in a window of this app
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (event, url) => { if (!url.startsWith('arcadia://')) { event.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  // ARCADIA_SHOT=<file.png>: a check with nobody at the screen. Wait until the page says it is running (or has failed to start), save a
  // picture of the window, print what the page reports, and quit. Nothing else in the app looks at this variable.
  if (process.env.ARCADIA_SHOT) win.webContents.once('did-finish-load', async () => {
    try {
      await win.webContents.executeJavaScript(`new Promise((done) => { const t = setInterval(() => { if (document.body.classList.contains('live') || document.getElementById('boot')?.classList.contains('failed')) { clearInterval(t); done(); } }, 200); })`);
      await new Promise((r) => setTimeout(r, 2500));
      const info = await win.webContents.executeJavaScript(`({ live: document.body.classList.contains('live'), failed: document.getElementById('boot')?.classList.contains('failed') || false, drawnWith: window.__arcadia ? window.__arcadia.backend : null, things: window.__studio ? window.__studio.store.list().length : null, title: document.title })`);
      require('node:fs').writeFileSync(process.env.ARCADIA_SHOT, (await win.webContents.capturePage()).toPNG());
      console.log('ARCADIA ' + JSON.stringify(info));
    } catch (err) { console.log('ARCADIA failed: ' + (err && err.message)); }
    app.quit();
  });
  win.loadURL('arcadia://studio/index.html');
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0 && app.isReady()) app.emit('ready'); });
