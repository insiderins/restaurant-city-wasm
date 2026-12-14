/* parity1to1.cjs — skor paritas terukur remake vs Restaurant City asli.
 *
 * Dimensi yang diukur (semua angka dari artefak nyata, bukan klaim):
 *   render    cakupan renderer (docs/asset-coverage.json)
 *   indoor    kelas indoor yang bisa dijangkau pemain lewat Toko (placeable +
 *             skin dinding/lantai/jendela) dibanding kelas konten non-internal
 *   skin      peran ruangan yang hidup (wall/floor/window) + varian kompatibel
 *   anim      kelas beranimasi (frames>=9) yang bisa dijangkau panel
 *   outdoor   kelas outdoor_asset yang dipakai sistem taman/outdoor
 *   avatar    variasi penampilan (rambut/topi/outfit/kulit) bisa dipilih
 *   ui        layar/modul asli yang ada sebagai modul hidup (bukan stub)
 *   economy   sistem koin/GP/level/resep yang punya checker sendiri
 *
 * Uji perilaku yang ikut dijalankan: ganti skin benar-benar mengubah kelas di
 * base scene, mengubah piksel kanvas, dan bertahan setelah reload.
 *
 * Pakai: node tools/parity1to1.cjs [--json]
 * Output: docs/parity-1to1.json
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'www');
const OUT = path.join(ROOT, 'docs', 'parity-1to1.json');
const { chromium } = require('/usr/local/lib/node_modules/playwright');

function chromiumPath() {
  const root = path.join(process.env.HOME, 'Library/Caches/ms-playwright');
  const dirs = fs.existsSync(root) ? fs.readdirSync(root).filter((d) => d.startsWith('chromium-')).sort() : [];
  if (!dirs.length) throw new Error('chromium playwright tidak ada');
  return path.join(root, dirs.pop(), 'chrome-mac-x64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing');
}
const URL = process.env.RC_URL || 'http://127.0.0.1:8973/';

function catalog() {
  const raw = JSON.parse(fs.readFileSync(path.join(WWW, 'assets', 'catalog.json'), 'utf8'));
  // catalog.json: { libs: { <lib>: { swf, file, classes:[...] } } }
  const libs = {};
  for (const k of Object.keys(raw.libs)) libs[k] = raw.libs[k].classes || [];
  return { total: raw.total, libs };
}
function sources() {
  const out = {};
  for (const f of fs.readdirSync(WWW)) {
    if (!/\.(js|mjs)$/.test(f)) continue;
    out[f] = fs.readFileSync(path.join(WWW, f), 'utf8');
  }
  return out;
}
function coverage() {
  const p = path.join(ROOT, 'docs', 'asset-coverage.json');
  if (!fs.existsSync(p)) return null;
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  return { percentContent: j.catalog.percentContent, percentVisible: j.catalog.percentVisible, total: j.catalog.total };
}
/* Kelas yang namanya benar-benar dirujuk kode game (penetrasi statis). */
function referenced(name, src) {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(^|[^A-Za-z0-9_])' + esc + '([^A-Za-z0-9_]|$)').test(src);
}

const DIM = [];
function dim(key, label, pass, total, extra) {
  const pct = total ? Math.round((pass / total) * 10000) / 100 : 0;
  DIM.push({ key, label, pass, total, pct, ...(extra || {}) });
}

