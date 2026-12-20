// Bridge for the "Birds" window (names, words, calls, who is out).
'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('birds', {
  get: () => ipcRenderer.invoke('birds:get'),
  tab: (id) => ipcRenderer.invoke('birds:tab', id),
  rename: (id, name) => ipcRenderer.invoke('birds:name', id, name),
  addWord: (id, text) => ipcRenderer.invoke('birds:addWord', id, text),
  removeWord: (id, text) => ipcRenderer.invoke('birds:removeWord', id, text),
  setCall: (id, value) => ipcRenderer.invoke('birds:call', id, value),
  addCall: (id) => ipcRenderer.invoke('birds:addCall', id),
  removeCall: (id, index) => ipcRenderer.invoke('birds:removeCall', id, index),
  wordSound: (id, text, value) => ipcRenderer.invoke('birds:wordSound', id, text, value),
  hear: (id, index) => ipcRenderer.invoke('birds:hear', id, index),
  setFlock: (id, on) => ipcRenderer.invoke('birds:flock', id, on),
  setting: (k, v) => ipcRenderer.invoke('birds:setting', k, v),
  onState: (f) => ipcRenderer.on('state', (_e, s) => f(s)),
});
