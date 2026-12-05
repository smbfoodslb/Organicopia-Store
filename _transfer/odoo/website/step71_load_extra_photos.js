// Load extra photos (product.image) and nutrition images (product.product.x_nutrition_image) from _transfer/photos-extra/.
// window.__TARGET host guard; window.__SMB_BASE raw base of _transfer/ at a fixed commit; window.__PIDS optional subset of product.product ids.
if (location.host !== window.__TARGET) throw new Error('wrong host ' + location.host);
const BASE = window.__SMB_BASE;
const rpc = async (model, method, args, kwargs) => { const r = await fetch('/web/dataset/call_kw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model, method, args, kwargs: Object.assign({ context: { allowed_company_ids: [1, 2, 3] } }, kwargs || {}) } }) }); const j = await r.json(); if (j.error) throw new Error(j.error.data && j.error.data.message); return j.result; };
const b64 = async url => { const r = await fetch(url); if (!r.ok) throw new Error('fetch ' + url + ' ' + r.status); const buf = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)); return btoa(s); };
const man = await fetch(BASE + 'photos-extra/manifest.json', { cache: 'no-store' }).then(r => r.json());
const pids = (window.__PIDS || Object.keys(man).map(Number));
const log = {};
for (const pid of pids) {
  const ent = man[pid]; if (!ent) { log[pid] = 'not in manifest'; continue; }
  const p = (await rpc('product.product', 'read', [[pid], ['product_tmpl_id', 'display_name']]))[0];
  const nvar = await rpc('product.product', 'search_count', [[['product_tmpl_id', '=', p.product_tmpl_id[0]]]]);
  const L = { name: p.display_name, images: [] };
  for (const [file, srcNo] of ent.extras) {
    const name = 'web extra ' + pid + ' ' + file;
    const ex = await rpc('product.image', 'search_read', [[['name', '=', name]]], { fields: ['id'] });
    if (ex.length) { L.images.push('exists ' + ex[0].id); continue; }
    const vals = { name, image_1920: await b64(BASE + 'photos-extra/' + pid + '/' + file), sequence: 10 + ent.extras.findIndex(e => e[0] === file) };
    if (nvar > 1) vals.product_variant_id = pid; else vals.product_tmpl_id = p.product_tmpl_id[0];
    L.images.push('created ' + await rpc('product.image', 'create', [vals]) + (nvar > 1 ? ' (variant)' : ' (template)'));
  }
  if (ent.nut) { await rpc('product.product', 'write', [[pid], { x_nutrition_image: await b64(BASE + 'photos-extra/' + pid + '/' + ent.nut[0]) }]); L.nut = ent.nut[0]; }
  log[pid] = L;
}
window.__step71 = log;
