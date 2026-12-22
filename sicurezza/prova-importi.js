/* Prove automatiche degli importi dei Documenti (nessuna rete, nessun dato vero): node sicurezza/prova-importi.js */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const code = fs.readFileSync(path.join(__dirname, '../ricevute/apps-script/api/Code.gs'), 'utf8');
let queue = [], sent = [];
const props = { CLAUDE_KEY: 'x' };
const resp = o => ({ getResponseCode: () => o.code || 200, getContentText: () => o.code ? 'errore' : JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(o) }] }) });
const one = () => resp(queue.shift());
const ctx = { console, Logger: { log() {} }, Utilities: { sleep() {}, formatDate: d => new Date(d).toISOString().slice(0, 10) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] === undefined ? null : props[k], setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => delete props[k] }) },
  UrlFetchApp: { fetch: (u, o) => { sent.push(JSON.parse(o.payload)); return one(); }, fetchAll: r => r.map(x => { sent.push(JSON.parse(x.payload)); return one(); }) } };
vm.createContext(ctx); vm.runInContext(code, ctx);
const f = n => vm.runInContext(n, ctx), A = (euro, cents, main) => ({ euro, cents, main: !!main });
const eq = (a, b, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m);
/* numeri */
[['35,00', 35], ['3.500,00', 3500], ['3.500', 3500], ['4195.62', 4195.62], ['-4195.62', -4195.62], ['4.195,62', 4195.62], ['573.89', 573.89], ['57.48', 57.48], ['1.234.567', 1234567], ['1,234.56', 1234.56], ['44,9', 44.9], ['175', 175], [57.48, 57.48], ['', null], ['abc', null]].forEach(([i, o]) => assert.strictEqual(f('dNum_')(i), o, String(i)));
/* salvare di nuovo una scheda non moltiplica più per 100 */
assert.strictEqual(f('dClean_')({ amount: 57.48 }).amount, 57.48); assert.strictEqual(f('dClean_')({ amount: '57.48' }).amount, 57.48);
/* la lettera vera: 35|00 letto 3500 */
queue = [{ sender: 'Finanzamt', summary: 'Sollecito di 3.500 EUR di IVA', dueWhat: 'Pagare 3.500,00 EUR', amount: 3500 }, { amounts: [A(35, 0, 1), A(0, 0)] }, { amounts: [A(35, 0, 1)] }];
let p = f('dPage_')('AAAA', 'image/jpeg').page;
assert.strictEqual(p.amountCheck, 'diff'); assert.strictEqual(p.amount, 35); assert(!/3\.500/.test(p.summary + p.dueWhat)); assert(/3\.500,00 €.*35,00 €/.test(p.amountNote));
assert(sent.every(b => b.model === 'claude-sonnet-5-6' && !b.thinking));
/* tutte e tre d'accordo */
queue = [{ summary: 'Pagare 35,00 €', dueWhat: 'Pagare EUR 35,00', amount: 35 }, { amounts: [A(35, 0, 1)] }, { amounts: [A(35, 0, 1)] }];
const good = f('dPage_')('AAAA', 'image/jpeg').page; assert.strictEqual(good.amountCheck, '3x'); assert.strictEqual(good.summary, 'Pagare 35,00 €');
/* tutti e due i controlli devono confermare: 2 su 3 non basta */
queue = [{ amount: 3500 }, { amounts: [A(3500, 0, 1)] }, { amounts: [A(35, 0, 1)] }]; p = f('dPage_')('AAAA', 'image/jpeg').page; assert.strictEqual(p.amountCheck, 'diff'); assert.strictEqual(p.amount, null);
/* controllo non riuscito (anche al secondo tentativo) = da controllare */
queue = [{ amount: 35 }, { code: 500 }, { amounts: [A(35, 0, 1)] }, { code: 500 }]; assert.strictEqual(f('dPage_')('AAAA', 'image/jpeg').page.amountCheck, 'diff');
/* lettera senza importi: nessun avviso */
queue = [{ amount: null, summary: 'Benvenuto' }, { amounts: [] }, { amounts: [] }]; assert.strictEqual(f('dPage_')('AAAA', 'image/jpeg').page.amountCheck, '');
/* documento: il riassunto finale non può inventare cifre */
props.D_SECTIONS = '["Finanzamt e tasse","Altro"]';
queue = [{ owner: 'nuova', section: 'Altro', sender: 'X', subject: 's', summary: 'Pagare 3.500 €', amount: 3500, de: { summary: '3.500 €' } }];
let m = f('dMeta_')([good]).meta; assert.strictEqual(m.amountCheck, 'diff'); assert(!/3\.500/.test(m.summary + m.de.summary));
queue = [{ owner: 'nuova', section: 'Altro', sender: 'X', subject: 's', summary: 'Pagare 35,00 €', amount: 35 }];
m = f('dMeta_')([good]).meta; assert.strictEqual(m.amountCheck, '3x'); assert.strictEqual(m.amount, 35);
queue = [{ code: 500 }]; m = f('dMeta_')([good]).meta; assert.strictEqual(m.amount, 35);
/* ricontrollo dell'archivio */
const upd = []; ctx.DriveApp = { getFileById: () => ({ getBlob: () => ({ getBytes: () => [] }) }) }; ctx.Utilities.base64Encode = () => 'AA'; ctx.__u = d => upd.push(d);
vm.runInContext('dUpdate_ = d => __u(d); dRows_ = () => [{id:"a",fileId:"f",amount:57389,summary:"totale di 573,89 EUR",dueWhat:"Pagare 57.389 EUR"},{id:"b",fileId:"f",amount:45},{id:"c",fileId:"f",amount:90}]', ctx);
const run = () => { queue = [{ amounts: [A(573, 89, 1)] }, { amounts: [A(573, 89, 1)] }, { amounts: [A(45, 0, 1)] }, { amounts: [A(45, 0, 1)] }, { amounts: [A(80, 0, 1)] }, { amounts: [A(80, 0, 1)] }]; };
run(); f('provaImporti')(); assert.strictEqual(upd.length, 0); run(); f('correggiImporti')();
eq(upd[0], { id: 'a', amount: 573.89, amountCheck: '3x', dueWhat: 'Pagare 573,89 €' }); eq(upd[1], { id: 'b', amountCheck: '3x' }); assert.strictEqual(upd[2].amountCheck, 'diff');
console.log('Tutte le prove degli importi sono passate ✓');
