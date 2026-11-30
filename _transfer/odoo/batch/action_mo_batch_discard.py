# "Discard" on a draft manufacturing entry (SMB, 30 Nov 2026): the entry opened by "Create all MOs" on the Prepare page is
# already saved as a draft; this deletes it (nothing was manufactured) and goes back to the Prepare page.
for b in records:
    if b.x_state == 'done' or b.x_line_ids.filtered(lambda l: l.x_mo_id):
        raise UserError('This entry already created manufacturing orders; it cannot be discarded.')
records.sudo().unlink()
action = {'type': 'ir.actions.act_url', 'url': '/to-make', 'target': 'self'}
