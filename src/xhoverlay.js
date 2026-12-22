/**
 * Compétitif → Crosshair → « Bureau »: the crosshair Linkgeek draws itself in the middle of the screen, over every
 * window (games in windowed and borderless fullscreen mode). A small transparent window, always on top, that never
 * takes the focus and lets every click through. Windows hides it under a game in exclusive fullscreen.
 * The window draws the crosshair with src/crosshair.js (renderer/xhoverlay.html); this module only places it.
 * What was last shown is kept in `xhoverlay.json` (data folder) so the shortcut can show it again.
 */
const path = require('path');
const fs = require('fs');
const XH = require('./crosshair');

const SHORTCUT = 'CommandOrControl+Shift+X';

class XhOverlay {
  /** electron: { BrowserWindow, screen, globalShortcut }; file: where the last crosshair is kept; onChange(state). */
  constructor({ electron, file, onChange }) {
    this.e = electron; this.file = file; this.onChange = onChange || (() => {});
    this.win = null; this.ready = null; this.on = false; this.cur = this.load(); this.shortcutOk = false; this.timer = null;
  }

  load() {
    try {
      const o = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      const v = XH.clean('desktop', o && o.v); return v ? { id: typeof o.id === 'string' ? o.id.slice(0, 40) : null, name: XH.cleanName(o.name) || '', v } : null;
    } catch { return null; }
  }
  save() { try { fs.writeFileSync(this.file, JSON.stringify(this.cur)); } catch { /* not kept: the shortcut shows nothing after a restart */ } }

  state() { return { on: this.on, id: this.cur ? this.cur.id : null, name: this.cur ? this.cur.name : '', shortcut: SHORTCUT, shortcutOk: this.shortcutOk }; }

  ensure() {
    if (this.win && !this.win.isDestroyed()) return this.ready;
    const { BrowserWindow } = this.e;
    this.win = new BrowserWindow({
      width: 64, height: 64, show: false, frame: false, transparent: true, backgroundColor: '#00000000',
      resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false,
      skipTaskbar: true, focusable: false, alwaysOnTop: true, hasShadow: false, type: 'toolbar',
      webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
    });
    this.win.setAlwaysOnTop(true, 'screen-saver');
    this.win.setIgnoreMouseEvents(true);
    try { this.win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); } catch { /* not on Windows */ }
    this.win.on('closed', () => { this.win = null; this.ready = null; if (this.on) { this.on = false; this.stopTimer(); this.onChange(this.state()); } });
    this.ready = this.win.loadFile(path.join(__dirname, '..', 'renderer', 'xhoverlay.html'));
    return this.ready;
  }

  /** Places the window on the middle of the screen the mouse is on, and draws. */
  async draw() {
    if (!this.cur) return;
    try { await this.ensure(); } catch { return; }
    if (!this.win || this.win.isDestroyed()) return;
    const { screen } = this.e; let d;
    try { d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()); } catch { d = screen.getPrimaryDisplay(); }
    const k = d.scaleFactor || 1; const v = this.cur.v; const s = XH.shape('desktop', v);
    const half = Math.ceil((s ? XH.extent(s) : 4) + 4); const box = half * 2 + 1; // in screen pixels, odd: the centre is a pixel
    const size = Math.ceil(box / k) + 2;
    const cx = d.bounds.x + d.bounds.width / 2 + v.dx / k; const cy = d.bounds.y + d.bounds.height / 2 + v.dy / k;
    this.win.setBounds({ x: Math.round(cx - size / 2), y: Math.round(cy - size / 2), width: size, height: size });
    try { await this.win.webContents.executeJavaScript(`window.lgXh(${JSON.stringify({ v, box, k })})`); } catch { /* ignore */ }
    if (!this.win.isVisible()) this.win.showInactive();
    this.win.setAlwaysOnTop(true, 'screen-saver'); this.win.moveTop();
  }

  // a game that comes to the front can push the window back: put it on top again every 2 s while it is shown
  startTimer() { this.stopTimer(); this.timer = setInterval(() => { if (this.win && !this.win.isDestroyed() && this.on) { this.win.setAlwaysOnTop(true, 'screen-saver'); this.win.moveTop(); } }, 2000); }
  stopTimer() { clearInterval(this.timer); this.timer = null; }

  /** p = { id, name, v }: shows this crosshair. */
  async show(p) {
    const v = XH.clean('desktop', p && p.v); if (!v) throw new Error('Viseur invalide');
    this.cur = { id: p && typeof p.id === 'string' ? p.id.slice(0, 40) : null, name: XH.cleanName(p && p.name) || '', v }; this.save();
    this.on = true; await this.draw(); this.startTimer(); this.onChange(this.state()); return this.state();
  }
  /** The editor's values for the crosshair on screen: drawn while it is shown; kept when saved (save: true). */
  async update(p) {
    if (!this.cur) return this.state();
    const v = XH.clean('desktop', p && p.v); if (!v) return this.state();
    if ((p.id || null) !== this.cur.id) return this.state(); // another crosshair: the one on screen stays
    if (!this.on && !p.save) return this.state();
    this.cur = { ...this.cur, v, ...(p.name ? { name: XH.cleanName(p.name) || this.cur.name } : {}) }; if (p.save) this.save();
    if (this.on) await this.draw(); return this.state();
  }
  hide() { this.on = false; this.stopTimer(); if (this.win && !this.win.isDestroyed()) this.win.hide(); this.onChange(this.state()); return this.state(); }
  async toggle() { if (this.on) return this.hide(); if (!this.cur) return this.state(); return this.show(this.cur); }
  /** A crosshair deleted from the library: it is no longer shown nor kept. */
  forget(id) { if (this.cur && this.cur.id === id) { if (this.on) this.hide(); this.cur = null; try { fs.unlinkSync(this.file); } catch { /* none */ } this.onChange(this.state()); } }

  registerShortcut() {
    try { this.shortcutOk = this.e.globalShortcut.register(SHORTCUT, () => { this.toggle().catch(() => {}); }); } catch { this.shortcutOk = false; }
    return this.shortcutOk;
  }
  destroy() { this.stopTimer(); try { this.e.globalShortcut.unregister(SHORTCUT); } catch { /* ignore */ } if (this.win && !this.win.isDestroyed()) this.win.destroy(); }
}

module.exports = { XhOverlay, SHORTCUT };
