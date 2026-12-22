/* Phone numbers with a country code (SMB, 3 Dec 2026). Owner: "allow foreign numbers to be added with the selection
   of a country code. Lebanon has and gets a lot of foreigners".
   Used on: the wholesale application (SMB site, #ncPhone), the wholesale request and the back-in-stock form on the
   Organicopia store (#whPhone, #ntPhone) and Odoo's own address form at checkout and in My Account (#o_phone).
   A country list is put in front of the phone box, Lebanon first and chosen by default. The customer types the number
   WITHOUT the country code in a box of its own; the form's real phone field is kept, hidden, and always holds the full
   "+<country code><number>" (a leading 0 is dropped), which is what reaches the contact in Odoo and what WhatsApp
   needs. A number typed or pasted with its own "+" or "00" moves the list to its country and loses the code in the box.
   The list is Odoo's own (res.country, phone_code), read on 3 Dec 2026; a few uninhabited territories are left out. */
(function () {
  var DATA = "AF|Afghanistan|93;AL|Albania|355;DZ|Algeria|213;AS|American Samoa|1684;AD|Andorra|376;AO|Angola|244;AI|Anguilla|1264;AG|Antigua and Barbuda|1268;AR|Argentina|54;AM|Armenia|374;AW|Aruba|297;AU|Australia|61;AT|Austria|43;AZ|Azerbaijan|994;BS|Bahamas|1242;BH|Bahrain|973;BD|Bangladesh|880;BB|Barbados|1246;BY|Belarus|375;BE|Belgium|32;BZ|Belize|501;BJ|Benin|229;BM|Bermuda|1441;BT|Bhutan|975;BO|Bolivia|591;BQ|Bonaire, Sint Eustatius and Saba|599;BA|Bosnia and Herzegovina|387;BW|Botswana|267;BR|Brazil|55;BN|Brunei Darussalam|673;BG|Bulgaria|359;BF|Burkina Faso|226;BI|Burundi|257;KH|Cambodia|855;CM|Cameroon|237;CA|Canada|1;CV|Cape Verde|238;KY|Cayman Islands|1345;CF|Central African Republic|236;TD|Chad|235;CL|Chile|56;CN|China|86;CX|Christmas Island|61;CC|Cocos (Keeling) Islands|61;CO|Colombia|57;KM|Comoros|269;CD|Congo (DRC)|243;CG|Congo (Republic)|242;CK|Cook Islands|682;CR|Costa Rica|506;HR|Croatia|385;CU|Cuba|53;CW|Curaçao|599;CY|Cyprus|357;CZ|Czech Republic|420;CI|Côte d'Ivoire|225;DK|Denmark|45;DJ|Djibouti|253;DM|Dominica|1767;DO|Dominican Republic|1849;EC|Ecuador|593;EG|Egypt|20;SV|El Salvador|503;GQ|Equatorial Guinea|240;ER|Eritrea|291;EE|Estonia|372;SZ|Eswatini|268;ET|Ethiopia|251;FK|Falkland Islands|500;FO|Faroe Islands|298;FJ|Fiji|679;FI|Finland|358;FR|France|33;GF|French Guiana|594;PF|French Polynesia|689;GA|Gabon|241;GM|Gambia|220;GE|Georgia|995;DE|Germany|49;GH|Ghana|233;GI|Gibraltar|350;GR|Greece|30;GL|Greenland|299;GD|Grenada|1473;GP|Guadeloupe|590;GU|Guam|1671;GT|Guatemala|502;GG|Guernsey|44;GN|Guinea|224;GW|Guinea-Bissau|245;GY|Guyana|592;HT|Haiti|509;VA|Holy See (Vatican City State)|379;HN|Honduras|504;HK|Hong Kong|852;HU|Hungary|36;IS|Iceland|354;IN|India|91;ID|Indonesia|62;IR|Iran|98;IQ|Iraq|964;IE|Ireland|353;IM|Isle of Man|44;IL|Israel|972;IT|Italy|39;JM|Jamaica|1876;JP|Japan|81;JE|Jersey|44;JO|Jordan|962;KZ|Kazakhstan|7;KE|Kenya|254;KI|Kiribati|686;XK|Kosovo|383;KW|Kuwait|965;KG|Kyrgyzstan|996;LA|Laos|856;LV|Latvia|371;LB|Lebanon|961;LS|Lesotho|266;LR|Liberia|231;LY|Libya|218;LI|Liechtenstein|423;LT|Lithuania|370;LU|Luxembourg|352;MO|Macau|853;MG|Madagascar|261;MW|Malawi|265;MY|Malaysia|60;MV|Maldives|960;ML|Mali|223;MT|Malta|356;MH|Marshall Islands|692;MQ|Martinique|596;MR|Mauritania|222;MU|Mauritius|230;YT|Mayotte|262;MX|Mexico|52;FM|Micronesia|691;MD|Moldova|373;MC|Monaco|377;MN|Mongolia|976;ME|Montenegro|382;MS|Montserrat|1664;MA|Morocco|212;MZ|Mozambique|258;MM|Myanmar|95;NA|Namibia|264;NR|Nauru|674;NP|Nepal|977;NL|Netherlands|31;NC|New Caledonia|687;NZ|New Zealand|64;NI|Nicaragua|505;NE|Niger|227;NG|Nigeria|234;NU|Niue|683;NF|Norfolk Island|672;KP|North Korea|850;MK|North Macedonia|389;MP|Northern Mariana Islands|1670;NO|Norway|47;OM|Oman|968;PK|Pakistan|92;PW|Palau|680;PA|Panama|507;PG|Papua New Guinea|675;PY|Paraguay|595;PE|Peru|51;PH|Philippines|63;PN|Pitcairn Islands|64;PL|Poland|48;PT|Portugal|351;PR|Puerto Rico|1939;QA|Qatar|974;RO|Romania|40;RU|Russian Federation|7;RW|Rwanda|250;RE|Réunion|262;BL|Saint Barthélémy|590;SH|Saint Helena, Ascension and Tristan da Cunha|290;KN|Saint Kitts and Nevis|1869;LC|Saint Lucia|1758;MF|Saint Martin (French part)|590;PM|Saint Pierre and Miquelon|508;VC|Saint Vincent and the Grenadines|1784;WS|Samoa|685;SM|San Marino|378;SA|Saudi Arabia|966;SN|Senegal|221;RS|Serbia|381;SC|Seychelles|248;SL|Sierra Leone|232;SG|Singapore|65;SX|Sint Maarten (Dutch part)|1721;SK|Slovakia|421;SI|Slovenia|386;SB|Solomon Islands|677;SO|Somalia|252;ZA|South Africa|27;KR|South Korea|82;SS|South Sudan|211;ES|Spain|34;LK|Sri Lanka|94;PS|State of Palestine|970;SD|Sudan|249;SR|Suriname|597;SJ|Svalbard and Jan Mayen|47;SE|Sweden|46;CH|Switzerland|41;SY|Syria|963;ST|São Tomé and Príncipe|239;TW|Taiwan|886;TJ|Tajikistan|992;TZ|Tanzania|255;TH|Thailand|66;TL|Timor-Leste|670;TG|Togo|228;TK|Tokelau|690;TO|Tonga|676;TT|Trinidad and Tobago|1868;TN|Tunisia|216;TM|Turkmenistan|993;TC|Turks and Caicos Islands|1649;TV|Tuvalu|688;TR|Türkiye|90;UG|Uganda|256;UA|Ukraine|380;AE|United Arab Emirates|971;GB|United Kingdom|44;US|United States|1;UY|Uruguay|598;UZ|Uzbekistan|998;VU|Vanuatu|678;VE|Venezuela|58;VN|Vietnam|84;VG|Virgin Islands (British)|1284;VI|Virgin Islands (USA)|1340;WF|Wallis and Futuna|681;EH|Western Sahara|212;YE|Yemen|967;ZM|Zambia|260;ZW|Zimbabwe|263;AX|Åland Islands|358";
  var TOP = ["LB"];
  var C = DATA.split(";").map(function (r) { r = r.split("|"); return { iso: r[0], name: r[1], code: r[2] }; });
  C.sort(function (a, b) { var x = TOP.indexOf(a.iso), y = TOP.indexOf(b.iso); if (x !== y) { return (x < 0 ? 99 : x) - (y < 0 ? 99 : y); } return a.name.localeCompare(b.name); });
  function byNumber(digits) { /* the longest country code the digits start with; Lebanon, then the bigger countries, win a tie */
    var best = null, pref = ["LB", "US", "GB", "RU", "FR", "AU", "MA", "NO", "FI", "NZ", "BR", "CW"];
    C.forEach(function (c) { if (digits.indexOf(c.code) === 0) { if (!best || c.code.length > best.code.length || (c.code.length === best.code.length && pref.indexOf(c.iso) >= 0 && (pref.indexOf(best.iso) < 0 || pref.indexOf(c.iso) < pref.indexOf(best.iso)))) { best = c; } } });
    return best; }
  function css() {
    if (document.getElementById("smbcc-css")) { return; }
    var s = document.createElement("style"); s.id = "smbcc-css";
    s.textContent = ".smbcc{display:flex;gap:6px;align-items:stretch;width:100%}.smbcc>.smbcc-c{flex:0 0 auto;max-width:58%;min-width:0;display:flex}.smbcc-c>select{flex:1 1 auto;width:auto;max-width:100%;min-width:0;font:inherit;padding:0 6px;border:1px solid #cfd6d3;border-radius:8px;background:#fff;color:inherit}.smbcc>input{flex:1 1 auto;min-width:0}.smbcc-c>select.form-select,.smbcc-c>select.form-control{border-radius:.375rem}";
    document.head.appendChild(s); }
  function enhance(real) {
    if (!real || real.getAttribute("data-smbcc")) { return; }
    real.setAttribute("data-smbcc", "1"); css();
    var wrap = document.createElement("span"); wrap.className = "smbcc";
    var sel = document.createElement("select"); sel.setAttribute("aria-label", "Country");
    /* owner, 3 Dec 2026: two boxes only. The list reads "Country +code" (name first, so a typed letter jumps to the country;
       the code ends the box, right beside the number). The closed box is sized to its text; a long name is shortened there only. */
    /* the box the customer types in: the number WITHOUT the country code (owner, 3 Dec 2026: the code is in its own box and
       must not show a second time). The original field is kept, hidden, and always holds the full "+<code><number>". */
    var vis = document.createElement("input"); vis.type = "tel"; vis.id = real.id + "_n"; vis.className = real.className; vis.setAttribute("autocomplete", "tel-national"); vis.setAttribute("inputmode", "tel");
    vis.setAttribute("placeholder", "Phone number");
    if (real.required || real.hasAttribute("required")) { vis.required = true; real.required = false; real.removeAttribute("required"); }
    if (real.classList.contains("form-control")) { sel.className = "form-select"; }
    C.forEach(function (c) { var o = document.createElement("option"); o.value = c.iso; o.textContent = c.name + " +" + c.code; o.setAttribute("data-full", o.textContent); o.setAttribute("data-name", c.name); o.setAttribute("data-code", c.code); sel.appendChild(o); });
    /* 3 Dec 2026, checkout freeze: the list sits in a <div> of its own. The checkout address page has a script that marks each
       field's label "*" or "(optional)", finding the label through the field's nearest <div>; with the list in the phone field's
       own <div> the list (never required) and the number box (required) rewrote the one label against each other without end. */
    var box = document.createElement("div"); box.className = "smbcc-c"; box.appendChild(sel);
    real.parentNode.insertBefore(wrap, real); wrap.appendChild(box); wrap.appendChild(vis); wrap.appendChild(real);
    try { real.type = "hidden"; } catch (e) { real.style.display = "none"; }
    var lab = real.id ? document.querySelector('label[for="' + real.id + '"]') : null; if (lab) { lab.setAttribute("for", vis.id); }
    var last = null, cv = null;
    function full() { for (var i = 0; i < sel.options.length; i++) { var o = sel.options[i]; if (o.textContent !== o.getAttribute("data-full")) { o.textContent = o.getAttribute("data-full"); } } }
    function fit() { /* closed box: as wide as "Country +code", at most 58% of the row; a longer name is cut with "…" and the code kept */
      full(); var o = sel.options[sel.selectedIndex]; if (!o || !wrap.clientWidth) { return; }
      try { cv = cv || document.createElement("canvas").getContext("2d"); var st = getComputedStyle(sel); cv.font = st.fontStyle + " " + st.fontWeight + " " + st.fontSize + " " + st.fontFamily;
        var pad = 46, max = Math.floor(wrap.clientWidth * 0.58), name = o.getAttribute("data-name"), tail = " +" + o.getAttribute("data-code"), txt = name + tail;
        while (name.length > 3 && cv.measureText(txt).width + pad > max) { name = name.slice(0, -1); txt = name.replace(/\s+$/, "") + "…" + tail; }
        o.textContent = txt; sel.style.width = Math.ceil(cv.measureText(txt).width + pad) + "px"; } catch (e) {} }
    ["mousedown", "touchstart", "keydown", "focus"].forEach(function (ev) { sel.addEventListener(ev, full, { passive: true }); });
    sel.addEventListener("blur", fit); window.addEventListener("resize", fit);
    function code() { return sel.options[sel.selectedIndex].getAttribute("data-code"); }
    function pick(c) { if (c && (c.code !== code() || C.filter(function (x) { return x.code === c.code; }).length === 1)) { sel.value = c.iso; } }
    function store() { /* visible box + country -> the real field */
      var v = (vis.value || "").trim(), d = v.replace(/\D/g, "");
      if (d && (v.charAt(0) === "+" || v.indexOf("00") === 0)) { /* a full international number was typed or pasted: the list follows, the code leaves the box */
        d = d.replace(/^00/, ""); var c = byNumber(d); if (c) { pick(c); d = d.slice(c.code.length); vis.value = d; } }
      d = d.replace(/^0+/, "");
      /* 22 Dec 2026: Lebanon chosen and the code typed again in the box, without "+" ("961 70 663 332", "9610 3 123 456"):
         the code must not be doubled (a number saved as +961961... is refused by WhatsApp). No Lebanese number starts with 961. */
      if (code() === "961" && /^961\d{7,9}$/.test(d)) { var d2 = d.slice(3).replace(/^0+/, ""); if (d2.length === 7 || d2.length === 8) { d = d2; } }
      fit();
      last = d ? "+" + code() + d : ""; real.value = last; }
    function load() { /* the real field -> visible box + country (a saved number, or one a script filled in) */
      var v = (real.value || "").trim(), d = v.replace(/\D/g, "");
      if (d && (v.charAt(0) === "+" || v.indexOf("00") === 0)) { d = d.replace(/^00/, ""); var c = byNumber(d); if (c) { pick(c); d = d.slice(c.code.length); } vis.value = d; }
      else { vis.value = v; }
      store(); }
    sel.value = "LB"; load();
    vis.addEventListener("input", store); vis.addEventListener("change", store); vis.addEventListener("blur", store); sel.addEventListener("change", store);
    var form = real.form; if (form) { form.addEventListener("submit", store, true); }
    document.addEventListener("click", function (e) { var b = e.target.closest ? e.target.closest("button,a.btn,input[type=submit]") : null; if (b) { store(); } }, true);
    /* a script of the page may fill or empty the real field later (e.g. the back-in-stock form puts the signed-in customer's number in) */
    setInterval(function () { if (real.value !== last) { load(); } if (!sel.style.width) { fit(); } if (real.required) { vis.required = true; } }, 400); }  /* Odoo's address form marks its required fields after load */
  function run() { ["ncPhone", "whPhone", "ntPhone", "o_phone"].forEach(function (id) { enhance(document.getElementById(id)); }); }
  window.smbPhoneCc = run;
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", run); } else { run(); }
  /* forms opened later (dialogs, Odoo's address form drawn after load) */
  var n = 0, t = setInterval(function () { run(); if (++n > 40) { clearInterval(t); } }, 500);
})();
