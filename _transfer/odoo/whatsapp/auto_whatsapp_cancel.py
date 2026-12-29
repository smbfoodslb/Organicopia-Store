# WhatsApp: a customer asks to cancel their order (SMB, 25 Dec 2026, owner's rule). base.automation on
# whatsapp.message, on create, inbound, both API numbers.
#   The message must clearly ask to cancel an order (a "cancel" word and an "order" word, English, Arabic or Arabic
#   in Latin letters). The sender's open orders of the last 45 days are looked up (the chat's contact, and contacts
#   with the same phone number). Website baskets (draft orders of a website) and delivered orders do not count.
#   Exactly ONE open order, and it is
#     - retail (Organicopia website order, or RETAIL LB price list for a person) - never wholesale,
#     - without any sales invoice,
#     - not out for delivery (not on a run sent to the driver, not handed to a courier, nothing delivered yet),
#     - not paid online,
#   -> 29 Dec 2026 (owner): the customer is ASKED first ("Are you sure you want to cancel your order S...? Reply YES or
#   NO"). Only a YES cancels: the order is checked again, cancelled, the customer gets REPLY and a note is written on
#   the order. NO keeps the order. A YES counts only within 24 hours and while the question is still the last thing we
#   said in that chat, so a "yes" to something a person wrote afterwards never cancels. While the question is open the
#   owner has a to-do on the order (ASKED); the answer closes it.
#   Anything else (no open order, several, a blocked order, an unclear message) -> NOTHING is cancelled and nothing
#   is answered: the owner gets a to-do on the order (or on the contact).
# Context smb_wa_dry: nothing is cancelled or sent; a note in the chat says what would happen. With the value
# 'reply' the order IS cancelled and only the WhatsApp answer is written as a note (for tests on a copy).
# The auto-reply (action 1186) skips these messages, so the bot does not answer "how to order" to a cancel request.
OWNER = 6                       # Mustafa Hamade
WHOLESALE_PRICELISTS = (24,)    # WHOLESALE LB
RETAIL_PRICELISTS = (27,)       # RETAIL LB
RETAIL_SITE = 1                 # Organicopia website
PAY_ON_DELIVERY = 26            # payment provider "Confirm order (pay on delivery)"
BOT_MARKS = {3: '\U0001F33F '}  # Organicopia number: the bot's leaf, as on its other automatic answers
REPLY = 'Your order %s has been cancelled. Thank you for letting us know.'
QUESTION = 'Are you sure you want to cancel your order %s? Reply YES to cancel it, or NO to keep it.'
Q_START = 'Are you sure you want to cancel your order '
KEPT = 'Thank you. Your order %s has not been cancelled.'
CHECK = 'WhatsApp: cancel request to check'
ASKED = 'WhatsApp: customer asked to cancel, waiting for YES or NO'
YES = ('yes', 'yess', 'yep', 'yeah', 'y', 'yes please', 'yes pls', 'yes sure', 'yes i am sure', 'yes im sure', 'yes i do', 'yes cancel', 'yes cancel it',
       'yes please cancel', 'yes please cancel it', 'yes cancel my order', 'yes cancel the order', 'yes please cancel my order', 'yes please cancel the order',
       'yes thank you', 'yes thanks', 'eh', 'ee', 'aywa', 'na3am', '\u0646\u0639\u0645', '\u0627\u064a', '\u0627\u064a\u0647', '\u0627\u064a\u0648\u0627')
NO = ('no', 'noo', 'nope', 'n', 'no thanks', 'no thank you', 'no please', 'no keep it', 'no keep my order', 'no keep the order', 'no dont cancel', 'no do not cancel',
      'no dont cancel it', 'no dont cancel my order', 'no dont cancel the order', 'la', 'la2', 'laa', '\u0644\u0627', '\u0644\u0627 \u0634\u0643\u0631\u0627')
CANCEL_WORDS = ('cancel', 'kansel', 'cansel', 'elghi', 'ilghi', 'lghi', 'elghe', '\u0627\u0644\u063a', '\u0644\u063a\u064a', '\u0643\u0646\u0633\u0644')
ORDER_WORDS = ('order', 'ordr', 'talab', '\u0637\u0644\u0628', '\u0627\u0648\u0631\u062f\u0631')
# words that make the request unclear (a question, part of an order, "do not cancel"): a person decides
UNSURE = ("don't", 'dont ', 'do not', 'not cancel', "didn't", 'never mind', 'nevermind', ' if ', 'item', 'one of',
          'instead', 'change', 'replace', 'remove', 'except', 'only the', 'part of', 'policy', 'how do', 'how can',
          'how to', 'what happens', 'why ', 'was cancel', 'got cancel', 'been cancel', 'you cancel', 'refund',
          '\u0644\u0627 \u062a\u0644\u063a', '\u0645\u0627 \u062a\u0644\u063a', '\u0644\u064a\u0634', '\u0645\u0634 ',
          # 29 Dec 2026 (S01187: "Otherwise i need to cancel the order"): a condition is not a request
          'otherwise', 'or else', 'unless', 'in case', 'before', 'until', 'might', 'may ', 'maybe', 'possible', 'will have to', 'would have to',
          'late', 'when ', '?', '\u061f', 'iza', 'aw ', 'wala ', '\u0627\u0630\u0627', '\u0648\u0627\u0644\u0627', '\u0627\u0648 ', '\u0642\u0628\u0644', '\u0645\u0645\u0643\u0646')
