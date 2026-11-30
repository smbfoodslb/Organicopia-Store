# product.template.x_retail_names (not stored): the Organicopia website names of the variants, shown under the product
# name on the form so a rename is checked against them (SMB, 30 Nov 2026).
for tm in self:
    tm['x_retail_names'] = ' / '.join(sorted(set(n for n in tm.product_variant_ids.mapped('x_retail_name') if n)))
