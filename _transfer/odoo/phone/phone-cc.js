/* Phone numbers with a country code (SMB, 3 Dec 2026). Owner: "allow foreign numbers to be added with the selection
   of a country code. Lebanon has and gets a lot of foreigners".
   Used on: the wholesale application (SMB site, #ncPhone), the wholesale request and the back-in-stock form on the
   Organicopia store (#whPhone, #ntPhone) and Odoo's own address form at checkout and in My Account (#o_phone).
   A country list is put in front of the phone box, Lebanon first and chosen by default. The phone box stays the real
   field: when the customer leaves it, changes the country or sends the form, its value is rewritten as
   "+<country code> <number>" (a leading 0 is dropped), which Odoo and WhatsApp read correctly whatever the address
   country. A number typed with its own "+" or "00" is kept as typed and the list follows it.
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
    s.textContent = ".smbcc{display:flex;gap:6px;align-items:stretch;width:100%}.smbcc>select{flex:0 0 auto;width:8.6em;max-width:42%;min-width:0;font:inherit;padding:0 6px;border:1px solid #cfd6d3;border-radius:8px;background:#fff;color:inherit}.smbcc>input{flex:1 1 auto;min-width:0}.smbcc>select.form-select,.smbcc>select.form-control{border-radius:.375rem}";
    document.head.appendChild(s); }
  function enhance(inp) {
    if (!inp || inp.getAttribute("data-smbcc")) { return; }
    inp.setAttribute("data-smbcc", "1"); css();
    var wrap = document.createElement("span"); wrap.className = "smbcc";
    var sel = document.createElement("select"); sel.setAttribute("aria-label", "Country code"); sel.setAttribute("autocomplete", "tel-country-code");
    if (inp.classList.contains("form-control")) { sel.className = "form-select"; }
    C.forEach(function (c) { var o = document.createElement("option"); o.value = c.iso; o.textContent = "+" + c.code + " " + c.name; o.setAttribute("data-code", c.code); sel.appendChild(o); });
    inp.parentNode.insertBefore(wrap, inp); wrap.appendChild(sel); wrap.appendChild(inp);
    function code() { return sel.options[sel.selectedIndex].getAttribute("data-code"); }
    function follow(digits) { var c = byNumber(digits); if (c && c.code !== code()) { sel.value = c.iso; } else if (c && sel.value !== c.iso && C.filter(function (x) { return x.code === c.code; }).length === 1) { sel.value = c.iso; } }
    function tidy() {
      var v = (inp.value || "").trim(); if (!v) { return; }
      var d = v.replace(/\D/g, ""); if (!d) { return; }
      if (v.charAt(0) === "+") { follow(d); var c1 = code(); inp.value = d.indexOf(c1) === 0 ? "+" + c1 + " " + d.slice(c1.length) : "+" + d; return; }
      if (v.indexOf("00") === 0) { d = d.replace(/^00/, ""); follow(d); var c2 = code(); inp.value = d.indexOf(c2) === 0 ? "+" + c2 + " " + d.slice(c2.length) : "+" + d; return; }
      inp.value = "+" + code() + " " + d.replace(/^0+/, ""); }
    function recode() { /* the country was changed by hand: the number keeps its digits and takes the new code */
      var v = (inp.value || "").trim(), d = v.replace(/\D/g, ""); if (!d) { return; }
      if (v.charAt(0) === "+" || v.indexOf("00") === 0) { d = d.replace(/^00/, ""); var old = byNumber(d); if (old) { d = d.slice(old.code.length); } }
      inp.value = "+" + code() + " " + d.replace(/^0+/, ""); }
    var first = (inp.value || "").trim();
    if (first.charAt(0) === "+" || first.indexOf("00") === 0) { follow(first.replace(/\D/g, "").replace(/^00/, "")); } else { sel.value = "LB"; }
    inp.addEventListener("blur", tidy); inp.addEventListener("change", tidy); sel.addEventListener("change", recode);
    var form = inp.form; if (form) { form.addEventListener("submit", tidy, true); }
    document.addEventListener("click", function (e) { var b = e.target.closest ? e.target.closest("button,a.btn,input[type=submit]") : null; if (b) { tidy(); } }, true);
    if (!inp.getAttribute("placeholder") || /961|03 123/.test(inp.getAttribute("placeholder"))) { inp.setAttribute("placeholder", "Phone number"); } }
  function run() { ["ncPhone", "whPhone", "ntPhone", "o_phone"].forEach(function (id) { enhance(document.getElementById(id)); }); }
  window.smbPhoneCc = run;
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", run); } else { run(); }
  /* forms opened later (dialogs, Odoo's address form drawn after load) */
  var n = 0, t = setInterval(function () { run(); if (++n > 40) { clearInterval(t); } }, 500);
})();
