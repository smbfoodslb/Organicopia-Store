# base.automation on sale.order.line (on create and on write of Disc.%) - SMB, 1 Dec 2026.
# Owner: no discount may ever apply to a delivery line.
# A delivery line never carries a Disc.%: the Discount button's "On All Order Lines" puts the % on every line,
# and a % can be typed by hand; either way it is set back to 0 on the delivery line.
# Promotions, coupons and points are Odoo's own reward lines: they already leave delivery out and are not touched.
for l in records:
    if env.context.get('smb_no_deliv_disc'):
        continue
    if l.is_delivery and l.discount:
        l.with_context(smb_no_deliv_disc=True).write({'discount': 0.0})
