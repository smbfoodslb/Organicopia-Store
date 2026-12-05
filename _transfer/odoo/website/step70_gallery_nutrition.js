// Product popup gallery + nutrition facts image, both stores (Organicopia view 5040 key website.org_retail, SMB Foods view 5037 key website.smb_wholesale).
// Idempotent. Expects window.__SMB_BASE = raw GitHub base of _transfer/ at a fixed commit, window.__TARGET = expected host.
if (location.host !== window.__TARGET) throw new Error('wrong host ' + location.host);
const BASE = window.__SMB_BASE;
const rpc = async (model, method, args, kwargs) => { const r = await fetch('/web/dataset/call_kw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model, method, args, kwargs: Object.assign({ context: { allowed_company_ids: [1, 2, 3] } }, kwargs || {}) } }) }); const j = await r.json(); if (j.error) throw new Error(j.error.data && j.error.data.message); return j.result; };
const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
const log = {};
// 1. fields
const mid = async m => (await rpc('ir.model', 'search_read', [[['model', '=', m]]], { fields: ['id'] }))[0].id;
const fld = async (m, vals) => { const ex = await rpc('ir.model.fields', 'search_read', [[['model', '=', m], ['name', '=', vals.name]]], { fields: ['id'] }); if (ex.length) return 'exists ' + ex[0].id; return 'created ' + await rpc('ir.model.fields', 'create', [Object.assign({ model_id: await mid(m), state: 'manual' }, vals)]); };
log.f_variant = await fld('product.product', { name: 'x_nutrition_image', field_description: 'Nutrition facts image', ttype: 'binary', copied: false, help: 'Shown on the website as a "Nutrition facts" thumbnail under the product photo.' });
log.f_template = await fld('product.template', { name: 'x_nutrition_image', field_description: 'Nutrition facts image', ttype: 'binary', related: 'product_variant_ids.x_nutrition_image', readonly: false, store: false, copied: false });
// 2. backend form views
const view = async (key, inheritKeyName, model, arch) => { const ex = await rpc('ir.ui.view', 'search_read', [[['key', '=', key]]], { fields: ['id'] }); const parent = (await rpc('ir.ui.view', 'search_read', [[['name', '=', inheritKeyName], ['model', '=', model]]], { fields: ['id'] }))[0].id; const vals = { name: key, key, type: 'form', model, inherit_id: parent, mode: 'extension', arch_db: arch, priority: 99 }; if (ex.length) { await rpc('ir.ui.view', 'write', [[ex[0].id], vals]); return 'updated ' + ex[0].id; } return 'created ' + await rpc('ir.ui.view', 'create', [vals]); };
log.v_template = await view('smb.product_template_nutrition_image', 'product.template.product.website.form', 'product.template',
  '<data><group name="product_template_images" position="after"><group colspan="2" name="x_nutrition" string="Nutrition facts (website)" invisible="product_variant_count &gt; 1"><field name="x_nutrition_image" widget="image" nolabel="1" colspan="2" options="{\'size\': [0, 160]}"/><div colspan="2" class="text-muted small" invisible="product_variant_count &lt;= 1">This product has variants: set the nutrition image on each variant.</div></group></group></data>');
log.v_variant = await view('smb.product_variant_nutrition_image', 'product.product.view.form.easy.inherit.website_sale', 'product.product',
  '<data><group name="product_variant_images" position="after"><group colspan="2" name="x_nutrition" string="Nutrition facts (website)"><field name="x_nutrition_image" widget="image" nolabel="1" colspan="2" options="{\'size\': [0, 160]}"/></group></group></data>');
// 3. static files
const files = [['org/retail.js', '/org/retail.js', 'text/javascript'], ['org/retail.css', '/org/retail.css', 'text/css'], ['smb/wholesale.js', '/smb/wholesale.js', 'text/javascript'], ['smb/wholesale.css', '/smb/wholesale.css', 'text/css']];
const ver = {};
for (const [src, url, mime] of files) {
  const txt = await fetch(BASE + src, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('fetch ' + src); return r.text(); });
  ver[url] = (await sha(txt)).slice(0, 8);
  const ex = await rpc('ir.attachment', 'search_read', [[['url', '=', url]]], { fields: ['id'] });
  if (ex.length !== 1) throw new Error('attachment for ' + url + ': ' + ex.length);
  await rpc('ir.attachment', 'write', [[ex[0].id], { datas: btoa(unescape(encodeURIComponent(txt))), mimetype: mime }]);
  log[url] = ex[0].id + ' ' + ver[url];
}
// 4. store pages: data + thumbnail container + new file versions
const NUT = '<t t-set="nutids" t-value="env[\'ir.attachment\'].sudo().search([(\'res_model\',\'=\',\'product.product\'),(\'res_field\',\'=\',\'x_nutrition_image\')]).mapped(\'res_id\')"/>';
const IMG = "'img': '/web/image/product.product/%s/image_512' % v.id}";
const IMG2 = "'imgs': (v.sudo().product_variant_image_ids + tm.sudo().product_template_image_ids).ids, 'nut': v.id in nutids, " + IMG;
const MOD = '<img id="modalImg" src="" alt=""/></div>';
const MOD2 = '<img id="modalImg" src="" alt=""/><div class="thumbs" id="modalThumbs" hidden=""/></div>';
for (const [key, js, css] of [['website.org_retail', '/org/retail.js', '/org/retail.css'], ['website.smb_wholesale', '/smb/wholesale.js', '/smb/wholesale.css']]) {
  const v = (await rpc('ir.ui.view', 'search_read', [[['key', '=', key]]], { fields: ['id', 'arch_db'] }))[0];
  let a = v.arch_db; const before = await sha(a);
  const once = (s, what) => { const n = a.split(s).length - 1; if (n !== 1) throw new Error(key + ': ' + what + ' found ' + n + ' times'); };
  if (!a.includes('t-set="nutids"')) { once('<t t-set="cats" t-value="[]"/>', 'cats'); a = a.replace('<t t-set="cats" t-value="[]"/>', NUT + '<t t-set="cats" t-value="[]"/>'); }
  if (!a.includes("'imgs': ")) { once(IMG, 'img'); a = a.replace(IMG, IMG2); }
  if (!a.includes('id="modalThumbs"')) { once(MOD, 'modal'); a = a.replace(MOD, MOD2); }
  a = a.replace(new RegExp(js.replace(/[./]/g, '\\$&') + '\\?v=[0-9a-f]+'), js + '?v=' + ver[js]).replace(new RegExp(css.replace(/[./]/g, '\\$&') + '\\?v=[0-9a-f]+'), css + '?v=' + ver[css]);
  await rpc('ir.ui.view', 'write', [[v.id], { arch_db: a }]);
  const after = (await rpc('ir.ui.view', 'read', [[v.id], ['arch_db']]))[0].arch_db;
  log[key] = { id: v.id, before, after: await sha(after), nut: after.includes('nutids'), thumbs: after.includes('modalThumbs'), js: after.includes(js + '?v=' + ver[js]), css: after.includes(css + '?v=' + ver[css]) };
}
window.__step70 = log;
