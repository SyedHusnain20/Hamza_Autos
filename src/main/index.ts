import { app, BrowserWindow, ipcMain, session } from 'electron'
import { join } from 'node:path'
import log from 'electron-log/main'
import { openDatabase } from './db/connection'
import { PING, pingInput, type PingResult } from '../shared/ipc'

function createWindow() {
  const win = new BrowserWindow({
    width: 1200, height: 800,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  const dev = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && dev) void win.loadURL(dev)
  else void win.loadFile(join(__dirname, '../renderer/index.html'))
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0]
    if (win?.isMinimized()) win.restore()
    win?.focus()
  })
  void app.whenReady().then(() => {
    log.initialize()
    if (app.isPackaged) session.defaultSession.webRequest.onBeforeRequest(
      { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_d, done) => done({ cancel: true }))
    const db = openDatabase(join(app.getPath('userData'), 'khata.db'))
    ipcMain.handle(PING, (_e, input: unknown): PingResult => {
      pingInput.parse(input)
      const row = db.prepare('SELECT sqlite_version() AS v').get() as { v: string }
      return { sqlite: row.v, journalMode: String(db.pragma('journal_mode', { simple: true })) }
    })
    app.on('will-quit', () => db.close())
    createWindow()
  })
  app.on('window-all-closed', () => app.quit())
}
