import { contextBridge, ipcRenderer } from 'electron'
import { CHANNELS, type Channel } from '../shared/channels'

contextBridge.exposeInMainWorld('api', {
  call: (channel: Channel, input?: unknown) => CHANNELS.includes(channel)
    ? ipcRenderer.invoke(channel, input)
    : Promise.reject(new Error('Unknown command'))
})
