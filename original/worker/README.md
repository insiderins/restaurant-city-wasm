# rc-recon — capture lewat Cloudflare Worker

Alat bantu reverse `restaurantcity.fbgamesweb.com`: menyimpan bundle klien game
asli (HTML `/play` + seluruh JS/CSS/JSON-nya) di KV, lalu bisa diambil per file.

**Live:** https://rc.vaanhub.net/__ui

## Kenapa bukan Worker yang menarik sendiri

Origin memblokir semua request dari IP datacenter. Bukti:

| Request | Dari | Hasil |
|---|---|---|
| `/` `/play` `/ui/js/rc-shell.js` `/ui/css/rc-web.css` `/_fb/estado.json` | Worker (rc.vaanhub.net) | `403` "Attention Required! \| Cloudflare", `cf-ray a67537293bd0fd1c-SIN` |
| halaman yang sama | Chromium lokal (IP residensial) | `200` |
| `POST /browser-rendering/content` via API | token CF ini | `401 Authentication error` (token tidak punya `browser:write`) |

Jadi logika: yang menarik file = browser kamu yang sudah login. Worker hanya
tempat menyimpan + menyajikan. Proxy transparan di domain ini tetap ada, tapi
login lewat proxy juga ditolak WAF origin — jangan dipakai.

## Alur pakai

1. Login normal di `https://restaurantcity.fbgamesweb.com/?login=1`.
2. Buka DevTools → Console, tempel isi `snippet.js`, Enter.
   Skrip mengambil `/play` + semua aset same-origin dan menyalin JSON-nya ke clipboard
   (tidak mengirim apa pun ke luar; CSP origin memang melarang fetch lintas-domain).
3. Buka `https://rc.vaanhub.net/__ui` → tempel di kotak "Simpan bundle" → **Simpan bundle**.
4. Hasil tersedia di:
   - `GET /api/files` — manifest (path, byte)
   - `GET /api/raw?p=/ui/js/game.js` — isi file mentah

## Deploy

Workflow GitHub Actions men-stage `www/` ke `public/` (tanpa `*.bak*` dan
`.DS_Store`), lalu men-deploy Worker beserta asetnya ke `rc.vaanhub.net`.

```bash
cd original/worker
./stage-public.sh
export CLOUDFLARE_API_TOKEN=...   # jangan ditulis ke file
npx wrangler@latest deploy
```

Push ke `main` yang menyentuh `original/worker/**` juga men-deploy otomatis lewat
GitHub Actions (`.github/workflows/deploy-worker.yml`). Secret repository yang
dibutuhkan: `CLOUDFLARE_API_TOKEN` (izinkan Workers Scripts: Edit untuk akun
Cloudflare yang memiliki Worker `rc-capture`).

`wrangler.toml` memakai KV `a4362bc65fba4fbcbf8d5f5aa09cdb47` dan custom domain
`rc.vaanhub.net` (akun `fbe9f54e1d0f4cfe62390f98d968801d`).

## Endpoint

| Endpoint | Fungsi |
|---|---|
| `POST /api/put` `{files:{path:isi}}` | simpan bundle dari browser |
| `POST /api/save` `{cookie}` | simpan sesi (dipakai `/api/capture`, biasanya kena WAF) |
| `POST /api/capture` | coba tarik sendiri dari origin |
| `GET /api/files` | manifest |
| `GET /api/raw?p=` | isi satu file |
| `POST /api/clear` | hapus sesi + bundle |

## Catatan

- KV: 25 MB per nilai; snippet melewati file > 4 MB.
- Jangan simpan cookie lebih lama dari perlu: `POST /api/clear` menghapusnya.
- Kalau snippet melaporkan `/play -> ?n=ingresa`, berarti tab yang dipakai belum login.
