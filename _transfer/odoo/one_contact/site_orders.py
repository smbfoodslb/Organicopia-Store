# Scheduled, every 5 minutes: "Website orders: recognise the customer" (owner, 30 Dec 2026). Model sale.order.
# A guest checkout always makes a new contact. Once the order is PLACED (never while the visitor is still in the checkout):
#  1. the customer goes through "same person" matching once;
#  2. an invoice address that only repeats the customer is joined with him, so his name shows once ("Kristel Noujeim, Kristel
#     Noujeim" on S01168: the address form was sent twice). An invoice address that differs in anything is left alone.
# Baskets are left alone. The order date counts, not the day the basket was started (S01168: basket of 28 Dec, ordered 30 Dec).
Act = env['ir.actions.server'].sudo().search([('name', '=', 'Contacts: merge a same-phone duplicate')], limit=1)
Wizard = env['base.partner.merge.automatic.wizard'].sudo().with_context(smb_no_merge=True)
START = datetime.datetime(2026, 12, 30)     # orders placed before this went live are left alone


def flat(v):
    return ' '.join((v or '').lower().split())


def repeats(c, p):
    if any([flat(c[f]) != flat(p[f]) for f in ('name', 'street', 'street2', 'city')]) or c.state_id != p.state_id or c.country_id != p.country_id:
        return False
    if (c.phone_sanitized or '') != (p.phone_sanitized or '') and c.phone:
        return False
    return not (c.email and flat(c.email) != flat(p.email)) and not (c.vat and c.vat != p.vat)


since = max(datetime.datetime.now() - datetime.timedelta(days=2), START)
orders = env['sale.order'].sudo().search([('website_id', '!=', False), ('state', 'in', ('sent', 'sale')), ('x_person_checked', '=', False), ('date_order', '>=', since), ('date_order', '<=', datetime.datetime.now() - datetime.timedelta(minutes=2))], order='id', limit=20)
for order in orders:
    order.write({'x_person_checked': True})
    p = order.partner_id
    if Act and p and not p.user_ids:
        Act.with_context(active_model='res.partner', active_id=p.id, active_ids=p.ids, smb_site_order=True).run()
    p, c = order.partner_id, order.partner_invoice_id
    if p and c != p and c.parent_id == p and c.type == 'invoice' and not c.user_ids and not c.child_ids and not p.is_company and repeats(c, p):
        cid = c.id
        sp = env.cr.savepoint()
        try:
            c.with_context(smb_no_merge=True).write({'parent_id': False})     # Odoo refuses to merge a contact with its own parent
            Wizard._merge([p.id, cid], p, extra_checks=False)
            sp.close(rollback=False)
        except Exception as e:
            sp.close(rollback=True)
            log('Repeated invoice address %s not joined with %s: %s' % (cid, p.id, e), level='warning')
