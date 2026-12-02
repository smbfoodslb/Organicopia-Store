# WhatsApp: a customer's message that reads like an order becomes a DRAFT quotation (owner, 2 Dec 2026).
# Case: after the holiday broadcast a customer wrote "Ok I'll take 1 medium sized house ... pick up tomorrow".
# base.automation on whatsapp.message, on create. It can also be run by hand on chosen messages (active_ids).
# Rules, no AI:
#  - only messages a customer sent (inbound) in a chat tied to a contact; sentences that are questions are skipped
#  - an item is a NUMBER (digits, or one..twelve) followed by words; the words are compared with the names of the
#    products published on the website (plurals folded, brand and filler words ignored)
#      one product clearly matches (two words in common, or the only product with that word) -> a quotation line
#      a few products match equally ("3 brownies": the single piece or the box of 6?)       -> listed as "to check"
#  - clear lines: a draft quotation in SMBF for that contact, their price list, reference "WhatsApp order <date>",
#    origin "WhatsApp". An open draft made this way for the same contact in the last two days is updated instead:
#    a product named again gets the newly stated quantity (it is not added twice)
#  - "pick up" in the message marks the quotation as a pick-up
#  - the customer's words are noted on the quotation and the owner gets a to-do. With nothing clear but something
#    to check, only a to-do on the contact.
# Nothing is ever confirmed: the quotation stays a draft until the owner looks at it. Which company sells each product
# is not decided here; the owner splits the order between SMBF and smbfoods as he does for website orders.
OWNER = 6
COMPANY = 3
WAREHOUSE = 7
NUM = {'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10, 'eleven': 11, 'twelve': 12}
SKIP = ('organicopia', 'organic', 'the', 'and', 'with', 'for', 'pcs', 'piece', 'pack', 'size', 'sized', 'please', 'pls', 'box', 'bag',
        'your', 'our', 'from', 'that', 'this', 'also', 'more', 'some', 'each', 'new', 'raw', 'pure', 'whole', 'food', 'foods', 'by')


def norm(w):
    w = ''.join([c for c in w.lower() if c.isalnum()])
    if len(w) > 3 and w.endswith('s') and not w.endswith('ss'):
        w = w[:-1]
    if len(w) > 3 and w.endswith('ie'):
        w = w[:-2] + 'y'
    return w


def plain(html):
    out, keep = [], True
    for ch in str(html or ''):
        if ch == '<':
            keep = False
            out.append(' ')
        elif ch == '>':
            keep = True
        elif keep:
            out.append(ch)
    s = ''.join(out)
    for a, b in (('&amp;', '&'), ('&nbsp;', ' '), ('&#39;', "'"), ('&quot;', '"'), ('&lt;', '<'), ('&gt;', '>')):
        s = s.replace(a, b)
    return ' '.join(s.split())


msgs = records.sudo()
if not msgs and env.context.get('active_model') == 'whatsapp.message':
    msgs = env['whatsapp.message'].sudo().browse(env.context.get('active_ids') or [])
msgs = msgs.filtered(lambda w: w.message_type == 'inbound' and w.mail_message_id.model == 'discuss.channel')
if msgs:
    Product = env['product.product'].sudo().with_context(lang='en_US')
    products = Product.search([('sale_ok', '=', True), ('is_published', '=', True)])
    ptok = {}
    for p in products:
        name = p.name + ' ' + ' '.join(p.product_template_variant_value_ids.mapped('name'))
        ptok[p.id] = set([t for t in [norm(w) for w in name.replace('-', ' ').replace('(', ' ').replace(')', ' ').replace(',', ' ').replace('/', ' ').split()] if len(t) > 2 and t not in SKIP and not t.isdigit()])
    SO = env['sale.order'].sudo().with_company(COMPANY).with_context(allowed_company_ids=[COMPANY, 1])
    for wm in msgs:
        msg = wm.mail_message_id
        partner = env['discuss.channel'].sudo().browse(msg.res_id).whatsapp_partner_id
        text = plain(msg.body)
        if not partner or not text or len(text) > 1500:
            continue
        # sentences; a question is not an order
        sentences, cur = [], ''
        for ch in text:
            if ch in '.!?\n':
                if cur.strip():
                    sentences.append((cur, ch == '?'))
                cur = ''
            else:
                cur += ch
        if cur.strip():
            sentences.append((cur, False))
        lines, unclear = {}, []
        for sent, question in sentences:
            if question:
                continue
            for seg in sent.replace(' and ', ',').replace('&', ',').replace('+', ',').replace(';', ',').split(','):
                items, qty, words = [], 0, []
                for w in seg.split():
                    lw = w.lower().strip('()[]:"\'')
                    n = int(lw) if (lw.isdigit() and len(lw) <= 3) else NUM.get(lw, 0)
                    if lw.isdigit() or n:
                        if qty and words:
                            items.append((qty, words))
                        qty, words = (n if 0 < n <= 200 else 0), []
                    elif qty:
                        words.append(lw)
                if qty and words:
                    items.append((qty, words))
                for qty, words in items:
                    T = set([t for t in [norm(w) for w in words[:8]] if len(t) > 2 and t not in SKIP])
                    if not T:
                        continue
                    score = {}
                    for pid, toks in ptok.items():
                        k = len(T & toks)
                        if k:
                            score[pid] = k
                    if not score:
                        continue
                    best = max(score.values())
                    cand = [pid for pid, k in score.items() if k == best]
                    if len(cand) == 1 and (best >= 2 or len(score) == 1):
                        lines[cand[0]] = qty
                    elif len(cand) <= 4:
                        unclear.append('%s x "%s": %s' % (qty, ' '.join(words[:6]), ' / '.join([Product.browse(c).display_name for c in cand])))
        if not lines and not unclear:
            continue
        quote = 'WhatsApp message from %s: "%s"' % (partner.display_name, text[:600])
        check = ('\nTo check, more than one product fits:\n' + '\n'.join(unclear)) if unclear else ''
        if not lines:
            partner.activity_schedule('mail.mail_activity_data_todo', user_id=OWNER, summary='WhatsApp: possible order to check', note=quote + check)
            continue
        since = datetime.datetime.now() - datetime.timedelta(days=2)
        order = SO.search([('partner_id', '=', partner.id), ('state', '=', 'draft'), ('origin', '=', 'WhatsApp'), ('company_id', '=', COMPANY), ('create_date', '>=', since)], order='id desc', limit=1)
        fresh = not order
        if fresh:
            order = SO.create({'partner_id': partner.id, 'company_id': COMPANY, 'warehouse_id': WAREHOUSE, 'user_id': OWNER, 'origin': 'WhatsApp',
                               'client_order_ref': 'WhatsApp order %s' % datetime.datetime.now().strftime('%d %b %Y')})
        for pid, qty in lines.items():
            old = order.order_line.filtered(lambda l: l.product_id.id == pid)[:1]
            if old:
                old.write({'product_uom_qty': qty})
            else:
                order.write({'order_line': [(0, 0, {'product_id': pid, 'product_uom_qty': qty})]})
        low = text.lower()
        if ('pick up' in low or 'pickup' in low or 'pick-up' in low):
            order.write({'x_delivered_by': 'pickup'})
        order.message_post(body=quote + check)
        if fresh:
            order.activity_schedule('mail.mail_activity_data_todo', user_id=OWNER, summary='WhatsApp order: draft quotation to review',
                                    note='Made from the customer\'s WhatsApp message. Check the products, the company and how it is delivered, then confirm.' + check)
