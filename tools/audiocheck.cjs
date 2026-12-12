/* Uji audio rc-lite-wasm: semua 18 MP3 harus ter-decode dan tiap tombol harus bunyi tanpa error.
 * Jalankan: node tools/audiocheck.cjs
 */
const { chromium } = require('/usr/local/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const EXE = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const URL = process.env.URL || 'http://127.0.0.1:8973/sound.html';
const SOUND = path.join(__dirname, '..', 'www', 'assets', 'sound');

(async () => {
  const b = await chromium.launch({
    executablePath: EXE,
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  const p = await b.newPage({ viewport: { width: 1000, height: 900 } });
  const errors = [];
  p.on('pageerror', e => errors.push(String(e).slice(0, 300)));
  // aset yang benar-benar gagal dimuat (favicon diabaikan, bukan aset audio)
  p.on('response', res => {
    if (res.status() >= 400 && !/favicon/.test(res.url())) errors.push(res.status() + ' ' + res.url());
  });

  await p.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await p.click('#unlock');
  await p.waitForSelector('body[data-ready="1"]', { timeout: 60000 });
  const decoded = +(await p.getAttribute('body', 'data-decoded'));

  const names = await p.evaluate(() => window.RC_AUDIO.names.slice());
  for (const n of names) {
    await p.click(`button[data-sound="${n}"]`);
    if (n.startsWith('Music')) await p.evaluate(() => window.RC_AUDIO.stopMusic());
    await p.waitForTimeout(40);
  }

  const status = await p.evaluate(async () => {
    const s = window.RC_AUDIO.status();
    const played = [];
    for (const n of window.RC_AUDIO.names) played.push([n, await window.RC_AUDIO.play(n, { volume: 0.05 })]);
    window.RC_AUDIO.stopMusic();
    return { status: s, missing: played.filter(([, ok]) => !ok).map(([n]) => n) };
  });
  await b.close();

  const totalBytes = fs.readdirSync(SOUND)
    .filter(f => f.endsWith('.mp3'))
    .reduce((s, f) => s + fs.statSync(path.join(SOUND, f)).size, 0);

  const failed = [...new Set([...status.missing, ...errors])];
  const ok = decoded === 18 && status.status.failed.length === 0 && status.missing.length === 0 && errors.length === 0;
  const out = { decoded, failed, totalBytes };
  console.log(JSON.stringify(out));
  if (!ok) {
    console.error('AUDIO FAIL ' + JSON.stringify({ errors, status: status.status, decoded }));
    process.exit(1);
  }
  console.log('AUDIO PASS');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });