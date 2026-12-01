# base.automation on account.move.line (on create and on write of discount) - SMB, 1 Dec 2026.
# Owner: no discount may ever apply to a delivery line, on invoices too. On a DRAFT customer invoice or credit note,
# a line that comes from a delivery line of a sales order, or whose product is a delivery method's product, never
# keeps a Disc.%: it is set back to 0. Posted documents are never touched.
if not env.context.get('smb_no_deliv_disc'):
    carriers = env['delivery.carrier'].sudo().with_context(active_test=False).search([]).mapped('product_id')
    for l in records:
        if not l.discount or l.display_type != 'product':
            continue
        m = l.move_id
        if m.state != 'draft' or m.move_type not in ('out_invoice', 'out_refund'):
            continue
        if any(s.is_delivery for s in l.sale_line_ids) or (l.product_id and l.product_id in carriers):
            l.with_context(smb_no_deliv_disc=True).write({'discount': 0.0})
