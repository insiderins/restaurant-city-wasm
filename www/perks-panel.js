/* perks-panel.js — Authentic SWF Canvas Perks & Weekly Challenges modal.
 *
 * Renders on <canvas id="rc-perks-cv"> (z-index: 65) directly over the original
 * Playfish SWF soft-grey GenericPopup card game_asset:1888 (498x411) using
 * built-in SWF sprites from perk_asset, game_asset, and ingredient_asset via
 * window.RC_SWF + Huggable font.
 * Uses ButtonOk (green checkmark) and ButtonCancel (red X) — never ButtonAccept.
 *
 * Exposes: window.RC_PERKS = { open, openChallenges, close, isOpen }
 */
(function () {
  'use strict';
  if (window.RC_PERKS) return;

  // Proportional to game_asset:1888 (498.4 x 410.5, ratio ~1.214)
  const MODAL_W = 620;
  const MODAL_H = 508;

  // Authentic perk definitions grounded in remake/data/gamedata/perk.raw
  // and www/assets/perk_asset/library.json, wired to real passive sim.mjs?v=20261225a effects.
  const PERK_CATALOG = [
    {
      id: 'fast_cook',
      name: 'Power Bar',
      tag: 'Fast Cook',
      desc: '-20% chef cooking duration',
      cost: 200,
      icons: ['PowerBar', 'Clock', 'Burger'],
    },
    {
      id: 'extra_tips',
      name: 'Hire Consultant',
      tag: 'Extra Tips',
      desc: '+20% coin tips on served dishes',
      cost: 400,
      icons: ['HireConsultant', 'CoinRewardIcon', 'CashIcon'],
    },
    {
      id: 'speed_clean',
      name: 'Deep Clean',
      tag: 'Speed Clean',
      desc: '-35% janitor cleaning time',
      cost: 200,
      icons: ['DeepClean', 'BasicClean', 'QuickClean', 'Apple'],
    },
    {
      id: 'stamina_boost',
      name: 'Health Drink',
      tag: 'Stamina Boost',
      desc: '-25% staff stamina drain',
      cost: 300,
      icons: ['HealthDrink', 'RubyJuice', 'Water', 'Banana'],
    },
    {
      id: 'pop_shield',
      name: 'TV Advertisement',
      tag: 'Pop Shield',
      desc: '+25% popularity gain per dish',
      cost: 500,
      icons: ['TvAd', 'Newspaper', 'RatingsStar', 'Tomato'],
    },
  ];

  const CHALLENGE_ICONS = {
    serve: ['Tomato', 'Sundae', 'RatingsStar'],
    coins: ['CoinRewardIcon', 'CashIcon', 'PayCheck'],
    clean: ['BasicClean', 'QuickClean', 'Apple'],
    cook: ['Burger', 'Cheese', 'PowerBar'],
    delivery: ['Clock', 'GourmetPointAsset', 'Sandwich'],
  };

  // ---- Pure SWF Canvas Host ----
  const cv = document.createElement('canvas');
  cv.id = 'rc-perks-cv';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:65;display:none;pointer-events:auto;';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let open = false;
  let activeTab = 'perks'; // 'perks' | 'challenges'
  let rafId = 0;
  let hits = [];
  let hoverId = null;
  let toastText = '';
  let toastUntil = 0;

  let sp = {};
  let assetsReady = false;
  let assetsLoading = null;

  function sim() { return window.RC_SIM && window.RC_SIM.sim; }

  function saveSim() {
    try {
      if (window.RC_SIM && typeof window.RC_SIM.save === 'function') window.RC_SIM.save();
    } catch (e) {}
  }

  function playSfx(name) {
    try {
      if (window.RC_AUDIO && typeof window.RC_AUDIO.play === 'function') {
        window.RC_AUDIO.play(name);
      }
    } catch (e) {}
  }

  function showToast(msg) {
    toastText = String(msg || '');
    toastUntil = performance.now() + 2600;
  }

  function fmtNum(n) {
    return Math.floor(Number(n) || 0).toLocaleString('en-US');
  }

  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function pickSprite(keys, scale = 1.2, maxAtlas = 256) {
    const S = window.RC_SWF;
    if (!S || typeof S.sprite !== 'function') return null;
    const list = Array.isArray(keys) ? keys : [keys];
    for (const k of list) {
      if (!k) continue;
      const spr = S.sprite(k, 0, scale, maxAtlas);
      if (spr && spr.cv) return spr;
    }
    return null;
  }

  async function ensureAssets() {
    if (assetsReady) return true;
    if (assetsLoading) return assetsLoading;
    assetsLoading = (async () => {
      if (!window.RC_SWF) return false;
      try {
        await window.RC_SWF.ensureLibs(['perk_asset', 'game_asset', 'ingredient_asset']);
        sp = {
          bg: pickSprite('game_asset:1888', 1.5, 1024),
          btnCancel: pickSprite('ButtonCancel', 1.4, 256),
          btnOk: pickSprite('ButtonOk', 1.3, 256),
          cashIcon: pickSprite(['CashIcon', 'CoinRewardIcon'], 1.1, 256),
          gpIcon: pickSprite(['GourmetPointAsset', 'RatingsStar'], 1.1, 256),
          perkHdr: pickSprite(['RatingsStar', 'ButtonAwards', 'AchievementButton'], 1.3, 256),
          chalHdr: pickSprite(['AchievementButton', 'ButtonAwards', 'RatingsStar'], 1.3, 256),
          itemBtn: pickSprite('BaseButton', 1.0, 256),
          perks: {},
          challenges: {},
        };
        for (const p of PERK_CATALOG) {
          sp.perks[p.id] = pickSprite(p.icons, 1.3, 256);
        }
        for (const [k, icons] of Object.entries(CHALLENGE_ICONS)) {
          sp.challenges[k] = pickSprite(icons, 1.2, 256);
        }
        assetsReady = true;
        return true;
      } catch (e) {
        return false;
      } finally {
        assetsLoading = null;
      }
    })();
    return assetsLoading;
  }

  function label(txt, x, y, opts) {
    const S = window.RC_SWF;
    if (S && typeof S.text === 'function') {
      S.text(g, txt, x, y, opts);
      return;
    }
    const sz = (opts && opts.size) || 14;
    g.save();
    g.font = `bold ${sz}px "Huggable","Fontdinerdotcom Huggable","Trebuchet MS",sans-serif`;
    g.textAlign = (opts && opts.align) || 'center';
    g.textBaseline = 'middle';
    if (opts && opts.stroke) {
      g.lineJoin = 'round';
      g.lineWidth = Math.max(2, Math.round(sz * 0.22));
      g.strokeStyle = opts.stroke;
      if (opts.maxWidth != null) g.strokeText(String(txt), x, y, opts.maxWidth);
      else g.strokeText(String(txt), x, y);
    }
    g.fillStyle = (opts && opts.color) || '#ffffff';
    if (opts && opts.maxWidth != null) g.fillText(String(txt), x, y, opts.maxWidth);
    else g.fillText(String(txt), x, y);
    g.restore();
  }

  function onPerkAction(perk) {
    const s = sim();
    if (!s) {
      showToast('Simulation not ready');
      return;
    }
    const owned = Array.isArray(s.state.perks?.owned) && s.state.perks.owned.includes(perk.id);
    if (!owned) {
      const res = s.unlockPerk(perk.id, perk.cost);
      if (res && res.ok) {
        saveSim();
        playSfx('SfxCash');
        showToast(`Unlocked ${perk.name} (${perk.tag})!`);
      } else if (res && res.reason === 'koin kurang') {
        showToast(`Need ${fmtNum(perk.cost)} coins to unlock ${perk.name}`);
      } else {
        showToast(`Could not unlock ${perk.name}`);
      }
    } else {
      const res = s.togglePerk(perk.id);
      if (res && res.ok) {
        saveSim();
        playSfx('SfxPlaceItem');
        showToast(`${perk.name}: ${res.active ? 'Active' : 'Paused'}`);
      }
    }
  }

  function onChallengeClaim(ch) {
    const s = sim();
    if (!s) {
      showToast('Simulation not ready');
      return;
    }
    const res = s.claimChallenge(ch.id);
    if (res && res.ok) {
      saveSim();
      playSfx('SfxCash');
      showToast(`Claimed ${ch.title}: +${fmtNum(res.rewardCoins)} coins, +${res.rewardGp} GP!`);
    } else if (res && res.reason === 'already claimed') {
      showToast('Already claimed');
    } else {
      showToast('Complete the goal first to claim!');
    }
  }

  function drawFrame() {
    rafId = 0;
    if (!open) return;
    rafId = requestAnimationFrame(drawFrame);

    const curDpr = Math.min(2, window.devicePixelRatio || 1);
    if (W !== window.innerWidth || H !== window.innerHeight || DPR !== curDpr) resize();
    g.setTransform(DPR, 0, 0, DPR, 0, 0);

    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    const s = sim();
    const st = s ? s.state : { coins: 0, points: 0, perks: { owned: [], active: [] }, challenges: [] };
    const ownedList = Array.isArray(st.perks?.owned) ? st.perks.owned : [];
    const activeList = Array.isArray(st.perks?.active) ? st.perks.active : [];
    const challenges = Array.isArray(st.challenges) ? st.challenges : [];
    const claimableCount = challenges.filter(c => c && !c.claimed && (Number(c.progress) || 0) >= Math.max(1, Number(c.target) || 1)).length;
    const claimedCount = challenges.filter(c => c && c.claimed).length;

    // Backdrop dim
    g.fillStyle = 'rgba(18, 12, 6, 0.52)';
    g.fillRect(0, 0, W, H);

    const scf = Math.min(1.04, (W * 0.94) / MODAL_W, (H * 0.90) / MODAL_H);
    const mw = MODAL_W * scf;
    const mh = MODAL_H * scf;
    const ox = (W - mw) / 2;
    const oy = (H - mh) / 2;
    const px = (x) => ox + x * scf;
    const py = (y) => oy + y * scf;
    const addHit = (id, x, y, w, h, fn) => hits.push({ id, x: px(x), y: py(y), w: w * scf, h: h * scf, fn });

    // Original Playfish GenericPopup soft-grey card (game_asset:1888)
    if (sp.bg && sp.bg.cv) {
      g.save();
      g.shadowColor = 'rgba(12, 8, 4, 0.42)';
      g.shadowBlur = 18 * scf;
      g.shadowOffsetY = 6 * scf;
      g.drawImage(sp.bg.cv, ox, oy, mw, mh);
      g.restore();
    } else {
      g.save();
      g.fillStyle = '#eceef0';
      g.strokeStyle = '#9aa0a6';
      g.lineWidth = Math.max(2, 3 * scf);
      g.beginPath();
      g.roundRect(ox, oy, mw, mh, 14 * scf);
      g.fill();
      g.stroke();
      g.restore();
    }

    // ---- Header inside original GenericPopup card ----
    const hdrIcon = activeTab === 'perks' ? sp.perkHdr : sp.chalHdr;
    if (hdrIcon && S) S.drawFit(g, hdrIcon, px(48), py(43), 32 * scf, 32 * scf);
    label(activeTab === 'perks' ? 'Restaurant Perks' : 'Weekly Challenges', px(74), py(44), {
      size: Math.round(20 * scf), align: 'left', color: '#ffffff', stroke: '#3c260c', strokeWidth: Math.max(3, 3.6 * scf),
    });

    // Coins pill
    g.save();
    g.fillStyle = '#4f280c';
    g.strokeStyle = '#ffd666';
    g.lineWidth = Math.max(1.5, 2 * scf);
    g.beginPath();
    g.roundRect(px(338), py(29), 114 * scf, 28 * scf, 14 * scf);
    g.fill();
    g.stroke();
    g.restore();
    if (sp.cashIcon && S) S.drawFit(g, sp.cashIcon, px(355), py(43), 19 * scf, 19 * scf);
    label(fmtNum(st.coins), px(404), py(44), {
      size: Math.round(12.5 * scf), color: '#ffe77a', stroke: '#2b1308',
    });

    // GP pill
    g.save();
    g.fillStyle = '#4f280c';
    g.strokeStyle = '#ffd666';
    g.lineWidth = Math.max(1.5, 2 * scf);
    g.beginPath();
    g.roundRect(px(458), py(29), 86 * scf, 28 * scf, 14 * scf);
    g.fill();
    g.stroke();
    g.restore();
    if (sp.gpIcon && S) S.drawFit(g, sp.gpIcon, px(474), py(43), 17 * scf, 17 * scf);
    label(`${fmtNum(st.points)} GP`, px(510), py(44), {
      size: Math.round(11.5 * scf), color: '#b8f7ff', stroke: '#2b1308',
    });

    // Red X (ButtonCancel)
    const cxX = MODAL_W - 34;
    const cxY = 40;
    const cScale = hoverId === 'close' ? 1.07 : 0.96;
    if (sp.btnCancel && S) {
      S.drawFit(g, sp.btnCancel, px(cxX), py(cxY), 36 * scf * cScale, 36 * scf * cScale);
    } else {
      g.save();
      g.fillStyle = '#e03535';
      g.strokeStyle = '#631212';
      g.lineWidth = 2 * scf;
      g.beginPath();
      g.arc(px(cxX), py(cxY), 16 * scf * cScale, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
      label('X', px(cxX), py(cxY + 1), { size: Math.round(16 * scf), color: '#fff', stroke: '#520c0c' });
    }
    addHit('close', cxX - 22, cxY - 22, 44, 44, close);

    // ---- Two Crisp Tabs: Perks & Challenges ----
    const tabs = [
      { key: 'perks', title: `Perks (${activeList.length}/${PERK_CATALOG.length})`, x: 28, w: 166, badge: 0 },
      { key: 'challenges', title: `Challenges (${claimedCount}/${challenges.length})`, x: 204, w: 192, badge: claimableCount },
    ];
    for (const t of tabs) {
      const isAct = activeTab === t.key;
      const hov = hoverId === `tab_${t.key}`;
      g.save();
      g.fillStyle = isAct ? '#ffe27a' : (hov ? '#ffffff' : '#e6eaef');
      g.strokeStyle = isAct ? '#b8680a' : '#b2bcc7';
      g.lineWidth = (isAct ? 2.4 : 1.4) * scf;
      g.beginPath();
      g.roundRect(px(t.x), py(74), t.w * scf, 32 * scf, 9 * scf);
      g.fill();
      g.stroke();
      g.restore();

      label(t.title, px(t.x + t.w / 2), py(91), {
        size: Math.round(13 * scf),
        color: isAct ? '#4a2304' : '#535c66',
        stroke: '#ffffff',
        strokeWidth: 2 * scf,
      });

      if (t.badge > 0) {
        g.save();
        g.fillStyle = '#38b532';
        g.strokeStyle = '#ffffff';
        g.lineWidth = 2 * scf;
        g.beginPath();
        g.arc(px(t.x + t.w - 6), py(78), 10 * scf, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.restore();
        label(String(t.badge), px(t.x + t.w - 6), py(79), {
          size: Math.round(10.5 * scf), color: '#ffffff', stroke: '#195416', strokeWidth: 2 * scf,
        });
      }

      addHit(`tab_${t.key}`, t.x, 74, t.w, 32, () => {
        activeTab = t.key;
      });
    }

    // Status summary right of tabs
    const statusRight = activeTab === 'perks'
      ? `Owned: ${ownedList.length} · Active: ${activeList.length}`
      : (claimableCount > 0 ? `${claimableCount} reward ready!` : `Completed: ${claimedCount}/${challenges.length}`);
    label(statusRight, px(MODAL_W - 28), py(91), {
      size: Math.round(12 * scf),
      align: 'right',
      color: claimableCount > 0 && activeTab === 'challenges' ? '#257d1f' : '#4a3520',
      stroke: '#ffffff',
      strokeWidth: 2 * scf,
    });

    // ---- Inner Neutral Container inside GenericPopup card ----
    g.save();
    g.fillStyle = 'rgba(225, 231, 238, 0.54)';
    g.strokeStyle = '#b9c3cf';
    g.lineWidth = 1.4 * scf;
    g.beginPath();
    g.roundRect(px(26), py(116), (MODAL_W - 52) * scf, 334 * scf, 10 * scf);
    g.fill();
    g.stroke();
    g.restore();

    if (activeTab === 'perks') {
      drawPerksTab(S, st, ownedList, activeList, scf, px, py, addHit);
    } else {
      drawChallengesTab(S, challenges, scf, px, py, addHit);
    }

    // ---- Footer / Toast ----
    const now = performance.now();
    const footMsg = now < toastUntil && toastText
      ? toastText
      : (activeTab === 'perks'
        ? 'Unlock passive restaurant perks with coins and toggle them anytime.'
        : 'Serve dishes, earn coins, clean messes & finish deliveries to claim rewards!');
    label(footMsg, px(MODAL_W / 2), py(474), {
      size: Math.round(12 * scf),
      color: now < toastUntil && toastText ? '#246b1e' : '#4a3520',
      stroke: '#ffffff',
      strokeWidth: 2 * scf,
      maxWidth: (MODAL_W - 56) * scf,
    });

    hits.unshift({ id: 'modal_bg', x: ox, y: oy, w: mw, h: mh, fn: () => {} });
  }

  function drawPerksTab(S, st, ownedList, activeList, scf, px, py, addHit) {
    const cardW = 172;
    const cardH = 148;
    const gapX = 14;
    const gapY = 14;
    const topRowCount = 3;
    const gy0 = 128;

    for (let i = 0; i < PERK_CATALOG.length; i++) {
      const p = PERK_CATALOG[i];
      const isTop = i < topRowCount;
      const row = isTop ? 0 : 1;
      const col = isTop ? i : (i - topRowCount);
      const rowCount = isTop ? topRowCount : (PERK_CATALOG.length - topRowCount);
      const rowW = rowCount * cardW + (rowCount - 1) * gapX;
      const cx = (MODAL_W - rowW) / 2 + col * (cardW + gapX);
      const cy = gy0 + row * (cardH + gapY);

      const isOwned = ownedList.includes(p.id);
      const isActive = activeList.includes(p.id);
      const canAfford = (Number(st.coins) || 0) >= p.cost;
      const hov = hoverId === `perk_${p.id}`;

      // Card body
      g.save();
      g.fillStyle = isActive ? '#f2ffe6' : (hov ? '#fffaf0' : '#ffffff');
      g.strokeStyle = isActive ? '#3c9e2d' : (hov ? '#d47f00' : '#bfc7d1');
      g.lineWidth = (isActive || hov ? 2.4 : 1.4) * scf;
      g.beginPath();
      g.roundRect(px(cx), py(cy), cardW * scf, cardH * scf, 10 * scf);
      g.fill();
      g.stroke();
      g.restore();

      // Subtle SWF base medallion
      if (sp.itemBtn && S) {
        g.save();
        g.globalAlpha = 0.16;
        S.drawFit(g, sp.itemBtn, px(cx + cardW / 2), py(cy + 34), 66 * scf, 50 * scf);
        g.restore();
      }

      // Perk icon from perk_asset (or fallback SWF icon)
      const iconSpr = sp.perks ? sp.perks[p.id] : null;
      if (iconSpr && S) {
        S.drawFit(g, iconSpr, px(cx + cardW / 2), py(cy + 34), 48 * scf, 44 * scf);
      } else {
        g.save();
        g.fillStyle = '#f3b749';
        g.strokeStyle = '#8b5723';
        g.lineWidth = 2 * scf;
        g.beginPath();
        g.arc(px(cx + cardW / 2), py(cy + 34), 19 * scf, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.restore();
        label(p.tag.slice(0, 2).toUpperCase(), px(cx + cardW / 2), py(cy + 35), {
          size: Math.round(13 * scf), color: '#ffffff', stroke: '#5a2806',
        });
      }

      // Active green checkmark badge (ButtonOk)
      if (isActive && sp.btnOk && S) {
        S.drawFit(g, sp.btnOk, px(cx + cardW - 18), py(cy + 18), 24 * scf, 24 * scf);
      }

      // Name & effect description
      label(p.name, px(cx + cardW / 2), py(cy + 71), {
        size: Math.round(13 * scf), color: '#3b2410', stroke: '#ffffff', strokeWidth: 2 * scf, maxWidth: (cardW - 14) * scf,
      });
      label(p.desc, px(cx + cardW / 2), py(cy + 90), {
        size: Math.round(10.5 * scf), color: '#5c554d', stroke: null, maxWidth: (cardW - 14) * scf,
      });

      // Action button
      const bx = cx + 12, by = cy + 107, bw = cardW - 24, bh = 28;
      g.save();
      const bGrad = g.createLinearGradient(px(bx), py(by), px(bx), py(by + bh));
      if (!isOwned) {
        if (canAfford) {
          bGrad.addColorStop(0, hov ? '#ffbc38' : '#f2a11c');
          bGrad.addColorStop(1, hov ? '#d97b07' : '#c96b05');
        } else {
          bGrad.addColorStop(0, '#b5ada0');
          bGrad.addColorStop(1, '#8f877a');
        }
      } else if (isActive) {
        bGrad.addColorStop(0, hov ? '#56d149' : '#40b834');
        bGrad.addColorStop(1, hov ? '#2b9422' : '#247f1c');
      } else {
        bGrad.addColorStop(0, hov ? '#cfa563' : '#b88d4c');
        bGrad.addColorStop(1, hov ? '#9e7436' : '#8a622a');
      }
      g.fillStyle = bGrad;
      g.strokeStyle = isActive ? '#175412' : (!isOwned && !canAfford ? '#5e584e' : '#693407');
      g.lineWidth = 1.6 * scf;
      g.beginPath();
      g.roundRect(px(bx), py(by), bw * scf, bh * scf, 8 * scf);
      g.fill();
      g.stroke();
      g.restore();

      if (!isOwned) {
        if (sp.cashIcon && S) S.drawFit(g, sp.cashIcon, px(bx + 20), py(by + bh / 2), 16 * scf, 16 * scf);
        label(`Buy ${fmtNum(p.cost)}`, px(bx + bw / 2 + 8), py(by + bh / 2 + 1), {
          size: Math.round(12 * scf), color: '#ffffff', stroke: canAfford ? '#5a2806' : '#423e38', strokeWidth: 2.2 * scf,
        });
      } else if (isActive) {
        if (sp.btnOk && S) S.drawFit(g, sp.btnOk, px(bx + 22), py(by + bh / 2), 18 * scf, 18 * scf);
        label('Active', px(bx + bw / 2 + 6), py(by + bh / 2 + 1), {
          size: Math.round(12.5 * scf), color: '#ffffff', stroke: '#13470f', strokeWidth: 2.2 * scf,
        });
      } else {
        label('Enable', px(bx + bw / 2), py(by + bh / 2 + 1), {
          size: Math.round(12.5 * scf), color: '#ffffff', stroke: '#4d2f0d', strokeWidth: 2.2 * scf,
        });
      }

      addHit(`perk_${p.id}`, cx, cy, cardW, cardH, () => onPerkAction(p));
    }
  }

  function drawChallengesTab(S, challenges, scf, px, py, addHit) {
    if (!challenges.length) {
      label('No active weekly challenges.', px(MODAL_W / 2), py(278), {
        size: Math.round(16 * scf), color: '#5c3c18', stroke: '#ffffff', strokeWidth: 2.4 * scf,
      });
      return;
    }

    const rowX = 36;
    const rowW = MODAL_W - 72;
    const rowH = 56;
    const gapY = 7;
    const y0 = 126;

    for (let i = 0; i < Math.min(5, challenges.length); i++) {
      const ch = challenges[i];
      const ry = y0 + i * (rowH + gapY);
      const tgt = Math.max(1, Number(ch.target) || 1);
      const prog = Math.min(tgt, Math.max(0, Number(ch.progress) || 0));
      const ratio = prog / tgt;
      const done = prog >= tgt;
      const canClaim = done && !ch.claimed;
      const hov = hoverId === `ch_${ch.id}`;

      // Row card
      g.save();
      g.fillStyle = ch.claimed ? '#ebedf0' : (canClaim ? (hov ? '#f2ffe6' : '#e8fad9') : '#ffffff');
      g.strokeStyle = ch.claimed ? '#b4bcc6' : (canClaim ? '#38a12b' : '#c4ccd6');
      g.lineWidth = (canClaim ? 2.4 : 1.4) * scf;
      g.beginPath();
      g.roundRect(px(rowX), py(ry), rowW * scf, rowH * scf, 9 * scf);
      g.fill();
      g.stroke();
      g.restore();

      // Left icon medallion
      g.save();
      g.fillStyle = '#eef2f6';
      g.strokeStyle = '#c4ccd6';
      g.lineWidth = 1.4 * scf;
      g.beginPath();
      g.arc(px(rowX + 28), py(ry + rowH / 2), 20 * scf, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();

      const chSpr = sp.challenges ? sp.challenges[ch.kind] : null;
      if (chSpr && S) {
        S.drawFit(g, chSpr, px(rowX + 28), py(ry + rowH / 2), 30 * scf, 30 * scf);
      }

      // Title
      label(ch.title || ch.id, px(rowX + 58), py(ry + 17), {
        size: Math.round(13 * scf), align: 'left', color: ch.claimed ? '#747d87' : '#3b2410',
        stroke: '#ffffff', strokeWidth: 2 * scf, maxWidth: 198 * scf,
      });

      // Reward readout (coins + GP)
      const rewX = rowX + 278;
      if (sp.cashIcon && S) S.drawFit(g, sp.cashIcon, px(rewX), py(ry + 17), 15 * scf, 15 * scf);
      label(`+${fmtNum(ch.rewardCoins)}`, px(rewX + 11), py(ry + 18), {
        size: Math.round(11.5 * scf), align: 'left', color: '#8a5005', stroke: '#ffffff', strokeWidth: 1.8 * scf,
      });
      if (sp.gpIcon && S) S.drawFit(g, sp.gpIcon, px(rewX + 74), py(ry + 17), 15 * scf, 15 * scf);
      label(`+${fmtNum(ch.rewardGp)} GP`, px(rewX + 85), py(ry + 18), {
        size: Math.round(11.5 * scf), align: 'left', color: '#1b6e82', stroke: '#ffffff', strokeWidth: 1.8 * scf,
      });

      // Golden progress bar
      const barX = rowX + 58;
      const barY = ry + 32;
      const barW = 350;
      const barH = 16;
      g.save();
      g.fillStyle = '#5c3918';
      g.strokeStyle = '#3d230c';
      g.lineWidth = 1.4 * scf;
      g.beginPath();
      g.roundRect(px(barX), py(barY), barW * scf, barH * scf, 8 * scf);
      g.fill();
      g.stroke();

      if (ratio > 0) {
        const fillW = Math.max(barH * 0.85, barW * ratio);
        const pGrad = g.createLinearGradient(px(barX), py(barY), px(barX), py(barY + barH));
        pGrad.addColorStop(0, '#fff08a');
        pGrad.addColorStop(0.5, '#f5ba18');
        pGrad.addColorStop(1, '#c97b04');
        g.fillStyle = pGrad;
        g.beginPath();
        g.roundRect(px(barX + 1), py(barY + 1), (Math.min(barW, fillW) - 2) * scf, (barH - 2) * scf, 7 * scf);
        g.fill();
      }
      g.restore();

      label(`${fmtNum(prog)} / ${fmtNum(tgt)}`, px(barX + barW / 2), py(barY + barH / 2 + 0.5), {
        size: Math.round(10.5 * scf), color: '#ffffff', stroke: '#3d2108', strokeWidth: 2.2 * scf,
      });

      // Claim / Status button
      const bx = rowX + rowW - 122;
      const by = ry + 12;
      const bw = 110;
      const bh = 32;

      g.save();
      if (canClaim) {
        const cGrad = g.createLinearGradient(px(bx), py(by), px(bx), py(by + bh));
        cGrad.addColorStop(0, hov ? '#63de54' : '#44c437');
        cGrad.addColorStop(1, hov ? '#2ca322' : '#23851a');
        g.fillStyle = cGrad;
        g.strokeStyle = '#155410';
      } else if (ch.claimed) {
        g.fillStyle = '#dfe3e8';
        g.strokeStyle = '#9aa3ad';
      } else {
        g.fillStyle = '#e8ecf0';
        g.strokeStyle = '#b4bec9';
      }
      g.lineWidth = 1.5 * scf;
      g.beginPath();
      g.roundRect(px(bx), py(by), bw * scf, bh * scf, 8 * scf);
      g.fill();
      g.stroke();
      g.restore();

      if (canClaim) {
        if (sp.btnOk && S) S.drawFit(g, sp.btnOk, px(bx + 20), py(by + bh / 2), 20 * scf, 20 * scf);
        label('Claim', px(bx + bw / 2 + 8), py(by + bh / 2 + 1), {
          size: Math.round(13 * scf), color: '#ffffff', stroke: '#13470f', strokeWidth: 2.4 * scf,
        });
        addHit(`ch_${ch.id}`, bx, by, bw, bh, () => onChallengeClaim(ch));
      } else if (ch.claimed) {
        if (sp.btnOk && S) {
          g.save();
          g.globalAlpha = 0.72;
          S.drawFit(g, sp.btnOk, px(bx + 18), py(by + bh / 2), 16 * scf, 16 * scf);
          g.restore();
        }
        label('Claimed', px(bx + bw / 2 + 7), py(by + bh / 2 + 1), {
          size: Math.round(11.5 * scf), color: '#56606b', stroke: '#ffffff', strokeWidth: 1.8 * scf,
        });
      } else {
        label(`${Math.round(ratio * 100)}%`, px(bx + bw / 2), py(by + bh / 2 + 1), {
          size: Math.round(12 * scf), color: '#5c6670', stroke: '#ffffff', strokeWidth: 1.8 * scf,
        });
      }
    }
  }

  function findHit(mx, my) {
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h) return h;
    }
    return null;
  }

  cv.addEventListener('pointermove', (e) => {
    if (!open) return;
    const r = cv.getBoundingClientRect();
    const h = findHit(e.clientX - r.left, e.clientY - r.top);
    hoverId = h && h.id !== 'modal_bg' ? h.id : null;
    cv.style.cursor = hoverId ? 'pointer' : 'default';
  });

  cv.addEventListener('click', (e) => {
    if (!open) return;
    e.stopPropagation();
    const r = cv.getBoundingClientRect();
    const h = findHit(e.clientX - r.left, e.clientY - r.top);
    if (!h) {
      close();
      return;
    }
    if (h.fn) h.fn();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      close();
    }
  });

  function openPanel(which) {
    activeTab = which === 'challenges' ? 'challenges' : 'perks';
    open = true;
    cv.style.display = 'block';
    ensureAssets();
    if (!rafId) rafId = requestAnimationFrame(drawFrame);
    document.dispatchEvent(new CustomEvent('rc-perks-state', { detail: { open: true, tab: activeTab } }));
  }

  function openChallenges() {
    openPanel('challenges');
  }

  function close() {
    open = false;
    hoverId = null;
    cv.style.display = 'none';
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    document.dispatchEvent(new CustomEvent('rc-perks-state', { detail: { open: false, tab: activeTab } }));
  }

  function isOpen() {
    return open;
  }

  window.RC_PERKS = {
    open: openPanel,
    openChallenges,
    close,
    isOpen,
  };
})();
