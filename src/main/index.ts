import { app, BrowserWindow, dialog, ipcMain, session } from 'electron'
import { join } from 'node:path'
import log from 'electron-log/main'
import { createAppApi, type Dialogs } from './app-api'
import { printer } from './printer'
import { CHANNELS } from '../shared/channels'

function createWindow() {
  const win = new BrowserWindow({
    width: 1200, height: 800, minWidth: 960, minHeight: 640, autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  const dev = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && dev) void win.loadURL(dev)
  else void win.loadFile(join(__dirname, '../renderer/index.html'))
}

const dialogs: Dialogs = {
  folder: async () => (await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] })).filePaths[0] ?? null,
  backupFile: async () => (await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Backup', extensions: ['db'] }] })).filePaths[0] ?? null
}

// Lets the end-to-end test use a throwaway folder. Ignored in the installed app.
const testData = process.env['APK_USER_DATA']
if (!app.isPackaged && testData) app.setPath('userData', testData)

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
    let api: ReturnType<typeof createAppApi>
    try {
      api = createAppApi(join(app.getPath('userData'), 'khata.db'), dialogs, (e) => log.error(e), printer)
    } catch (error) {
      log.error('Database start-up failed', error)
      dialog.showErrorBox('Auto Parts Khata', 'The database could not be opened. Your data has not been changed.')
      app.quit()
      return
    }
    for (const channel of CHANNELS) ipcMain.handle(channel, (_e, input: unknown) => api.call(channel, input))
    api.autoBackup()
    const hourly = setInterval(() => api.autoBackup(), 3_600_000)
    app.on('will-quit', () => {
      clearInterval(hourly)
      api.close()
    })
    createWindow()
  })
  app.on('window-all-closed', () => app.quit())
}
