# Organicopia retail name follows a product rename (SMB, 30 Nov 2026). base.automation on product.template, on write of
# "name". The /store page shows each variant's short x_retail_name, not the product name, so a rename did not reach the
# retail site ([30700] "Chocolate Chunks" -> "Chips"). New short name = the product name without the leading
# "Organicopia" and without a trailing size ("- 55g", "500g", "1ct 60g"); a leading "Organic " / "100% " that the old
# short name had is kept. Applied when the template has one variant, or all its variants share one short name; when the
# variants have different short names (flavours) nothing is changed. Either way a note on the product says what happened,
# so a special short name can be corrected in the "Website listing" tab.
UNITS = ('g', 'kg', 'ml', 'l', 'ct', 'oz', 'lb', 'gr', 'pcs')
def is_num(s):
    s = s.replace('.', '', 1).replace(',', '', 1)
    return s.isdigit()
def is_size(w):
    lw = w.lower()
    for u in UNITS:
        if lw.endswith(u) and is_num(lw[:-len(u)]):
            return True
    return False
def short(name, old):
    n = (name or '').strip()
    if n.lower().startswith('organicopia '):
        n = n[12:].strip()
    words = n.split()
    while words:
        last = words[-1]
        if last in ('-', '–', '—') or is_size(last):
            words.pop()
        elif len(words) >= 2 and last.lower() in UNITS and is_num(words[-2]):
            words.pop()
            words.pop()
        else:
            break
    n = ' '.join(words).strip(' -–—')
    for p in ('Organic ', '100% '):
        if (old or '').startswith(p) and not n.lower().startswith(p.strip().lower()):
            n = p + n
    return n
for tm in records.sudo():
    vs = tm.product_variant_ids.filtered(lambda v: v.x_retail_name)
    if not vs or not tm.name:
        continue
    olds = list(set(vs.mapped('x_retail_name')))
    if len(olds) == 1:
        new = short(tm.name, olds[0])
        if new and new != olds[0]:
            vs.write({'x_retail_name': new})
            tm.message_post(body='Product renamed: the Organicopia website name was changed from "%s" to "%s". If it should read differently, correct it in the "Website listing" tab.' % (olds[0], new))
    else:
        tm.message_post(body='Product renamed: its variants have different Organicopia website names (%s), so they were not changed. Check them in the "Website listing" tab.' % ', '.join(sorted(olds)))
