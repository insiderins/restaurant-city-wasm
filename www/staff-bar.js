/* staff-bar.js — slot staf di panel bawah ala RC asli (foto, jam, avatar, panah).
 * Hanya membaca window.RC_SIM.snapshot().staff dan window.RC_AVATAR.sprite(role, seed).
 * Tidak mengubah state sim. Render ulang hanya saat tanda (signature) berubah.
 * Jam di foto = sisa energi staf (energy 0..100) dalam format m:ss, bukan timer shift asli
 * karena sim belum punya timer shift. */
(function () {
  'use strict';
  var host = document.getElementById('rc-staff');
  if (!host) return;
  var track = host.querySelector('.rc-staff-track');
  var prev = host.querySelector('.rc-staff-prev');
  var next = host.querySelector('.rc-staff-next');
  var PER_PAGE = 4;
  var page = 0, sig = '', lastEnergy = {};

  function seedOf(a) {
    return (a.role === 'cook' && Number.isFinite(window.RC_COOK_SEED)) ? window.RC_COOK_SEED : (a.id == null ? 1 : a.id);
  }
  function sprite(a) {
    var av = window.RC_AVATAR;
    if (!av || !av.composer || !av.sprite) return null;
    try { return av.sprite(a.role || 'waiter', seedOf(a)); } catch (e) { return null; }
  }
  function draw(cv, spr, crop) {
    var g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    if (!spr) return;
    var sw = spr.width || 72, sh = spr.height || 72;
    if (crop) g.drawImage(spr, 0, 0, sw, sh * 0.5, 0, 0, cv.width, cv.height);
    else g.drawImage(spr, 0, 0, sw, sh, 0, 0, cv.width, cv.height);
  }
  function clock(energy) {
    var secs = Math.max(0, Math.round((energy == null ? 100 : energy) * 2.4));
    var m = Math.floor(secs / 60), s = secs % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function card(a) {
    var el = document.createElement('div');
    el.className = 'rc-staff-card';
    el.dataset.id = String(a.id);
    el.title = (a.name || 'Staf') + ' · ' + (a.role || '');
    el.innerHTML =
      '<div class="rc-staff-photo"><canvas width="56" height="44"></canvas></div>' +
      '<div class="rc-staff-clock"><i></i><b>' + clock(a.energy) + '</b></div>' +
      '<div class="rc-staff-body"><canvas width="64" height="64"></canvas></div>' +
      '<div class="rc-staff-name"></div>';
    el.querySelector('.rc-staff-name').textContent = a.name || '';
    var cvs = el.querySelectorAll('canvas'), spr = sprite(a);
    draw(cvs[0], spr, true);
    draw(cvs[1], spr, false);
    return el;
  }
  function tick() {
    var S = window.RC_SIM, snap;
    if (!S || !S.snapshot) return;
    try { snap = S.snapshot(); } catch (e) { return; }
    var staff = snap.staff || [];
    var pages = Math.max(1, Math.ceil(staff.length / PER_PAGE));
    if (page >= pages) page = pages - 1;
    var ready = !!(window.RC_AVATAR && window.RC_AVATAR.composer);
    var vis = staff.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
    var s = [ready ? 1 : 0, page, pages].concat(vis.map(function (a) { return a.id + ':' + a.role + ':' + a.name; })).join('|');
    if (s !== sig) {
      sig = s;
      track.textContent = '';
      vis.forEach(function (a) { track.appendChild(card(a)); });
      host.dataset.count = String(vis.length);
    }
    // jam: update tiap poll tanpa render ulang kartu
    vis.forEach(function (a) {
      var b = track.querySelector('.rc-staff-card[data-id="' + a.id + '"] .rc-staff-clock b');
      if (b) { var t = clock(a.energy); if (b.textContent !== t) b.textContent = t; }
    });
    prev.disabled = page <= 0;
    next.disabled = page >= pages - 1;
    host.classList.toggle('rc-staff-paged', pages > 1);
  }
  prev.addEventListener('click', function () { if (page > 0) { page--; sig = ''; tick(); } });
  next.addEventListener('click', function () { page++; sig = ''; tick(); });
  setInterval(tick, 500);
  tick();
  window.RC_STAFF_BAR = { refresh: function () { sig = ''; tick(); } };
})();
