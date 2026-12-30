# talkdom.org

Static documentation and examples for **talkDOM 0.8.0** (December 12, 2026).

The bundled `talkdom.js` is the released core source. Public CDN examples are pinned to the same version. `site.js` owns API-browser selection; it loads once on every page, including fragment navigation.

```sh
nvm use
npm ci
make css-prod
npm test
make serve
```

Open `http://localhost:3000`. Edit the page bodies under `partials/`. Run `make css-prod` to sync the standalone HTML, build Tailwind and stamp the local assets with their content hashes. API browser categories and details live under `partials/browser/`. Its controller cancels superseded requests, ignores late responses, and restores the selected entry after Back/Forward.

Form submissions, event senders, DOM methods, and request loading state use the released core. The form playground echoes its encoded request inside an isolated frame. JSON payloads use a custom method.

The 0.8.0 guide covers `morph`, `morph-outer`, stable keys, ignored widgets, and the optional sanitizer hook. The morph playground uses the real released runtime to reorder keyed cards while retaining a focused draft and an open ignored widget. HTML remains trusted by default; security documentation explains origin-checked triggers, persistence checks, and WebSocket controls.

The regression suite covers fragment entry, reversed category/detail responses, failures and retries, history restoration, all reference entries, loading state, and the morph playground's identity, focus, selection and ignored-widget behavior.

Publish from the site checkout with `sh deploy.sh`. It builds the stylesheet locally, stages the public assets on the host, then prompts for sudo to install them in `/var/www/talkdom.org/`.
