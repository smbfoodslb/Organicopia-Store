/* SMB: colour the Odoo back-office top bar by the company you are working in, so it is obvious even in a small window.
   3 SOUL MIND BODY FOODS SARL → wholesale green, 1 smbfoods → Organicopia brown, 2 smbfoods USA → Odoo default purple.
   Loaded through ir.asset "SMB company theme" (bundle web.assets_backend). */
(function () {
  // Home-screen background: the same contour-line design for both companies, in each company's colours.
  var CONTOUR = 'url("data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 800 480\' preserveAspectRatio=\'none\'><g fill=\'none\' stroke=\'STROKE\' stroke-opacity=\'OPACITY\' stroke-width=\'1.3\'><path d=\'M-20 420C120 380 180 300 320 300S520 420 680 360 820 220 900 200\'/><path d=\'M-20 380C120 340 180 262 320 262S520 382 680 322 820 182 900 160\'/><path d=\'M-20 340C120 300 180 224 320 224S520 344 680 284 820 144 900 120\'/><path d=\'M-20 300C120 260 180 186 320 186S520 306 680 246 820 106 900 80\'/><path d=\'M-20 260C120 220 180 148 320 148S520 268 680 208 820 68 900 40\'/><path d=\'M-20 460C120 420 180 338 320 338S520 458 680 398 820 258 900 240\'/><path d=\'M-20 220C120 180 180 110 320 110S520 230 680 170 820 30 900 0\'/></g></svg>")';
  function homeBg(stroke, opacity, base, glow1, glow2) {
    return 'body.o_home_menu_background{background-color:' + base + '!important;background-image:' + CONTOUR.replace('STROKE', stroke).replace('OPACITY', opacity) + ',' + glow1 + ',' + glow2 + '!important;background-size:100% 100%,cover,cover!important;background-position:center!important;background-repeat:no-repeat!important}';
  }
  var COLORS = {
    3: { bg: '#143D36', name: 'SMBF', home: homeBg('%23143D36', '.10', '#f1f3ee', 'radial-gradient(1200px 600px at 85% 110%, rgba(67,158,112,.22), transparent 60%)', 'radial-gradient(700px 500px at -5% -10%, rgba(20,61,54,.12), transparent 60%)') },
    1: { bg: '#6A4534', name: 'smbfoods', home: homeBg('%237C8466', '.26', '#FBF5EA', 'linear-gradient(180deg,#FBF5EA,#F6E9D6)', 'radial-gradient(900px 500px at 10% 0%, rgba(124,132,102,.14), transparent 60%)') }
  };
  var DEFAULT_THEME = '#714B67';
  var locked = null;
  function currentCompany() {
    // Decided once per page load and then locked: the "cids" cookie is shared by every Odoo window, so switching
    // company in one window must not recolour the others. Sources, most reliable first: this window's own user
    // context (what the web client loaded), the "cids" in this window's URL, then the cookie (only at load, when it still matches this window).
    if (locked) return locked;
    try { var um = window.odoo && odoo.loader && odoo.loader.modules.get('@web/core/user'); var ids = um && um.user && um.user.context && um.user.context.allowed_company_ids; if (ids && ids.length) { locked = +ids[0]; return locked; } } catch (e) {}
    var u = new URLSearchParams(location.search).get('cids');
    if (u) { var f = u.split(/[-,]/)[0]; if (/^\d+$/.test(f)) { locked = +f; return locked; } }
    var m = document.cookie.match(/(?:^|;\s*)cids=([^;]*)/);
    if (m) { var first = decodeURIComponent(m[1]).split(/[-,]/)[0]; if (/^\d+$/.test(first)) { locked = +first; return locked; } }
    try { var info = window.odoo && (odoo.__session_info__ || odoo.session_info); if (info && info.user_companies) { locked = info.user_companies.current_company; return locked; } } catch (e) {}
    return null;
  }
  function css(bg, home) {
    // 25 Dec 2026: on a phone, Odoo makes the top bar transparent while the chat list is open
    // (.o_web_client.o-mail-discuss-systray-menu-open .o_main_navbar, !important); the white bar text then sat on a
    // light page. The same, stronger selector keeps the company colour.
    return (home || '') + '.o_main_navbar,.o_web_client.o-mail-discuss-systray-menu-open .o_main_navbar{background:' + bg + '!important;color:#fff!important}' +
      '.o_main_navbar .o_menu_brand{background:rgba(0,0,0,.22)!important;color:#fff!important}' +
      '.o_main_navbar .o_menu_sections .dropdown-toggle,.o_main_navbar .o_menu_sections .o_nav_entry,.o_main_navbar .o_menu_sections a,.o_main_navbar .o_menu_sections button,.o_main_navbar .o_navbar_apps_menu .dropdown-toggle,.o_main_navbar .o_menu_toggle{background:transparent!important;color:#fff!important}' +
      '.o_main_navbar .o_menu_sections .dropdown-toggle:hover,.o_main_navbar .o_menu_sections .o_nav_entry:hover,.o_main_navbar .o_menu_sections a:hover,.o_main_navbar .o_menu_sections button:hover{background:rgba(255,255,255,.16)!important}' +
      '.o_main_navbar .o_menu_systray>*>*,.o_main_navbar .o_menu_systray .dropdown-toggle,.o_main_navbar .o_menu_systray a,.o_main_navbar .o_menu_systray button,.o_main_navbar .o_menu_systray i,.o_main_navbar .o_menu_systray span{color:#fff!important;background:transparent!important}' +
      '.o_main_navbar .o_menu_systray .badge{color:#fff!important;background:#d0442c!important}' +
      '.o_main_navbar .o_switch_company_menu.dropdown-toggle,.o_main_navbar .o_switch_company_menu .dropdown-toggle{font-weight:700!important}' +
      // 25 Dec 2026 (owner): on a phone the page name beside the back arrow was dark on the dark bar; it is white now,
      // and the company label is left out on phones so the page name has the room (the bar colour says which company).
      '.o_main_navbar .o_navbar_breadcrumbs,.o_main_navbar .o_navbar_breadcrumbs *{color:#fff!important}' +
      '@media (max-width:767.98px){.o_main_navbar .smb-co{display:none!important}}' +
      '.smb-co{display:inline-flex;align-items:center;align-self:center;margin-left:14px;transform:none!important;pointer-events:none;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:rgba(255,255,255,.75);white-space:nowrap}';
  }
  // 29 Nov 2026 (owner): a count of the companies ticked in the company switcher, as a round badge on the switcher, like
  // Odoo's notification count - red when more than one company is ticked, so it is obvious wherever you are in Odoo.
  var ncos = null;
  function companyCount() {
    if (ncos) return ncos;
    try { var um = window.odoo && odoo.loader && odoo.loader.modules.get('@web/core/user'); var ids = um && um.user && um.user.context && um.user.context.allowed_company_ids; if (ids && ids.length) { ncos = ids.length; return ncos; } } catch (e) {}
    var u = new URLSearchParams(location.search).get('cids') || ((document.cookie.match(/(?:^|;\s*)cids=([^;]*)/) || [])[1]);
    if (u) { ncos = decodeURIComponent(u).split(/[-,]/).filter(function (x) { return /^\d+$/.test(x); }).length || null; }
    return ncos;
  }
  // 19 Dec 2026 (owner): PIN boxes (x_pin, x_manager_pin) open the number pad on the tablet and are plain text fields
  // masked by CSS (the views no longer say password="True"), so Chrome never offers to save them; digits show as dots.
  function pinPads() {
    if (!document.getElementById('smb-pin-css')) { var ps = document.createElement('style'); ps.id = 'smb-pin-css';
      ps.textContent = '.o_field_widget[name="x_pin"] input,.o_field_widget[name="x_manager_pin"] input,.o_field_widget[name="x_pin"] span,.o_field_widget[name="x_manager_pin"] span{-webkit-text-security:disc}'; document.head.appendChild(ps); }
    var q = document.querySelectorAll('.o_field_widget[name="x_pin"] input, .o_field_widget[name="x_manager_pin"] input');
    for (var i = 0; i < q.length; i++) { var e = q[i]; if (e.type === 'text' && e.getAttribute('inputmode') === 'numeric') continue;
      e.setAttribute('type', 'text'); e.setAttribute('inputmode', 'numeric'); e.setAttribute('pattern', '[0-9]*'); e.setAttribute('autocomplete', 'off'); e.style.webkitTextSecurity = 'disc'; }
  }
  document.addEventListener('focusin', function () { try { pinPads(); } catch (e) {} }, true);
  setInterval(function () { try { pinPads(); } catch (e) {} }, 400);
  try { pinPads(); } catch (e) {}
  function countBadge() {
    if (!document.getElementById('smb-co-count-css')) { var s = document.createElement('style'); s.id = 'smb-co-count-css';
      s.textContent = '.o_main_navbar .o_menu_systray span.smb-co-count,.o_main_navbar span.smb-co-count{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;margin-left:6px;border-radius:9px;font-size:11px;font-weight:700;line-height:1;vertical-align:middle;background:rgba(255,255,255,.28)!important;color:#fff!important}' +
        '.o_main_navbar .o_menu_systray span.smb-co-count.many,.o_main_navbar span.smb-co-count.many{background:#d0442c!important;color:#fff!important}'; document.head.appendChild(s); }
    var n = companyCount(), tg = document.querySelector('.o_main_navbar .o_switch_company_menu.dropdown-toggle, .o_main_navbar .o_switch_company_menu .dropdown-toggle'); if (!tg || !n) return;
    var b = tg.querySelector('.smb-co-count');
    if (!b) { b = document.createElement('span'); b.className = 'smb-co-count'; tg.appendChild(b); }
    var t = String(n), c = 'smb-co-count' + (n > 1 ? ' many' : ''); if (b.textContent !== t) b.textContent = t; if (b.className !== c) b.className = c;
    b.title = n > 1 ? n + ' companies ticked' : '1 company ticked';
  }
  function setThemeColor(c) { var m = document.querySelector('meta[name="theme-color"]'); if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.appendChild(m); } m.content = c; }
  function apply() {
    try { countBadge(); } catch (e) {}
    var cid = currentCompany(), conf = COLORS[cid];
    var st = document.getElementById('smb-company-theme');
    if (!conf) { if (st) st.remove(); setThemeColor(DEFAULT_THEME); var old = document.querySelector('.smb-co'); if (old) old.remove(); return; }
    if (!st) { st = document.createElement('style'); st.id = 'smb-company-theme'; document.head.appendChild(st); }
    var want = css(conf.bg, conf.home); if (st.textContent !== want) st.textContent = want;
    setThemeColor(conf.bg);
    var nav = document.querySelector('.o_main_navbar'); if (!nav) return;
    // The app name lives inside the home toggle link (which flips over on the home screen), so the label is placed
    // as a direct child of the navbar right after that toggle: never inside a link, never mirrored.
    var anchor = nav.querySelector(':scope > .o_menu_toggle') || nav.firstElementChild;
    var lbl = nav.querySelector('.smb-co');
    if (lbl && anchor && lbl.previousElementSibling !== anchor) { lbl.remove(); lbl = null; }
    if (!lbl && anchor) { lbl = document.createElement('span'); lbl.className = 'smb-co'; anchor.insertAdjacentElement('afterend', lbl); }
    if (lbl && lbl.textContent !== conf.name) lbl.textContent = conf.name;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply); else apply();
  setInterval(apply, 1500); // the navbar is re-rendered on app switches; a company switch reloads this window only
})();
