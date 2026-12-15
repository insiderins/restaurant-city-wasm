/* photo-panel.js — WorldPhotoPreviewPopUp: kamera -> pratinjau foto -> simpan.
 *
 * Kenapa ada: toolbar asli punya tombol kamera (IconCamera) yang di remake cuma
 * mengunduh snapshot sekali tanpa pratinjau. Popup asli menampilkan fotonya
 * dulu, baru user memilih simpan / ambil ulang / tutup.
 *
 * Komposisi foto: frame WebGL (#c) + lapisan aktor 2D (#actors) digambar ke
 * kanvas 2D baru. Kanvas WebGL tidak memakai preserveDrawingBuffer, jadi render
 * dipaksa sinkron lewat window.__rcRenderNow() lalu toDataURL pada task yang
 * sama — buffer masih valid di titik itu.
 */
(function () {
  'use strict';
  var K = window.RC_PANEL_KIT;
  var ui = null, open = false, lastUrl = '', captures = 0, blank = false;

  function canvasOf(id) {
    var c = document.getElementById(id);
    return c && c.width && c.height ? c : null;
  }

  function capture() {
    if (typeof window.__rcRenderNow === 'function') {
      try { window.__rcRenderNow(); } catch (e) { /* tetap coba baca buffer lama */ }
    }
    var W = Math.max(1, Math.round(innerWidth)), H = Math.max(1, Math.round(innerHeight));
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var out = document.createElement('canvas');
    out.width = Math.round(W * dpr);
    out.height = Math.round(H * dpr);
    var g = out.getContext('2d');
    g.scale(dpr, dpr);
    g.fillStyle = '#73be38';
    g.fillRect(0, 0, W, H);
    var bg = canvasOf('rc-world-bg');
    if (bg) {
      try { g.drawImage(bg, 0, 0, W, H); } catch (e) { /* latar opsional */ }
    }
    var scene = canvasOf('c');
    if (scene) {
      try { g.drawImage(scene, 0, 0, W, H); } catch (e) { /* buffer sudah hilang */ }
    }
    var actors = canvasOf('actors');
    if (actors) {
      try { g.drawImage(actors, 0, 0, W, H); } catch (e) { /* overlay opsional */ }
    }
    // deteksi frame kosong: sampel 5 titik, semua sama dengan latar = kosong
    blank = true;
    try {
      for (var i = 0; i < 5; i++) {
        var px = g.getImageData(Math.round(out.width * (0.15 + i * 0.18)), Math.round(out.height * 0.45), 1, 1).data;
        if (!(px[0] === 115 && px[1] === 190 && px[2] === 56)) { blank = false; break; }
      }
    } catch (e) { blank = false; }
    lastUrl = out.toDataURL('image/png');
    captures++;
    return lastUrl;
  }

  function bytes(url) {
    var i = url.indexOf(',');
    return i < 0 ? 0 : Math.round((url.length - i - 1) * 0.75);
  }

  function build() {
    var s = K.shell({ id: 'rc-photo-panel', title: 'Foto Restoran' });
    s.body.innerHTML = '<img id="rc-photo-img" alt="Pratinjau foto restoran" ' +
      'style="width:100%;border-radius:10px;border:1px solid #ffffff1f;background:#000;display:block">' +
      '<div class="note">Foto diambil dari frame terakhir + lapisan aktor. ' +
      'Tombol Unduh menyimpan PNG resolusi layar.</div>' +
      '<div class="row"><button type="button" class="act" data-a="save">Unduh</button>' +
      '<button type="button" class="act ghost" data-a="retake">Ambil ulang</button>' +
      '<button type="button" class="act ghost" data-a="close">Tutup</button></div>';
    s.host.querySelector('.close').addEventListener('click', shut);
    s.body.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]');
      if (!b) return;
      var a = b.getAttribute('data-a');
      if (a === 'close') return shut();
      if (a === 'retake') { shoot(); return; }
      if (a === 'save') download();
    });
    return s;
  }

  function shoot() {
    if (!ui) ui = build();
    var url = capture();
    var img = ui.host.querySelector('#rc-photo-img');
    if (img) { img.src = url; img.setAttribute('data-capture', String(captures)); }
    ui.meta.textContent = captures + ' foto · ' + Math.round(bytes(url) / 1024) + ' KB' +
      (blank ? ' · frame kosong' : '');
    ui.foot.textContent = blank
      ? 'Frame WebGL kosong saat diambil — pastikan scene sudah tampil sebelum memotret.'
      : 'Ukuran ' + innerWidth + '×' + innerHeight + ' px (skala ' +
        Math.min(2, window.devicePixelRatio || 1).toFixed(1) + 'x).';
    fire();
  }

  function download() {
    if (!lastUrl) return;
    var a = document.createElement('a');
    a.href = lastUrl;
    a.download = 'restaurant-city-' + Date.now() + '.png';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { a.remove(); }, 0);
    if (ui) ui.foot.textContent = 'Foto diunduh: ' + a.download;
    window.lastPhotoDownload = a.download;
  }

  function fire() {
    document.dispatchEvent(new CustomEvent('rc-photo-panel-state', {
      detail: { open: open, captures: captures, blank: blank, bytes: bytes(lastUrl) }
    }));
    window.__photoStats = {
      open: open, captures: captures, blank: blank, bytes: bytes(lastUrl),
      src: lastUrl.slice(0, 24), panel: !!document.getElementById('rc-photo-panel'),
      img: !!document.querySelector('#rc-photo-panel #rc-photo-img')
    };
  }

  function openPanel() {
    if (!ui) ui = build();
    open = true;
    ui.host.classList.add('on');
    shoot();
    return true;
  }
  function closePanel() {
    open = false;
    if (ui) ui.host.classList.remove('on');
    fire();
  }
  function shut() {
    open = false;
    if (ui) ui.host.classList.remove('on');
    fire();
  }
  function toggle() { return open ? (closePanel(), false) : openPanel(); }
  function isOpen() { return open; }

  window.RC_PHOTO = {
    open: openPanel, close: closePanel, toggle: toggle, isOpen: isOpen,
    capture: capture, download: download,
    stats: function () { return { captures: captures, blank: blank, bytes: bytes(lastUrl) }; }
  };
})();
