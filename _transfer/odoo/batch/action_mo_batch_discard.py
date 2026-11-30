# "Discard" on a draft manufacturing entry (SMB, 30 Nov 2026): the entry opened by "Create all MOs" on the Prepare page is
# already saved as a draft; this deletes it (nothing was manufactured).
for b in records:
    if b.x_state == 'done' or b.x_line_ids.filtered(lambda l: l.x_mo_id):
        raise UserError('This entry already created manufacturing orders; it cannot be discarded.')
records.sudo().unlink()
# 30 Nov 2026 (owner): lands on the Odoo home screen, not on the Prepare page: that page has no menu, so the only way
# out of it was the browser's Back button, which reopened the deleted entry ("records with IDs … cannot be found").
action = {'type': 'ir.actions.act_url', 'url': '/odoo', 'target': 'self'}
