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
// around the place (markers=) and its start-up data opens the map on it. Read them, in that order. Not center=:
// on a real place page (The Organic Spot, 18 Dec) the page's center= pointed at a default spot in the USA.
function pageCoords(html) {
  let s = String(html || '').replace(/&amp;/g, '&');
  try { s = s.replace(/%2C/gi, ','); } catch (e) { /* keep */ }
  let m = s.match(/[?&]markers=(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  if (m) return { where: 'markers', at: pair(m[1], m[2]) };
  m = s.match(/APP_INITIALIZATION_STATE=\[\[\[-?\d+(?:\.\d+)?,(-?\d+\.\d+),(-?\d+\.\d+)\]/);
  if (m) return { where: 'init', at: pair(m[2], m[1]) };
  return null;
}


// 18 Dec 2026: Google sends a shared named place to an address with no coordinates. Two ways out, no key needed:
//  (a) a plus code in it ("q=4MM3+PXC Saliba Residence, Edde"): decoded here; the dropped first digits are filled in
//      with the candidate that falls inside Lebanon (nearest the middle of the country if more than one does);
//  (b) the place's id ("0x...:0x<cid>"): maps.google.com/?cid=<cid> is asked, and its redirect read for coordinates.
const OLC = '23456789CFGHJMPQRVWX';
const LEB = [[34.70,35.95],[34.66,36.35],[34.55,36.62],[34.20,36.62],[34.00,36.50],[33.83,36.40],[33.60,36.07],
  [33.40,35.95],[33.27,35.82],[33.10,35.63],[33.05,35.30],[33.08,35.05],[33.37,35.12],[33.56,35.30],[33.90,35.42],
  [34.12,35.57],[34.30,35.62],[34.45,35.75],[34.60,35.90]];
function inLebanon(lat, lng) {
  let inside = false;
  for (let i = 0, j = LEB.length - 1; i < LEB.length; j = i++) {
    const [ai, oi] = LEB[i], [aj, oj] = LEB[j];
    if ((oi > lng) !== (oj > lng) && lat < (aj - ai) * (lng - oi) / (oj - oi) + ai) inside = !inside;
  }
  return inside;
}
function olcDecode(code) {   // full code, returns the centre
  const c = code.replace('+', '').toUpperCase();
  let lat = -90, lng = -180, res = 20;
  for (let i = 0; i < Math.min(c.length, 10); i += 2) {
    lat += OLC.indexOf(c[i]) * res; lng += OLC.indexOf(c[i + 1]) * res;
    if (i + 2 < Math.min(c.length, 10)) res /= 20;
  }
  let hLat = res, hLng = res;
  if (c.length > 10) { const v = OLC.indexOf(c[10]); hLat = res / 5; hLng = res / 4; lat += Math.floor(v / 4) * hLat; lng += (v % 4) * hLng; }
  return [lat + hLat / 2, lng + hLng / 2];
}
function olcPrefix(lat, lng, n) {
  let a = lat + 90, o = lng + 180, res = 20, out = '';
  for (let i = 0; i < n; i += 2) { const da = Math.floor(a / res), do_ = Math.floor(o / res); out += OLC[da] + OLC[do_]; a -= da * res; o -= do_ * res; res /= 20; }
  return out;
}
function plusCode(s) {
  const m = String(s).match(/(?:^|[^0-9A-Z])([2-9CFGHJMPQRVWX]{4,8})\+([2-9CFGHJMPQRVWX]{2,3})(?![0-9A-Z])/i);
  if (!m) return null;
  const head = m[1].toUpperCase(), tail = m[2].toUpperCase();
  if (head.length === 8) { const [a, o] = olcDecode(head + '+' + tail); return inLebanon(a, o) ? pair(String(a.toFixed(7)), String(o.toFixed(7))) : null; }
  const drop = 8 - head.length, step = drop === 4 ? 1 : 20;   // 4 digits dropped = 1 degree, 2 = 20 degrees
  const [a0, o0] = olcDecode(olcPrefix(33.85, 35.85, drop) + head + '+' + tail);
  let best = null;
  for (const da of [-1, 0, 1]) for (const dO of [-1, 0, 1]) {
    const a = a0 + da * step, o = o0 + dO * step;
    if (!inLebanon(a, o)) continue;
    const d = Math.abs(a - 33.85) + Math.abs(o - 35.85);
    if (!best || d < best.d) best = { a, o, d };
  }
  return best ? pair(best.a.toFixed(7), best.o.toFixed(7)) : null;
}
function cidOf(s) {
  const m = String(s).match(/0x[0-9a-f]+:0x([0-9a-f]+)/i);
  return m ? BigInt('0x' + m[1]).toString() : null;
}

// 18 Dec 2026 (owner): business listings (".../maps/place/The+Organic+spot,+Sehayleh/data=...0x...:0x<cid>...") carry
// no coordinates and no plus code. With a Google Places key in the Vercel setting GOOGLE_PLACES_KEY (never in this
// repository), the place is looked up by its name inside Lebanon; the result whose Google Maps link carries the same
// place id (cid) is taken, else the only result. Without the key nothing changes.
let DIAG = null;
async function placesLookup(address) {
  const key = process.env.GOOGLE_PLACES_KEY;
  DIAG = { key: !!key };
  if (!key) return null;
  let s = address;
  try { s = decodeURIComponent(address.replace(/\+/g, ' ')); } catch (e) { /* keep */ }
  let name = '';
  let m = s.match(/\/maps\/place\/([^/@?]+)/);
  if (m) name = m[1];
  if (!name) { m = s.match(/[?&]q=([^&]+)/); if (m) name = m[1]; }
  // a shared directions link names the place in daddr / destination (saddr is the sender's own position: never used)
  if (!name) { m = s.match(/[?&](?:daddr|destination)=([^&]+)/); if (m) name = m[1]; }
  name = name.trim();
  DIAG = { key: true, name: name, seen: address.slice(0, 300) };
  if (!name || /^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(name)) return null;
  const cid = cidOf(address);
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'places.location,places.googleMapsUri' },
    body: JSON.stringify({ textQuery: name, pageSize: 5, locationRestriction: { rectangle: { low: { latitude: 33.0, longitude: 35.0 }, high: { latitude: 34.75, longitude: 36.7 } } } }),
  });
  const body = await r.json().catch(() => ({}));
  const places = (body || {}).places || [];
  DIAG = { key: true, name: name, cid: cid, status: r.status, error: body && body.error ? (body.error.status + ': ' + String(body.error.message || '').slice(0, 160)) : '', n: places.length, uris: places.map((p) => p.googleMapsUri) };
  if (!r.ok) return null;
  let hit = cid ? places.find((p) => String(p.googleMapsUri || '').indexOf('cid=' + cid) >= 0) : null;
  if (!hit && places.length === 1) hit = places[0];
  if (!hit || !hit.location) return null;
  const at = pair(String(hit.location.latitude), String(hit.location.longitude));
  return at && inLebanon(at.lat, at.lng) ? at : null;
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
  if (!found) {
    let q = address;
    try { q = decodeURIComponent(address.replace(/\+/g, '%2B')); } catch (e) { /* keep */ }
    const pc = plusCode(q.replace(/%2B/g, '+'));
    if (pc) { found = pc; from = 'plus code'; }
  }
  if (!found) {
    try { const pl = await placesLookup(address); if (pl) { found = pl; from = 'places'; } } catch (e) { /* no key or no answer */ }
  }
  const cid = found ? null : cidOf(address);
  if (cid) {
    let a2 = 'https://maps.google.com/?cid=' + cid;
    for (let i = 0; i < 5 && !found; i++) {
      const r = await fetch(a2, { redirect: 'manual', headers: UA });
      const next = r.headers.get('location');
      if (r.status < 300 || r.status >= 400 || !next) break;
      a2 = new URL(next, a2).toString();
      if (!GOOGLE.test(new URL(a2).hostname)) break;
      found = coords(a2);
      if (found) from = 'place id';
    }
    if (!found) address = a2;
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
    if (dry) { res.status(200).json({ ok: !!found, lat: found && found.lat, lng: found && found.lng, from: got.from, address: got.address, places: DIAG }); return; }
    if (found) {
      await sleep(5000);   // Odoo calls from inside the save that wrote the link: let that save finish first
      await fetch(cb.toString(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: id, link: link, lat: found.lat, lng: found.lng }) });
    }
    res.status(200).json({ ok: !!found });
  } catch (e) {
    res.status(200).json({ ok: false });
  }
};
