# Organicopia-Store

The Organicopia shop now runs on Odoo at https://www.organicopia-lb.com. This repository's `main` branch is only what
Vercel still serves: the redirect of the bare domain to `www` (`vercel.json`) and the map link helper for Odoo
(`api/maplink.js`). The old static site (pages, photos, product data) was removed on 30 Nov 2026 and remains in the git
history (last commit with it: 1654d33). Working files for Odoo live on the `photo-transfer` branch, which Vercel does
not deploy.
