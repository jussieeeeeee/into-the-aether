// src/polyfills.js
// ensure `process` exists in the browser
if (typeof window.process === 'undefined') {
  window.process = { env: {} };
}
// stub process.nextTick so Node-style streams work
if (typeof window.process.nextTick !== 'function') {
  window.process.nextTick = function(callback, ...args) {
    Promise.resolve().then(() => callback(...args));
  };
}