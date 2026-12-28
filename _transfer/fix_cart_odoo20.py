"""29 Dec 2026: the basket on both shops after Odoo 20. /shop/cart/add answers "notifications" (Odoo 19: "notification_info"), so the
pages never learned the basket line and every tap on "+" ADDED the whole number on screen (1, +2, +3, ...). Exact-text edits, both files."""
import json,sys
HELP='''// 29 Dec 2026: Odoo 20 answers /shop/cart/add with "notifications" (Odoo 19: "notification_info"); both are read.
const addAnswer = r => { const n = (r && r.notifications) || [], old = (r && r.notification_info) || {}, a = n.find(x => x.type === "item_added"), w = n.find(x => x.type === "warning");
  return { line: ((a ? a.data : old).lines || [])[0], warning: w ? w.data && w.data.warning_message : old.warning, quantity: r && r.quantity } };
// A page brought back with the Back button still holds the basket of before: it is read again from Odoo.
window.addEventListener("pageshow", e => { const nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0]; if (e.persisted || (nav && nav.type === "back_forward")) location.reload() });
let syncChain = Promise.resolve();
'''
OLD='''    const r = await rpc("/shop/cart/add", { product_template_id: p.tid, product_id: num, quantity: q });
    const w = r && r.notification_info && r.notification_info.warning;
    if (w) { toast(w); if (prev > 0) cart[num] = prev; else delete cart[num]; renderCart(); updateCard(num); return }
    const ln = r && r.notification_info && r.notification_info.lines && r.notification_info.lines[0];
    if (ln) LINES[num] = ln.id;
'''
NEW='''    // already in the basket but its line is not known: set the quantity by product, never add on top of it
    const known = prev > 0, r = known ? await rpc("/shop/cart/update", { line_id: false, product_id: num, quantity: q }) : await rpc("/shop/cart/add", { product_template_id: p.tid, product_id: num, quantity: q });
    const a = known ? { warning: r && r.warning, quantity: r && r.quantity } : addAnswer(r);
    if (a.line) LINES[num] = a.line.id;
    if (a.warning) toast(a.warning);
    // Odoo's own quantity is the one shown
    if (typeof a.quantity === "number" && a.quantity !== q && cart[num] === q) { if (a.quantity > 0) cart[num] = a.quantity; else { delete cart[num]; delete LINES[num] } renderCart(); updateCard(num) }
'''
E=[["let syncChain = Promise.resolve();\n",HELP],[OLD,NEW]]
if __name__=='__main__':
    for f in ('smb/wholesale.js','org/retail.js'):
        s=open(f).read()
        for a,b in E:
            assert s.count(a)==1,(f,s.count(a),a[:50]); s=s.replace(a,b)
        open(f,'w').write(s)
    json.dump(E,open('fix_cart_odoo20.json','w'),indent=0)
