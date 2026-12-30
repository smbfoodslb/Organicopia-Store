      /* 30 Dec 2026: Odoo sends the address again on every tap while the first is still on its way, and the second one made a
         second contact with the same name. One tap counts; the button says so. It is freed when Odoo shows an error, after
         15 seconds, or when the customer comes back to the page. */
      var sentAt = 0, sending = function (on) {
        sentAt = on ? Date.now() : 0;
        document.querySelectorAll('[name="website_sale_main_button"]').forEach(function (b) {
          var s = b.querySelector('span') || b; if (on && !s.getAttribute('data-smb-t')) s.setAttribute('data-smb-t', s.textContent);
          if (on) s.textContent = 'Sending your order\u2026'; else if (s.getAttribute('data-smb-t')) { s.textContent = s.getAttribute('data-smb-t'); s.removeAttribute('data-smb-t'); }
          b.style.opacity = on ? '.65' : ''; if (on) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy'); });
      };
      new MutationObserver(function (list) { if (!sentAt) return;
        for (var i = 0; i < list.length; i++) { var m = list[i];
          if (m.type === 'attributes' ? m.target.classList.contains('is-invalid') : [].some.call(m.addedNodes, function (n) { return n.nodeType === 1 && n.matches('h5.text-danger'); })) { sending(false); return; } }
      }).observe(document.querySelector('main') || document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
      window.addEventListener('pageshow', function (ev) { if (ev.persisted) sending(false); });
