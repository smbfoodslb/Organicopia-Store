/* 28 Dec 2026 (owner): on the sales order, Customer note, Internal note and Note for the driver sit in the empty space under the
   delivery address, the last one level with the end of the order details (Scheduled delivery). step79({host, dry}); safe to run again.
   widget list.text = Odoo's own text box that starts at one line and grows with the text (the form's box is two lines tall when empty). */
window.step79 = async function (o) {
  if (location.host !== o.host) { throw new Error('This tab is on ' + location.host); }
  const rpc = async (m, f, a, k) => { const j = await (await fetch('/web/dataset/call_kw/' + m + '/' + f, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model: m, method: f, args: a || [], kwargs: k || {} } }) })).json(); if (j.error) { throw new Error(m + '.' + f + ': ' + (j.error.data && j.error.data.message || j.error.message)); } return j.result; };
  const log = [], one = async (d, fields) => { const r = await rpc('ir.ui.view', 'search_read', [d], { fields: fields }); if (r.length !== 1) { throw new Error(JSON.stringify(d) + ': ' + r.length + ' views'); } return r[0]; };
  const F = '<field name="x_internal_note" widget="list.text" placeholder="For staff only: never printed or sent to the customer"/>\n', D = '<field name="x_driver_note" widget="list.text" placeholder="Delivery instructions shown to the driver"/>\n';
  const notes = `<data name="SMB: internal note and note for the driver (18 Dec 2026; beside the order details 28 Dec 2026)">
  <xpath expr="//group[@name='partner_details']" position="attributes">
    <attribute name="class" add="smb_notes_side" separator=" "/>
  </xpath>
  <xpath expr="//group[@name='partner_details']" position="inside">
    <div class="smb_order_notes" colspan="2">
      <group name="x_staff_notes">
        ${F}        ${D}      </group>
    </div>
  </xpath>
</data>`;
  const cust = `<data>
  <!-- sale order form: what the customer wrote at checkout (SMB, 26 Nov 2026); shown only when there is a note. Above the internal note since 28 Dec 2026 -->
  <xpath expr="//group[@name='x_staff_notes']/field[@name='x_internal_note']" position="before">
    <field name="x_customer_note" widget="list.text" invisible="not x_customer_note"/>
  </xpath>
</data>`;
  const CSS = `/* Sales order lines: the whole product name, on two lines when it is long (owner, 28 Dec 2026) */
.o_field_sol_product_many2one .o_many2one a.text-truncate, .o_field_sol_product_many2one .o_many2one span.text-truncate { white-space: normal; overflow: visible; text-overflow: clip; }
/* Sales order: the notes at the bottom of the customer's column, level with the end of the order details (owner, 28 Dec 2026) */
.smb_order_notes .o_inner_group { margin-bottom: 0 !important; }
.smb_order_notes textarea { resize: none; }
@media (min-width: 992px) {
  .o_inner_group.smb_notes_side { align-self: stretch; grid-template-rows: repeat(3, min-content) 1fr; }
  .smb_notes_side > *:has(> .smb_order_notes), .smb_notes_side > .smb_order_notes { grid-row: 4; grid-column: 1 / -1; align-self: end; }
}
`;
  const v1 = await one([['model', '=', 'sale.order'], ['type', '=', 'form'], ['arch_db', 'ilike', 'x_staff_notes'], ['arch_db', 'ilike', 'x_driver_note']], ['name', 'arch_db', 'priority']);
  const v2 = await one([['name', '=', 'sale.order.form.smb.customer.note']], ['name', 'arch_db', 'priority']);
  if (!(v2.priority > v1.priority)) { throw new Error('view order ' + v1.priority + ' ' + v2.priority); }
  const at = (await rpc('ir.attachment', 'search', [[['url', '=', '/smb_order_lines/static/src/order_lines.css']]]))[0], as = (await rpc('ir.asset', 'search_read', [[['path', '=', '/smb_order_lines/static/src/order_lines.css']]], { fields: ['sequence'] }))[0];
  const w = (await rpc('ir.actions.server', 'search', [[['name', '=', 'Kit installer: write a website file'], ['code', 'ilike', "'raw': v['content'].encode('utf-8'), 'url': v['url']"]]], { order: 'id desc', limit: 1 }))[0];
  if (!at || !as || !w) { throw new Error('style file missing'); }
  log.push('views ' + v1.id + ' and ' + v2.id + ', style ' + at + ', asset ' + as.id);
  if (o.dry) { return log.concat('dry run, nothing written').join('\n'); }
  window.step79_before = [v1.arch_db, v2.arch_db];
  // the customer note first leaves its old place, then the notes move, then the customer note joins them
  await rpc('ir.actions.server', 'run', [[w]], { context: { kit_asset: { id: at, name: 'smb_order_lines.css', content: CSS, url: '/smb_order_lines/static/src/order_lines.css', mimetype: 'text/css' } } });
  await rpc('ir.asset', 'write', [[as.id], { sequence: as.sequence === 997 ? 998 : 997 }]);
  await rpc('ir.ui.view', 'write', [[v1.id], { arch_db: notes }]);
  await rpc('ir.ui.view', 'write', [[v2.id], { arch_db: cust }]);
  return log.concat('written').join('\n');
};
