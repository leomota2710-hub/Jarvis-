const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('jarvisAPI', {
  pickVault: () => ipcRenderer.invoke('vault:pick'),
  readVault: (vaultPath) => ipcRenderer.invoke('vault:read', vaultPath),
  appendJournal: (payload) => ipcRenderer.invoke('vault:appendJournal', payload),
  appendInbox: (payload) => ipcRenderer.invoke('vault:appendInbox', payload),
  appendConversation: (payload) => ipcRenderer.invoke('vault:appendConversation', payload),
  syncVault: (vaultPath) => ipcRenderer.invoke('vault:sync', vaultPath),
  requestMic: () => ipcRenderer.invoke('mic:request'),
  micStatus: () => ipcRenderer.invoke('mic:status'),
  vaultInfo: (vaultPath) => ipcRenderer.invoke('vault:info', vaultPath),
  openMicSettings: () => ipcRenderer.invoke('mic:openSettings'),
  localVoiceTts: (payload) => ipcRenderer.invoke('localVoice:tts', payload),
  localVoiceProbe: (payload) => ipcRenderer.invoke('localVoice:probe', payload),
  setMiniMode: (on) => ipcRenderer.invoke('window:setMini', on === true),
  railNews: () => ipcRenderer.invoke('rail:news'),
  hands: {
    systemInfo: () => ipcRenderer.invoke('hands:systemInfo'),
    listApps: () => ipcRenderer.invoke('hands:listApps'),
    largeFiles: () => ipcRenderer.invoke('hands:largeFiles'),
    loginItems: () => ipcRenderer.invoke('hands:loginItems'),
    caches: () => ipcRenderer.invoke('hands:caches'),
    openUrl: (u) => ipcRenderer.invoke('hands:openUrl', u),
    searchWeb: (q) => ipcRenderer.invoke('hands:searchWeb', q),
    openApp: (p) => ipcRenderer.invoke('hands:openApp', p),
    openNamedApp: (name) => ipcRenderer.invoke('hands:openNamedApp', name),
    openContainedPath: (payload) => ipcRenderer.invoke('hands:openContainedPath', payload),
    setVolume: (payload) => ipcRenderer.invoke('hands:setVolume', payload),
    trashApp: (p) => ipcRenderer.invoke('hands:trashApp', p),
    trashCache: (p) => ipcRenderer.invoke('hands:trashCache', p)
  },
  isElectron: true
});
