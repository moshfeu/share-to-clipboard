const $ = (id) => document.getElementById(id);
const statusEl = $('status');
const copyBtn = $('copy');
const preview = $('preview');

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

function textOf({ title, text, url }) {
  const parts = [text, url].filter(Boolean);
  if (!parts.length && title) parts.push(title);
  return parts.join('\n');
}

// Each handler: `matches(shared)` and `run(shared)` -> status message.
// To support a new kind of content, add a handler before the clipboard fallback.
// International format only: leading "+" or "00", then 8-15 digits (E.164), separators " -().".
const PHONE_RE = /^(\+|00)[\d\s().-]+$/;

function phoneDigits(shared) {
  const value = textOf(shared.meta).trim();
  if (shared.file || !PHONE_RE.test(value)) return null;
  const digits = value.replace(/\D/g, '').replace(/^00/, '');
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

const whatsappHandler = {
  matches: (shared) => phoneDigits(shared) !== null,
  async run(shared) {
    // Universal link: opens the app, or WhatsApp Web if it isn't installed.
    const url = `https://wa.me/${phoneDigits(shared)}`;
    // Best effort: keep the number on the clipboard too.
    await navigator.clipboard.writeText(textOf(shared.meta)).catch(() => {});
    copyBtn.textContent = 'Open in WhatsApp';
    copyBtn.hidden = false;
    copyBtn.onclick = () => { location.href = url; };
    location.href = url;
    return { message: 'Number copied. Tap below if WhatsApp did not open.', keepButton: true };
  },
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

const handlers = [whatsappHandler, clipboardHandler];
const copy = (shared) => handlers.find((h) => h.matches(shared)).run(shared);

async function finish({ message, keepButton }) {
  statusEl.textContent = message;
  if (!keepButton) copyBtn.hidden = true;
  if (!keepButton) await clearShared();
  // Only works if the browser allows it (script-opened windows); otherwise the ✓ screen stays.
  if (!keepButton) setTimeout(() => window.close(), 600);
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
  try {
    await finish(await copy(shared));
  } catch (err) {
    // Browser blocked the write without a user gesture: ask for one tap.
    copyBtn.hidden = false;
    copyBtn.onclick = async () => {
      try { await finish(await copy(shared)); }
      catch (e) { statusEl.textContent = 'Copy failed: ' + e.message; }
    };
  }
}

main();
