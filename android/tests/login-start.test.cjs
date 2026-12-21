const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const rawScript = fs.readFileSync(path.join(__dirname, '../app/src/main/assets/login-start.js'), 'utf8');
const logo = fs.readFileSync(path.join(__dirname, '../app/src/main/res/drawable-nodpi/fitbro_icon.png')).toString('base64');
assert.ok(logo.startsWith('iVBOR'));
const script = rawScript.replace('__FITBRO_ANDROID_LOGO_BASE64__', logo);
const origin = 'https://fitbro-gym-management-new.chandraaa-6049.chatgpt.site';

function execute(url, {mainFrame=true, hasHead=true}={}) {
  let location = new URL(url);
  const state = {idx:0}, events = [], styles=[], listeners={}, docListeners={}, observers=[];
  const attrs = new Map([['aria-label','FitBro home']]);
  const brand = {getAttribute: key => attrs.get(key), setAttribute: (key,value) => attrs.set(key,value)};
  const head = {appendChild: style => styles.push(style)};
  const document = {
    head: hasHead ? head : null, documentElement: hasHead ? head : null,
    getElementById: id => styles.find(style => style.id===id),
    createElement: tag => { assert.equal(tag,'style'); return {}; },
    querySelector: selector => selector === '.fitbro-public .public-header .public-brand' ? brand : null,
    addEventListener: (type,callback) => (docListeners[type] ||= []).push(callback)
  };
  const history = {state, replaceState(next, title, route) {
    assert.equal(next,state);
    location=new URL(route,location);
    window.location=location;
  }};
  const window = {
    location, history,
    addEventListener: (type,cb) => (listeners[type] ||= []).push(cb),
    dispatchEvent(event) { events.push(event); (listeners[event.type]||[]).forEach(cb=>cb(event)); }
  };
  window.top = mainFrame ? window : {};
  class PopStateEvent { constructor(type, opts) {this.type=type;this.state=opts.state;} }
  class MutationObserver { constructor(callback){this.callback=callback;} observe(){observers.push(this.callback);} }
  const ctx = vm.createContext({window, document, MutationObserver, PopStateEvent});
  vm.runInContext(script,ctx);
  vm.runInContext(script,ctx);
  return {
    window, events, styles, attrs, observers, document, listeners, docListeners,
    mutate(){observers.forEach(cb=>cb());},
    navigate(route, method='mutation'){
      window.location=new URL(route,window.location);
      if (method==='mutation') observers.forEach(cb=>cb());
      else (listeners[method]||[]).forEach(cb=>cb({type:method}));
    },
    addHead(){document.head=head;document.documentElement=head;(docListeners.DOMContentLoaded||[]).forEach(cb=>cb());}
  };
}

for (const route of ['/', '/#features', '/#fitbro-app-login', '/?foo=bar']) {
  const r=execute(origin+route);
  assert.equal(r.window.location.href,origin+'/login');
  assert.equal(r.events.length,1);
  assert.equal(r.events[0].type,'popstate');
  assert.equal(r.styles.length,1);
}
for (const route of ['/login','/customer/login','/owner/register','/forgot-password','/reset-password','/dashboard','/customer/dashboard','/customers','/profile']) {
  const r=execute(origin+route);
  assert.equal(r.window.location.href,origin+route);
  assert.equal(r.events.length,0);
  const css=r.styles[0].textContent;
  assert.ok(css.includes('.fitbro-landing { display: none !important; }'));
  assert.ok(css.includes('.fitbro-public .public-header .public-nav-actions'));
  assert.ok(css.includes('.fitbro-public .fitbro-auth a[href="/"]'));
  assert.ok(!css.includes('dashboard'));
  assert.ok(css.includes('.fitbro-public .public-header .public-brand > span'));
  assert.ok(css.includes('.gym-brand .gym-brand-mark'));
  assert.ok(css.includes('data:image/png;base64,' + logo));
  assert.ok(!css.includes('.gym-club-icon'));
  assert.ok(!css.includes('.gym-menu-button'));
  assert.equal(r.attrs.get('tabindex'),'-1');
  assert.equal(r.observers.length,1);
  r.navigate('/','mutation'); // React client-side navigation, e.g. logout.
  assert.equal(r.window.location.href,origin+'/login');
  r.navigate('/customer/login');
  assert.equal(r.window.location.href,origin+'/customer/login');
  r.navigate('/#features','popstate'); // system back or forward
  assert.equal(r.window.location.href,origin+'/login');
  r.navigate('/owner/register');
  assert.equal(r.window.location.href,origin+'/owner/register');
  r.mutate();
  assert.equal(r.styles.length,1);
}

for (const [url,opts] of [[origin+'/',{mainFrame:false}],['https://example.com/',{}]]) {
  const r=execute(url,opts);
  assert.equal(r.window.location.href,url);
  assert.equal(r.styles.length,0);
  assert.equal(r.observers.length,0);
}
const early=execute(origin+'/#fitbro-app-login',{hasHead:false});
assert.equal(early.window.location.href,origin+'/login');
assert.equal(early.styles.length,0);
early.addHead();
assert.equal(early.styles.length,1);
const click=execute(origin+'/login');let blocked=false,stopped=false;
click.docListeners.click[0]({target:{closest:()=>({})},preventDefault(){blocked=true},stopImmediatePropagation(){stopped=true}});
assert.ok(blocked&&stopped);
console.log('FitBro app-only styles, root routing, tabs, restoration and scope checks passed.');
