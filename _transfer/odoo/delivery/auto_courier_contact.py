# base.automation on x_courier, on create (owner, 10 Dec 2026). A courier typed as a new name on a sales order, or
# added in the Couriers list without a contact, gets a vendor contact of the same name, so its bills and payments
# have somewhere to go. An existing company contact with exactly that name is linked instead of making a second one.
# The contact has no address or map pin yet: until the owner sets one, the courier can only collect from us.
for courier in records.sudo():
    name = (courier.x_name or '').strip()
    if courier.x_partner_id or not name:
        continue
    partner = env['res.partner'].sudo().search([('name', '=ilike', name), ('is_company', '=', True), ('parent_id', '=', False)], limit=1)
    if not partner:
        partner = env['res.partner'].sudo().create({'name': name, 'is_company': True, 'supplier_rank': 1, 'company_id': False})
    courier.write({'x_partner_id': partner.id})
