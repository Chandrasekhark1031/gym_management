const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const script = fs.readFileSync(path.join(__dirname, '../app/src/main/assets/login-start.js'), 'utf8');
const origin = 'https://fitbro-gym-management.chandra2001ks.chatgpt.site';
function execute(url, mainFrame = true) {
  let location = new URL(url);
  const state = {idx:0};
  const events = [];
  const history = {state, replaceState(next, title, route) {
    assert.equal(next, state);
    location = new URL(route, location);
    window.location = location;
  }};
  const window = {location, history, dispatchEvent(event) { events.push(event); }};
  window.top = mainFrame ? window : {};
  class PopStateEvent { constructor(type, opts) { this.type = type; this.state = opts.state; } }
  const ctx = vm.createContext({window, PopStateEvent});
  vm.runInContext(script, ctx);
  vm.runInContext(script, ctx); // document-start plus page-finished fallback is idempotent
  return {url: window.location.href, events};
}
let result = execute(origin + '/#fitbro-app-login');
assert.equal(result.url, origin + '/login');
assert.equal(result.events.length, 1);
assert.equal(result.events[0].type, 'popstate');
for (const route of ['/', '/#features', '/login', '/customer/login', '/dashboard', '/customer/dashboard', '/owner/register']) {
  result = execute(origin + route);
  assert.equal(result.url, origin + route);
  assert.equal(result.events.length, 0);
}
result = execute(origin + '/#fitbro-app-login', false);
assert.equal(result.url, origin + '/#fitbro-app-login');
assert.equal(result.events.length, 0);
result = execute('https://example.com/#fitbro-app-login');
assert.equal(result.url, 'https://example.com/#fitbro-app-login');
assert.equal(result.events.length, 0);
console.log('Login startup checks passed.');
