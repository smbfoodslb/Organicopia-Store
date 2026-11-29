# Invoice "Delivery Date" = the date marked on the order's delivery (owner, 29 Nov 2026: "I would like the delivery date
# on the invoice to take the delivery date marked on the delivery"). Odoo's own rule fills it with the day the first
# delivery was validated, so an early validation (or one later returned) shows the wrong day.
# Used by two automations with the same code: on a customer invoice (created / changed) and on an order's delivery
# (scheduled date or state changed). The date is the scheduled date, in Beirut, of the order's latest delivery that is
# not cancelled and not sent back by a validated return. Applies to draft and posted customer invoices; credit notes and
# vendor bills are left alone. An invoice with no delivery keeps Odoo's value.
try:
    BEY = timezone('Asia/Beirut')
except Exception:
    BEY = None
def bday(dt):
    if BEY:
        return dt.replace(tzinfo=datetime.timezone.utc).astimezone(BEY).date()
    return (dt + datetime.timedelta(hours=3 if 4 <= dt.month <= 10 else 2)).date()
moves = records if records._name == 'account.move' else records.mapped('sale_id.invoice_ids')
for move in moves:
    if move.move_type != 'out_invoice' or move.state == 'cancel':
        continue
    orders = move.line_ids.mapped('sale_line_ids.order_id')
    picks = orders.mapped('picking_ids').filtered(lambda p: p.picking_type_code == 'outgoing' and p.state != 'cancel'
                                                  and not any(r.state == 'done' for r in p.return_ids))
    if not picks:
        continue
    day = bday(max(picks.mapped('scheduled_date')))
    if move.delivery_date != day:
        move.sudo().write({'delivery_date': day})
