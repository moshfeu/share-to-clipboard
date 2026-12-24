# Share to Clipboard

A tiny PWA that appears in your device's **Share with…** menu. Share text, a link or an image to it and it copies the content to the clipboard.

## Use
1. Host the folder over **HTTPS** (GitHub Pages, Netlify, …) — no build step.
2. Open it in Chrome on Android and **install** it (menu → *Install app*).
3. In any app, Share → **Share to Clipboard**.

## Phone numbers
If the shared text is only a phone number in international format (starts with `+` or `00`, 8–15 digits) or an Israeli mobile number (`05X-XXXXXXX`), you get two buttons: **Copy** or **Open in WhatsApp** (`https://wa.me/<digits>`, which opens the app or WhatsApp Web). A `tel:` link (`tel:0548002521`) is treated as the number itself, without the `tel:` prefix. Anything else is copied automatically.

## How it works
- `manifest.webmanifest` declares a `share_target` (POST, multipart).
- `sw.js` intercepts the POST, stashes the data in the Cache API and redirects to `./?shared=1`.
- `app.js` copies it (images are converted to PNG, the only image type the clipboard accepts).

## Limitations
- **Android Chrome/Edge/Samsung Internet and desktop Chrome/Edge only.** iOS Safari has no Web Share Target support.
- Browsers may block a clipboard write that has no user tap; then a **Copy** button appears.
- `window.close()` is only honoured for script-opened windows, so the app usually can't close itself; it shows "Copied ✓" and you swipe/back out.
- Only text, URLs and images can be copied (not arbitrary files).

## Versioning
The served version is shown at the bottom of the page. It lives in `version.js` (`APP_VERSION`) and **must be bumped with every change that ships** (semver: patch for fixes, minor for features). The service worker's cache name follows it.

## Develop
`python3 -m http.server 8099` and open http://localhost:8099 (service workers work on localhost).
