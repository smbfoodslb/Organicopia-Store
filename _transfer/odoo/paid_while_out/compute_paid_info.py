for r in self:
    info = False
    if r.x_type == 'cash' and r.x_state == 'review' and not r.x_payment_id:
        e = r.sudo()
        docs = e.x_invoice_id or e.x_sale_id.order_line.invoice_lines.move_id.filtered(lambda m: m.state == 'posted' and m.move_type == 'out_invoice')
        if docs:
            left = sum(docs.mapped('amount_residual'))
            paid = docs.line_ids.matched_credit_ids.credit_move_id.move_id.filtered(lambda m: m.state == 'posted').sorted('id')
            over = paid and e.x_paid_meanwhile > 0.005 and e.x_input > e.x_expected + 0.005
            if left < 0.005 or over:
                how = []
                for m in paid:
                    p = m.origin_payment_id
                    j = p.journal_id
                    by = ('by Whish' if 'whish' in (j.name or '').lower() else 'in cash' if j.type == 'cash' else 'by %s' % j.name) if p else 'by %s' % m.name
                    how.append('on %s %s ($%.2f%s)' % (m.date.strftime('%d %b %Y'), by, p.amount if p else m.amount_total, ', %s' % p.name if p else ''))
                how = ' and '.join(how) or 'in Accounting'
                if left < 0.005:
                    info = 'Already paid %s: check with the driver.' % how
                else:
                    info = 'Part already paid %s, only $%.2f was left to collect: check with the driver.' % (how, e.x_expected)
    r['x_paid_info'] = info
