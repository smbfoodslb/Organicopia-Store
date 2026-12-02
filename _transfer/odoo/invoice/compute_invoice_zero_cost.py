# account.move.x_zero_cost (computed, not stored): on a customer invoice still in draft, the stocked products on its
# lines whose cost is 0 in the invoice's company, one per line. Empty otherwise. Used by the Confirm warning
# (view_invoice_zero_cost_warning.xml). Owner, 2 Dec 2026: inventory is valued when the invoice is confirmed, at the
# product's cost at that moment, so a product that has never been made (cost 0) would be sold with no cost of goods.
for mv in self:
    txt = ''
    if mv.state == 'draft' and mv.move_type == 'out_invoice':
        names = []
        for l in mv.invoice_line_ids:
            p = l.product_id.sudo()
            if l.display_type != 'product' or not p or not p.is_storable or not l.quantity:
                continue
            if p.with_company(mv.company_id).standard_price < 0.00001 and p.display_name not in names:
                names.append(p.display_name)
        txt = '\n'.join(names)
    mv['x_zero_cost'] = txt
