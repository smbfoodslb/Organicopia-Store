// Reads the coordinates behind a short Google Maps link for Odoo (SMB Foods, 28 Nov 2026).
//
// Odoo Online cannot open a web link, so a short link (maps.app.goo.gl/...) pasted by a customer on WhatsApp or by
// staff into a contact's "Map location" could not be turned into a pin. Flow:
//   1. Odoo (automation on the contact) POSTs { id, x_map_link } here, with ?cb=<its own incoming webhook address>.
//   2. This function follows the link's redirects on Google's hosts only and reads the coordinates from the address.
//      18 Dec 2026: when the address has none (a shared named place), it reads them from the place page itself.
//      GET ?dry=1&link=<short link> answers the coordinates found, sends nothing (for testing).
//   3. It POSTs { id, link, lat, lng } back to Odoo, which writes the pin only if the contact still carries that
//      exact link and the point is in Lebanon.
// Nothing is stored here and no secret lives in this repository: the callback address travels in the request and
// must be an Odoo webhook of smbfoods.odoo.com. Every answer is HTTP 200: Odoo turns any other status into an error on
// the save that triggered the call.

const ODOO_HOST = 'smbfoods.odoo.com';
const SHORT_HOSTS = ['maps.app.goo.gl', 'goo.gl', 'g.co'];
const GOOGLE = /(^|\.)google\.[a-z.]{2,6}$|(^|\.)goo\.gl$|(^|\.)g\.co$/;

function pair(a, b) {
  const lat = parseFloat(a), lng = parseFloat(b);
  if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  if (String(a).indexOf('.') < 0 || String(b).indexOf('.') < 0) return null;
  return { lat: Math.round(lat * 1e7) / 1e7, lng: Math.round(lng * 1e7) / 1e7 };
}

function coords(address) {
  let s;
  try { s = decodeURIComponent(address); } catch (e) { s = address; }
  let m = s.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (m) return pair(m[1], m[2]);
  m = s.match(/\/(?:place|search|dir)\/(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  if (m) return pair(m[1], m[2]);
  m = s.match(/[?&](?:q|ll|query|destination|daddr|center)=(?:loc:)?(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  if (m) return pair(m[1], m[2]);
  m = s.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (m) return pair(m[1], m[2]);
  return null;
}

// 18 Dec 2026 (owner): a shared named place (e.g. "Villa Saliba", iPhone links ending ?g_st=iw) redirects to a page
// whose address carries the place's name and id but no coordinates. The page itself does: its preview image is drawn
// around the place (markers= / center=) and its start-up data opens the map on it. Read them, in that order.
function pageCoords(html) {
  let s = String(html || '').replace(/&amp;/g, '&');
  try { s = s.replace(/%2C/gi, ','); } catch (e) { /* keep */ }
  let m = s.match(/[?&]markers=(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  if (m) return { where: 'markers', at: pair(m[1], m[2]) };
  m = s.match(/[?&]center=(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  if (m) return { where: 'center', at: pair(m[1], m[2]) };
  m = s.match(/APP_INITIALIZATION_STATE=\[\[\[-?\d+(?:\.\d+)?,(-?\d+\.\d+),(-?\d+\.\d+)\]/);
  if (m) return { where: 'init', at: pair(m[2], m[1]) };
  return null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = { 'user-agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36', 'accept-language': 'en' };

// Follows the short link on Google's hosts; returns { found, address, from }.
async function resolve(link) {
  let address = link, found = null, from = '';
  for (let i = 0; i < 6 && !found; i++) {
    const r = await fetch(address, { redirect: 'manual', headers: UA });
    const next = r.headers.get('location');
    if (r.status < 300 || r.status >= 400 || !next) break;
    address = new URL(next, address).toString();
    if (!GOOGLE.test(new URL(address).hostname)) return { found: null, address: address, from: 'left google' };
    found = coords(address);
    if (found) from = 'address';
  }
  if (!found && GOOGLE.test(new URL(address).hostname)) {
    const r = await fetch(address, { redirect: 'follow', headers: UA });
    if (GOOGLE.test(new URL(r.url || address).hostname)) {
      found = coords(r.url || '');
      if (found) { from = 'final address'; }
      else {
        const pc = pageCoords(await r.text());
        if (pc && pc.at) { found = pc.at; from = 'page ' + pc.where; }
      }
    }
  }
  return { found: found, address: address, from: from };
}

module.exports = async (req, res) => {
  try {
    const dry = String(req.query.dry || '') === '1';
    if (req.method !== 'POST' && !dry) { res.status(200).json({ ok: false, why: 'method' }); return; }
    let cb;
    try { cb = new URL(String(req.query.cb || (dry ? 'https://x/' : ''))); } catch (e) { res.status(200).json({ ok: false, why: 'input' }); return; }
    if (!dry && (cb.protocol !== 'https:' || cb.hostname !== ODOO_HOST || cb.pathname.indexOf('/web/hook/') !== 0)) { res.status(200).json({ ok: false, why: 'input' }); return; }
    const body = dry ? { id: 1, x_map_link: req.query.link } : (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}));
    const id = parseInt(body.id || body._id, 10);
    const link = String(body.x_map_link || '').trim();
    let first;
    try { first = new URL(link); } catch (e) { res.status(200).json({ ok: false, why: 'input' }); return; }
    if (!id || first.protocol !== 'https:' || SHORT_HOSTS.indexOf(first.hostname) < 0) { res.status(200).json({ ok: false, why: 'input' }); return; }

    const got = await resolve(link);
    const found = got.found;
    if (dry) { res.status(200).json({ ok: !!found, lat: found && found.lat, lng: found && found.lng, from: got.from, address: got.address }); return; }
    if (found) {
      await sleep(5000);   // Odoo calls from inside the save that wrote the link: let that save finish first
      await fetch(cb.toString(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: id, link: link, lat: found.lat, lng: found.lng }) });
    }
    res.status(200).json({ ok: !!found });
  } catch (e) {
    res.status(200).json({ ok: false });
  }
};
