const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const dir = process.argv[2];
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const code = html.match(/<script>\n([\s\S]*?)<\/script>/)[1];
new vm.Script(fs.readFileSync(path.join(dir, 'sw.js'), 'utf8'));   // sw.js parses
const el = () => ({ innerHTML: '', textContent: '', hidden: false, style: {}, value: '', appendChild() {}, querySelectorAll: () => [], querySelector: () => el(), focus() {}, remove() {}, dataset: {}, classList: { add() {}, remove() {} } });
const els = {};
let slow = false;
const store = {};
const fetched = [];
const ctx = {
  console, setTimeout, Promise, TextEncoder, Uint8Array, Date, Map, Math, JSON, String, File: class {}, URL,
  localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } },
  document: { getElementById: id => els[id] || (els[id] = el()), createElement: el, querySelectorAll: () => [], querySelector: () => null, addEventListener() {}, currentScript: { textContent: code }, body: el() },
  navigator: {}, location: { protocol: 'file:' },
  fetch: async (u) => {
    const name = u.split('?')[0]; fetched.push(name);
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
  // QR codes holding several MACs (Sony label: Ethernet, Wi-Fi, Bluetooth)
  const sonyQR = 'FW-55BZ30P UCF,4000961,58:18:62:2C:DE:73,C4:13:75:AE:24:55,C4:13:75:AE:24:56,B0000BA76033,06/26,F12703600';
  assert.deepStrictEqual(Array.from(J.allMacs(sonyQR)), ['58:18:62:2C:DE:73', 'C4:13:75:AE:24:55', 'C4:13:75:AE:24:56'], 'all MACs, not the 12-hex B0000BA76033');
  assert.strictEqual(J.normalizeMac(sonyQR), '58:18:62:2C:DE:73');
  assert.deepStrictEqual(Array.from(J.allMacs('00107FAABBCC')), ['00:10:7F:AA:BB:CC'], 'bare MAC still read');
  assert.deepStrictEqual(Array.from(J.allMacs('hello')), []);
  // while scanning for a MAC, other barcodes on the label are skipped
  assert.strictEqual(J.MAC_ACCEPT(sonyQR, 'QR_CODE'), true);
  assert.strictEqual(J.MAC_ACCEPT('00107FAABBCC', 'CODE_128'), true);
  assert.notStrictEqual(J.MAC_ACCEPT('027242933743', 'UPC_A'), true, 'UPC skipped');
  assert.notStrictEqual(J.MAC_ACCEPT('4548736173194', 'EAN_13'), true, 'EAN skipped');
  assert.notStrictEqual(J.MAC_ACCEPT('P-12703600-1', 'CODE_128'), true, 'part number skipped');
  assert.notStrictEqual(J.MAC_ACCEPT('S01-4000961-6', 'CODE_128'), true, 'serial skipped');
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
  const csv = J.buildCSV(Object.assign(job, { type: 'materials', job: { num: '1', name: 'x', entry: 'Scanned' }, date: 'd', tech: 't', van: 'v' }));
  assert.ok(/\r\nRETURN TO STOCK,,,\r\n0,COM 3400,/.test(csv), 'returns are listed under their own heading');
  // materials file: job details once at the top, four columns, returns last as plain amounts
  const form = { type: 'materials', job: { num: '26-5856', name: 'Hayes & Hall', entry: 'Typed' }, date: '2026-12-28', tech: 'Pat', van: '12', lines: [
    { item: 'A', desc: 'Back', mfr: 'M', qty: -2, ret: true, known: true }, { item: 'B', desc: 'Used', mfr: 'M', qty: 2.5, known: false }] };
  assert.strictEqual(J.buildCSV(form).replace('\uFEFF', '').replace(/^[^\r]*Material Sheet,,,\r\n/, ''),
    'Date: 12/28/2026,,Job #: 26-5856,Van #: 12\r\nEmployee: Pat,,Job Name: Hayes & Hall,\r\n,,,\r\nQty,Item #,Item Description,Manufacturer\r\n2.5,B,Used,M\r\nRETURN TO STOCK,,,\r\n2,A,Back,M\r\n', 'materials layout');
  const formX = Buffer.from(J.buildXLSX(form)).toString('utf8');
  assert.ok(/<c r="A6" s="6"><v>2\.5<\/v>/.test(formX), 'quantity is a number in the left-aligned style');
  assert.ok(/<c r="B6" s="8"/.test(formX) && /<c r="C6" s="6"/.test(formX) && /<c r="D6" s="8"/.test(formX), 'item # and manufacturer are bold, description is not');
  assert.deepStrictEqual([...formX.matchAll(/<col [^>]*width="([\d.]+)"/g)].map(m => +m[1]), [9, 25, 64.15, 13.23], 'column widths');
  assert.ok(/fitToWidth="1" fitToHeight="0"/.test(formX) && formX.includes('Print_Titles'), 'prints one page wide with repeating headings');
  const sentJob = { sent: true, lines: [] }; J.applyQty(sentJob, 'A', meta, false, 'add', 1);
  assert.strictEqual(sentJob.sent, false, 'update marks a sent job unsent');
  // name / van reminders follow the fields as they're typed in or cleared
  J.state.tech.name = 'Tech'; J.state.tech.van = '12'; J.home();
  const $ = id => ctx.document.getElementById(id);
  const typeIn = (id, v) => { $(id).value = v; $(id).oninput(); };
  assert.strictEqual($('techBanner').innerHTML, '', 'no reminder with name and van');
  typeIn('techName', '');
  assert.ok($('techBanner').innerHTML.includes('Enter your name'), 'name reminder comes back when cleared');
  typeIn('techName', 'Tech'); typeIn('techVan', '');
  assert.ok($('techBanner').innerHTML.includes('van #'), 'van reminder as soon as the name is in and van is empty');
  assert.strictEqual($('vanStar').hidden, false);
  typeIn('techVan', '7');
  assert.strictEqual($('techBanner').innerHTML, ''); assert.strictEqual($('vanStar').hidden, true);
  // van # is required for materials jobs only
  J.state.tech.name = 'Tech'; J.state.tech.van = '';
  els.main.innerHTML = 'HOME'; J.startJob('materials');
  assert.strictEqual(els.main.innerHTML, 'HOME', 'materials job blocked without van #');
  J.startJob('mac');
  assert.ok(els.main.innerHTML.includes('Which job?'), 'MAC job allowed without van #');
  J.state.tech.van = '12'; J.startJob('materials');
  assert.ok(els.main.innerHTML.includes('Which job?'), 'materials job allowed with van #');
  J.home();
  // MAC CSV has the serial number
  const macCsv = J.buildCSV({ type: 'mac', job: { num: '1', name: 'x', entry: 'Scanned' }, date: 'd', tech: 't', lines: [{ room: 'Gym', device: 'DM-NVX', serial: 'SN123', mac: '00:10:7F:AA:BB:CC', raw: '00107faabbcc' }] });
  // columns A-E match the IP schedule's Devices sheet
  assert.ok(macCsv.startsWith('\uFEFFDevice name,Location,Manufacturer,Model,MAC address,Serial Number,'), 'schedule column order');
  assert.ok(macCsv.includes('\r\nDM-NVX,Gym,,,00:10:7F:AA:BB:CC,SN123,'), 'row in schedule order');
  // Excel export: written out for the zip/XML check below
  const xjob = { type: 'mac', job: { num: '26-5856', name: 'Hayes Hall 304 & <Lab>', entry: 'Scanned' }, date: '2026-12-19', tech: 'Tech', lines: [
    { room: 'Near instructors desk', device: 'ENC-01', model: 'DM-NVX-E20-2G-B-T', serial: '', mac: 'C4:42:68:A4:D4:C1', raw: 'c44268a4d4c1' },
    { room: 'Rack', device: 'CP-01', model: 'RMC4', serial: '0012345', mac: 'C4:42:68:A0:00:8B', raw: 'C44268A0008B', unverified: true }] };
  if (process.env.XLSX_OUT) {
    fs.writeFileSync(process.env.XLSX_OUT + '/mac.xlsx', Buffer.from(J.buildXLSX(xjob)));
    fs.writeFileSync(process.env.XLSX_OUT + '/materials.xlsx', Buffer.from(J.buildXLSX(Object.assign({}, job))));
  }
  assert.ok(J.fileName(xjob).endsWith('.xlsx') && J.fileName(xjob, '.csv').endsWith('.csv'), 'file names');
  // device types from devices.csv and auto-numbered names
  assert.strictEqual(J.devices.length, 25, 'device types loaded');
  assert.ok(J.devices.some(d => d.prefix === 'DSP-AVB'));
  const mj = { lines: [] };
  assert.strictEqual(J.nextDeviceName(mj, 'DEC'), 'DEC-01');
  mj.lines.push({ device: 'DEC-01' }, { device: 'DEC-02' }, { device: 'DSP-AVB-07' }, { device: 'dec-05' });
  assert.strictEqual(J.nextDeviceName(mj, 'DEC'), 'DEC-06', 'next after highest, ignoring case');
  assert.strictEqual(J.nextDeviceName(mj, 'DSP'), 'DSP-01', 'DSP-AVB names do not count as DSP');
  assert.strictEqual(J.nextDeviceName(mj, 'DSP-AVB'), 'DSP-AVB-08');
  assert.ok(/\[hidden\]\s*\{\s*display:none !important/.test(html), 'hidden attribute always hides');
  // dark mode styles exist
  assert.ok(/prefers-color-scheme: dark/.test(html), 'dark mode CSS');
  // MACs can be scanned with no location or device name (warehouse), and are flagged until filled in
  const wh = { id: 'W1', type: 'mac', job: { num: '1', name: 'x', entry: 'Scanned' }, date: 'd', tech: 't', lines: [], sent: false, room: '', device: '' };
  J.state.sessions.push(wh); J.state.currentId = 'W1';
  await J.macCode('00107faabbcc', 'CODE_128');
  assert.strictEqual(wh.lines.length, 1, 'MAC saved without location or name');
  assert.ok(J.needsDetails(wh.lines[0]));
  assert.ok(els.main.innerHTML.includes('1 need details') && els.main.innerHTML.includes('Needs details'), 'flagged in the list');
  Object.assign(wh.lines[0], { room: 'Rack', device: 'DEC-01' });
  assert.ok(!J.needsDetails(wh.lines[0]));
  J.state.sessions = J.state.sessions.filter(x => x !== wh); J.state.currentId = null; J.home();
  // the camera reads nothing except while Scan is held down
  { let onRead, camReady; const got = [], wait = ms => new Promise(r => setTimeout(r, ms));
    ctx.Html5QrcodeSupportedFormats = {};
    ctx.Html5Qrcode = class { start(c, o, ok) { onRead = ok; return new Promise(r => { camReady = r; }); } async stop() {} clear() {} };
    const go = ctx.document.getElementById('scanGo'), msg = ctx.document.getElementById('scanMsg'), skip = ctx.document.getElementById('scanSkip');
    const open = async () => { J.scan(c => got.push(c), { want: 'sticker', accept: c => c.startsWith('OK') ? true : 'wrong kind' }); camReady(); await wait(5); };
    await open();
    const down = () => go.onpointerdown({ preventDefault() {}, pointerId: 1 }), up = () => go.onpointerup();
    assert.strictEqual(go.textContent, 'Hold to scan', 'button ready once the camera is on');
    onRead('OK-early'); await wait(5);
    assert.deepStrictEqual(got, [], 'code in view is ignored before Scan is held');
    down(); onRead('BAD'); await wait(5);
    assert.deepStrictEqual(got, [], 'wrong kind of code still skipped'); assert.strictEqual(skip.hidden, false);
    onRead('OK-1'); onRead('OK-2'); await wait(5);
    assert.deepStrictEqual(got, ['OK-1'], 'one hold gives one code'); up();
    await open(); down(); up();
    assert.ok(msg.textContent.includes('No code found'), 'says so when released without a code');
    onRead('OK-late'); await wait(5);
    assert.deepStrictEqual(got, ['OK-1'], 'stops reading as soon as the button is released');
    down(); onRead('BAD2'); up(); assert.strictEqual(skip.hidden, false, 'Use it stays after letting go');
    ctx.document.getElementById('scanUse').onclick(); await wait(5);
    assert.deepStrictEqual(got, ['OK-1', 'BAD2'], 'Use it still takes a skipped code');
  }
  assert.ok(/#reader \{ flex:none/.test(html), 'scanner area sized to the camera picture');
  // jobs come from a scanned job QR code ("JOB|<job #>|<job name>"), the recent list, or typing
  const jobs = JSON.parse(fs.readFileSync(process.env.JOBQR_DECODED || '/dev/null', 'utf8') || '[]');
  const pj = J.parseJobCode('JOB|26-5856|OSU Hayes Hall - Room 304');
  assert.strictEqual(pj.num + '/' + pj.name, '26-5856/OSU Hayes Hall - Room 304');
  assert.strictEqual(J.parseJobCode(' job | 9 | X ').num, '9', 'case and spaces');
  assert.strictEqual(J.parseJobCode('COM 3400'), null); assert.strictEqual(J.parseJobCode('JOB||name'), null);
  jobs.forEach(code => assert.ok(J.parseJobCode(code), 'decoded job QR parses: ' + code));
  const before = J.state.sessions.length;
  J.create('materials', pj, 'scanned');
  const sj = J.state.sessions[J.state.sessions.length - 1];
  assert.strictEqual(sj.job.entry, 'Scanned');
  assert.ok(!els.main.innerHTML.includes('typed in'), 'no warning for a scanned job');
  assert.ok(!/Job Entry|On Material Sheet/.test(J.buildCSV(sj)), 'materials file has no Job Entry or On Material Sheet column');
  J.create('mac', { num: 'T-1', name: 'Typed job' }, 'typed');
  assert.ok(els.main.innerHTML.includes('typed in'), 'typed job is flagged');
  const rj = J.recentJobs();
  assert.strictEqual(rj[0].num, 'T-1'); assert.strictEqual(rj[1].num, '26-5856');
  J.create('mac', rj[0], 'recent');
  assert.strictEqual(J.state.sessions[J.state.sessions.length - 1].job.entry, 'Typed', 'recent job keeps how it was entered');
  assert.strictEqual(J.buildCSV({ type: 'mac', job: { num: '1', name: 'x', listed: true }, date: 'd', tech: 't', lines: [{ room: '', device: '', mac: 'M', raw: 'M' }] }).includes(',From list'), true, 'older jobs still export');
  J.state.sessions.splice(before); J.state.currentId = null; J.home();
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
  // update check: same code on the server -> no reload, lists reloaded, home redrawn with the button
  fetched.length = 0; J.home();
  await J.checkForUpdates(true);
  assert.ok(fetched.includes('index.html') && fetched.includes('materials.csv') && !fetched.includes('jobs.csv'), 'checks the app and the lists, no job list');
  assert.ok(els.main.innerHTML.includes('Check for updates') && els.main.innerHTML.includes('checked '), 'home shows the button and last check');
  // weak signal: with saved copies, startup finishes in ~3s, not 5s
  slow = true; const t0 = Date.now(); await J.loadData(); const dt = Date.now() - t0;
  assert.ok(dt < 4000 && dt >= 2900, 'timeout ' + dt);
  assert.ok(els.main.innerHTML.includes('189 materials'), 'materials loaded');
  console.log('all tests passed (startup with slow network took ' + dt + 'ms)');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
