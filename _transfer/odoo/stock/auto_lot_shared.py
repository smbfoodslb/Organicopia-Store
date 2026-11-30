# Lots are shared between the companies (SMB, 30 Nov 2026). base.automation on stock.lot, on create and on write of
# company_id. A lot typed in a stock count gets the company of the count; such a lot cannot be received in the other
# company, which blocked "Bring from smbfoods" (lots "00000" of 15 Nov 2026). The company is cleared unless the product
# itself belongs to one company (Odoo then requires it) or another lot with the same number already exists for the
# product (two shared lots with one number are not allowed).
for lot in records.sudo():
    if not lot.company_id or lot.product_id.company_id:
        continue
    if env['stock.lot'].sudo().search_count([('id', '!=', lot.id), ('name', '=', lot.name), ('product_id', '=', lot.product_id.id)]):
        continue
    lot.write({'company_id': False})
