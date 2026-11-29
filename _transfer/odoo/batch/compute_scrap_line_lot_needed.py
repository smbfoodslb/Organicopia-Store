# x_scrap_batch_line.x_lot_needed (computed): the product is tracked by lot or serial, so the line needs its lot.
for l in self:
    l['x_lot_needed'] = bool(l.x_product_id) and l.x_product_id.tracking != 'none'
