/* textlayer.js — jalur render untuk TextField dinamis SWF.
 *
 * Kelas seperti game_asset:MoneyEarned tidak punya satu pun shape/bitmap:
 * isinya karakter `text` dengan string, font, ukuran, warna, dan align.
 * Di SWF asli glif itu digambar font engine saat runtime, bukan geometri
 * tersimpan, jadi wasm (yang hanya mengisi triangle) selalu 0 px untuk kelas
 * ini. Lapisan ini menggambar string aslinya dengan font asli hasil ekstraksi
 * (media/*.ttf: Fontdinerdotcom Huggable, Arial, Myriad Pro).
 *
 * Katalog aset menyimpan per kelas: {s, x, y, w, h, face, size, color, bold,
 * align} dengan x/y relatif pojok kiri-atas bbox kelas.
 */
(function () {
  // face SWF -> font yang benar-benar terpasang di halaman (hud.css @font-face)
  const FACES = [
    [/huggable/i, "'Huggable', 'Trebuchet MS', sans-serif"],
    [/myriad/i, "'Myriad Pro', 'Huggable', Arial, sans-serif"],
    [/arial|helvetica/i, "Arial, Helvetica, sans-serif"],
    [/verdana/i, "Verdana, Arial, sans-serif"],
    [/tahoma/i, "Tahoma, Arial, sans-serif"],
  ];

  function faceOf(name) {
    if (name) for (const [re, css] of FACES) if (re.test(name)) return css;
    return "'Huggable', Arial, sans-serif";
  }

  /** Ada isi teks yang bisa digambar? (kelas runtime-string bisa kosong) */
  function hasContent(texts) {
    return !!(texts && texts.length && texts.some((t) => t && t.s));
  }

  /**
   * Gambar daftar TextField ke ctx.
   * @param {CanvasRenderingContext2D} ctx
   * @param {Array} texts  hasil ekstraksi katalog
   * @param {number} ox    x layar untuk pojok kiri-atas bbox kelas
   * @param {number} oy    y layar untuk pojok kiri-atas bbox kelas
   * @param {number} s     skala dari unit SWF ke piksel layar
   */
  function draw(ctx, texts, ox, oy, s) {
    let n = 0;
    for (const t of texts || []) {
      if (!t || !t.s) continue;
      const px = Math.max(6, (t.size || 12) * s);
      const cx = t.align === 'center' ? ox + (t.x + t.w / 2) * s
        : t.align === 'right' ? ox + (t.x + t.w) * s
          : ox + t.x * s;
      // SWF bounds TextField menyertakan padding ~2px; baseline = atas + size*1.05
      const cy = oy + (t.y + (t.size || 12) * 1.05) * s;
      ctx.font = `${t.bold ? '600 ' : ''}${px.toFixed(2)}px ${faceOf(t.face)}`;
      ctx.fillStyle = t.color || '#000';
      ctx.textAlign = t.align === 'center' ? 'center' : t.align === 'right' ? 'right' : 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(t.s, cx, cy);
      n++;
    }
    return n;
  }

  /** Hitung piksel non-transparan pada canvas (bukti tampil, bukan asumsi). */
  function countPixels(cv, threshold = 8) {
    const g = cv.getContext('2d');
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > threshold) n++;
    return n;
  }

  window.RCTextLayer = { draw, faceOf, hasContent, countPixels };
})();
