// 30 Nov 2026 (owner): (1) delivery-location WhatsApp never for wholesale-price-list orders; (2) the WhatsApp auto-reply
// stays quiet for 10 minutes after one of our template messages went to that number (the customer's own WhatsApp
// Business greeting answered our template and our bot answered it back). Run on an Odoo page:
// await smbDeployWa1130(RAW). Actions found by their automation names; each patch must match exactly once.
async function smbDeployWa1130(RAW) {
  const kw = (m, meth, a, k) => fetch('/web/dataset/call_kw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model: m, method: meth, args: a, kwargs: k || {} } }) }).then(r => r.json()).then(r => { if (r.error) throw new Error(m + '.' + meth + ': ' + r.error.data.message); return r.result; });
  const actOf = async n => (await kw('base.automation', 'search_read', [[['name', '=', n]]], { fields: ['action_server_ids'] }))[0].action_server_ids[0];
  const out = {};
  // 1. delivery location: whole file
  const loc = await actOf('Delivery location: ask the customer on WhatsApp');
  const code1 = await (await fetch(RAW + 'location/auto_location_ask.py')).text();
  await kw('ir.actions.server', 'write', [[loc], { code: code1 }]);
  out.location = loc;
  // 2. auto-reply: insert the template check
  const ar = await actOf('WhatsApp: auto-reply to common questions (API numbers)');
  let c = (await kw('ir.actions.server', 'read', [[ar], ['code']]))[0].code;
  if (!c.includes('our template went to this number')) {
    const a = "        # SMB Foods number (whatsapp.account 2): no product bot.";
    if (c.split(a).length !== 2) throw new Error('auto-reply anchor not found');
    const b = "        # 30 Nov 2026 (owner): our template went to this number in the last 10 minutes (order messages, delivery\n" +
      "        # location...) -> this is most likely the customer's automatic WhatsApp Business greeting: no bot answer.\n" +
      "        digits = ''.join(ch for ch in (msg.mobile_number or '') if ch.isdigit())[-8:]\n" +
      "        sent = env['whatsapp.message'].sudo().search([('message_type', '=', 'outbound'), ('wa_template_id', '!=', False), ('wa_account_id', '=', msg.wa_account_id.id), ('create_date', '>=', datetime.datetime.now() - datetime.timedelta(minutes=10))])\n" +
      "        if digits and any(''.join(ch for ch in (s.mobile_number or '') if ch.isdigit()).endswith(digits) for s in sent):\n" +
      "            continue\n";
    c = c.replace(a, b + a);
    await kw('ir.actions.server', 'write', [[ar], { code: c }]);
  }
  out.autoreply = ar;
  return out;
}
