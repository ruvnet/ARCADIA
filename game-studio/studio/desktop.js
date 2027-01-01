// Arcadia as an app of its own. A page inside Claude can be installed: the Claude desktop app then gives it a window, an icon and a
// place among the person's programs, on a Mac, on Windows and on Linux. Everywhere else (a browser, a phone) nothing of this shows.
//
//   const D = createDesktop({ el, menu, act, toast })      menu: the section of the World menu this fills
//   D.inside       true in the app's own window            D.state   'available' | 'installed' | 'inside' | 'unavailable'
//   act: { undo, redo, play, world, save, open, player, full }   what the app's own menu bar (a Mac's) can do
//
// Nothing here needs a permission: no files are read or written but those the person picks or saves themselves.
const WINDOW = { width: 1440, height: 900, minWidth: 420, minHeight: 560, backgroundColor: '#070b09' };      // (always the same: other numbers would open the window anew and load the page again)

// the wordmark's A on its dark ground, as the page's own small icon has it
export function drawIcon(px = 256, make = () => document.createElement('canvas')) {
  const c = make(); c.width = c.height = px; const x = c.getContext('2d'), k = px / 32; x.scale(k, k); x.beginPath(); x.roundRect(1.5, 1.5, 29, 29, 6.5); const g = x.createLinearGradient(0, 0, 0, 32); g.addColorStop(0, '#17231d'); g.addColorStop(1, '#0a100d'); x.fillStyle = g; x.fill();
  x.fillStyle = '#f0e8d6'; x.fill(new Path2D('M9 24 16 7l7 17h-3.6l-1.2-3.2h-4.4L12.6 24z')); x.fillStyle = '#f2b22a'; x.fillRect(14.6, 15.5, 2.8, 2.6); return c.toDataURL('image/png');
}

// The app's menu bar (macOS; on Windows and Linux the page's own buttons and keys do the same).
export const menus = (act) => [
  { label: 'File', submenu: [{ label: 'World\u2026', accelerator: 'CmdOrCtrl+N', click: () => act.world() }, { type: 'separator' }, { label: 'Open a World\u2026', accelerator: 'CmdOrCtrl+O', click: () => act.open() }, { label: 'Save the World as a File\u2026', accelerator: 'CmdOrCtrl+S', click: () => act.save() }] },
  { label: 'Edit', submenu: [{ label: 'Undo', accelerator: 'CmdOrCtrl+Z', click: () => act.undo() }, { label: 'Redo', accelerator: 'Shift+CmdOrCtrl+Z', click: () => act.redo() }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
  { label: 'Game', submenu: [{ label: 'Play or Stop', accelerator: 'CmdOrCtrl+Return', click: () => act.play() }, { label: 'See It as a Player Would', click: () => act.player() }] },
  { label: 'View', submenu: [{ role: 'togglefullscreen' }] },
];

export function createDesktop({ el, menu, act, toast }) {
  const D = { inside: false, state: 'unavailable' };
  const show = (state, install) => {
    D.state = state; if (state !== 'available' && state !== 'installed') { menu.hidden = true; return; } menu.hidden = false;
    const go = el('button', { class: 'tb', id: 'mInstall', type: 'button', text: state === 'available' ? 'Install Arcadia as an app' : 'Open the Arcadia app', onclick: () => {
      const p = state === 'available' ? install.request() : install.open?.(); if (!p) return;      // (it has to follow straight from the press)
      p.then((r) => { if (r === 'installed') { show('installed', install); toast('Arcadia is among your apps now.', { kind: 'good', icon: 'desktop', ms: 4000 }); } else if (r === 'failed') toast('It could not be installed just now. Try again in a moment.', { kind: 'bad' }); }, () => toast('It could not be installed from here.', { kind: 'bad' })); } });
    menu.replaceChildren(el('h3', { class: 'cap', text: 'As an app' }), el('div', { class: 'cluster' }, go), el('p', { class: 'hint', text: state === 'available' ? 'Its own window and icon on this computer. Your worlds stay where they are kept now.' : 'It is installed on this computer.' }));
  };
  D.ready = (async () => {
    let d = null; try { d = await globalThis.claude?.use?.('desktop'); } catch { /* not here */ } if (!d) return D;
    if (d.window) {      // in the app's own window
      D.inside = true; D.state = 'inside'; document.documentElement.dataset.app = ''; const quiet = () => {};      // (what this system cannot do is left out without a word)
      d.app?.dock?.setIcon(drawIcon()).catch(quiet); d.Menu?.setApplicationMenu(menus(act)).catch(quiet); d.window.setOptions(WINDOW).catch(quiet); return D;
    }
    if (d.install) { try { show(await d.install.state(), d.install); } catch { /* nothing to offer */ } }
    return D;
  })();
  return D;
}
