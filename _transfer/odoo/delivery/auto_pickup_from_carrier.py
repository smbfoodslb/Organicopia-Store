# On create / when the delivery method changes on a sales order (owner, 8 Dec 2026):
# a customer who chooses "Pickup at our shop (New Rawda)" (carrier 5) at checkout gets
# "Delivered by: Pick Up" instead of the default "Our driver". If an Organicopia customer
# switches back to a delivery method (carriers 4 / 6) before ordering, it goes back to "Our driver".
# Only quotations (draft / sent); confirmed orders are left alone.
PICKUP = 5
DELIVERY = (4, 6)
for order in records:
    if order.state not in ('draft', 'sent'):
        continue
    if order.carrier_id.id == PICKUP:
        if order.x_delivered_by in (False, 'own'):
            order.write({'x_delivered_by': 'pickup'})
    elif order.carrier_id.id in DELIVERY and order.x_delivered_by == 'pickup':
        order.write({'x_delivered_by': 'own'})
