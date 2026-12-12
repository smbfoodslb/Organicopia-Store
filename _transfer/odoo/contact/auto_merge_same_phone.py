# Contacts: a new contact that is plainly the same person as an existing one is merged with it (owner, 1 Dec 2026).
# Case: a customer wrote on WhatsApp ("Suzan halabi", contact made from the chat), then ordered on the website as a
# guest ("Suzie halabi"): two contacts, one phone number, and her shared location landed on the one without the order.
# base.automation on res.partner, on create and on change of the phone number.
# Merged only when ALL of this holds, for the contact being saved (A) and the other one (B):
#   - same phone number (phone_sanitized), both active
#   - both are people: not a company, not an address/contact under a company (no parent), nobody else under them
#   - neither has a login (portal or staff) and neither is a company's own contact or a vendor
#   - same price list (a retail and a wholesale contact are never merged)
#   - their emails do not contradict each other (same, or one is empty)
#   - similar name: one word in common, or two words starting with the same four letters ("Suzan halabi" / "Suzie halabi")
# A is KEPT and B is merged into it (orders, invoices, chats, pin move to A; A's empty fields are filled from B).
# A is kept because it is the record in use at that moment (a website checkout must not lose its contact).
# Merging cannot be undone, so each merge leaves a note on the kept contact naming what was merged.
# 12 Dec 2026 (owner): the kept contact takes B's name when B's name is the fuller one (more words). Case: "Zeina
# Zahreddine", a customer since April, ordered on the website as "Zeina"; the merge kept the new contact and her
# surname was lost.
if not env.context.get('smb_no_merge'):
    STOP = ('abu', 'abi', 'bou', 'the', 'and', 'mrs', 'miss', 'mme', 'ben', 'bin', 'ibn', 'abo', 'von', 'van', 'del')
    ACC = {'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e', 'à': 'a', 'â': 'a', 'ä': 'a', 'î': 'i', 'ï': 'i', 'ô': 'o', 'ö': 'o', 'ù': 'u', 'û': 'u', 'ü': 'u', 'ç': 'c', 'ñ': 'n'}
    OWN = env['res.company'].sudo().search([]).mapped('partner_id').ids

    def words(name):
        s = ''.join([ACC.get(ch, ch) for ch in (name or '').lower()])
        s = ''.join([ch if ch.isalnum() else ' ' for ch in s])
        return [w for w in s.split() if len(w) >= 3 and w not in STOP and not w.isdigit()]

    def similar(a, b):
        wa, wb = words(a), words(b)
        for x in wa:
            for y in wb:
                if x == y or (len(x) >= 4 and len(y) >= 4 and x[:4] == y[:4]):
                    return True
        return False

    def plain(p):
        return bool(p.active and p.phone_sanitized and not p.is_company and not p.parent_id and not p.child_ids
                    and not p.user_ids and p.id not in OWN and not p.supplier_rank and p.type == 'contact')

    Wizard = env['base.partner.merge.automatic.wizard'].sudo()
    for a in records.sudo():
        if not a.exists() or not plain(a):
            continue
        others = env['res.partner'].sudo().search([('phone_sanitized', '=', a.phone_sanitized), ('id', '!=', a.id)])
        for b in others:
            if not b.exists() or not plain(b):
                continue
            if a.property_product_pricelist != b.property_product_pricelist:
                continue
            ea, eb = (a.email or '').strip().lower(), (b.email or '').strip().lower()
            if ea and eb and ea != eb:
                continue
            if not similar(a.name, b.name):
                continue
            label = '%s (contact %s, created %s)' % (b.name, b.id, b.create_date.strftime('%d %b %Y'))
            bname = (b.name or '').strip()
            fuller = len(bname.split()) > len((a.name or '').split())
            # a savepoint by hand ("with" is not allowed in this code): a merge that fails is undone and the save goes on
            sp = env.cr.savepoint()
            try:
                Wizard.with_context(smb_no_merge=True)._merge([a.id, b.id], a, extra_checks=False)
                if fuller:
                    a.with_context(smb_no_merge=True).write({'name': bname})
                a.with_context(smb_no_merge=True).message_post(body='Merged automatically with the duplicate contact %s: same phone number and a similar name.%s' % (label, ' Its fuller name was kept.' if fuller else ''))
                sp.close(rollback=False)
            except Exception as e:
                sp.close(rollback=True)
                log('Contact merge skipped for %s and %s: %s' % (a.id, b.id, e), level='warning')
