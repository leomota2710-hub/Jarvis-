'use strict';
// Acquire before creating windows or opening the app's local credential store.
function acquireSingleInstance(app, onSecondInstance) {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return false;
  }
  app.on('second-instance', () => {
    // The primary startup will create a window when ready.
    if (app.isReady()) onSecondInstance();
  });
  return true;
}
function focusOrCreate(getWindow, createWindow) {
  const win = getWindow();
  if (!win || win.isDestroyed()) return createWindow();
  if (win.isMinimized()) win.restore();
  if (!win.isVisible()) win.show();
  win.focus();
}
module.exports = { acquireSingleInstance, focusOrCreate };
