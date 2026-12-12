/* Tempel di DevTools Console saat tab game (restaurantcity.fbgamesweb.com) sudah login.
 * Mengambil /play + semua aset same-origin, lalu menyalin JSON-nya ke clipboard.
 * Tidak mengirim apa pun ke luar: copy() hanya menaruh teks di clipboard.
 */
(async () => {
  const ORIGIN = location.origin;
  const grab = async u => {
    try {
      const r = await fetch(u, { credentials: 'include' });
      if (!r.ok) return null;
      const t = await r.text();
      const nu = new URL(u, ORIGIN);
      return { path: nu.pathname + (nu.search || ''), body: t };
    } catch (e) { return null; }
  };

  const play = await fetch('/play', { credentials: 'include', redirect: 'manual' });
  if (play.status >= 300) { console.warn('Sesi belum login, /play ->', play.headers.get('location')); return; }
  const html = await play.text();
  const out = { '__play.html': html };

  const urls = new Set();
  const re = /<(?:script|link|img)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html))) {
    const u = m[1];
    if (!u || u.startsWith('data:') || u.startsWith('blob:')) continue;
    try { urls.add(new URL(u, ORIGIN).href); } catch (e) {}
  }

  // ambil juga bundle utama bila ada di manifest/preload
  for (const u of urls) {
    if (!u.startsWith(ORIGIN)) continue;
    const f = await grab(u);
    if (f && f.body.length < 12e6) out[f.path] = f.body;
  }

  const json = JSON.stringify(out);
  window.__rcBundle = out;
  try {
    copy(json);
    console.log('%c✓ copied ' + Object.keys(out).length + ' files (' + (json.length / 1024).toFixed(1) + ' KB) — tempel di rc.vaanhub.net/__ui', 'color:#7fd6a8;font-weight:bold');
  } catch (e) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    a.download = 'rc-bundle.json';
    a.click();
    console.log('%cclipboard diblokir → unduhan rc-bundle.json dibuat (window.__rcBundle juga tersedia)', 'color:#ffd479');
  }
  return Object.keys(out);
})();
