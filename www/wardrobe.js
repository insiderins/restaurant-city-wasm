/* wardrobe.js — panel Penampilan staf: rambut, topi, outfit, warna kulit.
 *
 * Sumber data nyata:
 *   RC_AVATAR.hairs / .hats / .outfits / .skins  (mesh & kelas tekstur asli, lihat avatar-sheet.js)
 *   sim.state.staff[]  -> look {hair,hat,outfit,skin} disimpan bersama save
 *
 * Renderer memanggil avatar dengan seed = id staf, jadi panel cukup memanggil
 * RC_AVATAR.setLook(id, look) dan preview ikut berubah tanpa reload.
 */
(() => {
  'use strict';

  let el = null;
  let open = false;
  let watch = 0;
  let lastSig = '';

  const sim = () => window.RC_SIM && window.RC_SIM.sim;
  const av = () => window.RC_AVATAR;
  const pretty = (n) => String(n).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/(\d+)/g, ' $1').replace(/\bHat (\d+)\b/, 'Topi $1').replace(/^hair/i, 'Rambut ').trim();

  function toast(msg) {
    if (window.RC_PANEL_KIT && window.RC_PANEL_KIT.toast) window.RC_PANEL_KIT.toast(msg);
    else if (window.RC_GARDEN && window.RC_GARDEN.toast) window.RC_GARDEN.toast(msg);
  }

  function currentLook(staff) {
    const base = (staff.look && typeof staff.look === 'object') ? staff.look : {};
    return {
      hair: base.hair || (av() && av().hairs ? av().hairs[0] : 'hair01'),
      hat: base.hat !== undefined ? base.hat : '',
      outfit: Number.isInteger(base.outfit) ? base.outfit : 0,
      skin: base.skin || (av() && av().skins ? av().skins[0] : '#f6d0a6'),
    };
  }

  function apply(staff, patch) {
    const look = { ...currentLook(staff), ...patch };
    staff.look = look;
    if (av() && av().setLook) av().setLook(staff.id, look);
    if (window.RC_SIM && window.RC_SIM.save) window.RC_SIM.save();
    render();
    return look;
  }

  function style() {
    if (document.getElementById('rc-wstyle')) return;
    const s = document.createElement('style');
    s.id = 'rc-wstyle';
    s.textContent = `
      .rc-wpanel{position:fixed;left:18px;top:70px;bottom:18px;width:340px;max-width:92vw;z-index:62;display:none;
        flex-direction:column;background:#1b1712f5;border:1px solid #6b5836;border-radius:14px;box-shadow:0 18px 50px #000a;
        color:#f3e8d2;font:13px/1.4 system-ui,sans-serif;overflow:hidden}
      .rc-wpanel.is-open{display:flex}
      .rc-whead{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#2a2318;border-bottom:1px solid #4c3f26}
      .rc-whead b{font-size:13px}
      .rc-wclose{margin-left:auto;background:none;border:0;color:#d8c9a8;font-size:20px;line-height:1;cursor:pointer}
      .rc-wbody{flex:1;overflow:auto;padding:8px;display:flex;flex-direction:column;gap:10px}
      .rc-wcard{border:1px solid #4c3f26;border-radius:10px;background:#241e15;padding:8px}
      .rc-wtop{display:flex;gap:10px;align-items:center;margin-bottom:6px}
      .rc-wtop canvas{width:72px;height:72px;background:#171310;border-radius:8px;border:1px solid #3a3020}
      .rc-wname{font-weight:600;font-size:12px}
      .rc-wrole{font-size:11px;color:#b8a888}
      .rc-wrow{display:flex;flex-wrap:wrap;gap:4px;margin:3px 0 6px}
      .rc-wlab{font-size:10px;letter-spacing:.04em;text-transform:uppercase;color:#9d8f74}
      .rc-wchip{font:11px system-ui;padding:3px 7px;border-radius:7px;border:1px solid #4c3f26;background:#2b2418;color:#e8dcc4;cursor:pointer}
      .rc-wchip[aria-pressed="true"]{border-color:#c89a3f;background:#4a3a1c;color:#ffe6a8}
      .rc-wfoot{padding:8px 12px;border-top:1px solid #4c3f26;font-size:11px;color:#b8a888;background:#221c13}
    `;
    document.head.appendChild(s);
  }

  function chip(label, pressed, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rc-wchip';
    b.textContent = label;
    b.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    b.addEventListener('click', onClick);
    return b;
  }

  function preview(staff, look) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 96;
    const draw = (tries) => {
      const sprite = av() && av().sprite ? av().sprite(staff.role || 'waiter', staff.id) : null;
      if (!sprite) {
        if (tries < 12) setTimeout(() => draw(tries + 1), 120);
        return;
      }
      const c = cv.getContext('2d');
      c.clearRect(0, 0, 96, 96);
      c.drawImage(sprite, 4, 4, 88, 88);
    };
    draw(0);
    return cv;
  }

  const sig = () => {
    const s = sim();
    const staff = (s && s.state.staff) || [];
    return staff.map((a) => a.id + ':' + (a.look ? JSON.stringify(a.look) : '-')).join(',');
  };

  function render() {
    const s = sim();
    lastSig = sig();
    const box = el && el.querySelector('#rc-wbody');
    if (!s || !box) return;
    box.textContent = '';
    const staff = s.state.staff || [];
    if (!staff.length) {
      const p = document.createElement('div');
      p.className = 'rc-wlab';
      p.textContent = 'Belum ada staf.';
      box.appendChild(p);
      return;
    }
    const A = av() || {};
    for (const a of staff) {
      const look = currentLook(a);
      const card = document.createElement('div');
      card.className = 'rc-wcard';
      const top = document.createElement('div');
      top.className = 'rc-wtop';
      top.appendChild(preview(a, look));
      const meta = document.createElement('div');
      meta.innerHTML = '<div class="rc-wname"></div><div class="rc-wrole"></div>';
      meta.querySelector('.rc-wname').textContent = a.name || ('Staf ' + a.id);
      meta.querySelector('.rc-wrole').textContent = (a.role || 'waiter') + ' · id ' + a.id;
      top.appendChild(meta);
      card.appendChild(top);

      const mkRow = (label, values, isOn, make) => {
        const lab = document.createElement('div');
        lab.className = 'rc-wlab';
        lab.textContent = label;
        const row = document.createElement('div');
        row.className = 'rc-wrow';
        for (const v of values) {
          const on = isOn(v);
          row.appendChild(chip(make ? make(v) : pretty(v), on, () => {
            apply(a, v === null && label === 'Topi' ? { hat: '' } : { [row.dataset.key]: v });
          }));
        }
        row.dataset.key = row.dataset.key || '';
        return [lab, row];
      };

      // Rambut
      const hairRow = document.createElement('div');
      hairRow.className = 'rc-wrow';
      for (const h of (A.hairs || [])) {
        hairRow.appendChild(chip(pretty(h), look.hair === h, () => {
          apply(a, { hair: h });
          toast((a.name || 'Staf') + ' · ' + pretty(h));
        }));
      }
      card.appendChild(Object.assign(document.createElement('div'), { className: 'rc-wlab', textContent: 'Rambut' }));
      card.appendChild(hairRow);

      // Topi
      const hatRow = document.createElement('div');
      hatRow.className = 'rc-wrow';
      hatRow.appendChild(chip('Tanpa topi', !look.hat, () => { apply(a, { hat: '' }); toast('Topi dilepas'); }));
      for (const h of (A.hats || [])) {
        hatRow.appendChild(chip(pretty(h), look.hat === h, () => {
          apply(a, { hat: h });
          toast((a.name || 'Staf') + ' · ' + pretty(h));
        }));
      }
      card.appendChild(Object.assign(document.createElement('div'), { className: 'rc-wlab', textContent: 'Topi' }));
      card.appendChild(hatRow);

      // Outfit
      const outfitRow = document.createElement('div');
      outfitRow.className = 'rc-wrow';
      (A.outfits || []).forEach((o, i) => {
        outfitRow.appendChild(chip('Set ' + (i + 1), look.outfit === i, () => {
          apply(a, { outfit: i });
          toast((a.name || 'Staf') + ' · outfit set ' + (i + 1));
        }));
      });
      card.appendChild(Object.assign(document.createElement('div'), { className: 'rc-wlab', textContent: 'Outfit' }));
      card.appendChild(outfitRow);

      // Kulit
      const skinRow = document.createElement('div');
      skinRow.className = 'rc-wrow';
      for (const sk of (A.skins || [])) {
        const b = chip('', look.skin === sk, () => { apply(a, { skin: sk }); });
        b.style.cssText += 'width:22px;height:22px;border-radius:50%;background:' + sk + ';padding:0';
        b.title = sk;
        skinRow.appendChild(b);
      }
      card.appendChild(Object.assign(document.createElement('div'), { className: 'rc-wlab', textContent: 'Warna kulit' }));
      card.appendChild(skinRow);

      box.appendChild(card);
    }
    const foot = el.querySelector('#rc-wstat');
    if (foot) {
      const n = staff.filter((a) => a.look).length;
      foot.textContent = staff.length + ' staf · ' + n + ' punya look kustom · tersimpan otomatis';
    }
  }

  function build() {
    if (el) return el;
    style();
    const wrap = document.createElement('div');
    wrap.id = 'rc-wardrobe';
    wrap.className = 'rc-wpanel';
    wrap.innerHTML = '<div class="rc-whead"><b>Penampilan Staf</b><button type="button" class="rc-wclose" title="Tutup">&times;</button></div>' +
      '<div id="rc-wbody" class="rc-wbody"></div><div id="rc-wstat" class="rc-wfoot"></div>';
    document.body.appendChild(wrap);
    el = wrap;
    wrap.querySelector('.rc-wclose').addEventListener('click', close);
    return wrap;
  }

  function openPanel() {
    build().classList.add('is-open');
    open = true;
    render();
    // Tutorial onboarding mengosongkan staf sementara; panel harus ikut segar
    // saat staf di-hire lagi tanpa harus ditutup-buka manual.
    if (!watch) {
      watch = setInterval(() => {
        if (open && sig() !== lastSig) render();
      }, 500);
    }
  }
  function close() { open = false; if (watch) { clearInterval(watch); watch = 0; } if (el) el.classList.remove('is-open'); }
  const toggle = () => (open ? close() : openPanel());

  window.RC_WARDROBE = { open: openPanel, close, toggle, isOpen: () => open, render, currentLook, apply };
})();
