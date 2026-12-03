# Staff ledger: the Order of a cash entry follows its Invoice (owner, 3 Dec 2026: "I don't want the Order line to be able
# to be filled in or have anyone select an order number"). The Order field is read-only on the forms; two rules fill it.
# An invoice made from a sales order gives that order. An invoice with no order behind it leaves the field as it is
# (entries made by a delivery run carry their order before any invoice exists).
# THIS FILE: base.automation on x_staff_entry, "on UI change" of x_invoice_id - the order shows, greyed, as soon as the
# invoice is picked on the form, before saving. The value is handed back to the form; nothing is written here.
try:
    inv = record.sudo().x_invoice_id
    so = inv.invoice_line_ids.sale_line_ids.order_id.sorted('id')[:1] if inv else False
    if so:
        action = {'value': {'x_sale_id': so.id}}
except Exception:
    pass
