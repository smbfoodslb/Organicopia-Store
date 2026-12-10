# Form on-change of "Delivered by" or "Courier" on a sales order (base.automation, trigger on_change), so the
# courier, the "Courier collects payment" tick and the courier fee show at once, before saving (10 Dec 2026:
# any courier, not only FlyPost).
# - Delivered by a courier and no courier chosen yet: the first courier of the Couriers list (the usual one).
# - The courier collects the money only on retail orders (price list 27 RETAIL LB) and only when the courier is
#   set to collect; business customers pay the owner directly. The tick can be changed by hand afterwards, e.g.
#   a retail customer who pays by Whish.
# - Courier fee: the courier's usual fee, to be corrected per order (fees differ by area).
# Not by a courier: courier, tick and fee are emptied. The delivery planner sets the same values itself.
RETAIL_PRICELIST = 27
order = env.context.get('onchange_self')
if order is not None:
    if order.x_delivered_by in ('courier', 'courier_pickup'):
        courier = order.x_courier_id or env['x_courier'].search([], order='x_sequence, id', limit=1)
        collects = bool(courier and courier.x_collects and order.pricelist_id.id == RETAIL_PRICELIST)
        action = {'value': {'x_courier_id': courier.id or False, 'x_courier_collects': collects, 'x_courier_fee': courier.x_fee if courier else 0.0}}
    else:
        action = {'value': {'x_courier_id': False, 'x_courier_collects': False, 'x_courier_fee': 0.0}}
