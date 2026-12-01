# base.automation on sale.order.line (on create) - SMB, 1 Dec 2026.
# Owner: no discount may ever apply to a delivery line.
# The Discount button's "Global Discount" adds one negative line per tax, worked out on EVERYTHING with that tax,
# delivery included ("Discount 10.00%"). When such a line is created it is reduced to the goods' share, so the
# percentage applies to the goods only. A fixed-amount discount ("Discount", no % in its name) is left as typed.
# Promotions, coupons and points are Odoo's own reward lines: they already leave delivery out and are not touched.
if not env.context.get('smb_no_deliv_disc'):
    for l in records:
        o = l.order_id
        dp = o.company_id.sale_discount_product_id
        if not dp or l.product_id != dp or l.reward_id or l.price_unit >= 0 or '%' not in (l.name or ''):
            continue
        same = o.order_line.filtered(lambda x: x.id != l.id and not x.display_type and x.tax_ids == l.tax_ids and x.product_uom_qty and x.price_unit)
        total = sum(same.mapped('price_subtotal'))
        deliv = sum(same.filtered(lambda x: x.is_delivery).mapped('price_subtotal'))
        if total > 0 and deliv > 0 and total > deliv:
            l.with_context(smb_no_deliv_disc=True).write({'price_unit': l.price_unit * (total - deliv) / total})
