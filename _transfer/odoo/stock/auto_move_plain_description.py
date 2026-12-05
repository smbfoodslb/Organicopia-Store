# Transfers: no product "Internal notes" under the product line (owner, 3 Dec 2026). base.automation on stock.move, on create
# and on write of product_id.
# Odoo fills a transfer line's description from the product: its "Description on Receptions / Delivery Orders / Picking"
# and, when those are empty, the product's Internal notes (product.description). About 35 products carry an imported
# marketing text there ("Indulge in the delicious taste ... *Category* ... *Attributes* ..."), which then showed in full under
# the product on every transfer that does not come from a sales or purchase order line: the return receipt of a credit
# note, a hand-made transfer, the printed slip. Lines that come from an order keep the order line's own text.
# Here: when the line has no description typed by hand, no order line behind it, and the product has none of the three
# "Description on ..." texts, the description is set to the product's name, which the screen and the printouts show as the
# product alone. The product's Internal notes are not touched.
# Fail-safe (owner, 3 Dec 2026, on upgrades): if a later Odoo version renames or drops a field used here, the rule does
# nothing for that line instead of stopping the transfer; the notes then show again until the rule is adjusted.
# 5 Dec 2026 (owner, receipt NO-NR/IN/00029 of S100338 showed the Zaffi Taffy notes): a line that comes from an order can
# also get the Internal notes (a receipt made from a sales order line when its quantity is lowered after a route change).
# Such a line is now cleaned too when its text is the Internal notes: it does not contain the product's name and its start is
# found in the notes. A line carrying the order line's own text (which holds the product's name) is left as it is.
for move in records:
    try:
        product = move.product_id
        if not product or move.description_picking_manual:
            continue
        if product.description_picking or product.description_pickingin or product.description_pickingout:
            continue
        text = (move.description_picking or '').strip()
        if not text or text == product.display_name:
            continue
        if move.sale_line_id or move.purchase_line_id:
            notes = product.description or ''
            if product.name in text or not notes or text[:20] not in notes:
                continue
        move.write({'description_picking_manual': product.display_name})
    except Exception:
        continue
