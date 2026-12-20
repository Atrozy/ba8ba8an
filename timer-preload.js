// Bridge for the "Timer and quiet time" window.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('timers', {
  get: () => ipcRenderer.invoke('timer:get'),
  run: (what, a, b) => ipcRenderer.invoke('timer:do', what, a, b),
  onState: (f) => ipcRenderer.on('state', (_e, s) => f(s)),
});