ENTITIES = (('&#39;', "'"), ('&quot;', '"'), ('&amp;', '&'), ('&gt;', '>'), ('&lt;', '<'), ('&nbsp;', ' '))
MODE = env.context.get('smb_wa_dry')
DRY = bool(MODE) and MODE != 'reply'


def strip_html(s):
    s = str(s or '')
    s = s.replace('<br>', '\n').replace('<br/>', '\n').replace('<br />', '\n')
    while '<' in s:
        i = s.find('<')
        j = s.find('>', i)
        if j < 0:
            break
        s = s[:i] + ' ' + s[j + 1:]
    for ent, ch in ENTITIES:
        s = s.replace(ent, ch)
    return ' '.join(s.split())


def say(channel, body):
    if MODE:
        channel.message_post(body='(test) the customer would get: ' + body, message_type='comment', subtype_xmlid='mail.mt_note')
    else:
        channel.with_context(mail_create_nosubscribe=True).message_post(body=body, message_type='whatsapp_message', subtype_xmlid='mail.mt_comment')


def close_asked(rec, feedback):
    for a in rec.activity_ids:
        if a.summary == ASKED:
            a.action_feedback(feedback=feedback)


def todo(rec, channel, summary, note):
    if DRY:
        channel.message_post(body='(dry run) to-do for the owner on %s: %s - %s' % (rec.display_name, summary, note), message_type='comment', subtype_xmlid='mail.mt_note')
        return
    for a in rec.activity_ids:  # no lambda here: the sandbox forbids closures
        if a.summary == summary:
            return
    rec.activity_schedule('mail.mail_activity_data_todo', user_id=OWNER, summary=summary, note=note)


