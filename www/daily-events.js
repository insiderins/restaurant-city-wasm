/* daily-events.js — Authentic SWF Canvas Daily Events & Celebration Modals.
 *
 * Renders Restaurant City's Daily Food Quiz (DailyQuizPopUp), Daily Ingredient
 * Giveaway, Recent Earnings (EarningsPopup), and Level Up Popup (LevelUpPopUp)
 * on a dedicated full-viewport canvas (<canvas id="rc-daily-cv">, z-index: 66)
 * using built-in SWF sprites via window.RC_SWF (game_asset, ingredient_asset,
 * indoor_asset) and Huggable font. Zero custom HTML/CSS modal chrome.
 *
 * Exposes:
 *   window.RC_DAILY = {
 *     openQuiz, openGiveaway, openEarnings, openLevelUp, close, isOpen, state
 *   }
 */
(function () {
  'use strict';

  const STREAK_KEY = 'rc.daily.streak.v1';
  const QUIZ_COINS_REWARD = 150;

  // 24 authentic Restaurant City food trivia questions extracted from remake/data/gamedata/quiz.raw
  const QUIZ_QUESTIONS = [
    {
      q: 'A tomato is a?',
      choices: ['Nut', 'Vegetable', 'Fruit'],
      correct: 2,
      image: 'Tomato',
    },
    {
      q: 'The Pizza originates from which country?',
      choices: ['Germany', 'America', 'Italy'],
      correct: 2,
      image: 'Pizza',
    },
    {
      q: 'Which of these fruits were originally called Chinese Gooseberry?',
      choices: ['Kiwi fruit', 'Mango', 'Pomegranate'],
      correct: 0,
      image: 'Kiwi',
      choiceImages: ['Kiwi', 'Mango', 'Pomegranate'],
    },
    {
      q: 'Granny Smith apples are?',
      choices: ['Red', 'Green', 'Yellow'],
      correct: 1,
      image: 'AppleGreen',
      choiceImages: ['Apple', 'AppleGreen', 'AppleYellow'],
    },
    {
      q: 'The tuna is a?',
      choices: ['Freshwater fish', 'Salt water fish', "80's pop group"],
      correct: 1,
      image: 'Fish',
    },
    {
      q: 'Chilli is a?',
      choices: ['Fruit', 'Vegetable', "80's pop group"],
      correct: 0,
      image: 'Chili',
    },
    {
      q: 'A coconut is a?',
      choices: ['Root', 'Fruit', 'Vegetable'],
      correct: 1,
      image: 'Coconut',
    },
    {
      q: 'Which of these chillies is the spiciest?',
      choices: ['Red Savina Pepper', 'Jalapeno Pepper', 'Naga Jolokia Pepper'],
      correct: 2,
      image: 'Chili',
    },
    {
      q: 'Saffron is a?',
      choices: ['Spice', 'Fruit', 'Vegetable'],
      correct: 0,
      image: 'Saffron',
    },
    {
      q: 'Ratatouille is a?',
      choices: ['Poultry dish', 'Seafood dish', 'Vegetarian dish'],
      correct: 2,
      image: 'Salad',
      choiceImages: ['Chicken', 'Fish', 'Salad'],
    },
    {
      q: 'The main ingredient in ratatouille is?',
      choices: ['Potatoes', 'Tomatoes', 'Carrots'],
      correct: 1,
      image: 'Tomato',
      choiceImages: ['Potato', 'Tomato', 'Carrot'],
    },
    {
      q: 'What color is tuna meat?',
      choices: ['White', 'Yellow', 'Pink'],
      correct: 2,
      image: 'Fish',
    },
    {
      q: 'The sirloin is found where on the cow?',
      choices: ['Front', 'Mid', 'Back'],
      correct: 1,
      image: 'BeefB',
      choiceImages: ['BeefA', 'BeefB', 'BeefC'],
    },
    {
      q: 'To blanch a vegetable, means to?',
      choices: ['Slice it really thinly', 'Fry it over low heat', 'Boil and cool off quickly'],
      correct: 2,
      image: 'Pot',
      choiceImages: ['Knife', 'FryingPan', 'Pot'],
    },
    {
      q: 'To saute a dish, means to?',
      choices: ['Fry quickly in hot pan', 'Boil in hot water', 'Add final touches'],
      correct: 0,
      image: 'FryingPan',
      choiceImages: ['FryingPan', 'Pot', 'FinalTouch'],
    },
    {
      q: 'Wasabi is made from a type of Japanese?',
      choices: ['Cabbage', 'Horseradish', 'PepperFruit'],
      correct: 1,
      image: 'Wasabi',
    },
    {
      q: 'Raisins are dried?',
      choices: ['Dates', 'Plums', 'Grapes'],
      correct: 2,
      image: 'Raisins',
      choiceImages: ['DateFruit', 'Plum', 'Grapes'],
    },
    {
      q: 'Prunes are dried?',
      choices: ['Dates', 'Grapes', 'Plums'],
      correct: 2,
      image: 'Plum',
      choiceImages: ['DateFruit', 'Grapes', 'Plum'],
    },
    {
      q: 'In which restaurant would you typically find sushi?',
      choices: ['Chinese', 'Korean', 'Japanese'],
      correct: 2,
      image: 'SushiIcon',
    },
    {
      q: 'What is a Calzone?',
      choices: ['A turnover made of pizza dough', 'A Swedish casserole dish', 'A Risotto with squid'],
      correct: 0,
      image: 'Pizza',
      choiceImages: ['Pizza', 'Beef', 'Rice'],
    },
    {
      q: 'Kimchi is a Korean dish made of fermented?',
      choices: ['Fish', 'Vegetables', 'Grain'],
      correct: 1,
      image: 'Salad',
      choiceImages: ['Fish', 'Salad', 'Flour'],
    },
    {
      q: 'To proof dough means to?',
      choices: ['Check if is the right consistency', 'Knead in thoroughly', 'Allow it to rise'],
      correct: 2,
      image: 'Bread',
    },
    {
      q: 'What is chocolate bloom?',
      choices: ['A type of sugar rush', 'The flower on the cocoa tree', 'Cocoa fat or sugar'],
      correct: 2,
      image: 'Chocolate',
    },
    {
      q: 'What is the main ingredient of Tofu?',
      choices: ['Fish', 'Soybeans', 'Cabbage'],
      correct: 1,
      image: 'Beans',
      choiceImages: ['Fish', 'Beans', 'Salad'],
    },
  ];

  const FALLBACK_FRESH_INGREDIENTS = [
    'Tomato', 'Basil', 'Cheese', 'Egg', 'Salad', 'Onion',
    'Garlic', 'Carrot', 'Lemon', 'Mushroom', 'Milk', 'Rice',
    'Potato', 'Chicken', 'Fish', 'Apple', 'Ice', 'Bread',
  ];

  const ingClassMap = new Map([
    ['sweetcorn', 'SweetCorn'],
    ['water', 'WaterIngredient'],
    ['tealeaves', 'Tealeaves'],
    ['bayleaf', 'BayLeaf'],
    ['coffeebeans', 'CoffeeBeans'],
    ['datefruit', 'DateFruit'],
    ['dragonfruit', 'DragonFruit'],
    ['icecream', 'IceCream'],
    ['sushiicon', 'SushiIcon'],
  ]);

  // ---- Dedicated Full-Viewport Canvas (#rc-daily-cv, z-index: 66) ----
  const cv = document.createElement('canvas');
  cv.id = 'rc-daily-cv';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:66;display:none;pointer-events:auto;';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');

  let W = 1, H = 1, DPR = 1;
  let rafId = 0;
  let hits = [];
  let hoverId = null;

  const state = {
    open: false,
    mode: null, // 'quiz' | 'giveaway' | 'earnings' | 'levelup'
    quizIndex: 0,
    quizSelected: -1, // -1 = unanswered, 0..2 = chosen index
    quizCorrectCount: 0,
    quizTotalAnswered: 0,
    quizRewardIngredient: null,
    streak: 1,
    giveawayClaimed: false,
    earnings: { coins: 0, gp: 0 },
    levelUp: null,
    openedAt: 0,
    questionsCount: QUIZ_QUESTIONS.length,
  };

  let sp = {};
  let assetsReady = false;
  let assetsLoading = null;
  let lastObservedLevel = null;

  function sim() {
    return window.RC_SIM && window.RC_SIM.sim;
  }

  function saveSim() {
    try {
      if (window.RC_SIM && typeof window.RC_SIM.save === 'function') {
        window.RC_SIM.save();
      }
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
    try {
      if (window.RC_PANEL_KIT && typeof window.RC_PANEL_KIT.toast === 'function') {
        window.RC_PANEL_KIT.toast(String(msg || ''));
      }
    } catch (e) {}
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

  function todayStamp() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function daysBetween(a, b) {
    if (!a || !b) return 999;
    const da = new Date(`${a}T00:00:00`);
    const db = new Date(`${b}T00:00:00`);
    const diff = Math.round((db.getTime() - da.getTime()) / 86400000);
    return Number.isFinite(diff) ? diff : 999;
  }

  function loadStreakInfo() {
    const today = todayStamp();
    try {
      const raw = localStorage.getItem(STREAK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.streak === 'number') {
          const diff = daysBetween(parsed.lastDate, today);
          if (diff === 0) {
            return { streak: Math.max(1, parsed.streak), claimedToday: !!parsed.claimed, lastDate: today };
          }
          if (diff === 1) {
            return { streak: Math.max(1, parsed.streak + 1), claimedToday: false, lastDate: today };
          }
        }
      }
    } catch (e) {}
    return { streak: 1, claimedToday: false, lastDate: today };
  }

  function saveStreakInfo(streak, claimed) {
    try {
      localStorage.setItem(STREAK_KEY, JSON.stringify({
        streak: Math.max(1, Number(streak) || 1),
        lastDate: todayStamp(),
        claimed: !!claimed,
      }));
    } catch (e) {}
  }

  function pickRandomFreshIngredient(exclude) {
    const poolRaw = (window.RC_ING || (window.RRC && window.RRC.ING)) || [];
    const names = poolRaw.length
      ? poolRaw.map((e) => String(Array.isArray(e) ? e[0] : e)).filter(Boolean)
      : FALLBACK_FRESH_INGREDIENTS;
    const filtered = exclude ? names.filter((n) => !exclude.includes(n)) : names;
    const list = filtered.length ? filtered : FALLBACK_FRESH_INGREDIENTS;
    return list[Math.floor(Math.random() * list.length)];
  }

  function grantIngredient(name, qty) {
    const s = sim();
    const n = String(name || 'Tomato');
    const q = Math.max(1, Math.round(Number(qty) || 1));
    if (!s || !s.state) return false;
    if (!s.state.ingredients || typeof s.state.ingredients !== 'object') {
      s.state.ingredients = {};
    }
    s.state.ingredients[n] = (Number(s.state.ingredients[n]) || 0) + q;
    return true;
  }

  function grantCoins(amount, reason) {
    const s = sim();
    const a = Math.round(Number(amount) || 0);
    if (!s || !s.state || a <= 0) return false;
    s.state.coins = (Number(s.state.coins) || 0) + a;
    if (typeof s.emit === 'function') {
      s.emit('coins', { coins: s.state.coins, amount: a, reason: reason || 'daily' });
    }
    return true;
  }

  // ---- SWF Asset Loading ----
  async function ensureAssets() {
    if (assetsReady) return true;
    if (assetsLoading) return assetsLoading;
    assetsLoading = (async () => {
      if (!window.RC_SWF) return false;
      try {
        await window.RC_SWF.ensureLibs(['game_asset', 'ingredient_asset', 'indoor_asset']);
        const S = window.RC_SWF;
        sp = {
          btnCancel: S.sprite('ButtonCancel', 0, 1.3, 256),
          btnAccept: S.sprite('ButtonOk', 0, 1.3, 256) || S.sprite('ButtonOk', 0, 1.3, 256),
          quizIcon: S.sprite('Quiz', 0, 1.3, 256),
          quizAns1: null,
          quizAns2: null,
          quizAns3: null,
          quizBox: S.sprite('QuizAnswerBox', 0, 1.2, 256),
          correctIcon: S.sprite('CorrectIconAnim', 11, 1.2, 256) || S.sprite('CorrectIconAnim', 0, 1.2, 256),
          incorrectIcon: S.sprite('IncorrectIconAnim', 11, 1.2, 256) || S.sprite('IncorrectIconAnim', 0, 1.2, 256),
          seller: S.sprite('game_asset:2029', 0, 1.4, 512) || S.sprite('IngredientSeller', 0, 1.4, 512),
          cashIcon: S.sprite('CashIcon', 0, 1.3, 256) || S.sprite('CoinRewardIcon', 0, 1.3, 256),
          cookIcon: S.sprite('CookIcon', 0, 1.3, 256) || S.sprite('GourmetPointAsset', 0, 1.3, 256),
          levelUpIcon: S.sprite('LevelUpIcons', 0, 1.3, 256) || S.sprite('ButtonLevelUp', 0, 1.3, 256),
          menuIcon: S.sprite('ButtonMenuBase', 0, 1.2, 256) || S.sprite('ButtonMenuMain', 0, 1.2, 256),
          arrowR: S.sprite('ArrowRight', 0, 1.2, 256),
          awardsIcon: S.sprite('ButtonAwards', 0, 1.2, 256),
        };
        try {
          const lib = await S.getLib('ingredient_asset');
          for (const k of Object.keys(lib.classes || {})) ingClassMap.set(k.toLowerCase(), k);
          for (const k of Object.keys(lib.exports || {})) {
            if (!ingClassMap.has(k.toLowerCase())) ingClassMap.set(k.toLowerCase(), k);
          }
          ingClassMap.set('water', 'WaterIngredient');
        } catch (e) {}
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

  function ingSprite(name) {
    const S = window.RC_SWF;
    if (!S || !name) return null;
    const raw = String(name);
    const clean = raw.replace(/[^a-zA-Z0-9]/g, '');
    const lower = clean.toLowerCase();
    const mapped = ingClassMap.get(lower) || ingClassMap.get(lower.replace(/s$/, '')) || null;
    if (mapped) {
      const s = S.sprite(mapped, 0, 1.35, 256);
      if (s) return s;
    }
    return S.sprite(clean, 0, 1.35, 256)
      || S.sprite(clean.replace(/s$/, ''), 0, 1.35, 256)
      || S.sprite(raw, 0, 1.35, 256);
  }

  // ---- Shared Canvas Drawing Primitives ----
  function addHit(x, y, w, h, id, onClick) {
    hits.push({ x, y, w, h, id, onClick });
  }

  function formatNumber(n) {
    const v = Math.round(Number(n) || 0);
    return v.toLocaleString('en-US');
  }

  function drawSwirl(ctx, x, y, sc, flip, color) {
    ctx.save();
    ctx.translate(x, y);
    if (flip) ctx.scale(-1, 1);
    ctx.strokeStyle = color || '#ffffff';
    ctx.lineWidth = 3.0 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 8 * sc);
    ctx.bezierCurveTo(10 * sc, -6 * sc, 26 * sc, -8 * sc, 28 * sc, 5 * sc);
    ctx.bezierCurveTo(30 * sc, 15 * sc, 17 * sc, 17 * sc, 15 * sc, 8 * sc);
    ctx.stroke();
    ctx.fillStyle = color || '#ffffff';
    ctx.beginPath();
    ctx.arc(36 * sc, -2 * sc, 2.2 * sc, 0, Math.PI * 2);
    ctx.arc(44 * sc, -6 * sc, 1.6 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCornerSwirl(ctx, x, y, sc, flipX, flipY, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    ctx.strokeStyle = color || '#f39a34';
    ctx.lineWidth = 2.4 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 16 * sc);
    ctx.bezierCurveTo(0, 2 * sc, 8 * sc, 0, 18 * sc, 0);
    ctx.bezierCurveTo(24 * sc, 0, 26 * sc, 7 * sc, 20 * sc, 9 * sc);
    ctx.bezierCurveTo(15 * sc, 11 * sc, 13 * sc, 6 * sc, 16 * sc, 4 * sc);
    ctx.stroke();
    ctx.fillStyle = color || '#f39a34';
    ctx.beginPath();
    ctx.arc(6 * sc, 20 * sc, 2.1 * sc, 0, Math.PI * 2);
    ctx.arc(28 * sc, 4 * sc, 1.8 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCloseButton(ctx, S, cx, cy, sc, id, onClick) {
    const hover = hoverId === id ? 1.08 : 1.0;
    if (sp.btnCancel) {
      S.drawFit(ctx, sp.btnCancel, cx, cy, 46 * sc * hover, 46 * sc * hover);
    } else {
      ctx.save();
      ctx.fillStyle = '#d9322c';
      ctx.strokeStyle = '#631411';
      ctx.lineWidth = 2.4 * sc;
      ctx.beginPath();
      ctx.roundRect(cx - 20 * sc * hover, cy - 20 * sc * hover, 40 * sc * hover, 40 * sc * hover, 8 * sc);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      S.text(ctx, 'X', cx, cy + 1 * sc, { size: Math.round(21 * sc), color: '#ffffff', stroke: '#4d0d0b' });
    }
    addHit(cx - 24 * sc, cy - 24 * sc, 48 * sc, 48 * sc, id, onClick);
  }

  function drawAcceptButton(ctx, S, cx, cy, sc, id, onClick, size = 54) {
    const hover = hoverId === id ? 1.08 : 1.0;
    const sz = size * sc * hover;
    if (sp.btnAccept) {
      S.drawFit(ctx, sp.btnAccept, cx, cy, sz, sz);
    } else {
      const half = sz * 0.44;
      ctx.save();
      ctx.fillStyle = '#5fc229';
      ctx.strokeStyle = '#295b10';
      ctx.lineWidth = 2.6 * sc;
      ctx.beginPath();
      ctx.roundRect(cx - half, cy - half, half * 2, half * 2, 10 * sc);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.6 * sc;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - half * 0.48, cy + half * 0.04);
      ctx.lineTo(cx - half * 0.1, cy + half * 0.44);
      ctx.lineTo(cx + half * 0.54, cy - half * 0.4);
      ctx.stroke();
      ctx.restore();
    }
    const hitHalf = (size * sc) / 2 + 4 * sc;
    addHit(cx - hitHalf, cy - hitHalf, hitHalf * 2, hitHalf * 2, id, onClick);
  }

  function wrapLines(ctx, text, maxW, fontSpec) {
    ctx.save();
    ctx.font = fontSpec;
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width > maxW && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    ctx.restore();
    return lines;
  }

  function drawOrangeMenuBadge(ctx, cx, cy, sc) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 8 * sc;
    ctx.shadowOffsetY = 3 * sc;
    const grad = ctx.createLinearGradient(cx, cy - 26 * sc, cx, cy + 26 * sc);
    grad.addColorStop(0, '#ffae38');
    grad.addColorStop(1, '#e87612');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.2 * sc;
    ctx.beginPath();
    ctx.arc(cx, cy, 26 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = '#b95308';
    ctx.lineWidth = 1.8 * sc;
    ctx.beginPath();
    ctx.arc(cx, cy, 26 * sc, 0, Math.PI * 2);
    ctx.stroke();

    // Stylized white cloche / menu plate emblem inside orange circle
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy + 3 * sc, 12.5 * sc, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy - 11 * sc, 3 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - 15 * sc, cy + 5 * sc, 30 * sc, 3.4 * sc);
    ctx.restore();
  }

  function drawAppleSilhouette(ctx, cx, cy, sc) {
    ctx.save();
    ctx.translate(cx, cy);
    // Soft warm grey/orange silhouette matching Day 3+ mystery apple card
    ctx.fillStyle = '#c9bfb5';
    ctx.beginPath();
    ctx.moveTo(0, -14 * sc);
    ctx.bezierCurveTo(10 * sc, -22 * sc, 24 * sc, -14 * sc, 22 * sc, 2 * sc);
    ctx.bezierCurveTo(20 * sc, 18 * sc, 8 * sc, 24 * sc, 0, 19 * sc);
    ctx.bezierCurveTo(-8 * sc, 24 * sc, -20 * sc, 18 * sc, -22 * sc, 2 * sc);
    ctx.bezierCurveTo(-24 * sc, -14 * sc, -10 * sc, -22 * sc, 0, -14 * sc);
    ctx.closePath();
    ctx.fill();

    // Stem & leaf
    ctx.strokeStyle = '#a89c90';
    ctx.lineWidth = 2.6 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -14 * sc);
    ctx.quadraticCurveTo(2 * sc, -23 * sc, 6 * sc, -25 * sc);
    ctx.stroke();

    ctx.fillStyle = '#b7aca0';
    ctx.beginPath();
    ctx.ellipse(9 * sc, -20 * sc, 7 * sc, 3.6 * sc, -0.45, 0, Math.PI * 2);
    ctx.fill();

    // Question mark overlay
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(20 * sc)}px "Huggable","Trebuchet MS",sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 3 * sc);
    ctx.restore();
  }

  function drawChefHatEmblem(ctx, cx, cy, sc) {
    ctx.save();
    ctx.fillStyle = '#f8f8f8';
    ctx.strokeStyle = '#4c3b2a';
    ctx.lineWidth = 2.2 * sc;
    ctx.beginPath();
    ctx.arc(cx - 11 * sc, cy - 5 * sc, 9 * sc, 0, Math.PI * 2);
    ctx.arc(cx, cy - 11 * sc, 11 * sc, 0, Math.PI * 2);
    ctx.arc(cx + 11 * sc, cy - 5 * sc, 9 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 12 * sc, cy - 4 * sc, 24 * sc, 15 * sc);
    ctx.strokeRect(cx - 12 * sc, cy - 4 * sc, 24 * sc, 15 * sc);
    ctx.fillStyle = '#f2b830';
    ctx.fillRect(cx - 12 * sc, cy + 6 * sc, 24 * sc, 5 * sc);
    ctx.restore();
  }

  // ---- Modal 1: Daily Food Quiz (DailyQuizPopUp) ----
  function answerQuiz(choiceIdx) {
    if (state.quizSelected !== -1) return;
    const q = QUIZ_QUESTIONS[state.quizIndex % QUIZ_QUESTIONS.length];
    state.quizSelected = choiceIdx;
    state.quizTotalAnswered += 1;

    if (choiceIdx === q.correct) {
      state.quizCorrectCount += 1;
      const rewardIng = pickRandomFreshIngredient();
      state.quizRewardIngredient = rewardIng;
      grantCoins(QUIZ_COINS_REWARD, 'quiz');
      grantIngredient(rewardIng, 1);
      saveSim();
      playSfx('SfxCash');
      showToast(`Correct! +${QUIZ_COINS_REWARD} coins & +1 ${rewardIng}`);
      document.dispatchEvent(new CustomEvent('rc-daily-quiz-answer', {
        detail: { correct: true, coins: QUIZ_COINS_REWARD, ingredient: rewardIng, questionIndex: state.quizIndex },
      }));
    } else {
      state.quizRewardIngredient = null;
      document.dispatchEvent(new CustomEvent('rc-daily-quiz-answer', {
        detail: { correct: false, coins: 0, ingredient: null, questionIndex: state.quizIndex },
      }));
    }
  }

  function nextQuizQuestion() {
    state.quizIndex = (state.quizIndex + 1) % QUIZ_QUESTIONS.length;
    state.quizSelected = -1;
    state.quizRewardIngredient = null;
  }

  function renderQuiz(ctx, S) {
    const sc = Math.min(1.08, Math.max(0.56, Math.min((W - 44) / 576, (H - 52) / 440)));
    const mw = 576 * sc;
    const mh = 440 * sc;
    const mx = (W - mw) / 2;
    const my = (H - mh) / 2;

    addHit(0, 0, W, H, 'backdrop', close);
    addHit(mx, my, mw, mh, 'modal_body', () => {});

    // Outer card shell
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = 20 * sc;
    ctx.shadowOffsetY = 7 * sc;
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 18 * sc);
    ctx.fill();
    ctx.restore();

    // Red & Gold Quiz Header Banner
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 18 * sc);
    ctx.clip();

    const hGrad = ctx.createLinearGradient(mx, my, mx, my + 84 * sc);
    hGrad.addColorStop(0, '#e5394d');
    hGrad.addColorStop(1, '#b81d30');
    ctx.fillStyle = hGrad;
    ctx.fillRect(mx, my, mw, 82 * sc);

    // Gold trim strip beneath header
    ctx.fillStyle = '#f5c23b';
    ctx.fillRect(mx, my + 78 * sc, mw, 6 * sc);

    // Ornamental header swirls
    drawSwirl(ctx, mx + 18 * sc, my + 58 * sc, sc * 0.85, false, 'rgba(255,240,190,0.65)');
    drawSwirl(ctx, mx + mw - 18 * sc, my + 58 * sc, sc * 0.85, true, 'rgba(255,240,190,0.65)');
    ctx.restore();

    // Crisp gold-brown outer border
    ctx.save();
    ctx.strokeStyle = '#c9881c';
    ctx.lineWidth = 3.2 * sc;
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 18 * sc);
    ctx.stroke();
    ctx.restore();

    // Top-left Quiz icon
    if (sp.quizIcon) {
      S.drawFit(ctx, sp.quizIcon, mx + 48 * sc, my + 40 * sc, 64 * sc, 58 * sc);
    }

    // Header Title + progress pill
    S.text(ctx, 'Daily Food Quiz', mx + mw / 2, my + 34 * sc, {
      size: Math.round(25 * sc),
      color: '#ffe873',
      stroke: '#59111a',
      strokeWidth: Math.max(3.2, 4.8 * sc),
    });
    S.text(ctx, `Question ${(state.quizIndex % QUIZ_QUESTIONS.length) + 1} of ${QUIZ_QUESTIONS.length}  •  Score: ${state.quizCorrectCount}`, mx + mw / 2, my + 62 * sc, {
      size: Math.round(12.5 * sc),
      color: '#ffffff',
      stroke: '#59111a',
      strokeWidth: Math.max(2.2, 2.8 * sc),
    });

    // Red X close button
    drawCloseButton(ctx, S, mx + mw - 36 * sc, my + 38 * sc, sc, 'quiz_close', close);

    const q = QUIZ_QUESTIONS[state.quizIndex % QUIZ_QUESTIONS.length];

    // Question Box
    const qx = mx + 24 * sc;
    const qy = my + 98 * sc;
    const qw = mw - 48 * sc;
    const qh = 86 * sc;

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#e5cfa4';
    ctx.lineWidth = 2.2 * sc;
    ctx.beginPath();
    ctx.roundRect(qx, qy, qw, qh, 12 * sc);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Optional ingredient sprite box on left of question
    const qSpr = ingSprite(q.image);
    let textX = qx + 20 * sc;
    let textW = qw - 40 * sc;
    if (qSpr) {
      const boxCx = qx + 48 * sc;
      const boxCy = qy + qh / 2;
      if (sp.quizBox) {
        S.drawFit(ctx, sp.quizBox, boxCx, boxCy, 66 * sc, 66 * sc);
      } else {
        ctx.save();
        ctx.fillStyle = '#fff4da';
        ctx.strokeStyle = '#e3b859';
        ctx.lineWidth = 1.8 * sc;
        ctx.beginPath();
        ctx.roundRect(boxCx - 31 * sc, boxCy - 31 * sc, 62 * sc, 62 * sc, 10 * sc);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      S.drawFit(ctx, qSpr, boxCx, boxCy, 50 * sc, 50 * sc);
      textX = qx + 92 * sc;
      textW = qw - 108 * sc;
    }

    const qFontSize = Math.round(17 * sc);
    const qFont = `bold ${qFontSize}px "Huggable","Fontdinerdotcom Huggable","Trebuchet MS",sans-serif`;
    const qLines = wrapLines(ctx, q.q, textW, qFont);
    const lineH = 22 * sc;
    const startY = qy + qh / 2 - ((qLines.length - 1) * lineH) / 2;
    for (let i = 0; i < qLines.length; i++) {
      S.text(ctx, qLines[i], textX, startY + i * lineH, {
        size: qFontSize,
        color: '#4c2c16',
        stroke: null,
        align: 'left',
      });
    }

    // 3 Clickable Answer Buttons (QuizAnswer01..03 + SWF rounded cards)
    const ansSprites = [sp.quizAns1, sp.quizAns2, sp.quizAns3];
    const letters = ['A', 'B', 'C'];
    const btnX = mx + 28 * sc;
    const btnW = mw - 56 * sc;
    const btnH = 52 * sc;
    const btnGap = 11 * sc;
    const btnY0 = qy + qh + 16 * sc;
    const answered = state.quizSelected !== -1;

    for (let i = 0; i < 3; i++) {
      const by = btnY0 + i * (btnH + btnGap);
      const hid = `quiz_ans_${i}`;
      const isHov = !answered && hoverId === hid;
      const isChosen = state.quizSelected === i;
      const isCorrect = i === q.correct;

      let bg = isHov ? '#fff2cc' : '#f4efe6';
      let border = isHov ? '#e59c1d' : '#c9bda8';
      let textColor = '#3f2a18';
      if (answered) {
        if (isCorrect) {
          bg = '#dcf7c8';
          border = '#4ea623';
          textColor = '#1e500a';
        } else if (isChosen) {
          bg = '#ffd9d9';
          border = '#d9322c';
          textColor = '#7d1310';
        } else {
          bg = '#f2f0ec';
          border = '#d4cec4';
          textColor = '#8a8277';
        }
      }

      ctx.save();
      ctx.fillStyle = bg;
      ctx.strokeStyle = border;
      ctx.lineWidth = (isHov || (answered && (isCorrect || isChosen)) ? 2.8 : 2.0) * sc;
      ctx.beginPath();
      ctx.roundRect(btnX, by, btnW, btnH, 12 * sc);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // SWF QuizAnswer01..03 badge on left
      const badgeCx = btnX + 30 * sc;
      const badgeCy = by + btnH / 2;
      if (ansSprites[i]) {
        S.drawFit(ctx, ansSprites[i], badgeCx, badgeCy, 36 * sc, 36 * sc);
      } else {
        ctx.save();
        ctx.fillStyle = answered && isCorrect ? '#58b32b' : (answered && isChosen ? '#d9322c' : '#e8931a');
        ctx.strokeStyle = '#5c360b';
        ctx.lineWidth = 1.8 * sc;
        ctx.beginPath();
        ctx.arc(badgeCx, badgeCy, 15 * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        S.text(ctx, letters[i], badgeCx, badgeCy + 1 * sc, { size: Math.round(14 * sc), color: '#ffffff', stroke: '#4a2806' });
      }

      // Optional per-choice ingredient sprite
      let labelX = btnX + 60 * sc;
      const choiceImgName = q.choiceImages && q.choiceImages[i];
      const cSpr = choiceImgName ? ingSprite(choiceImgName) : null;
      if (cSpr) {
        S.drawFit(ctx, cSpr, btnX + 74 * sc, badgeCy, 34 * sc, 34 * sc);
        labelX = btnX + 102 * sc;
      }

      // Choice text
      S.text(ctx, q.choices[i], labelX, badgeCy + 1 * sc, {
        size: Math.round(15.5 * sc),
        font: '"Myriad Pro","Trebuchet MS",sans-serif',
        color: textColor,
        stroke: null,
        bold: true,
        align: 'left',
        maxWidth: btnW - (labelX - btnX) - 52 * sc,
      });

      // Correct / Wrong indicator icon on right
      if (answered && (isCorrect || isChosen)) {
        const icX = btnX + btnW - 28 * sc;
        if (isCorrect && sp.correctIcon) {
          S.drawFit(ctx, sp.correctIcon, icX, badgeCy, 30 * sc, 30 * sc);
        } else if (!isCorrect && isChosen && sp.incorrectIcon) {
          S.drawFit(ctx, sp.incorrectIcon, icX, badgeCy, 30 * sc, 30 * sc);
        } else {
          S.text(ctx, isCorrect ? '✓' : '✕', icX, badgeCy, {
            size: Math.round(20 * sc),
            color: isCorrect ? '#3d9918' : '#d9322c',
            stroke: null,
            bold: true,
          });
        }
      }

      if (!answered) {
        addHit(btnX, by, btnW, btnH, hid, () => answerQuiz(i));
      }
    }

    // Bottom Feedback & Next Question Bar
    const footY = my + mh - 36 * sc;
    if (!answered) {
      if (sp.cashIcon) S.drawFit(ctx, sp.cashIcon, mx + 126 * sc, footY, 26 * sc, 26 * sc);
      S.text(ctx, `Reward: +${QUIZ_COINS_REWARD} Coins & +1 Fresh Ingredient!`, mx + mw / 2 + 12 * sc, footY, {
        size: Math.round(13.5 * sc),
        color: '#8c5a18',
        stroke: null,
        bold: true,
      });
    } else {
      const won = state.quizSelected === q.correct;
      if (won) {
        const rSpr = ingSprite(state.quizRewardIngredient);
        if (sp.cashIcon) S.drawFit(ctx, sp.cashIcon, mx + 44 * sc, footY, 28 * sc, 28 * sc);
        if (rSpr) S.drawFit(ctx, rSpr, mx + 74 * sc, footY, 28 * sc, 28 * sc);
        S.text(ctx, `Correct! +${QUIZ_COINS_REWARD} coins & +1 ${state.quizRewardIngredient || 'Ingredient'}`, mx + 96 * sc, footY, {
          size: Math.round(14 * sc),
          color: '#2e7d12',
          stroke: null,
          bold: true,
          align: 'left',
          maxWidth: mw - 260 * sc,
        });
      } else {
        S.text(ctx, `Answer: ${q.choices[q.correct]}`, mx + 34 * sc, footY, {
          size: Math.round(14 * sc),
          color: '#b82520',
          stroke: null,
          bold: true,
          align: 'left',
          maxWidth: mw - 205 * sc,
        });
      }

      // Next Question Button
      const nx = mx + mw - 152 * sc;
      const ny = footY - 18 * sc;
      const nw = 126 * sc;
      const nh = 36 * sc;
      const nhov = hoverId === 'quiz_next';
      ctx.save();
      ctx.fillStyle = nhov ? '#6ad133' : '#58b824';
      ctx.strokeStyle = '#295b10';
      ctx.lineWidth = 2.2 * sc;
      ctx.beginPath();
      ctx.roundRect(nx, ny, nw, nh, 10 * sc);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      S.text(ctx, 'Next Quiz', nx + nw / 2, footY + 1 * sc, {
        size: Math.round(14 * sc),
        color: '#ffffff',
        stroke: '#1d450a',
      });
      addHit(nx, ny, nw, nh, 'quiz_next', nextQuizQuestion);
    }
  }

  // ---- Modal 2: Daily Ingredient Giveaway (1:1 Screenshot 14.30.03.jpg) ----
  function claimGiveaway() {
    const streak = Math.max(1, state.streak || 1);
    const granted = [];
    // Day 1: Tomato, Day 2: Ice, Day 3+: extra random fresh ingredients
    grantIngredient('Tomato', 1);
    granted.push('Tomato');
    if (streak >= 2) {
      grantIngredient('Ice', 1);
      granted.push('Ice');
    }
    const extras = Math.min(3, Math.max(0, streak - 2));
    for (let i = 0; i < extras; i++) {
      const ing = pickRandomFreshIngredient(granted);
      grantIngredient(ing, 1);
      granted.push(ing);
    }
    saveSim();
    saveStreakInfo(streak, true);
    state.giveawayClaimed = true;
    playSfx('SfxGift');
    showToast(`Claimed Daily Giveaway: ${granted.map((x) => `+1 ${x}`).join(', ')}`);
    document.dispatchEvent(new CustomEvent('rc-daily-giveaway-claim', {
      detail: { streak, ingredients: granted },
    }));
    close();
  }

  function renderGiveaway(ctx, S) {
    const sc = Math.min(1.08, Math.max(0.56, Math.min((W - 44) / 564, (H - 64) / 396)));
    const mw = 564 * sc;
    const mh = 372 * sc;
    const mx = (W - mw) / 2;
    const my = (H - mh) / 2 + 12 * sc;

    addHit(0, 0, W, H, 'backdrop', close);
    addHit(mx, my, mw, mh, 'modal_body', () => {});

    // Warm orange-bordered white card
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.34)';
    ctx.shadowBlur = 18 * sc;
    ctx.shadowOffsetY = 6 * sc;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 18 * sc);
    ctx.fill();
    ctx.restore();

    // Warm orange outer border + subtle inner cream trim
    ctx.save();
    ctx.strokeStyle = '#f28b20';
    ctx.lineWidth = 6 * sc;
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 18 * sc);
    ctx.stroke();

    ctx.strokeStyle = '#ffcb7d';
    ctx.lineWidth = 2 * sc;
    ctx.beginPath();
    ctx.roundRect(mx + 6 * sc, my + 6 * sc, mw - 12 * sc, mh - 12 * sc, 13 * sc);
    ctx.stroke();
    ctx.restore();

    // Ornamental orange corner swirls on all 4 corners
    drawCornerSwirl(ctx, mx + 14 * sc, my + 14 * sc, sc, false, false, '#f2942c');
    drawCornerSwirl(ctx, mx + mw - 14 * sc, my + 14 * sc, sc, true, false, '#f2942c');
    drawCornerSwirl(ctx, mx + 14 * sc, my + mh - 14 * sc, sc, false, true, '#f2942c');
    drawCornerSwirl(ctx, mx + mw - 14 * sc, my + mh - 14 * sc, sc, true, true, '#f2942c');

    // Top orange menu icon straddling the top edge
    drawOrangeMenuBadge(ctx, mx + mw / 2, my - 4 * sc, sc);

    // Title: Daily Ingredient Giveaway
    S.text(ctx, 'Daily Ingredient Giveaway', mx + mw / 2, my + 48 * sc, {
      size: Math.round(24 * sc),
      color: '#ff961f',
      stroke: '#612d04',
      strokeWidth: Math.max(3.0, 4.4 * sc),
    });

    // Consecutive login subtitle
    const streak = Math.max(1, state.streak || 1);
    const dayWord = streak === 1 ? 'day' : 'days';
    S.text(ctx, `You have logged in ${streak} ${dayWord} in a row!`, mx + mw / 2 + 24 * sc, my + 82 * sc, {
      size: Math.round(14.5 * sc),
      font: '"Myriad Pro","Trebuchet MS",sans-serif',
      color: '#5a3a1e',
      stroke: null,
      bold: true,
    });

    // Left character: IngredientSeller girl (game_asset:2029)
    const sellerCx = mx + 76 * sc;
    const sellerCy = my + 198 * sc;
    if (sp.seller) {
      S.drawFit(ctx, sp.seller, sellerCx, sellerCy, 128 * sc, 196 * sc);
    }

    // 3 Day Cards (Day 1: Tomato, Day 2: Ice, Day 3+: Apple silhouette)
    const cardsX0 = mx + 146 * sc;
    const cardY = my + 106 * sc;
    const cardW = 118 * sc;
    const cardH = 148 * sc;
    const cardGap = 16 * sc;

    const dayCards = [
      { day: 1, title: 'Day 1', label: 'Tomato', sprite: ingSprite('Tomato'), unlocked: streak >= 1 },
      { day: 2, title: 'Day 2', label: 'Ice', sprite: ingSprite('Ice'), unlocked: streak >= 2 },
      { day: 3, title: 'Day 3+', label: 'Bonus', sprite: null, silhouette: true, unlocked: streak >= 3 },
    ];

    for (let i = 0; i < dayCards.length; i++) {
      const c = dayCards[i];
      const cx0 = cardsX0 + i * (cardW + cardGap);
      const isCurrent = (i === 0 && streak === 1) || (i === 1 && streak === 2) || (i === 2 && streak >= 3);

      ctx.save();
      ctx.fillStyle = c.unlocked ? '#fff8eb' : '#f4f2ef';
      ctx.strokeStyle = isCurrent ? '#f28b20' : (c.unlocked ? '#e7b971' : '#d2cbc2');
      ctx.lineWidth = (isCurrent ? 3.0 : 2.0) * sc;
      ctx.beginPath();
      ctx.roundRect(cx0, cardY, cardW, cardH, 14 * sc);
      ctx.fill();
      ctx.stroke();

      // Header strip inside day card
      ctx.fillStyle = isCurrent ? '#f59a2e' : (c.unlocked ? '#f5be6b' : '#d7d1c9');
      ctx.beginPath();
      ctx.roundRect(cx0 + 2 * sc, cardY + 2 * sc, cardW - 4 * sc, 28 * sc, [11 * sc, 11 * sc, 0, 0]);
      ctx.fill();
      ctx.restore();

      S.text(ctx, c.title, cx0 + cardW / 2, cardY + 17 * sc, {
        size: Math.round(13.5 * sc),
        color: '#ffffff',
        stroke: isCurrent ? '#6b3204' : '#5e4c3a',
        strokeWidth: Math.max(2.0, 2.8 * sc),
      });

      const iconCx = cx0 + cardW / 2;
      const iconCy = cardY + 78 * sc;
      if (c.silhouette) {
        drawAppleSilhouette(ctx, iconCx, iconCy, sc);
      } else if (c.sprite) {
        ctx.save();
        if (!c.unlocked) ctx.globalAlpha = 0.55;
        S.drawFit(ctx, c.sprite, iconCx, iconCy, 66 * sc, 66 * sc);
        ctx.restore();
      }

      S.text(ctx, c.label, cx0 + cardW / 2, cardY + cardH - 18 * sc, {
        size: Math.round(13 * sc),
        font: '"Myriad Pro","Trebuchet MS",sans-serif',
        color: c.unlocked ? '#5a3a1e' : '#8a8278',
        stroke: null,
        bold: true,
      });
    }

    // Bottom caption
    S.text(ctx, '1 extra ingredient for each consecutive day!', mx + mw / 2 + 20 * sc, my + 278 * sc, {
      size: Math.round(13.5 * sc),
      font: '"Myriad Pro","Trebuchet MS",sans-serif',
      color: '#7a522c',
      stroke: null,
      bold: true,
    });

    // Green Checkmark Accept button
    drawAcceptButton(ctx, S, mx + mw / 2, my + mh - 42 * sc, sc, 'giveaway_accept', claimGiveaway, 56);
  }

  // ---- Modal 3: Recent Earnings (1:1 Screenshot 14.30.15.jpg) ----
  function renderEarnings(ctx, S) {
    const sc = Math.min(1.08, Math.max(0.56, Math.min((W - 44) / 440, (H - 56) / 340)));
    const mw = 440 * sc;
    const mh = 340 * sc;
    const mx = (W - mw) / 2;
    const my = (H - mh) / 2;

    addHit(0, 0, W, H, 'backdrop', close);
    addHit(mx, my, mw, mh, 'modal_body', () => {});

    // Outer rounded light-grey card shell
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.34)';
    ctx.shadowBlur = 18 * sc;
    ctx.shadowOffsetY = 6 * sc;
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 16 * sc);
    ctx.fill();
    ctx.restore();

    // Inner soft white lower panel
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 16 * sc);
    ctx.clip();
    ctx.fillStyle = '#f9f9f9';
    ctx.beginPath();
    ctx.roundRect(mx + 14 * sc, my + 14 * sc, mw - 28 * sc, mh - 28 * sc, 12 * sc);
    ctx.fill();
    ctx.restore();

    // Crisp grey outer border
    ctx.save();
    ctx.strokeStyle = '#6c6c6c';
    ctx.lineWidth = 2.4 * sc;
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 16 * sc);
    ctx.stroke();
    ctx.restore();

    // Section 1: Recent Earnings + CashIcon + yellow-gold coin count
    S.text(ctx, 'Recent Earnings', mx + mw / 2, my + 46 * sc, {
      size: Math.round(23 * sc),
      color: '#ffffff',
      stroke: '#4e3b27',
      strokeWidth: Math.max(3.0, 4.4 * sc),
    });

    const row1Y = my + 98 * sc;
    ctx.save();
    ctx.fillStyle = '#efefef';
    ctx.strokeStyle = '#d0d0d0';
    ctx.lineWidth = 1.6 * sc;
    ctx.beginPath();
    ctx.roundRect(mx + 42 * sc, row1Y - 28 * sc, mw - 84 * sc, 56 * sc, 12 * sc);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (sp.cashIcon) {
      S.drawFit(ctx, sp.cashIcon, mx + 92 * sc, row1Y, 44 * sc, 44 * sc);
    }
    S.text(ctx, formatNumber(state.earnings.coins), mx + mw / 2 + 16 * sc, row1Y + 2 * sc, {
      size: Math.round(28 * sc),
      color: '#ffd93d',
      stroke: '#4f3308',
      strokeWidth: Math.max(3.2, 4.6 * sc),
    });

    // Section 2: Gourmet Points Earned + Chef-hat emblem + GP count
    S.text(ctx, 'Gourmet Points Earned', mx + mw / 2, my + 162 * sc, {
      size: Math.round(20 * sc),
      color: '#ffffff',
      stroke: '#4e3b27',
      strokeWidth: Math.max(2.8, 4.0 * sc),
    });

    const row2Y = my + 212 * sc;
    ctx.save();
    ctx.fillStyle = '#efefef';
    ctx.strokeStyle = '#d0d0d0';
    ctx.lineWidth = 1.6 * sc;
    ctx.beginPath();
    ctx.roundRect(mx + 42 * sc, row2Y - 28 * sc, mw - 84 * sc, 56 * sc, 12 * sc);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (sp.cookIcon) {
      S.drawFit(ctx, sp.cookIcon, mx + 92 * sc, row2Y, 44 * sc, 44 * sc);
    } else {
      drawChefHatEmblem(ctx, mx + 92 * sc, row2Y + 2 * sc, sc);
    }
    S.text(ctx, formatNumber(state.earnings.gp), mx + mw / 2 + 16 * sc, row2Y + 2 * sc, {
      size: Math.round(26 * sc),
      color: '#ffffff',
      stroke: '#4e3b27',
      strokeWidth: Math.max(3.0, 4.2 * sc),
    });

    // Bottom green checkmark (ButtonOk)
    drawAcceptButton(ctx, S, mx + mw / 2, my + mh - 42 * sc, sc, 'earnings_accept', () => {
      if (state.earnings.coins > 0) playSfx('SfxCash');
      close();
    }, 54);
  }

  // ---- Modal 4: Level Up Popup (LevelUpPopUp) ----
  function renderLevelUp(ctx, S) {
    const p = state.levelUp || {};
    const lvl = Number(p.level) || (sim() && sim().state && sim().state.level) || 2;
    const coinReward = Number(p.coinReward) || 0;
    const employees = p.employees != null ? Number(p.employees) : null;
    const numDishes = p.numDishes != null ? Number(p.numDishes) : null;
    const roomSize = p.roomSize ? String(p.roomSize) : '';

    const sc = Math.min(1.08, Math.max(0.56, Math.min((W - 44) / 500, (H - 56) / 390)));
    const mw = 500 * sc;
    const mh = 390 * sc;
    const mx = (W - mw) / 2;
    const my = (H - mh) / 2;

    addHit(0, 0, W, H, 'backdrop', close);
    addHit(mx, my, mw, mh, 'modal_body', () => {});

    // Warm cream celebratory card
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = 22 * sc;
    ctx.shadowOffsetY = 7 * sc;
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 18 * sc);
    ctx.fill();
    ctx.restore();

    // Sunburst Gold Header
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 18 * sc);
    ctx.clip();

    const grad = ctx.createLinearGradient(mx, my, mx, my + 104 * sc);
    grad.addColorStop(0, '#ffcf38');
    grad.addColorStop(1, '#f08b18');
    ctx.fillStyle = grad;
    ctx.fillRect(mx, my, mw, 102 * sc);

    // Subtle celebratory rays
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    const rcx = mx + mw / 2;
    const rcy = my + 56 * sc;
    for (let i = 0; i < 12; i++) {
      const a0 = (i * Math.PI) / 6;
      ctx.beginPath();
      ctx.moveTo(rcx, rcy);
      ctx.arc(rcx, rcy, mw * 0.7, a0, a0 + Math.PI / 12);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Gold border
    ctx.save();
    ctx.strokeStyle = '#d47c0f';
    ctx.lineWidth = 3.5 * sc;
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 18 * sc);
    ctx.stroke();
    ctx.restore();

    // Left / right star badges
    if (sp.levelUpIcon) {
      S.drawFit(ctx, sp.levelUpIcon, mx + 58 * sc, my + 52 * sc, 64 * sc, 64 * sc);
      S.drawFit(ctx, sp.levelUpIcon, mx + mw - 58 * sc, my + 52 * sc, 64 * sc, 64 * sc);
    } else if (sp.awardsIcon) {
      S.drawFit(ctx, sp.awardsIcon, mx + 58 * sc, my + 52 * sc, 54 * sc, 54 * sc);
    }

    S.text(ctx, 'Level Up!', mx + mw / 2, my + 38 * sc, {
      size: Math.round(28 * sc),
      color: '#ffffff',
      stroke: '#6b3204',
      strokeWidth: Math.max(3.6, 5.2 * sc),
    });
    S.text(ctx, `Congratulations! You reached Level ${lvl}!`, mx + mw / 2, my + 76 * sc, {
      size: Math.round(14.5 * sc),
      color: '#fff9e0',
      stroke: '#6b3204',
      strokeWidth: Math.max(2.4, 3.2 * sc),
    });

    // Reward rows
    const rewards = [];
    if (coinReward > 0) {
      rewards.push({ icon: sp.cashIcon, label: 'Cash Bonus', value: `+${formatNumber(coinReward)} Coins`, color: '#d4870a' });
    }
    if (numDishes != null) {
      rewards.push({ icon: sp.menuIcon || sp.cookIcon, label: 'Menu Dishes Unlocked', value: `${numDishes} Dishes`, color: '#3b6e18' });
    }
    if (employees != null) {
      rewards.push({ icon: sp.seller, label: 'Staff Capacity', value: `${employees} Staff`, color: '#2b5d9e' });
    }
    if (roomSize) {
      rewards.push({ icon: sp.levelUpIcon, label: 'Restaurant Size', value: roomSize, color: '#7a421a' });
    }
    if (!rewards.length) {
      rewards.push({ icon: sp.awardsIcon, label: 'Restaurant Level', value: `Level ${lvl}`, color: '#d4870a' });
    }

    const rowX = mx + 36 * sc;
    const rowW = mw - 72 * sc;
    const rowH = 42 * sc;
    const rowGap = 10 * sc;
    const totalH = rewards.length * rowH + (rewards.length - 1) * rowGap;
    const rowY0 = my + 116 * sc + Math.max(0, (186 * sc - totalH) / 2);

    for (let i = 0; i < rewards.length; i++) {
      const r = rewards[i];
      const ry = rowY0 + i * (rowH + rowGap);
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ead6b3';
      ctx.lineWidth = 1.8 * sc;
      ctx.beginPath();
      ctx.roundRect(rowX, ry, rowW, rowH, 10 * sc);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      if (r.icon) {
        S.drawFit(ctx, r.icon, rowX + 28 * sc, ry + rowH / 2, 30 * sc, 30 * sc);
      }
      S.text(ctx, r.label, rowX + 54 * sc, ry + rowH / 2 + 1 * sc, {
        size: Math.round(14 * sc),
        font: '"Myriad Pro","Trebuchet MS",sans-serif',
        color: '#5a4330',
        stroke: null,
        bold: true,
        align: 'left',
      });
      S.text(ctx, r.value, rowX + rowW - 18 * sc, ry + rowH / 2 + 1 * sc, {
        size: Math.round(15.5 * sc),
        color: r.color,
        stroke: null,
        bold: true,
        align: 'right',
      });
    }

    // Bottom green checkmark (ButtonOk)
    drawAcceptButton(ctx, S, mx + mw / 2, my + mh - 42 * sc, sc, 'levelup_accept', close, 54);
  }

  // ---- Main Render Loop ----
  function renderFrame() {
    if (!state.open) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(renderFrame);

    const curDpr = Math.min(2, window.devicePixelRatio || 1);
    if (W !== window.innerWidth || H !== window.innerHeight || DPR !== curDpr) resize();
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, W, H);
    hits = [];

    const S = window.RC_SWF;
    if (!S) return;

    // Dimmed backdrop
    g.fillStyle = 'rgba(0, 0, 0, 0.38)';
    g.fillRect(0, 0, W, H);

    if (state.mode === 'quiz') {
      renderQuiz(g, S);
    } else if (state.mode === 'giveaway') {
      renderGiveaway(g, S);
    } else if (state.mode === 'earnings') {
      renderEarnings(g, S);
    } else if (state.mode === 'levelup') {
      renderLevelUp(g, S);
    }
  }

  function findHit(x, y) {
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
    }
    return null;
  }

  cv.addEventListener('pointermove', (e) => {
    if (!state.open) return;
    const r = cv.getBoundingClientRect();
    const h = findHit(e.clientX - r.left, e.clientY - r.top);
    hoverId = h ? h.id : null;
    cv.style.cursor = h && h.id !== 'modal_body' ? 'pointer' : 'default';
  });

  cv.addEventListener('click', (e) => {
    if (!state.open) return;
    e.stopPropagation();
    const r = cv.getBoundingClientRect();
    const h = findHit(e.clientX - r.left, e.clientY - r.top);
    if (h) h.onClick();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.open) {
      e.preventDefault();
      close();
    }
  });

  // ---- Public API ----
  function openModal(mode) {
    state.open = true;
    state.mode = mode;
    state.openedAt = performance.now();
    hoverId = null;
    cv.style.display = 'block';
    ensureAssets();
    if (!rafId) rafId = requestAnimationFrame(renderFrame);
    document.dispatchEvent(new CustomEvent('rc-daily-state', { detail: { open: true, mode } }));
  }

  function openQuiz(startIndex) {
    if (Number.isInteger(startIndex) && startIndex >= 0) {
      state.quizIndex = startIndex % QUIZ_QUESTIONS.length;
    }
    state.quizSelected = -1;
    state.quizRewardIngredient = null;
    openModal('quiz');
  }

  function openGiveaway(streakOverride) {
    const info = loadStreakInfo();
    state.streak = Number.isInteger(streakOverride) && streakOverride >= 1
      ? streakOverride
      : info.streak;
    state.giveawayClaimed = info.claimedToday;
    openModal('giveaway');
  }

  function openEarnings(coinsEarned, gpEarned) {
    const s = sim();
    const fallbackCoins = (s && s.state && s.state.stats && Number(s.state.stats.earned)) || 0;
    const fallbackGp = (s && typeof s.getGourmetPoints === 'function' ? s.getGourmetPoints() : (s && s.state && Number(s.state.points))) || 0;
    state.earnings = {
      coins: coinsEarned != null ? Math.max(0, Math.round(Number(coinsEarned) || 0)) : fallbackCoins,
      gp: gpEarned != null ? Math.max(0, Math.round(Number(gpEarned) || 0)) : fallbackGp,
    };
    openModal('earnings');
  }

  function openLevelUp(payload) {
    const s = sim();
    const st = (s && s.state) || {};
    const p = payload && typeof payload === 'object' ? Object.assign({}, payload) : {};
    if (!p.level) p.level = Number(st.level) || 2;
    state.levelUp = p;
    lastObservedLevel = Math.max(lastObservedLevel || 0, Number(p.level) || 1);
    playSfx('SfxLevelUp');
    openModal('levelup');
  }

  function close() {
    if (!state.open) return;
    const prevMode = state.mode;
    state.open = false;
    state.mode = null;
    hoverId = null;
    cv.style.display = 'none';
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    document.dispatchEvent(new CustomEvent('rc-daily-state', { detail: { open: false, mode: prevMode } }));
  }

  function isOpen() {
    return state.open;
  }

  // ---- Gentle Auto-Listener for Level Up (non-blocking for tutorial/checkers) ----
  function isTutorialBlocking() {
    try {
      if (window.RC_TUTORIAL && typeof window.RC_TUTORIAL.isOpen === 'function' && window.RC_TUTORIAL.isOpen()) {
        return true;
      }
      const tut = document.getElementById('rc-tutorial');
      if (tut && !tut.hidden && tut.offsetParent !== null) return true;
    } catch (e) {}
    return false;
  }

  function handleLevelUpEvent(e) {
    const detail = (e && e.detail) || {};
    if (isTutorialBlocking()) return;
    openLevelUp(detail);
  }
  document.addEventListener('rc-levelup', handleLevelUpEvent);
  window.addEventListener('rc-levelup', handleLevelUpEvent);

  function syncObservedLevel() {
    const s = sim();
    if (s && s.state && Number.isFinite(Number(s.state.level))) {
      lastObservedLevel = Number(s.state.level);
    }
  }
  document.addEventListener('rc-sim-ready', syncObservedLevel);
  syncObservedLevel();

  setInterval(() => {
    if (document.hidden || state.open || isTutorialBlocking()) return;
    const s = sim();
    if (!s || !s.state) return;
    const cur = Number(s.state.level) || 1;
    if (lastObservedLevel === null) {
      lastObservedLevel = cur;
      return;
    }
    if (cur > lastObservedLevel) {
      const levels = Array.isArray(s.levels) ? s.levels : [];
      const row = levels[cur - 1] || null;
      const payload = {
        level: cur,
        prevLevel: lastObservedLevel,
        coinReward: row ? (Number(row[6]) || 0) : 0,
        employees: row ? Math.max(2, Number(row[3]) || 2) : null,
        numDishes: row ? (Number(row[4]) || 1) : null,
        roomSize: row ? String(row[5] || '') : '',
      };
      lastObservedLevel = cur;
      openLevelUp(payload);
    } else if (cur < lastObservedLevel) {
      // Save was reset; re-anchor silently
      lastObservedLevel = cur;
    }
  }, 1500);

  window.RC_DAILY = {
    openQuiz,
    openGiveaway,
    openEarnings,
    openLevelUp,
    close,
    isOpen,
    state,
  };
})();
