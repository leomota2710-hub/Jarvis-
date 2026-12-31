const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('jarvisAPI', {
  agentTests: () => ipcRenderer.invoke('agent-tests:report'),
  diagnostics:()=>ipcRenderer.invoke('system:diagnostics'),
  localProfile: () => ipcRenderer.sendSync('profile:read'),
  loadCredentials: () => ipcRenderer.invoke('credentials:load'),
  saveCredentials: (values) => ipcRenderer.invoke('credentials:save', values),
  migrateCredentials: (residue) => ipcRenderer.invoke('credentials:migrate', residue),
  provider: (op, payload) => ipcRenderer.invoke('provider:do', op, payload),
  guard: (action, value) => ipcRenderer.invoke('guard:do', action, value),
  mnemonic: (action, payload) => ipcRenderer.invoke('mnemosyne:action', action, payload),
  executive: {
    review: (payload) => ipcRenderer.invoke('executive:review', payload),
    memory: (action, payload) => ipcRenderer.invoke('executive:memory', action, payload)
  },
  mail: {
    status: () => ipcRenderer.invoke('mail:status'),
    connect: (values) => ipcRenderer.invoke('mail:connect', values),
    disconnect: () => ipcRenderer.invoke('mail:disconnect'),
    check: () => ipcRenderer.invoke('mail:check')
  },
  sentinel: {
    do: (action, value) => ipcRenderer.invoke('sentinel:do', action, value),
    onChange: (fn) => { ipcRenderer.on('sentinel:changed', () => fn()); }
  },
  googleCalendar: (action, value) => ipcRenderer.invoke('gcal:do', action, value),
  quiet: (mode, active) => ipcRenderer.invoke('quiet:set', mode, active === true),
  macFocus: (active) => ipcRenderer.invoke('quiet:focus', active === true),
  spotify: (action, value) => ipcRenderer.invoke('spotify:do', action, value),
  notify: (body, kind) => ipcRenderer.invoke('mac:notify', body, kind),
  onReminder: (fn) => { ipcRenderer.on('reminder:rang', (_e, rang) => fn(rang)); },
  recoverMemoryCopy:(name,lang)=>ipcRenderer.invoke('mnemosyne:recover-copy',name,lang),
  exportMemory: (lang) => ipcRenderer.invoke('mnemosyne:export', lang === 'pt' ? 'pt' : 'en'),
  pickVault: () => ipcRenderer.invoke('vault:pick'),
  // His notes, by purpose (notes/index.js). None of these returns the vault.
  notes: {
    map: (payload) => ipcRenderer.invoke('notes:map', payload),
    open: (payload) => ipcRenderer.invoke('notes:open', payload),
    search: (payload) => ipcRenderer.invoke('notes:search', payload),
    view: (payload) => ipcRenderer.invoke('notes:view', payload),
    log: () => ipcRenderer.invoke('notes:log')
  },
  appendJournal: (payload) => ipcRenderer.invoke('vault:appendJournal', payload),
  appendInbox: (payload) => ipcRenderer.invoke('vault:appendInbox', payload),
  appendConversation: (payload) => ipcRenderer.invoke('vault:appendConversation', payload),
  syncVault: (vaultPath) => ipcRenderer.invoke('vault:sync', vaultPath),
  requestMic: () => ipcRenderer.invoke('mic:request'),
  micStatus: () => ipcRenderer.invoke('mic:status'),
  cortex: {
    context: (request) => ipcRenderer.invoke('cortex:context', request),
    status: vaultPath => ipcRenderer.invoke('cortex:status', vaultPath),
    handoff: (text) => ipcRenderer.invoke('cortex:handoff', text)
  },
  memoryWriting: on => ipcRenderer.invoke('memory:writing', on),
  decisions: (action, payload) => ipcRenderer.invoke('decisions:do', action, payload),
  vaultInfo: (vaultPath) => ipcRenderer.invoke('vault:info', vaultPath),
  openMicSettings: () => ipcRenderer.invoke('mic:openSettings'),
  voiceLog: (entry) => ipcRenderer.invoke('voice:log',entry),
  systemVoice: (payload) => ipcRenderer.invoke('systemVoice:speak',payload),
  stopSystemVoice: () => ipcRenderer.invoke('systemVoice:stop'),
  localVoiceTts: (payload) => ipcRenderer.invoke('localVoice:tts', payload),
  localVoiceProbe: (payload) => ipcRenderer.invoke('localVoice:probe', payload),
  wake: {
    start: (options) => ipcRenderer.invoke('wake:start', options),
    sound: (samples) => ipcRenderer.send('wake:sound', samples),
    stop: () => ipcRenderer.send('wake:stop'),
    onEvent: (fn) => { ipcRenderer.on('wake:event', (_e, event) => fn(event)); }
  },
  setMiniMode: (on) => ipcRenderer.invoke('window:setMini', on === true),
  railNews: () => ipcRenderer.invoke('rail:news'),
  appendBriefingTask: (payload) => ipcRenderer.invoke('vault:appendBriefingTask', payload),
  appendVaultNote: (payload) => ipcRenderer.invoke('vault:appendNote', payload),
  pickVideo: () => ipcRenderer.invoke('editor:pickVideo'),
  editorProbe: () => ipcRenderer.invoke('editor:probe'),
  video: {
    do: (action, data) => ipcRenderer.invoke('video:do', action, data),
    onEvent: (fn) => { ipcRenderer.on('video:event', (_e, event) => fn(event)); }
  },
  captureScreen: () => ipcRenderer.invoke('eyes:capture'),
  openScreenSettings: () => ipcRenderer.invoke('eyes:openScreenSettings'),
  readClipboard: () => ipcRenderer.invoke('eyes:clipboard'),
  researchFetch: (payload) => ipcRenderer.invoke('research:fetch', payload),
  readReference: (payload) => ipcRenderer.invoke('reference:read', payload),
  researchPage: (payload) => ipcRenderer.invoke('research:page', payload),
  figure: {
    choose: () => ipcRenderer.invoke('figure:choose'),
    read: () => ipcRenderer.invoke('figure:read'),
    forget: () => ipcRenderer.invoke('figure:forget')
  },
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
    trashCache: (p) => ipcRenderer.invoke('hands:trashCache', p),
    findFiles: (payload) => ipcRenderer.invoke('hands:findFiles', payload),
    media: (payload) => ipcRenderer.invoke('hands:media', payload),
    lock: () => ipcRenderer.invoke('hands:lock')
  },
  isElectron: true
});
