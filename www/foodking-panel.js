/* foodking-panel.js — FoodKingPopUp: papan tantangan 20 slot.
 *
 * Sumbernya bukan karangan, tapi kelas asli di library game_asset:
 *   ChallengeModeScene (cid 723) = {"type":"sprite","frames":[[]]} -> nol display object
 *   ChallengeLayout    (cid 722) = 20 instans ChallengePanel (cid 721, 80x80) bernama
 *                                  mc_challenge0..19
 *   HiredFriendPanel   (cid 1988) = TextField tf_name (diisi runtime)
 *
 * Karena scene aslinya kosong, papan ini mengisi 20 slot ChallengeLayout dengan
 * kandidat resep dari www/data.js (RRC.REC, 107 resep) — sama seperti yang
 * dilakukan www/challenge.js pada scene WebGL. Bedanya di sini tiap slot juga
 * menampilkan level resep yang benar-benar kamu punya (sim.state.recipes), jadi
 * "kekuatan menu" dihitung dari state, bukan angka dekoratif.
 *
 * Tidak ada popup pemenang yang dipalsukan: skor = jumlah level resep dari 20
 * kandidat, dan itu ditulis apa adanya di footer.
 */
(function () {
  'use strict';
  var K = window.RC_PANEL_KIT;
  var ui = null, open = false, pick = 0;
  var SLOTS = 20;                       // ChallengeLayout cid 722 = 20 instans
  var CFG = { cols: 5 };

  function sim() { return window.RC_SIM && window.RC_SIM.sim; }
  function recs() { return (window.RRC && window.RRC.REC) || []; }
  function recName(r) { return String(r[0]).replace(/&amp;/g, '&').replace(/\\-/g, '-'); }

  function levelOf(name) {
    var s = sim();
    if (!s) return 0;
    return Math.max(0, Math.floor(Number(s.state.recipes && s.state.recipes[name]) || 0));
  }

  function cells() {
    var list = [];
    for (var i = 0; i < SLOTS; i++) {
      var r = recs()[i % Math.max(1, recs().length)];
      if (!r) continue;
      list.push({ i: i, name: recName(r), ings: r[1] || [], tier: r[2], level: levelOf(recName(r)) });
    }
    return list;
  }

  function score() {
    return cells().reduce(function (a, c) { return a + c.level; }, 0);
  }

  function stockOf(n) {
    var s = sim();
    return s ? (Number(s.state.ingredients[n]) || 0) : 0;
  }

  function detail(c) {
    if (!c) return '';
    var h = '<div class="sec">Slot ' + (c.i + 1) + ' — ' + K.esc(c.name) + '</div>' +
      '<div class="row"><span class="nm"><b>' + K.esc(c.name) + '</b><small>tier resep ' + c.tier +
      ' · level kamu ' + (c.level || '—') + '</small></span>' +
      '<span class="badge">' + (c.level ? 'Lv ' + c.level : 'belum punya') + '</span></div>';
    (c.ings || []).forEach(function (pair) {
      var have = stockOf(pair[0]);
      h += '<div class="row"><span class="nm"><b>' + K.esc(pair[0]) + '</b><small>butuh ' + pair[1] +
        ' · di dapur ' + have + '</small></span>' +
        '<span class="badge">' + (have >= pair[1] ? 'cukup' : 'kurang') + '</span></div>';
    });
    h += '<div class="note">Slot ' + (c.i + 1) + ' dipetakan ke ChallengePanel asli ' +
      '<code>mc_challenge' + c.i + '</code> di ChallengeLayout (cid 722).</div>';
    return h;
  }

  function body() {
    var list = cells();
    var sel = list[pick] || list[0];
    var mine = list.filter(function (c) { return c.level > 0; }).length;
    var h = '<div class="grid2">' +
      '<div class="stat"><small>Slot terisi</small><b>' + list.length + ' / ' + SLOTS + '</b></div>' +
      '<div class="stat"><small>Kekuatan menu</small><b>' + score() + ' level</b></div>' +
      '</div>';
    h += '<div class="sec">Papan ChallengeLayout — ' + mine + ' resep kamu ikut</div>';

    // grid slot: 5 kolom, tiap sel = ChallengePanel 80x80 asli
    h += '<div style="display:grid;grid-template-columns:repeat(' + CFG.cols +
      ',1fr);gap:6px;padding:2px 0 4px">';
    list.forEach(function (c) {
      var on = sel && c.i === sel.i;
      h += '<button type="button" data-slot="' + c.i + '" title="' + K.esc(c.name) + '"' +
        ' style="all:unset;cursor:pointer;position:relative;aspect-ratio:1;border-radius:10px;' +
        'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;' +
        'background:' + (on ? '#c8a464' : '#ffffff08') + ';color:' + (on ? '#2a231b' : '#efe6d6') + ';' +
        'border:1px solid ' + (on ? '#f4d9a4' : '#ffffff14') + '">' +
        '<b style="font:600 13px/1 inherit">' + (c.i + 1) + '</b>' +
        '<span style="font:500 8.5px/1.1 inherit;text-align:center;opacity:.85;max-width:100%;' +
        'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 2px">' +
        K.esc(c.name.length > 9 ? c.name.slice(0, 8) + '…' : c.name) + '</span>' +
        (c.level ? '<span style="font:700 8.5px/1 inherit;color:' + (on ? '#2a231b' : '#f4d9a4') + '">Lv' +
          c.level + '</span>' : '') +
        '</button>';
    });
    h += '</div>';

    h += detail(sel);
    return h;
  }

  function render() {
    if (!ui) return;
    ui.body.innerHTML = body();
    var s = sim();
    if (s) {
      ui.meta.textContent = score() + ' level · ' + s.state.served + ' pelanggan';
      ui.foot.innerHTML = '20 slot = ChallengeLayout (cid 722). Scene asli ChallengeModeScene (cid 723) kosong. ' +
        '<button type="button" class="act ghost" id="rc-fk-open" style="margin-left:6px">Buka scene asli</button>';
      var b = ui.foot.querySelector('#rc-fk-open');
      if (b) b.addEventListener('click', function () { window.open('challenge.html', '_blank'); });
    }
  }

  function panel() {
    if (ui) return ui;
    ui = K.shell({ id: 'rc-foodking-panel', title: 'Food King' });
    ui.host.querySelector('.close').addEventListener('click', function () { hide(); });
    ui.body.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-slot]');
      if (!b) return;
      pick = Number(b.getAttribute('data-slot')) || 0;
      render();
    });
    return ui;
  }

  function show() {
    panel();
    render();
    ui.host.classList.add('on');
    open = true;
    document.dispatchEvent(new CustomEvent('rc-foodking-panel-state', { detail: { open: true } }));
  }
  function hide() {
    if (ui) ui.host.classList.remove('on');
    open = false;
    document.dispatchEvent(new CustomEvent('rc-foodking-panel-state', { detail: { open: false } }));
  }
  function toggle() { open ? hide() : show(); }

  window.RC_FOODKING = {
    open: show, close: hide, toggle: toggle, isOpen: function () { return open; },
    slots: SLOTS, score: score, cells: cells, pick: function (i) { pick = i; if (open) render(); }
  };
})();
