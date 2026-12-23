import { contextBridge, ipcRenderer } from 'electron'
import type { Api } from '../shared/ipc'
const api: Api = { ping: () => ipcRenderer.invoke('system.ping', {}) }
contextBridge.exposeInMainWorld('api', api)
