# A product added, or a product / quantity changed, on a confirmed order that was marked Ready: the mark is cleared so
# the order is checked again (owner, 8 Dec 2026). Delivery-fee lines, sections and notes do not count.
for line in records:
    order = line.order_id
    if order.state == 'sale' and order.x_ready_at and not line.is_delivery and not line.display_type:
        order.sudo().write({'x_ready_at': False})