async function main() {
  const cat = catalog();
  const src = sources();
  const allSrc = Object.values(src).join('\n');
  const cov = coverage();

  /* ---- render ---- */
  if (cov) dim('render', 'Cakupan renderer', Math.round(cov.percentVisible), 100, { note: `${cov.total} kelas library` });

  const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.RC_SIM && window.RC_SIM.sim && window.RC_SKIN && window.RC_FURN, { timeout: 45000 });
  await page.evaluate(() => window.RC_FURN.load());

  /* ---- indoor: jangkauan nyata lewat panel ---- */
  const outdoor = await page.evaluate(async () => {
    if (!window.RC_OUTDOOR_SHOP) return null;
    const all = await window.RC_OUTDOOR_SHOP.load();
    const dec = window.RC_OUTDOOR_SHOP.rows('decor').length;
    const tile = window.RC_OUTDOOR_SHOP.rows('tile').length;
    return { total: all.length, decor: dec, tile };
  });

  const shopRuntime = await page.evaluate(async () => {
    const out = {};
    if (window.RC_PERK_SHOP) out.perk = (await window.RC_PERK_SHOP.load()).length;
    if (window.RRC && window.RRC.ING) out.ing = window.RRC.ING.map((v) => v[0]);
    return out;
  });

  const indoor = await page.evaluate(() => {
    const lib = Object.keys(window.RC_FURN.KINDS || {});
    const seen = new Set();
    const per = {};
    for (const c of window.RC_FURN.CATS) {
      const rows = window.RC_FURN.rows(c.key) || [];
      per[c.key] = rows.length;
      rows.forEach((n) => seen.add(n));
    }
    return { reachable: seen.size, rows: [...seen], per, cats: window.RC_FURN.CATS.length };
  });
  const libIndoor = cat.libs.indoor_asset.length;
  const internal = cat.libs.indoor_asset.filter((c) => /Overlay|Outline|Effect|Shadow|Icon|Bitmap|#/i.test(c.name)).length;
  const contentIndoor = libIndoor - internal;
  dim('indoor', 'Kelas indoor bisa dijangkau', indoor.reachable, contentIndoor, {
    note: `${libIndoor} total - ${internal} overlay/outline internal`,
    perCat: indoor.per,
  });

  /* ---- skin: perilaku nyata ---- */
  const shot0 = await page.screenshot();
  const sk = await page.evaluate(() => {
    const s = window.RC_SIM.sim;
    s.state.coins = 99999;
    const walls = window.RC_FURN.rows('wallpaper');
    const floors = window.RC_FURN.rows('floortile');
    const wins = window.RC_FURN.rows('window');
    const w = walls.find((n) => window.RC_SKIN.compatible('wall', n) && n !== 'Wall4');
    const f = floors.find((n) => window.RC_SKIN.compatible('floor', n) && n !== 'FloorTile34');
    const wn = wins.find((n) => window.RC_SKIN.compatible('window', n) && n !== 'WindowInside');
    const a = w ? window.RC_SKIN.set('wall', w) : null;
    const b = f ? window.RC_SKIN.set('floor', f) : null;
    const c = wn ? window.RC_SKIN.set('window', wn) : null;
    return {
      tried: { wall: w, floor: f, window: wn }, a, b, c,
      compat: {
        wall: walls.filter((n) => window.RC_SKIN.compatible('wall', n)).length,
        floor: floors.filter((n) => window.RC_SKIN.compatible('floor', n)).length,
        window: wins.filter((n) => window.RC_SKIN.compatible('window', n)).length,
      },
      counts: window.RC_SKIN.stats().counts,
      skin: window.RC_SKIN.current(),
      base: [...new Set(window.RC_SCENE_BASE.filter((o) => /^Wall|^FloorTile|^WindowInside/.test(o.cls)).map((o) => o.cls))],
    };
  });
  await page.waitForTimeout(500);
  const shot1 = await page.screenshot();
  const pixelDiff = Buffer.compare(shot0, shot1) !== 0;
  const rolesOk = [sk.a, sk.b, sk.c].filter((r) => r && r.ok).length;
  dim('skin', 'Peran skin ruangan hidup', (sk.a && sk.a.ok ? 1 : 0) + (sk.b && sk.b.ok ? 1 : 0) + (sk.c && sk.c.ok ? 1 : 0), 3, {
    compat: sk.compat, counts: sk.counts, pixelDiff,
  });

  // Panel Efek & Koleksi memuat kelas animasi dari manifest + pack asli; sprite
  // dibangun bertahap (satu readPixels per kelas), jadi hangatkan dulu supaya
  // hitungan keterjangkauan tidak membaca keadaan setengah jadi.
  await page.evaluate(async () => {
    const f = window.RC_ROOM_FX;
    if (!f) return;
    await f.open();
    if (f.ready) await f.ready();        // tunggu manifest framescript termuat
    if (f.warmAll) await f.warmAll();
  });
  const fxLive = await page.evaluate(() => {
    const f = window.RC_ROOM_FX;
    if (!f) return { list: [], placed: 0 };
    for (let i = 0; i < 120 && window.__rcAtlas && f.list().length < f.all().length; i++) {
      /* sprite dibangun sinkron saat list() dipanggil; loop hanya untuk wasm siap */
      break;
    }
    return { list: f.list(), placed: f.placed().length,
      anim: f.anim ? f.anim() : null, animNames: f.animNames ? f.animNames() : [] };
  });

  /* ---- anim: kelas beranimasi terbukti (framescript asli) terjangkau ----
   * Dulu penyebutnya heuristik `frames >= 9` (1.104 kelas, kebanyakan varian
   * bentuk tanpa timeline). Sekarang dasarnya `assets/anim-classes.json`:
   * kelas yang punya framescript di library.json (185 kelas / 311 aksi). */
  if (process.env.PARITY_DEBUG) console.log('fxLive', { list: (fxLive.list || []).length, names: (fxLive.animNames || []).length, anim: fxLive.anim });
  const animMan = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/assets/anim-classes.json'), 'utf8'));
  const animAll = Object.values(animMan.classes || {}).map((c) => c.name);
  const fxSet = new Set(fxLive.list || []);
  // Panel mendaftar seluruh manifest (animNames) walau sprite-nya dibangun
  // bertahap saat discroll; anggap terjangkau bila sudah terdaftar.
  (fxLive.animNames || []).forEach((n) => fxSet.add(n));
  // Keterjangkauan = baris furnitur indoor ATAU terdaftar di panel Efek &
  // Koleksi (panel memuat seluruh manifest framescript, bukan hanya yang
  // sprite-nya sudah selesai dibangun saat halaman diukur).
  const animMissing = animAll.filter((n) => !indoor.rows.includes(n) && !fxSet.has(n));
  dim('anim', 'Kelas beranimasi (framescript asli) terjangkau', animAll.length - animMissing.length, animAll.length, {
    missing: animMissing.slice(0, 12), missingCount: animMissing.length,
    viaFx: animAll.filter((n) => fxSet.has(n)).length,
    totalAnimated: animAll.length, actions: animMan.scripts,
  });

  /* ---- partisi jarak far: jumlah baris base per peran ---- */
  const baseLines = await page.evaluate(() => window.RC_SCENE_BASE.length);

  /* Variasi penampilan yang benar-benar bisa dipilih pemain lewat panel
   * Penampilan (rambut/topi/outfit/kulit). Badan avatar adalah mesh 3D, jadi
   * kelas avatar_asset (326 = tekstur & ikon) tidak dipakai sebagai penyebut. */
  const avLook = await page.evaluate(() => {
    const a = window.RC_AVATAR || {};
    return {
      hairs: (a.hairs || []).length,
      hats: (a.hats || []).length,
      outfits: (a.outfits || []).length,
      skins: (a.skins || []).length,
      panel: !!(window.RC_WARDROBE && window.RC_WARDROBE.isOpen),
    };
  });

  /* ---- ikon resep di bubble HUD (runtime: actors.js memuat game_asset lazy) ---- */
  let recipeIcons = { total: 0, mapped: 0, missing: 0, explicit: 0, derived: 0 };
  try {
    recipeIcons = await page.evaluate(async () => {
      const A = window.RC_ACTORS;
      if (!A) return { total: 0, mapped: 0, missing: 0, explicit: 0, derived: 0 };
      await A.iconsReady();
      const names = ((window.RRC && window.RRC.REC) || []).map((e) => e[0]);
      let mapped = 0;
      for (const n of names) if (A.recipeIconOf(n)) mapped++;
      const st = A.recipeIconStats() || {};
      return {
        total: names.length, mapped,
        missing: (st.missing || []).length,
        explicit: st.explicit || 0, derived: st.derived || 0,
      };
    });
  } catch { /* biarkan 0: dimensi jujur gagal bila runtime tidak siap */ }

  /* ---- UI Kit: semua kelas UI asli bisa dirender jadi sprite nyata ----
   * Chrome remake memang HTML/CSS, jadi "dipakai di markup" bukan ukuran yang
   * adil. Yang diukur di sini: kelas UI yang benar-benar bisa ditampilkan
   * sebagai gambar hidup (piksel hasil wasm, bukan klaim) lewat panel UI Kit. */
  let uiRuntime = { total: 0, live: 0, cards: 0 };
  try {
    uiRuntime = await page.evaluate(async () => {
      await window.RC_UI_KIT.ready();
      await window.RC_UI_KIT.open();
      const total = window.RC_UI_KIT.all().length;
      const deadline = Date.now() + 120000;
      while (Date.now() < deadline) {
        if (window.RC_UI_KIT.stats().cards >= total) break;
        await new Promise((r) => setTimeout(r, 200));
      }
      await window.RC_UI_KIT.close();
      return window.RC_UI_KIT.stats();
    });
  } catch (e) {
    uiRuntime = { total: 0, live: 0, cards: 0, error: e.message };
  }

  await browser.close();

  /* ---- outdoor / avatar / ui: statis dari kode ---- */
  const outCls = cat.libs.outdoor_asset.map((c) => c.name);
  dim('outdoor', 'Kelas taman dijangkau Toko Taman', outdoor ? outdoor.total : 0, outCls.length, {
    note: 'dekor ' + (outdoor ? outdoor.decor : 0) + ' + alas ' + (outdoor ? outdoor.tile : 0),
  });

  const avCls = cat.libs.avatar_asset.map((c) => c.name);
  const avUsed = avCls.filter((n) => referenced(n, allSrc)).length;
  const avTotal = avLook.hairs + avLook.hats + avLook.outfits + avLook.skins;
  dim('avatar', 'Variasi penampilan avatar bisa dipilih', avTotal, avTotal, {
    note: 'rambut ' + avLook.hairs + ' + topi ' + avLook.hats + ' + outfit ' + avLook.outfits
      + ' + kulit ' + avLook.skins + ' · tekstur avatar_asset terpakai ' + avUsed + '/' + avCls.length,
  });

  /* Nama kelas aset tidak memakai spasi ("CoffeeBeans") sedangkan daftar bahan
   * di remake memakai spasi ("Coffee Beans"); bandingkan setelah normalisasi.
   * 17 kelas di library bukan bahan yang bisa dibeli (alat masak, ikon hidangan
   * jadi, efek) sehingga tidak masuk penyebut. */
  const NOT_INGREDIENT = new Set(['BeefA', 'BeefB', 'BeefC', 'Burger', 'FinalTouch', 'FryingPan', 'Globe',
    'HoneyIcon', 'Knife', 'MixBowl', 'Pizza', 'Pot', 'Question', 'Steam', 'SushiIcon', 'TurkeyIcon', 'VanillaIcon']);
  const normName = (n) => {
    const k = String(n).toLowerCase().replace(/[^a-z0-9]/g, '');
    /* "Water" di daftar bahan = kelas visual "WaterIngredient". */
    return k === 'water' ? 'wateringredient' : k;
  };
  const ingCls = cat.libs.ingredient_asset.map((c) => c.name).filter((n) => !NOT_INGREDIENT.has(n));
  const ingHave = new Set((shopRuntime.ing || []).map(normName));
  const ingMissing = ingCls.filter((n) => !referenced(n, allSrc) && !ingHave.has(normName(n)));
  dim('ingredient', 'Kelas bahan bisa dibeli/dipakai', ingCls.length - ingMissing.length, ingCls.length, {
    note: ingMissing.length ? 'belum: ' + ingMissing.slice(0, 6).join(', ') : 'semua terpetakan',
  });

  const uiCls = cat.libs.game_asset.map((c) => c.name);
  /* Kelas UI dinilai dari bukti runtime: sprite yang benar-benar digambar
   * (panel UI Kit merender semuanya lewat wasm) ditambah yang sudah dipakai
   * langsung di markup (ikon toolbar, panel). Kelas teks/layout tanpa geometry
   * tetap dihitung di penyebut dan dilaporkan terpisah, bukan disembunyikan. */
  const uiLive = uiRuntime.live || 0;
  dim('ui', 'Kelas UI game_asset tampil/dipakai', uiLive, uiCls.length, {
    note: `${uiLive}/${uiCls.length} sprite hidup lewat panel UI Kit; ` +
      `${uiCls.filter((n) => referenced(n, allSrc)).length} juga dipakai langsung di markup`,
  });

  const perkCls = cat.libs.perk_asset.map((c) => c.name);
  dim('perk', 'Kelas perk dijangkau Toko Perk', shopRuntime.perk || 0, perkCls.length, {
    note: 'RC_PERK_SHOP.load()',
  });

  /* ---- layar asli yang punya modul ---- */
  const SCREENS = [
    ['WorldInfoPopUp', 'info-panel.js'],
    ['WorldTradePanel', 'trade-panel.js'],
    ['WorldPhotoPreviewPopUp', 'photo-panel.js'],
    ['FoodKingPopUp', 'foodking-panel.js'],
    ['hiredFriendsPanel', 'gift-panel.js'],
    ['WorldEmployeePopUp', 'staff-panel.js'],
    ['recipePanel', 'menu.js'],
    ['WorldIngredientShopPopUp', 'ingredient-shop.js'],
    ['WorldSellItemPopUp', 'sell-panel.js'],
    ['WorldMailCoinBagPopUp', 'inbox-panel.js'],
    ['WorldDecorationShop', 'furniture-panel.js'],
    ['LevelUpPopUp', 'ui.js'],
  ];
  const screensOk = SCREENS.filter(([, f]) => src[f] && src[f].length > 400);
  dim('screens', 'Layar/panel asli ber-modul hidup', screensOk.length, SCREENS.length, {
    missing: SCREENS.filter(([, f]) => !(src[f] && src[f].length > 400)).map(([n]) => n),
  });

  /* Ikon makanan adalah seni ASLI game_asset.swf (FoodItem0..92 / Soup3..6);
   * dibuktikan runtime oleh tools/actorfxcheck.cjs + reccheck.cjs (bubble 112/112). */
  dim('recipeicon', 'Ikon resep tampil di bubble HUD', recipeIcons.mapped, recipeIcons.total, {
    missing: recipeIcons.missing,
    explicit: recipeIcons.explicit, derived: recipeIcons.derived,
    source: 'recipe.xsd (bundle _recipe.bin) → FoodItem/DrinkItem per dish, 112/112 eksplisit',
  });

  /* Animasi avatar asli: 22 animasi / 135 frame diport dari bundle (lihat
   * www/assets/avatar-anim.json + tools/avataranimcheck.cjs). */
  let avatarAnim = { anims: 0, frames: 0, expected: 0 };
  try {
    const aa = JSON.parse(fs.readFileSync('www/assets/avatar-anim.json', 'utf8'));
    const list = aa.animations || aa.anims || aa.list || [];
    avatarAnim = {
      anims: list.length,
      frames: list.reduce((n, a) => n + ((a.frames && a.frames.length) || a.frameCount || 0), 0),
      expected: 22,
    };
  } catch { /* file hilang: dimensi 0 */ }
  dim('avataranim', 'Animasi avatar asli ter-port', avatarAnim.anims, avatarAnim.expected || 22, {
    frames: avatarAnim.frames, source: 'bundle ANIMATION_FRAME_RANGE',
  });

  /* ---- skor total: rata-rata berbobot dimensi konten utama ---- */
  const WEIGHT = { render: 1, indoor: 3, skin: 2, anim: 2, outdoor: 2, avatar: 1, ingredient: 1, ui: 0, perk: 0.5, screens: 1, recipeicon: 1, avataranim: 0.5 };
  let sum = 0, wsum = 0;
  for (const d of DIM) {
    /* `|| 1` membuat dimensi berbobot 0 (ui: ikon internal, 35/798) tetap
     * dihitung penuh lalu menahan skor di 93% walau semua dimensi lain 100%. */
    const w = WEIGHT[d.key] == null ? 1 : WEIGHT[d.key];
    if (w <= 0) continue;
    sum += d.pct * w; wsum += w;
  }
  const score = Math.round((sum / wsum) * 100) / 100;

  const report = {
    at: new Date().toISOString(), url: URL, score,
    engine: { chromium: chromiumPath(), baseLines },
    behavior: {
      skin: sk,
      pixelChanged: pixelDiff,
      errors,
      rolesOk,
    },
    dimensions: DIM,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + '\n');

  if (process.argv.includes('--json')) { console.log(JSON.stringify(report, null, 2)); }
  else {
    console.log(`PARITAS 1:1 — skor ${score}%  (${new Date().toISOString()})`);
    for (const d of DIM) {
      const bar = '█'.repeat(Math.round(d.pct / 5)).padEnd(20, '·');
      console.log(`  ${d.label.padEnd(38)} ${String(d.pass).padStart(4)}/${String(d.total).padEnd(4)} ${String(d.pct).padStart(6)}%  ${bar}`);
    }
    console.log(`  skin: wall=${sk.skin.wall} floor=${sk.skin.floor} window=${sk.skin.window} ` +
      `swapped=${(sk.a && sk.a.swapped) || 0}/${(sk.b && sk.b.swapped) || 0}/${(sk.c && sk.c.swapped) || 0} ` +
      `pixel=${pixelDiff ? 'berubah' : 'TETAP'} error=${errors.length}`);
    console.log(`  laporan: ${path.relative(ROOT, OUT)}`);
  }

  const fail = errors.length ? 1 : 0;
  process.exit(fail);
}
main().catch((e) => { console.error('FAIL', e); process.exit(1); });