for wm in records.sudo():
    try:
        msg = wm.mail_message_id
        if wm.message_type != 'inbound' or not msg or msg.model != 'discuss.channel':
            continue
        channel = env['discuss.channel'].sudo().browse(msg.res_id)
        if not channel.exists() or channel.channel_type != 'whatsapp':
            continue
        quote = strip_html(wm.body)
        text = ' ' + quote.lower().replace('\u0623', '\u0627').replace('\u0625', '\u0627').replace('\u0622', '\u0627') + ' '
        now = datetime.datetime.now()
        # is our question the last thing said to this customer? (any message that is not the customer's own counts)
        asked = ''
        # the bot's answers and a person's messages are 'whatsapp_message' written by someone else than the customer; notes do not count
        kinds = ('whatsapp_message', 'comment') if MODE else ('whatsapp_message',)
        ours = env['mail.message'].sudo().search([('model', '=', 'discuss.channel'), ('res_id', '=', channel.id), ('id', '<', msg.id), ('message_type', 'in', kinds), ('author_id', '!=', msg.author_id.id)], order='id desc', limit=1)
        if ours:
            last = strip_html(ours.body)
            if Q_START in last and ours.create_date >= now - datetime.timedelta(hours=24):
                asked = last.split(Q_START)[1].split('?')[0].strip()
        plain = ''.join([c if (c.isalnum() or c == ' ') else ('' if c in "'\u2019" else ' ') for c in text])
        plain = ' '.join(plain.split())
        answer = 'yes' if plain in YES else ('no' if plain in NO else '')
        wants = any(k in text for k in CANCEL_WORDS) and any(k in text for k in ORDER_WORDS)
        if not wants and not (asked and answer):
            continue
        partner = channel.whatsapp_partner_id
        if not partner:
            continue
        said = '%s wrote on WhatsApp: "%s"' % (partner.display_name, quote[:300])
        partners = partner
        if partner.phone_sanitized:
            # the same person can exist twice (once from the WhatsApp chat, once from the website checkout)
            partners |= env['res.partner'].sudo().search([('phone_sanitized', '=', partner.phone_sanitized)])
        Order = env['sale.order'].sudo()
        who = ['|', '|', ('partner_id', 'in', partners.ids), ('partner_shipping_id', 'in', partners.ids), ('partner_id.commercial_partner_id', 'in', partners.mapped('commercial_partner_id').ids)]
        found = Order.search([('state', 'in', ('draft', 'sent', 'sale')), ('date_order', '>=', now - datetime.timedelta(days=45))] + who, order='date_order desc')
        orders = found.filtered(lambda o: not (o.state == 'draft' and o.website_id) and o.delivery_status != 'full')
        if not orders:
            # a second "please cancel" after the order was cancelled (by this rule or by a person): nothing to do
            if Order.search_count([('state', '=', 'cancel'), ('write_date', '>=', now - datetime.timedelta(hours=24))] + who):
                continue
            todo(partner, channel, CHECK, said + ' - no open order was found for this contact. Nothing was cancelled.')
            continue
        if asked and answer:
            orders = orders.filtered(lambda x: x.name == asked)
            if not orders:
                continue
            if answer == 'no':
                close_asked(orders, 'The customer answered NO: the order is kept.')
                orders.message_post(body='The customer answered NO on WhatsApp: the order is kept.', message_type='comment', subtype_xmlid='mail.mt_note')
                say(channel, BOT_MARKS.get(wm.wa_account_id.id, '') + KEPT % orders.name)
                continue
        if len(orders) > 1:
            todo(orders[0], channel, CHECK, said + ' - this contact has %s open orders (%s). Nothing was cancelled.' % (len(orders), ', '.join(orders.mapped('name'))))
            continue
        o = orders[0]
        why = []
        if not (asked and answer) and (any(k in text for k in UNSURE) or len(quote) > 220):
            why.append('the message is not a plain request to cancel')
        retail = o.pricelist_id.id not in WHOLESALE_PRICELISTS and (o.website_id.id == RETAIL_SITE or (o.pricelist_id.id in RETAIL_PRICELISTS and not o.partner_id.commercial_partner_id.is_company))
        if not retail:
            why.append('it is a wholesale order')
        if o.invoice_ids:
            why.append('it has a sales invoice (%s)' % ', '.join(m.name or 'draft' for m in o.invoice_ids))
        if o.picking_ids.filtered(lambda p: p.state == 'done'):
            why.append('part of it is already delivered')
        lines = env['x_delivery_run_line'].sudo().search([('x_picking', 'in', o.picking_ids.ids)]) if o.picking_ids else env['x_delivery_run_line'].sudo()
        out = lines.filtered(lambda l: l.x_run_id.x_state == 'sent')
        if out:
            why.append('it is out for delivery (run %s)' % ', '.join(str(r.display_name or r.id) for r in out.mapped('x_run_id')))
        if o.x_delivered_by in ('courier', 'courier_pickup') and o.x_courier_handed:
            why.append('it was handed to the courier')
        if o.locked:
            why.append('it is locked')
        if o.transaction_ids.filtered(lambda t: t.state in ('pending', 'authorized', 'done') and t.provider_id.id != PAY_ON_DELIVERY):
            why.append('it has an online payment (%s)' % ', '.join(str(n or '') for n in o.transaction_ids.mapped('provider_id.name')))
        if why:
            todo(o, channel, CHECK, said + ' - %s was NOT cancelled automatically: %s.' % (o.name, '; '.join(why)))
            continue
        if not (asked and answer):
            # a plain request: ask first. Asked less than 10 minutes ago: the question is not repeated.
            if asked == o.name and ours.create_date >= now - datetime.timedelta(minutes=10):
                continue
            todo(o, channel, ASKED, said + ' - we asked if they are sure. The order is cancelled only if they answer YES.')
            say(channel, BOT_MARKS.get(wm.wa_account_id.id, '') + QUESTION % o.name)
            continue
        reply = BOT_MARKS.get(wm.wa_account_id.id, '') + REPLY % o.name
        planned = lines.filtered(lambda l: l.x_run_id.x_state == 'draft')
        if DRY:
            channel.message_post(body='(dry run) %s would be cancelled and the customer would get: %s' % (o.name, reply), message_type='comment', subtype_xmlid='mail.mt_note')
            continue
        o.with_company(o.company_id).with_context(disable_cancel_warning=True).action_cancel()
        if o.state != 'cancel':
            todo(o, channel, CHECK, said + ' - %s could not be cancelled automatically.' % o.name)
            continue
        close_asked(o, 'The customer answered YES: the order is cancelled.')
        o.message_post(body='Cancelled after our question on WhatsApp: ' + said, message_type='comment', subtype_xmlid='mail.mt_note')
        say(channel, reply)
        if planned:
            todo(o, channel, 'Cancelled order is on a planned run', '%s was cancelled at the customer\'s request and is still on %s: take it off the run.' % (o.name, ', '.join(str(r.display_name or r.id) for r in planned.mapped('x_run_id'))))
    except Exception as e:
        log('WhatsApp cancel request (auto_whatsapp_cancel) failed on whatsapp.message %s: %s' % (wm.id, e), level='error')
