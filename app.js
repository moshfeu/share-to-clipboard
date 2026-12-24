const $ = (id) => document.getElementById(id);
const statusEl = $('status');
const copyBtn = $('copy');
const whatsappBtn = $('whatsapp');
const preview = $('preview');

$('version').textContent = `v${APP_VERSION}`;

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

async function loadShared() {
  const cache = await caches.open('share-v1');
  const metaRes = await cache.match('meta');
  if (!metaRes) return null;
  const meta = await metaRes.json();
  const fileRes = await cache.match('file');
  const file = fileRes ? await fileRes.blob() : null;
  return { meta, file };
}

async function clearShared() {
  const cache = await caches.open('share-v1');
  await cache.delete('meta');
  await cache.delete('file');
}

// Clipboard only reliably accepts image/png; convert anything else.
async function toPng(blob) {
  if (blob.type === 'image/png') return blob;
  const bmp = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext('2d').drawImage(bmp, 0, 0);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('PNG conversion failed'))), 'image/png'));
}

// A "tel:" link is just a phone number: returns the number, or any other value unchanged.
function unwrapTelLink(value) {
  const link = value.trim().replace(/%20/g, ' ').match(/^tel:([+\d\s().-]+)$/i);
  return link ? link[1] : value;
}

function textOf({ title, text, url }) {
  const parts = [text, url].filter(Boolean);
  if (!parts.length && title) parts.push(title);
  return unwrapTelLink(parts.join('\n'));
}

// Each handler: `matches(shared)` and `run(shared)` -> status message.
// To support a new kind of content, add a handler before the clipboard fallback.
// Each rule turns shared text into WhatsApp digits (country code, no "+"), or null.
// To support another country's local format, add a rule here.
const phoneRules = [
  // International: leading "+" or "00", 8-15 digits (E.164).
  (v) => {
    if (!/^(\+|00)[\d\s().-]+$/.test(v)) return null;
    const digits = v.replace(/\D/g, '').replace(/^00/, '');
    return digits.length >= 8 && digits.length <= 15 ? digits : null;
  },
  // Israeli mobile: 05X-XXXXXXX -> 972 5X XXXXXXX.
  (v) => {
    const digits = v.replace(/[\s.-]/g, '');
    return /^05\d{8}$/.test(digits) ? '972' + digits.slice(1) : null;
  },
];

function phoneDigits(shared) {
  if (shared.file) return null;
  const value = textOf(shared.meta).trim();
  for (const rule of phoneRules) {
    const digits = rule(value);
    if (digits) return digits;
  }
  return null;
}

// Phone numbers are ambiguous (copy or message?), so the user picks with a tap.
const whatsappAction = {
  // Universal link: opens the app, or WhatsApp Web if it isn't installed.
  open: (shared) => { location.href = `https://wa.me/${phoneDigits(shared)}`; },
};

const clipboardHandler = {
  matches: () => true,
  async run(shared) {
    if (shared.file && shared.file.type.startsWith('image/')) {
      const png = await toPng(shared.file);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      return { message: 'Image copied ✓' };
    }
    await navigator.clipboard.writeText(textOf(shared.meta));
    return { message: 'Copied ✓' };
  },
};

const copy = (shared) => clipboardHandler.run(shared);

async function finish({ message }) {
  statusEl.textContent = message;
  copyBtn.hidden = true;
  whatsappBtn.hidden = true;
  await clearShared();
  // Only works if the browser allows it (script-opened windows); otherwise the ✓ screen stays.
  setTimeout(() => window.close(), 600);
}

function showCopyButton(shared) {
  copyBtn.hidden = false;
  copyBtn.onclick = async () => {
    try { await finish(await copy(shared)); }
    catch (e) { statusEl.textContent = 'Copy failed: ' + e.message; }
  };
}

async function main() {
  if (!new URLSearchParams(location.search).has('shared')) return;
  $('hint').hidden = true;
  const shared = await loadShared();
  if (!shared) { statusEl.textContent = 'Nothing to copy.'; return; }
  if (shared.file) {
    preview.src = URL.createObjectURL(shared.file);
    preview.hidden = false;
  }
  statusEl.textContent = shared.file ? 'Shared image' : textOf(shared.meta) || 'Nothing to copy.';
  if (phoneDigits(shared)) {
    showCopyButton(shared);
    whatsappBtn.hidden = false;
    whatsappBtn.onclick = () => whatsappAction.open(shared);
    return;
  }
  try {
    await finish(await copy(shared));
  } catch (err) {
    // Browser blocked the write without a user gesture: ask for one tap.
    showCopyButton(shared);
  }
}

main();
