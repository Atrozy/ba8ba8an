// Bridge between the birds' page and the main process. Nothing else is exposed.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kasuku', {
  onInit: (f) => ipcRenderer.on('init', (_e, d) => f(d)),
  onTick: (f) => ipcRenderer.on('tick', (_e, d) => f(d)),
  onWindows: (f) => ipcRenderer.on('windows', (_e, d) => f(d)),
  onStatus: (f) => ipcRenderer.on('status', (_e, d) => f(d)),
  onCommand: (f) => ipcRenderer.on('command', (_e, name, data) => f(name, data)),
  setInteractive: (v) => ipcRenderer.send('interactive', !!v),
  setCursor: (x, y) => ipcRenderer.send('cursor', x, y),
  track: (ids) => ipcRenderer.send('track', ids),
  menu: (birdId) => ipcRenderer.send('menu', birdId || null),
  cage: (open) => ipcRenderer.send('cage', !!open),
  save: (patch) => ipcRenderer.send('save', patch),
  setSetting: (k, v) => ipcRenderer.send('setting', k, v),
  log: (m) => ipcRenderer.send('log', String(m)),
  micFailed: (m) => ipcRenderer.send('mic-failed', String(m)),
  ready: () => ipcRenderer.send('ready'),
});
