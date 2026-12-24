import { BrowserWindow, ClipboardItem, clipboard, dialog } from 'electron'
import { writeFile } from 'node:fs/promises'
import type { Printer } from './app-api'
import { DomainError } from '../shared/errors'

/** Draws a document in a hidden window that runs no scripts, then closes it. */
async function render<T>(html: string, use: (win: BrowserWindow) => Promise<T>): Promise<T> {
  const win = new BrowserWindow({
    show: false, width: 794, height: 100, // short, so a picture ends where the bill ends
    useContentSize: true,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false }
  })
  try {
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    return await use(win)
  } finally {
    win.destroy()
  }
}

export const printer: Printer = {
  print: (html) => render(html, (win) => new Promise((resolve, reject) => {
    win.webContents.print({ silent: false, printBackground: true }, (ok, reason) => {
      if (ok || /cancel/i.test(reason)) resolve()
      else reject(new DomainError('PRINT_FAILED', 'Could not print. Check the printer, or use Save PDF.'))
    })
  })),
  async pdf(html, name) {
    const { canceled, filePath } = await dialog.showSaveDialog({ defaultPath: name, filters: [{ name: 'PDF', extensions: ['pdf'] }] })
    if (canceled || !filePath) return null
    await render(html, async (win) => writeFile(filePath, await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true })))
    return filePath
  },
  png: (html) => render(html, async (win) => {
    // The debugger protocol can photograph the whole page, not only what fits in a window
    const tools = win.webContents.debugger
    tools.attach('1.3')
    const { cssContentSize } = await tools.sendCommand('Page.getLayoutMetrics') as { cssContentSize: { width: number; height: number } }
    const { data } = await tools.sendCommand('Page.captureScreenshot', {
      format: 'png', captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: cssContentSize.width, height: cssContentSize.height, scale: 2 }
    }) as { data: string }
    await clipboard.write([new ClipboardItem({ 'image/png': new Blob([Buffer.from(data, 'base64')], { type: 'image/png' }) })])
  })
}
