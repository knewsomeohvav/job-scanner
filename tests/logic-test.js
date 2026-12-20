const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const dir = process.argv[2];
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const code = html.match(/<script>\n([\s\S]*?)<\/script>/)[1];
new vm.Script(fs.readFileSync(path.join(dir, 'sw.js'), 'utf8'));   // sw.js parses
const el = () => ({ innerHTML: '', textContent: '', hidden: false, style: {}, value: '', appendChild() {}, querySelectorAll: () => [], querySelector: () => el(), focus() {}, remove() {}, dataset: {} });
const els = {};
let slow = false;
const store = {};
const ctx = {
  console, setTimeout, Promise, Date, Map, Math, JSON, String, File: class {}, URL,
  localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } },
  document: { getElementById: id => els[id] || (els[id] = el()), createElement: el, querySelectorAll: () => [], body: el() },
  navigator: {}, location: { protocol: 'file:' },
  fetch: async (u) => {
    const name = u.split('?')[0];
    if (slow) await new Promise(r => setTimeout(r, 5000));
    const t = fs.readFileSync(path.join(dir, name), 'utf8');
    return { ok: true, text: async () => t };
  },
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(code, ctx);
(async () => {
  await new Promise(r => setTimeout(r, 200));
  const J = ctx.JobScanner;
  // MAC parsing
  assert.strictEqual(J.normalizeMac('00:10:7f:aa:bb:cc'), '00:10:7F:AA:BB:CC');
  assert.strictEqual(J.normalizeMac('MAC: 00107FAABBCC'), '00:10:7F:AA:BB:CC');
  assert.strictEqual(J.normalizeMac('SN:12345 MAC 00107faabbcc'), '00:10:7F:AA:BB:CC');
  assert.strictEqual(J.normalizeMac('S/N X1 00107faabbcc'), '00:10:7F:AA:BB:CC');
  assert.strictEqual(J.normalizeMac('0010.7faa.bbcc'), '00:10:7F:AA:BB:CC');
  assert.strictEqual(J.normalizeMac('X00107FAABBCCD'), null);
  assert.strictEqual(J.normalizeMac('hello'), null);
  // product barcode detection
  assert.ok(J.looksLikeProductCode('012345678905', 'UPC_A'));
  assert.ok(J.looksLikeProductCode('012345678905', ''));
  assert.ok(!J.looksLikeProductCode('00107FAABBCC', 'CODE_128'));
  // quantities
  assert.strictEqual(J.parseQty('1,000'), 1000);
  assert.strictEqual(J.parseQty('12,500.5'), 12500.5);
  assert.strictEqual(J.parseQty('2,5'), 2.5);
  assert.strictEqual(J.parseQty('-25'), -25);
  assert.ok(isNaN(J.parseQty('abc')));
  // material matching
  const it = s => (J.findMaterial(s) || {}).item || null;
  assert.strictEqual(it('COM 3400'), 'COM 3400');
  assert.strictEqual(it('com3400'), 'COM 3400');
  assert.strictEqual(it('160265-WHT'), '160265-WHT (WHITE)');
  assert.strictEqual(it('251006'), '251006 (GRAY)');
  assert.strictEqual(it('AXCOMP-BLK'), '92ELEMPLNBK');
  assert.strictEqual(it('B6-4K2-3'), 'B6-4K2-3');
  assert.strictEqual(it('B6-4K2-.3'), 'B6-4K2-.3');
  assert.strictEqual(it('B64K23'), null);   // ambiguous: must not guess
  assert.strictEqual(it('NOT-A-REAL-ITEM'), null);
  // sent job edits
  const s = { sent: true, sentAt: 1, lines: [] };
  J.changed(s); assert.strictEqual(s.sent, false); assert.strictEqual(s.resend, true);
  // quantities on a repeat scan: add/remove, return to stock is its own line
  const job = { sent: false, lines: [] }, meta = { desc: 'd', mfr: 'm', known: true };
  J.applyQty(job, 'COM 3400', meta, false, 'add', 5);
  J.applyQty(job, 'COM 3400', meta, false, 'add', 2);
  assert.strictEqual(job.lines.length, 1); assert.strictEqual(job.lines[0].qty, 7, 'add to used');
  J.applyQty(job, 'COM 3400', meta, false, 'rm', 3);
  assert.strictEqual(job.lines[0].qty, 4, 'remove from used');
  assert.strictEqual(J.applyQty(job, 'COM 3400', meta, false, 'rm', 9), null, 'cannot remove more than used');
  assert.strictEqual(job.lines[0].qty, 4);
  J.applyQty(job, 'COM 3400', meta, true, 'add', 1);
  assert.strictEqual(job.lines.length, 2, 'return to stock is a separate line');
  assert.strictEqual(J.lineFor(job, 'com 3400', true).qty, -1);
  assert.strictEqual(J.lineFor(job, 'COM 3400', false).qty, 4, 'used line unchanged');
  J.applyQty(job, 'COM 3400', meta, true, 'rm', 1);
  assert.strictEqual(J.lineFor(job, 'COM 3400', true).qty === 0 && J.lineFor(job, 'COM 3400', true).ret, true, 'return line at 0 stays a return line');
  const csv = J.buildCSV(Object.assign(job, { type: 'materials', job: { num: '1', name: 'x', listed: true }, date: 'd', tech: 't', van: 'v' }));
  assert.ok(/\r\n0,COM 3400,Return to stock,/.test(csv), 'return line keeps its CSV label');
  const sentJob = { sent: true, lines: [] }; J.applyQty(sentJob, 'A', meta, false, 'add', 1);
  assert.strictEqual(sentJob.sent, false, 'update marks a sent job unsent');
  // recipient email: techs type it in; no warning on the home screen
  assert.ok(!els.main.innerHTML.includes("email address isn't set up"), 'no email warning');
  assert.ok(J.validEmail('pm@ohvav.com') && J.validEmail(' a.b@x.co '));
  assert.ok(!J.validEmail('pm@ohvav') && !J.validEmail('a@b.com, c@d.com') && !J.validEmail('') && !J.validEmail('no at.com'));
  assert.strictEqual(J.defaultEmail(), '', 'placeholder in config.json is not suggested');
  J.state.emails = [];
  ['a@x.com', 'b@x.com', 'A@X.com'].forEach(J.rememberEmail);
  assert.deepStrictEqual(Array.from(J.state.emails), ['A@X.com', 'b@x.com'], 'recent list: newest first, no duplicates');
  for (let i = 0; i < 12; i++) J.rememberEmail('p' + i + '@x.com');
  assert.strictEqual(J.state.emails.length, 8, 'recent list capped');
  // weak signal: with saved copies, startup finishes in ~3s, not 5s
  slow = true; const t0 = Date.now(); await J.loadData(); const dt = Date.now() - t0;
  assert.ok(dt < 4000 && dt >= 2900, 'timeout ' + dt);
  assert.ok(els.main.innerHTML.includes('189 materials'), 'materials loaded');
  console.log('all tests passed (startup with slow network took ' + dt + 'ms)');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
