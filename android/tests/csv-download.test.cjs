// Runs with Node.js 18+; no npm install necessary.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const origin = 'https://fitbro-gym-management-new.chandraaa-6049.chatgpt.site';
const script = readFileSync(path.join(__dirname, '../app/src/main/assets/csv-download.js'), 'utf8');
const messages = [];
let normalClicks = 0;
let fetched = 0;
let nextBlob = new Blob(['name,amount\r\nMember,100'], {type: 'text/csv;charset=utf-8'});
class Anchor {
  constructor(href, download) { this.href = href; this.download = download; }
  click() { normalClicks++; }
}
class FileReader {
  readAsDataURL(blob) {
    blob.arrayBuffer().then(buffer => {
      this.result = 'data:' + blob.type + ';base64,' + Buffer.from(buffer).toString('base64');
      this.onload();
    });
  }
}
const window = { fitbroCsvSave: { postMessage(data) { messages.push(JSON.parse(data)); }} };
window.top = window;
vm.runInNewContext(script, {window, HTMLAnchorElement: Anchor, URL, FileReader,
  location: {origin}, fetch() { fetched++; return Promise.resolve({blob: () => Promise.resolve(nextBlob)}); }});
const tick = () => new Promise(resolve => setImmediate(resolve));
(async () => {
  new Anchor(origin + '/login', '').click();
  assert.equal(normalClicks, 1);
  new Anchor('blob:https://not-fitbro.example/123', 'bad.csv').click();
  assert.equal(fetched, 0);
  new Anchor('blob:' + origin + '/123', 'FitBro_Payments.csv').click();
  assert.equal(fetched, 1, 'fetch must start synchronously before object URL is revoked');
  await tick();
  assert.equal(messages[0].name, 'FitBro_Payments.csv');
  assert.equal(Buffer.from(messages[0].data, 'base64').toString(), 'name,amount\r\nMember,100');
  assert.equal(normalClicks, 1);

  nextBlob = {size: 8 * 1024 * 1024 + 1, type:'text/csv'};
  new Anchor('blob:' + origin + '/456', 'large.csv').click();
  await tick();
  assert.match(messages[1].error, /8 MB/);

  nextBlob = new Blob(['no'], {type:'text/plain'});
  new Anchor('blob:' + origin + '/789', 'not-csv.csv').click();
  await tick();
  assert.match(messages[2].error, /could not/);
  console.log('CSV tests passed: normal links; origin guard; detached download; size limit; MIME guard.');
})().catch(error => { console.error(error); process.exitCode = 1; });
