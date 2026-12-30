// wholesalePrices({host, dry}) : smbfoods-lb.com (website 6) shows prices only to customers who are signed in (owner, 30 Dec 2026).
// Visitors get a price list where everything is 0. Odoo's own rule for this website ("Hide Add To Cart: 0 price products", already on)
// then removes the price, the order button and the price in Google's product data. Two small views change "Contact Us" to
// "Sign in to see prices" for visitors only. Signed-in customers keep their own price list.
// To undo: put price list 24 (WHOLESALE LB) back on the website's public user (companies 1 and 3) and archive the two views.
window.wholesalePrices = async (o) => {
  const T = async (m, f, a = [], k = {}) => { const r = await fetch('/web/dataset/call_kw/' + m + '/' + f, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'call', params: { model: m, method: f, args: a, kwargs: k } }) }); const j = await r.json(); if (j.error) throw new Error(m + '.' + f + ': ' + (j.error.data && j.error.data.message || j.error.message).slice(0, 400)); return j.result; };
  if (location.host !== o.host) throw new Error('wrong host ' + location.host);
  const out = { host: location.host }, w = (await T('website', 'read', [[6], ['name', 'user_id', 'prevent_sale', 'prevent_sale_for']]))[0];
  if (!w.prevent_sale || w.prevent_sale_for !== 'zero_price') throw new Error('website rule is off');
  const pp = (await T('res.users', 'read', [[w.user_id[0]], ['partner_id']], { context: { active_test: false } }))[0].partner_id[0];
  const cos = [1, 3], now = {};
  for (const c of cos) now[c] = (await T('res.partner', 'read', [[pp], ['property_product_pricelist']], { context: { allowed_company_ids: [c], active_test: false } }))[0].property_product_pricelist;
  out.visitor = [pp, now]; if (o.dry) return JSON.stringify(out);
  const NAME = 'WHOLESALE visitors (sign in to see prices)';
  let pl = (await T('product.pricelist', 'search', [[['name', '=', NAME]]]))[0];
  if (!pl) pl = (await T('product.pricelist', 'create', [[{ name: NAME, website_id: 6, company_id: false, currency_id: 1, sequence: 999, selectable: false, item_ids: [[0, 0, { applied_on: '3_global', compute_price: 'fixed', fixed_price: 0, min_quantity: 0 }]] }]]))[0];
  const view = async (key, name, inherit, arch) => { const v = await T('ir.ui.view', 'search', [[['key', '=', key]]], { context: { active_test: false } }); if (v.length) { await T('ir.ui.view', 'write', [v, { arch_db: arch, active: true }]); return v[0]; } return (await T('ir.ui.view', 'create', [[{ name, key, type: 'qweb', mode: 'extension', inherit_id: inherit, website_id: 6, priority: 99, arch_db: arch }]]))[0]; };
  const id = async (key) => { const v = await T('ir.ui.view', 'search', [[['key', '=', key], ['website_id', '=', false]]]); if (v.length !== 1) throw new Error(key + ' ' + v.length); return v[0]; };
  out.v1 = await view('smb.wholesale_signin_product', 'SMB wholesale: sign in to see prices (product page)', await id('website_sale.cta_wrapper'), `<data>
  <xpath expr="//div[@id='contact_us_wrapper']/a" position="attributes"><attribute name="t-if">not website.is_public_user()</attribute></xpath>
  <xpath expr="//div[@id='contact_us_wrapper']/a" position="before">
    <t t-if="website.is_public_user()">
      <a t-attf-href="/web/login?redirect=#{request.httprequest.path}" class="btn btn-primary flex-grow-1 w-100" style="padding:.75rem 1rem;line-height:1.4">Sign in to see prices</a>
      <a href="/wholesale#new-customer" class="small text-decoration-underline mx-auto">New customer? Open an account</a>
    </t>
  </xpath>
</data>`);
  out.v2 = await view('smb.wholesale_signin_tile', 'SMB wholesale: sign in to see prices (catalog)', await id('website_sale.shop_product_buttons'), `<data>
  <xpath expr="//div[hasclass('o_wsale_product_action_row')]//a" position="attributes"><attribute name="t-if">not website.is_public_user()</attribute></xpath>
  <xpath expr="//div[hasclass('o_wsale_product_action_row')]//a" position="before">
    <a t-if="website.is_public_user()" title="Sign in to see prices" t-attf-href="/web/login?redirect=#{request.httprequest.path}" class="o_wsale_product_btn_primary btn btn-primary smb-signin" style="color:#fff">
      <span class="small" style="color:#fff">Sign in to see prices</span>
    </a>
  </xpath>
</data>`);
  for (const c of cos) await T('res.partner', 'write', [[pp], { property_product_pricelist: pl }], { context: { allowed_company_ids: [c], active_test: false } });
  out.pricelist = pl; return JSON.stringify(out);
};
