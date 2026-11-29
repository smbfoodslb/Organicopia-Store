# Coming soon 75 days after ordering (owner, 29 Nov 2026). Products bought in the USA take 3-4 months to reach Lebanon.
# A product ticked "Website: coming soon 75 days after ordering" (x_soon_after_order) is put on the website with the
# "Coming soon" tag (product.tag 7: the sites show the badge and "Pricing to follow") once 75 days have passed since the
# order date of its first smbfoods USA purchase order that is not cancelled. When stock reaches Lebanon (free quantity in
# smbfoods or SMBF above zero) the tag is taken off and the tick cleared, so the normal stock rules apply again; taking
# the tag off also tells customers waiting for it (automation 24). Runs hourly (scheduled action).
DAYS = 75
TAG = env['product.tag'].sudo().browse(7)
today = datetime.date.today()
for t in env['product.template'].sudo().search([('x_soon_after_order', '=', True)]):
    variants = t.product_variant_ids
    lebanon = sum(variants.with_context(allowed_company_ids=[1, 3]).mapped('free_qty'))
    if lebanon > 0:
        vals = {'x_soon_after_order': False, 'is_published': True}
        if TAG in t.product_tag_ids:
            vals['product_tag_ids'] = [(3, TAG.id)]
        t.write(vals)
        continue
    po = env['purchase.order'].sudo().search([('company_id', '=', 2), ('state', '!=', 'cancel'),
                                              ('order_line.product_id', 'in', variants.ids)], order='date_order asc', limit=1)
    if po and po.date_order.date() + datetime.timedelta(days=DAYS) <= today:
        vals = {}
        if not t.is_published:
            vals['is_published'] = True
        if TAG not in t.product_tag_ids:
            vals['product_tag_ids'] = [(4, TAG.id)]
        if vals:
            t.write(vals)
