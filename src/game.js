{
const $ = id => document.getElementById(id);
const cv = $('c'), ctx = cv.getContext('2d');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const coarse = matchMedia('(pointer:coarse)').matches;

/* ---------- 저장 ---------- */
const PREF_KEYS = new Set(['eqS', 'eqP', 'skin']);
let cloudMergeApplying = false;
const store = {
  get(k, d) { try { const v = localStorage.getItem('evasion.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) {
    try { localStorage.setItem('evasion.' + k, JSON.stringify(v)); } catch (e) {}
    if (!cloudMergeApplying && PREF_KEYS.has(k)) {
      try {
        const raw = localStorage.getItem('evasion._prefAt');
        const times = raw ? JSON.parse(raw) : {};
        times[k] = Date.now();
        localStorage.setItem('evasion._prefAt', JSON.stringify(times));
      } catch (e) {}
    }
    try { if (window.__cloudDirty) window.__cloudDirty(k); } catch (e) {}
  }
};
/* ---------- 전체 초기화 (Google 로그인 정식 시작, 2026-12-01) ----------
   이 기기의 모든 진행 기록(내공·해금·외형·기록·닉네임·로그인)을 한 번 지운다. 화질·소리·화면 배치·튜토리얼만 남긴다 */
const WIPE_ID = 1;
if (store.get('wipeId', 0) !== WIPE_ID) {
  const keep = new Set(['gq', 'gqAuto', 'ui', 'sfxVol', 'musVol', 'muted', 'tutDone']);
  const ks = [];
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('evasion.') && !keep.has(k.slice(8))) ks.push(k); } } catch (e) {}
  ks.forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
  store.set('wipeId', WIPE_ID); store.set('resetId', 3);
}
/* ---------- 그래픽 품질: 사양이 낮으면 자동으로 해상도와 효과를 줄인다 ----------
   0 높음(최대 2배 해상도) · 1 보통(1.5배) · 2 낮음(1배, 효과 줄임) · 3 최저(0.75배) */
let gqMode = store.get('gq', 'auto');            /* 'auto' | 0 | 1 | 2 | 3 */
let gq = gqMode === 'auto' ? store.get('gqAuto', 0) : gqMode;
const GQ_DPR = [2, 1.5, 1, 0.75];
const rdpr = () => Math.min(GQ_DPR[gq], window.devicePixelRatio || 1);
const lite = () => gq >= 2;
const SKINS = [
  { name: '기본', how: '처음부터' },
  { name: '삼류의 기운', aura: '#e09a5a', glow: 0.3, ring: true },
  { name: '이류의 기운', aura: '#e6eef8', glow: 0.38, ring: true, flame: 0.4 },
  { name: '일류의 기운', aura: '#ffc83d', glow: 0.45, ring: true, flame: 0.9 },
  { name: '절정의 기운', aura: '#4fe3d0', glow: 0.5, ring: true, flame: 1.0, trail: true },
  { name: '초절정의 기운', aura: '#38e889', glow: 0.55, ring: true, flame: 1.3, trail: true },
  { name: '화경의 기운', aura: '#8fc8ff', glow: 0.6, ring: true, flame: 1.4, trail: true, sparkle: true },
  { name: '현경의 기운', aura: '#c27bff', glow: 0.75, ring: true, flame: 2.2, trail: true, sparkle: true, dark: true },
  { name: '생사경의 기운', aura: '#ff4a3a', glow: 0.85, ring: true, flame: 2.6, trail: true, sparkle: true, dark: true }
];
/* 기록 시즌: 매주 월요일 새벽 5시(한국 시간)에 새 시즌이 시작되고, 모든 사람의 기록(최고 점수·시간·랭킹)이
   '점수 없음'으로 초기화된다. 수련치·해금한 스킬과 패시브·스킨(역대 최고 경지 기준)은 그대로 남는다.
   시즌 2 = 2026-11-30(월) 05:00 KST 시작. 서버(cur_season)와 같은 계산 */
const SEASON_T0 = Date.UTC(2026, 10, 29, 20, 0, 0), WEEK_MS = 604800000;
const seasonNow = () => 2 + Math.floor((Date.now() - SEASON_T0) / WEEK_MS);
const seasonEnd = s => SEASON_T0 + (s - 1) * WEEK_MS;
/* 시즌제는 보류 중: false면 기록이 초기화되지 않고 랭킹은 역대 최고 기록 하나로 매긴다 (켜려면 true + supabase-ranking-v3.sql) */
const SEASONS_ON = false;
let SEASON = SEASONS_ON ? seasonNow() : 2;
function seasonCheck() {
  if (!SEASONS_ON) return false;
  const n = seasonNow(); if (store.get('season', 1) === n) return false;
  if (store.get('xp', null) === null && store.get('plays', 0)) store.set('xp', Math.round(store.get('best', 0) * 1.5));
  store.set('topBest', Math.max(store.get('topBest', 0), store.get('best', 0)));
  store.set('best', 0); store.set('bestTime', 0); store.set('bestRun', 0); store.set('bestBuild', null);
  store.set('myRank', 0); store.set('pending', false); store.set('rk', null); store.set('season', n);
  SEASON = n; return true;
}
seasonCheck();
/* 한 번만 하는 기록 초기화 (정규 시즌 시작): 최고 기록·랭킹만 지우고 내공·해금·외형·스킨은 그대로 */
const RESET_ID = 3;
if (store.get('resetId', 0) !== RESET_ID) {
  if (store.get('xp', null) === null && store.get('plays', 0)) store.set('xp', Math.round(store.get('best', 0) * 1.5));
  store.set('topBest', Math.max(store.get('topBest', 0), store.get('best', 0)));
  store.set('best', 0); store.set('bestTime', 0); store.set('bestRun', 0); store.set('bestBuild', null);
  store.set('myRank', 0); store.set('pending', false); store.set('rk', null); store.set('resetId', RESET_ID);
}
let best = store.get('best', 0), topBest = Math.max(store.get('topBest', 0), best), bestTime = store.get('bestTime', 0), plays = store.get('plays', 0), muted = store.get('muted', false);

/* ---------- 티어 ---------- */
const TIERS = [
  ['입문', '#c9a77a', [0, 5, 10, 15]],
  ['삼류', '#d08a56', [20, 25, 30, 35]],
  ['이류', '#d4dde8', [40, 48, 56, 64]],
  ['일류', '#f7c650', [72, 82, 92, 102]],
  ['절정', '#45d6c4', [112, 124, 136, 148]],
  ['초절정', '#3ddc84', [160, 175, 190, 205]],
  ['화경', '#86acff', [220, 240, 260, 280]],
  ['현경', '#c98cff', [300, 350, 400, 450]]
];
const DIV = ['초입', '중성', '대성', '완성'];
const LADDER = [];
TIERS.forEach((tr, ti) => tr[2].forEach((m, di) => LADDER.push({ name: tr[0] + ' ' + DIV[di], tier: ti, color: tr[1], min: m })));
/* 생사경: 단계 없이 500점을 넘긴 만큼 "생사경 N점"으로 서열을 가른다 */
const SAENGSA = 500;
LADDER.push({ name: '생사경', tier: 8, color: '#ff5a4a', min: SAENGSA });
const rankIdx = s => { let i = 0; for (let k = 0; k < LADDER.length; k++) if (s >= LADDER[k].min) i = k; return i; };
const rankName = s => { const r = LADDER[rankIdx(s)]; return r.tier === 8 ? '생사경 ' + (s - SAENGSA) + '점' : r.name; };
const tierName = ti => ti === 8 ? '생사경' : TIERS[ti][0];

const TIER_COL = TIERS.map(t => t[1]).concat('#ff5a4a');
/* 경지 패(牌): 재질로 격을 표현한다. 나무 → 동 → 은 → 금 → 옥 → 비취 → 수정 → 자색 영패 → 생사경 흑패 */
const PAE = [
  { a: '#d9b27c', b: '#a8743e', c: '#6e4520', ch: '入', grain: true },
  { a: '#f0b080', b: '#b8693a', c: '#6e3a1c', ch: '三' },
  { a: '#ffffff', b: '#c2ccd8', c: '#7d8896', ch: '二' },
  { a: '#fff3b0', b: '#f2c240', c: '#9a6a14', ch: '一', rim: '#fff0a0' },
  { a: '#e8fff8', b: '#7fe3d2', c: '#2f9e8e', ch: '絶', jade: true, rim: '#f2d27a' },
  { a: '#b8ffd6', b: '#2fc477', c: '#0e6a3a', ch: '超', jade: true, rim: '#f2d27a', cloud: true },
  { a: '#ffffff', b: '#a8c8ff', c: '#4a6fd0', ch: '化', crystal: true, rim: '#e8f2ff', cloud: true },
  { a: '#f0d8ff', b: '#a35cf0', c: '#4a1a8a', ch: '玄', rim: '#f6cf5a', cloud: true, halo: 'rgba(201,140,255,0.75)' },
  { a: '#4a3a3a', b: '#1c1414', c: '#000000', ch: '生', rim: '#ff6a4a', cloud: true, halo: 'rgba(255,70,50,0.8)', dark: true }
];
function emblem(c, x, y, s, tier) {
  const m = PAE[tier] || PAE[0], ol = '#1a140c';
  c.save(); c.translate(x, y); c.scale(s / 100, s / 100); c.lineJoin = 'round'; c.lineCap = 'round';
  if (m.halo) { const g = c.createRadialGradient(0, -2, 6, 0, -2, 60); g.addColorStop(0, m.halo); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(-62, -64, 124, 124); }
  /* 술(장식 끈): 아래로 늘어진 붉은 매듭 */
  c.strokeStyle = ol; c.lineWidth = 7; c.beginPath(); c.moveTo(0, 34); c.lineTo(0, 44); c.stroke();
  c.strokeStyle = '#d23a2a'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, 34); c.lineTo(0, 44); c.stroke();
  c.fillStyle = '#d23a2a'; c.strokeStyle = ol; c.lineWidth = 3;
  c.beginPath(); c.moveTo(-6, 44); c.lineTo(6, 44); c.lineTo(9, 58); c.lineTo(-9, 58); c.closePath(); c.fill(); c.stroke();
  if (tier >= 4) { c.fillStyle = '#f6cf5a'; c.beginPath(); c.arc(0, 43, 4, 0, Math.PI * 2); c.fill(); c.lineWidth = 2; c.stroke(); }
  /* 구름 장식 (상위 경지) */
  if (m.cloud) {
    for (const sd of [-1, 1]) {
      c.save(); c.scale(sd, 1); c.fillStyle = m.rim || '#f2d27a'; c.strokeStyle = ol; c.lineWidth = 3;
      c.beginPath(); c.arc(30, -26, 8, Math.PI * 0.6, Math.PI * 2.1); c.arc(38, -16, 6, Math.PI * 1.2, Math.PI * 2.6); c.closePath(); c.fill(); c.stroke();
      c.restore();
    }
  }
  /* 패 몸통: 위가 둥근 세로 판 */
  const body = () => { c.beginPath(); c.moveTo(-24, 34); c.lineTo(-24, -22); c.quadraticCurveTo(-24, -42, 0, -42); c.quadraticCurveTo(24, -42, 24, -22); c.lineTo(24, 34); c.quadraticCurveTo(24, 38, 20, 38); c.lineTo(-20, 38); c.quadraticCurveTo(-24, 38, -24, 34); c.closePath(); };
  const g = c.createLinearGradient(-24, -42, 24, 38); g.addColorStop(0, m.a); g.addColorStop(0.45, m.b); g.addColorStop(1, m.c);
  body(); c.fillStyle = g; c.fill();
  c.save(); body(); c.clip();
  if (m.grain) { c.strokeStyle = 'rgba(90,50,20,0.35)'; c.lineWidth = 1.6; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 7, -44); c.bezierCurveTo(i * 7 + 4, -10, i * 7 - 4, 10, i * 7 + 2, 40); c.stroke(); } }
  if (m.jade) { for (const [px, py, r] of [[-10, -20, 12], [12, 6, 14], [-6, 24, 10]]) { const jg = c.createRadialGradient(px, py, 1, px, py, r); jg.addColorStop(0, 'rgba(255,255,255,0.45)'); jg.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = jg; c.fillRect(px - r, py - r, r * 2, r * 2); } }
  if (m.crystal) { c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(-24, -10); c.lineTo(0, -42); c.lineTo(24, -10); c.moveTo(-24, -10); c.lineTo(0, 10); c.lineTo(24, -10); c.moveTo(0, 10); c.lineTo(-24, 38); c.moveTo(0, 10); c.lineTo(24, 38); c.stroke(); }
  /* 윗면 광택 */
  const hg = c.createLinearGradient(0, -42, 0, -10); hg.addColorStop(0, m.dark ? 'rgba(255,120,90,0.35)' : 'rgba(255,255,255,0.55)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = hg; c.fillRect(-24, -42, 48, 32);
  c.restore();
  /* 테두리 */
  body(); c.lineWidth = 5; c.strokeStyle = ol; c.stroke();
  if (m.rim) { c.save(); c.translate(0, 1); c.scale(0.84, 0.86); body(); c.restore(); c.lineWidth = 2.5; c.strokeStyle = m.rim; c.stroke(); }
  /* 끈 구멍 */
  c.fillStyle = ol; c.beginPath(); c.arc(0, -31, 3.6, 0, Math.PI * 2); c.fill();
  /* 새긴 글자 */
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 40px "Noto Sans KR","Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  c.fillStyle = m.dark ? 'rgba(255,90,60,0.35)' : 'rgba(255,255,255,0.55)'; c.fillText(m.ch, 1, 7.5);
  c.fillStyle = m.dark ? '#ff6a4a' : 'rgba(40,24,10,0.82)'; c.fillText(m.ch, 0, 6);
  c.restore();
}
const EMB = [], EMBC = [];
/* 패 그림은 한 번만 그려 두고 이미지로 재사용 (매 프레임 다시 그리면 무거움) */
function drawEmblem(c, x, y, s, tier) {
  if (!EMBC[tier]) { const e = document.createElement('canvas'); e.width = e.height = 192; emblem(e.getContext('2d'), 96, 99, 162, tier); EMBC[tier] = e; }
  const k = s / 162; c.drawImage(EMBC[tier], x - 96 * k, y - 99 * k, 192 * k, 192 * k);
}
if (document.fonts) document.fonts.ready.then(() => { EMB.length = 0; EMBC.length = 0; if (typeof paintTitle === 'function' && state === 'title') paintTitle(); });
function emblemURL(tier) {
  if (!EMB[tier]) { const e = document.createElement('canvas'); e.width = e.height = 128; emblem(e.getContext('2d'), 64, 66, 108, tier); EMB[tier] = e.toDataURL(); }
  return EMB[tier];
}
function setBadge(el, tier, text, color) {
  el.innerHTML = ''; el.style.color = color;
  if (tier != null) { const im = document.createElement('img'); im.src = emblemURL(tier); im.alt = ''; el.append(im); }
  const sp = document.createElement('span'); sp.textContent = text; el.append(sp);
}
function paintRank(badge, bar, next, s) {
  const i = rankIdx(s), r = LADDER[i], n = LADDER[i + 1];
  setBadge(badge, r.tier, rankName(s), r.color);
  bar.parentElement.style.color = r.color;
  if (n) {
    bar.style.width = Math.round((s - r.min) / (n.min - r.min) * 100) + '%';
    next.textContent = n.name + '까지 ' + (n.min - s) + '점';
  } else { bar.style.width = '100%'; next.textContent = 'Master of Evasion'; }
}

/* ---------- 소리·진동 ---------- */
let skinIdx = store.get('skin', 0), trailGhosts = [], flameAcc = 0;
const bestTier = () => plays ? LADDER[rankIdx(Math.max(best, topBest))].tier : 0;   /* 스킨·배경은 역대 최고 경지 */
/* 관리자 계정: 모든 무공·외형이 열려 있고 랭킹에는 안 올라간다. 판정은 서버가 하고(checkAdmin) 결과를 기기에 기억해 둔다 */
let ADM = !!(store.get('adm', false) && store.get('auth', null));
const skinOk = i => ADM || i <= bestTier();
if (!skinOk(skinIdx)) skinIdx = 0;
let ac = null, master = null, sfxBus = null, musBus = null, musFilter = null, noiseBuf = null;
let soundMode = store.get('soundMode', muted ? 2 : 0);
let sfxVol = store.get('sfxVol', soundMode === 2 ? 0 : 1), musVol = store.get('musVol', soundMode === 0 ? 1 : 0);
function applyVol() {
  soundMode = sfxVol <= 0 && musVol <= 0 ? 2 : musVol <= 0 ? 1 : 0;
  muted = soundMode === 2;
  if (sfxBus) sfxBus.gain.value = sfxVol;
  if (musBus) musBus.gain.value = 0.45 * musVol;
}
applyVol();
function audio() {
  if (soundMode === 2) return;
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ac.destination);
      master = ac.createGain(); master.gain.value = 0.9; master.connect(comp);
      sfxBus = ac.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master);
      musFilter = ac.createBiquadFilter(); musFilter.type = 'lowpass'; musFilter.frequency.value = 18000; musFilter.connect(master);
      musBus = ac.createGain(); musBus.gain.value = 0.45; musBus.connect(musFilter);
      applyVol();
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
    /* 첫 사용자 조작 직후 두 곡을 모두 읽기 시작해 플레이 곡 전환 지연을 줄인다. */
    if (typeof track === 'function' && musVol > 0) {
      for (const name of ['title', 'battle']) { const tr = track(name); if (tr && tr.a.networkState === HTMLMediaElement.NETWORK_EMPTY) tr.a.load(); }
    }
    /* 아이폰은 터치한 그 순간에만 음악 재생을 허락하므로 여기서 바로 한 번 */
    if (typeof musicTick === 'function') musicTick();
  } catch (e) {}
}
const canSfx = () => ac && soundMode !== 2;
function tone(f, d, type, v, f2, at, bus) {
  if (!canSfx()) return;
  try {
    const t0 = ac.currentTime + (at || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + d);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v || 0.06, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o.connect(g); g.connect(bus || sfxBus); o.start(t0); o.stop(t0 + d + 0.05);
  } catch (e) {}
}
function noise(d, v, type, f0, f1, at, q, bus) {
  if (!canSfx()) return;
  try {
    const t0 = ac.currentTime + (at || 0), src = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noiseBuf; fl.type = type || 'lowpass'; fl.Q.value = q || 0.8;
    fl.frequency.setValueAtTime(f0, t0); if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t0 + d);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    src.connect(fl); fl.connect(g); g.connect(bus || sfxBus); src.start(t0, Math.random() * 0.5); src.stop(t0 + d + 0.05);
  } catch (e) {}
}
const SCALE = [0, 2, 4, 7, 9];
let combo = 0, lastDodge = -9;
/* ---------- 무협풍 효과음 (전부 즉석 합성) ----------
   pluck: 가야금처럼 튕기는 현 / metal: 칼·쇠가 울리는 비배음 / drum: 북 / gong: 징 / wood: 목탁·딱따기 */
function pluck(f, v, at) {
  tone(f, 0.55, 'triangle', v, f * 0.995, at); tone(f * 2.01, 0.22, 'sine', v * 0.35, 0, at); tone(f * 3.02, 0.09, 'sine', v * 0.18, 0, at);
  noise(0.03, v * 0.5, 'bandpass', f * 4, 0, at, 2);
}
function metal(f, d, v, at) {
  /* 쇠는 배음이 정수배가 아니라서 '챙' 하고 울린다 */
  [[1, 1], [2.76, 0.55], [5.4, 0.3], [8.93, 0.15]].forEach(([r, a]) => tone(f * r, d / Math.sqrt(r), 'sine', v * a, f * r * 0.997, at));
}
function drum(f, v, at, d) {
  tone(f * 1.8, (d || 0.45), 'sine', v, f, at); tone(f * 2.9, 0.08, 'sine', v * 0.25, f * 1.6, at);
  noise(0.09, v * 0.5, 'lowpass', 900, 150, at);
}
function gong(f, v, at) {
  [[1, 1, 2.2], [1.52, 0.5, 1.8], [2.03, 0.45, 1.6], [2.94, 0.25, 1.1], [4.1, 0.12, 0.8]].forEach(([r, a, d]) => { tone(f * r, d, 'sine', v * a, f * r * 0.985, at); tone(f * r * 1.004, d, 'sine', v * a * 0.5, 0, at); });
  noise(0.4, v * 0.25, 'bandpass', f * 6, f * 2, at, 1.5);
}
function wood(f, v, at) { tone(f, 0.07, 'sine', v, f * 0.8, at); noise(0.03, v * 0.6, 'bandpass', f * 2.2, 0, at, 4); }
const sfx = {
  dodge: () => {
    /* 피할 때마다 가야금 5음계가 한 칸씩 올라간다 (연속으로 피하면 가락이 된다) */
    const now = performance.now() / 1000; combo = now - lastDodge < 1.6 ? combo + 1 : 0; lastDodge = now;
    const k = Math.min(combo, 14), f = 293.66 * Math.pow(2, (SCALE[k % 5] + 12 * Math.floor(k / 5)) / 12);
    pluck(f, 0.07);
  },
  near: () => { noise(0.28, 0.07, 'bandpass', 900, 3800, 0, 3); pluck(1174.7, 0.05, 0.02); },
  accel: () => { noise(0.8, 0.1, 'bandpass', 300, 2600, 0, 1.4); drum(70, 0.2); tone(587, 0.6, 'sine', 0.025, 880, 0.1); },
  accelEnd: () => { noise(0.4, 0.05, 'bandpass', 2000, 300, 0, 1.4); },
  ready: () => { metal(1318, 0.9, 0.035); metal(1760, 1.0, 0.035, 0.1); },
  boom: () => { drum(48, 0.24, 0, 0.6); noise(0.5, 0.2, 'lowpass', 1400, 100); noise(0.25, 0.05, 'highpass', 3000, 1500, 0.04); },
  thud: () => { drum(60, 0.18, 0, 0.3); noise(0.16, 0.1, 'bandpass', 500, 160, 0, 1.2); },
  thunk: () => { wood(420, 0.08); noise(0.05, 0.05, 'highpass', 3000, 0, 0.01); },
  swish: () => { noise(0.17, 0.13, 'bandpass', 5200, 700, 0, 2.2); },
  clang: () => {
    /* 패링: 칼끼리 부딪히는 '챙!' */
    noise(0.03, 0.22, 'highpass', 2500, 0, 0, 0.7); metal(1180 + Math.random() * 120, 0.9, 0.075); tone(3100, 0.12, 'square', 0.012, 2700);
  },
  clash: () => { noise(0.025, 0.14, 'highpass', 3500); metal(1650 + Math.random() * 200, 0.45, 0.05); },
  laser: () => { for (let i = 0; i < 5; i++) metal(2200 + Math.random() * 600, 0.12, 0.018, i * 0.035); noise(0.25, 0.05, 'bandpass', 2500, 800, 0, 3); },
  launch: () => noise(0.3, 0.06, 'bandpass', 700, 3600, 0, 2),
  hit: () => { drum(52, 0.28, 0, 0.8); noise(0.6, 0.22, 'lowpass', 1800, 90); metal(620, 0.5, 0.04, 0.02); noise(0.12, 0.08, 'bandpass', 4000, 1200, 0, 2); },
  up: () => {
    /* 경지 상승: 북 두 번 + 징 + 가야금 가락 */
    drum(70, 0.2); drum(70, 0.2, 0.16); gong(196, 0.07, 0.3);
    [587.3, 659.3, 784, 880, 1174.7].forEach((f, i) => pluck(f, 0.05, 0.35 + i * 0.08));
  },
  small: () => { pluck(784, 0.05); pluck(1174.7, 0.05, 0.09); },
  start: () => { drum(66, 0.2); drum(66, 0.18, 0.22); drum(82, 0.22, 0.44, 0.6); noise(0.3, 0.04, 'bandpass', 2500, 600, 0.45, 2); },
  click: () => { const now = performance.now(); if (now - clickSfxAt < 90) return; clickSfxAt = now; wood(900, 0.035); }
};
let clickSfxAt = 0;
document.addEventListener('click', e => {
  const b = e.target instanceof Element ? e.target.closest('button') : null;
  if (!b || b.disabled || b.dataset.noSfx === '1') return;
  audio(); sfx.click();
}, true);
/* ---------- 배경 음악: 처음 화면은 title, 게임 중에는 battle(끊김 없이 반복) ----------
   긴 곡이라 통째로 메모리에 풀지 않고 audio 요소로 흘려 재생하고, 소리 크기·먹먹함은 WebAudio로 조절한다 */
const CAN_OGG = (() => { try { return !!new Audio().canPlayType('audio/ogg; codecs="vorbis"'); } catch (e) { return false; } })();
const TRACK_SRC = { title: 'audio/title.mp3', battle: CAN_OGG ? 'audio/battle.ogg' : 'audio/battle.m4a' };
const TRACK_VOL = { title: 0.9, battle: 0.8 };
const tracks = {};
let musCur = null;
function track(name) {
  if (tracks[name] || !ac || !musBus) return tracks[name];
  const a = new Audio(TRACK_SRC[name]); a.loop = true; a.preload = 'auto'; a.setAttribute('playsinline', '');
  const g = ac.createGain(); g.gain.value = 0;
  try { ac.createMediaElementSource(a).connect(g); } catch (e) { return null; }
  g.connect(musBus);
  return (tracks[name] = { a, g });
}
function wantTrack() {
  if (!ac || soundMode !== 0 || musVol <= 0 || document.hidden) return null;
  if (state === 'play' || state === 'pause' || state === 'dead' || state === 'result') return 'battle';
  return 'title';
}
function musicTick() {
  const want = wantTrack();
  for (const name in tracks) {
    const tr = tracks[name], on = name === want;
    const target = on ? TRACK_VOL[name] * (state === 'pause' ? 0.45 : 1) : 0;
    tr.g.gain.setTargetAtTime(target, ac.currentTime, on ? 0.35 : 0.25);
    if (!on && !tr.a.paused && tr.g.gain.value < 0.01) tr.a.pause();
  }
  if (want) {
    const tr = track(want);
    if (tr && tr.a.paused) {
      /* 게임 곡은 판마다 처음부터, 처음 화면 곡은 이어서 */
      if (want === 'battle' && musCur !== 'battle') { try { tr.a.currentTime = 0; } catch (e) {} }
      const pr = tr.a.play(); if (pr && pr.catch) pr.catch(() => {});
    }
  }
  musCur = want;
}
setInterval(() => { try { musicTick(); if (musFilter && ac) musFilter.frequency.setTargetAtTime(accelT > 0 ? 500 : 18000, ac.currentTime, 0.12); } catch (e) {} }, 100);
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

/* ---------- 카메라: 롤처럼 위에서 50도로 비스듬히 내려다봄 ----------
   게임 좌표: x(가로), y(깊이, 위가 먼 쪽), h(높이)
   화면 좌표: sx = x, sy = y * SE - h * CE                              */
const ELEV = 50 * Math.PI / 180, SE = Math.sin(ELEV), CE = Math.cos(ELEV);
const LIGHT = (() => { const v = [-0.5, 0.85, -0.3], l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; })();
let W = 0, H = 0, GH = 0, AW = 0, AD = 0, U = 4, SA = { t: 0, r: 0, b: 0, l: 0 };
const cam = { x: 0, y: 0 };
const sx = x => x, sy = (y, h) => y * SE - (h || 0) * CE;

/* ---------- 작은 3D 렌더러 ---------- */
const M = {
  t: (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z],
  s: (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0],
  rx: a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]; },
  ry: a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]; },
  rz: a => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; },
  mul(a, b) {
    const r = new Array(12);
    for (let i = 0; i < 3; i++) {
      const o = i * 4;
      for (let j = 0; j < 3; j++) r[o + j] = a[o] * b[j] + a[o + 1] * b[4 + j] + a[o + 2] * b[8 + j];
      r[o + 3] = a[o] * b[3] + a[o + 1] * b[7] + a[o + 2] * b[11] + a[o + 3];
    }
    return r;
  },
  c(...ms) { return ms.reduce((a, b) => M.mul(a, b)); }
};
const ap = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + m[3], m[4] * v[0] + m[5] * v[1] + m[6] * v[2] + m[7], m[8] * v[0] + m[9] * v[1] + m[10] * v[2] + m[11]];

function boxG(w, h, d) {
  const x = w / 2, y = h / 2, z = d / 2;
  return { v: [[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]],
    f: [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]] };
}
function cylG(rt, rb, h, n, open) {
  const v = [], f = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    v.push([Math.cos(a) * rt, h / 2, Math.sin(a) * rt], [Math.cos(a) * rb, -h / 2, Math.sin(a) * rb]);
  }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; f.push([i * 2, j * 2, j * 2 + 1, i * 2 + 1]); }
  if (rt > 0 && !open) f.push(Array.from({ length: n }, (_, i) => i * 2));
  if (rb > 0 && !open) f.push(Array.from({ length: n }, (_, i) => i * 2 + 1));
  return { v, f };
}
function sphG(r, n, m, j0, j1) {
  const v = [], f = [];
  for (let j = 0; j <= m; j++) {
    const p = j / m * Math.PI;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; v.push([Math.sin(p) * Math.cos(a) * r, Math.cos(p) * r, Math.sin(p) * Math.sin(a) * r]); }
  }
  for (let j = (j0 || 0); j < (j1 == null ? m : j1); j++) for (let i = 0; i < n; i++) {
    const i2 = (i + 1) % n; f.push([j * n + i, j * n + i2, (j + 1) * n + i2, (j + 1) * n + i]);
  }
  return { v, f };
}
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const RQ = [];
let flatShade = false;
function prim(g, m, col, alpha, smooth) {
  const wv = g.v.map(p => ap(m, p)), c0 = ap(m, [0, 0, 0]);
  for (const fi of g.f) {
    let nx = 0, ny = 0, nz = 0, cx = 0, cy = 0, cz = 0;
    const k = fi.length;
    for (let i = 0; i < k; i++) {
      const a = wv[fi[i]], b = wv[fi[(i + 1) % k]];
      nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
      cx += a[0]; cy += a[1]; cz += a[2];
    }
    cx /= k; cy /= k; cz /= k;
    const nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-9) continue;
    nx /= nl; ny /= nl; nz /= nl;
    if ((cx - c0[0]) * nx + (cy - c0[1]) * ny + (cz - c0[2]) * nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    if (ny * SE + nz * CE <= 0.02) continue;
    const lam = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
    const k2 = flatShade ? 0.97 + 0.06 * lam : 0.5 + 0.62 * lam;
    const pts = new Array(k);
    for (let i = 0; i < k; i++) { const p = wv[fi[i]]; pts[i] = [p[0], p[2] * SE - p[1] * CE]; }
    RQ.push({ d: cz * CE + cy * SE, pts, r: Math.min(255, col[0] * k2) | 0, g: Math.min(255, col[1] * k2) | 0, b: Math.min(255, col[2] * k2) | 0, a: alpha, s: smooth });
  }
}
function flush(c) {
  RQ.sort((p, q) => p.d - q.d);
  c.lineJoin = 'round';
  for (const f of RQ) {
    c.globalAlpha = f.a;
    c.beginPath(); c.moveTo(f.pts[0][0], f.pts[0][1]);
    for (let i = 1; i < f.pts.length; i++) c.lineTo(f.pts[i][0], f.pts[i][1]);
    c.closePath();
    c.fillStyle = 'rgb(' + f.r + ',' + f.g + ',' + f.b + ')'; c.fill();
    const e = f.s ? 1 : 0.72;
    c.strokeStyle = 'rgb(' + (f.r * e | 0) + ',' + (f.g * e | 0) + ',' + (f.b * e | 0) + ')'; c.lineWidth = 1; c.stroke();
  }
  c.globalAlpha = 1;
  RQ.length = 0;
}

/* ---------- 모델 ---------- */
const COL = {
  suit: hex('#2c3150'), suit2: hex('#23273f'), wrap: hex('#9aa0b0'), tabi: hex('#1b1c26'), obi: hex('#c4262e'),
  scarf: hex('#e0342f'), skin: hex('#f1c39a'), eye: hex('#1a1a1a'), band: hex('#d22d2d'), plate: hex('#c9ced8'),
  sheath: hex('#1e1e24'), hilt: hex('#b8242b'), guard: hex('#d8b24a'), ghost: hex('#5fd8ff'), body: hex('#f6f5f1'),
  white: hex('#ecebe4'), red: hex('#d42a1e'), dark: hex('#3b3a33'), brass: hex('#e2aa45'), brass2: hex('#a8742a'), copper: hex('#d0773c'),
  shell: hex('#7a818c'), shell2: hex('#4a505a'), yellow: hex('#e8c23a'),
  bag: hex('#c4a46c'), bag2: hex('#b39360'), crate: hex('#a8763e'), crate2: hex('#7d5529'),
  wall: hex('#6a7482'), wall2: hex('#5c6573'), hz: hex('#f0b62e'), hzk: hex('#2e2d2b'), pillar: hex('#7b8594'), lampc: hex('#fff1c4'), barrel: hex('#b8432f'), barrel2: hex('#3d4a5a')
};
const G = {};
function buildModels() {
  const R = 8 * U;
  G.R = R;
  G.limb = cylG(0.12 * R, 0.12 * R, 1, 10, true);
  G.leg = cylG(0.135 * R, 0.135 * R, 1, 10, true);
  G.spine = cylG(0.21 * R, 0.24 * R, 1, 14, true);
  G.joint = sphG(0.12 * R, 10, 6);
  G.knee = sphG(0.135 * R, 10, 6);
  G.hip = sphG(0.24 * R, 14, 8);
  G.handS = sphG(0.15 * R, 10, 6);
  G.foot = sphG(0.155 * R, 10, 6);
  G.chest = sphG(0.21 * R, 14, 8);
  G.head = sphG(0.39 * R, 16, 10);
  const mr = 1.7 * U;
  G.mBody = cylG(mr, mr, 7.5 * U, 10);
  G.mNose = cylG(0, mr, 3.3 * U, 10);
  G.mFinH = boxG(2.2 * U, 0.25 * U, 4.8 * U);
  G.mFinV = boxG(2.2 * U, 4.8 * U, 0.25 * U);
    G.bBody = cylG(1.0 * U, 1.0 * U, 3.6 * U, 8);
  G.bTip = cylG(0, 1.0 * U, 2.4 * U, 8);
  G.bCap = cylG(1.08 * U, 1.08 * U, 0.6 * U, 8);
  G.sBody = cylG(1.6 * U, 1.6 * U, 4.6 * U, 10);
  G.sNose = cylG(1.6 * U, 0, 2.6 * U, 10);
  G.sFinA = boxG(0.25 * U, 2 * U, 4.2 * U);
  G.sFinB = boxG(4.2 * U, 2 * U, 0.25 * U);
  G.sBand = cylG(1.66 * U, 1.66 * U, 0.7 * U, 10);
  G.bag = boxG(5.2 * U, 2.4 * U, 3 * U);
  G.crate = boxG(7 * U, 7 * U, 7 * U);
  G.wall = boxG(8 * U, 5 * U, 4.5 * U);
  G.cap = boxG(8 * U, 1 * U, 4.7 * U);
  G.pillar = boxG(7 * U, 11 * U, 7 * U);
  G.pcap = boxG(8 * U, 1.4 * U, 8 * U);
  G.lamp = sphG(1.8 * U, 10, 6);
  G.barrel = cylG(2.4 * U, 2.4 * U, 6 * U, 12);
  G.band = cylG(2.5 * U, 2.5 * U, 0.7 * U, 12, true);
}
let clock = 0;
/* 몸 비율 (R 단위). 예전 졸라맨보다 머리는 작게, 팔다리는 길게 (예전: hipH .9, thigh .4, shin .38, spine .56, headS 1 …) */
const BP = { hipH: 1.02, thigh: 0.46, shin: 0.44, spine: 0.62, chestW: 1.12, shY: 0.56, shW: 0.18, upArm: 0.35, foreArm: 0.31, headY: 1.18, headS: 0.86, armS: 0.92, legS: 0.92 };
const headH = () => BP.hipH + BP.headY;
let armOvG = null, handCap = null;
function soldier(x, y, ang, walk, run, alpha, colIn, part) {
  flatShade = true;
  const R = G.R, col = colIn || COL.body, sw = Math.sin(walk) * run;
  const bob = Math.abs(Math.cos(walk)) * 0.06 * R * run + Math.sin(clock * 2.2) * 0.012 * R * (1 - run);
  const base = M.c(M.t(x, 0, y), M.ry(-ang));
  const pelvis = M.c(base, M.t(0, BP.hipH * R + bob, 0));
  /* part.kind === 'fist': 무기 쥔 오른손 주먹만 그린다 (칼자루 위에 다시 얹어 '쥔' 모양을 만들 때) */
  /* part.kind 'forearm': 무기 쥔 팔의 팔뚝+주먹만 그린다 (칼을 그 모양만큼 지워 '쥔' 모양을 만들 때 쓰는 틀) */
  const fistOnly = !!(part && (part.kind === 'fist' || part.kind === 'forearm')), link = fistOnly && part.link;
  let segFore = false;
  /* link: 팔뚝 끝 절반을 외곽선 없이 덧그려, 주먹 테두리가 팔과 만나는 부분을 지운다 (손이 팔에 붙어 보이게) */
  const want = (kind, side) => !part || (fistOnly ? kind === 'arm' && side === 1 : part.kind === kind && (part.side == null || part.side === side));
  const seg = (pm, L, g) => { const k = g === G.leg ? BP.legS : BP.armS; if (!fistOnly || (segFore && part.kind === 'forearm')) prim(g || G.limb, M.c(pm, M.t(0, -L / 2, 0), M.s(k, L, k)), col, alpha, true); return M.c(pm, M.t(0, -L, 0)); };
  const jnt = (m) => { if (!fistOnly) prim(G.joint, m, col, alpha, true); };
  for (const side of [-1, 1]) {
    if (!want('leg', side)) continue;
    const swing = sw * 0.7 * side;
    const hip = M.c(pelvis, M.t(0, -0.06 * R, side * 0.12 * R), M.rz(swing), M.rx(-side * 0.13 * (1 - run)));
    const knee = seg(hip, BP.thigh * R, G.leg);
    prim(G.knee, M.c(knee, M.s(BP.legS, BP.legS, BP.legS)), col, alpha, true);
    const kneeR = M.c(knee, M.rz(-(Math.max(0, -swing) * 0.9 + 0.15 * run)));
    const ankle = seg(kneeR, BP.shin * R, G.leg);
    prim(G.foot, M.c(ankle, M.t(0.05 * R, 0.02 * R, 0), M.ry(-side * 0.35 * (1 - run)), M.s(1.35, 0.7, 1.1)), col, alpha, true);
  }
  const torso = M.c(pelvis, M.rz(-0.2 * run));
  if (want('body')) {
    prim(G.hip, M.c(pelvis, M.s(1, 0.7, 1)), col, alpha, true);
    prim(G.spine, M.c(torso, M.t(0, BP.spine * 0.5 * R, 0), M.s(1, BP.spine * R, BP.chestW * 0.95 + 0.05)), col, alpha, true);
    prim(G.chest, M.c(torso, M.t(0, BP.spine * R, 0), M.s(1, 0.75, BP.chestW)), col, alpha, true);
    prim(G.head, M.c(torso, M.t(0.02 * R, BP.headY * R, 0), M.s(BP.headS, BP.headS, BP.headS)), col, alpha, true);
  }
  for (const side of [-1, 1]) {
    if (!want('arm', side)) continue;
    if (side === 1 && armOvG) {
      /* 무기를 든 팔: 주어진 방향(월드 [x, 높이, y])으로 곧게 뻗는다 */
      const sp = ap(M.c(torso, M.t(0, BP.shY * R, side * BP.shW * R)), [0, 0, 0]), D = armOvG, Y = [-D[0], -D[1], -D[2]];
      let X = Math.abs(Y[1]) < 0.95 ? [Y[2], 0, -Y[0]] : [0, -Y[2], Y[1]]; const xl = Math.hypot(X[0], X[1], X[2]) || 1; X = [X[0] / xl, X[1] / xl, X[2] / xl];
      const Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]];
      const sh = [X[0], Y[0], Z[0], sp[0], X[1], Y[1], Z[1], sp[1], X[2], Y[2], Z[2], sp[2]];
      jnt(sh);
      const elbow = seg(sh, BP.upArm * R); jnt(elbow);
      segFore = true; const wrist = seg(elbow, BP.foreArm * R); segFore = false; prim(G.handS, wrist, col, alpha, true);
      if (handCap) { handCap.p = ap(wrist, [0, 0, 0]); handCap.s = sp; }
      continue;
    }
    const swing = -sw * 0.75 * side;
    const sh = M.c(torso, M.t(0, BP.shY * R, side * BP.shW * R), M.rx(-side * (0.85 - 0.55 * run)), M.rz(swing));
    jnt(sh);
    const elbow = seg(sh, BP.upArm * R);
    jnt(elbow);
    const fore = M.c(elbow, M.rx(side * 0.25 * (1 - run)), M.rz(0.05 + 0.7 * run + Math.max(0, swing) * 0.25));
    segFore = true; const wrist = seg(fore, BP.foreArm * R); segFore = false;
    prim(G.handS, wrist, col, alpha, true);
    if (side === 1 && handCap) { handCap.p = ap(wrist, [0, 0, 0]); handCap.s = ap(sh, [0, 0, 0]); }
  }
  flatShade = false;
}
const offA = document.createElement('canvas'), offB = document.createElement('canvas');
/* 처음 화면처럼 캐릭터를 크게 키워 그릴 때는 그 크기에 맞는 해상도로 따로 그린다 (안 그러면 깨져 보임) */
let offPR = 0;
function drawHero(c, x, y, ang, walk, run, part) {
  const R = G.R, S = Math.ceil(R * 3.7), dpr = Math.min(offPR || rdpr(), 2048 / S), px = Math.round(S * dpr);
  for (const cv2 of [offA, offB]) if (cv2.width !== px) { cv2.width = px; cv2.height = px; }
  const sx0 = x, sy0 = sy(y), ox = sx0 - S / 2, oy = sy0 - S * 0.76;
  const a = offA.getContext('2d'), b = offB.getContext('2d');
  const render = part => { a.setTransform(dpr, 0, 0, dpr, 0, 0); a.clearRect(0, 0, S, S); a.save(); a.translate(S / 2 - sx0, S * 0.76 - sy0); soldier(x, y, ang, walk, run, 1, null, part); flush(a); a.restore(); };
  const tint = col => { b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, px, px); b.drawImage(offA, 0, 0); b.globalCompositeOperation = 'source-in'; b.fillStyle = col; b.fillRect(0, 0, px, px); b.globalCompositeOperation = 'source-over'; };
  const stamp = (w, n) => { for (let i = 0; i < n; i++) { const an = i / n * Math.PI * 2; c.drawImage(offB, ox + Math.cos(an) * w, oy + Math.sin(an) * w, S, S); } };
  render(part || null);
  const ow = Math.max(1.6, R * 0.065), n = lite() ? 8 : 16;
  if (part && part.mask) {
    /* 틀 모드: 팔뚝+주먹 모양(외곽선 두께만큼 넓혀서)을 지운다 */
    const op = c.globalCompositeOperation;
    tint('#000'); c.globalCompositeOperation = 'destination-out'; stamp(ow * 0.5, n); c.drawImage(offA, ox, oy, S, S);
    /* 칼이 손에 닿는 가장자리는 몸 외곽선 색으로 덮는다: 칼 테두리 조각이 삐죽 남지 않고, 손 외곽선이 칼 위로 깔끔하게 이어진다 */
    const og2 = b.createLinearGradient(0, 0, 0, px); og2.addColorStop(0, '#2c3656'); og2.addColorStop(0.55, '#151b2e'); og2.addColorStop(1, '#0a0d18');
    tint(og2); c.globalCompositeOperation = 'source-atop'; stamp(ow * 1.1, n);
    c.globalCompositeOperation = op; return;
  }
  /* 1) 아주 얇은 빛 테: 외곽선 바깥에 옅은 흰 테 (어느 배경에서도 또렷) */
  const noOL = !!(part && part.noOL);
  if (!lite() && !noOL) { tint('rgba(255,255,255,0.22)'); stamp(ow + Math.max(1, R * 0.022), n); }
  /* 2) 외곽선: 단색 대신 위는 진회색, 아래는 검정으로 흐르는 그라데이션 */
  const og = b.createLinearGradient(0, 0, 0, px); og.addColorStop(0, '#2c3656'); og.addColorStop(0.55, '#151b2e'); og.addColorStop(1, '#0a0d18');
  if (!noOL) { tint(og); stamp(ow, n); }
  c.drawImage(offA, ox, oy, S, S);
  /* 3) 몸 명암: 왼쪽 위는 그대로, 오른쪽 아래로 갈수록 아주 옅은 남색 그늘 */
  if (!lite()) {
    b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, px, px); b.drawImage(offA, 0, 0); b.globalCompositeOperation = 'source-in';
    const sg = b.createLinearGradient(px * 0.3, px * 0.15, px * 0.7, px * 0.85); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.6, 'rgba(70,80,110,0.05)'); sg.addColorStop(1, 'rgba(40,46,70,0.15)');
    b.fillStyle = sg; b.fillRect(0, 0, px, px); b.globalCompositeOperation = 'source-over';
    c.drawImage(offB, ox, oy, S, S);
  }
}
function auraBack(c, x, y, sk, now, k) {
  if (!sk.aura) return;
  const R = G.R, cy = sy(y, 1.05 * R), pulse = 1 + Math.sin(now * 5) * 0.06;
  const g = c.createRadialGradient(x, cy, R * 0.2, x, cy, R * 1.5 * pulse);
  g.addColorStop(0, hexA(sk.aura, sk.glow * k)); g.addColorStop(1, hexA(sk.aura, 0));
  c.fillStyle = g; c.beginPath(); c.ellipse(x, cy, R * 1.5 * pulse, R * 1.7 * pulse, 0, 0, Math.PI * 2); c.fill();
  if (sk.ring) {
    c.strokeStyle = hexA(sk.aura, 0.75 * k); c.lineWidth = Math.max(2, U * 0.55);
    for (let i = 0; i < 2; i++) {
      const q = (now * 0.8 + i * 0.5) % 1, rr = R * (0.6 + 0.7 * q);
      c.globalAlpha = (1 - q); c.beginPath(); c.ellipse(x, sy(y), rr, rr * SE, 0, 0, Math.PI * 2); c.stroke();
    }
    c.globalAlpha = 1;
  }
}
const hexA = (h, a) => { const v = hex(h); return 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + a.toFixed(3) + ')'; };
function missile3d(m) {
  const base = M.c(M.t(m.x, HB(), m.y), M.ry(-m.a));
  const along = M.rz(-Math.PI / 2);
  prim(G.mBody, M.c(base, M.t(-0.75 * U, 0, 0), along), COL.white, 1, true);
  prim(G.mNose, M.c(base, M.t(4.65 * U, 0, 0), along), COL.red, 1, true);
  prim(G.mFinH, M.c(base, M.t(-3.6 * U, 0, 0)), COL.red, 1);
  prim(G.mFinV, M.c(base, M.t(-3.6 * U, 0, 0)), COL.red, 1);
}
const HB = () => 1.0 * G.R;
function bullet3d(b) {
  const base = M.c(M.t(b.x, HB(), b.y), M.ry(-Math.atan2(b.dy, b.dx))), along = M.rz(-Math.PI / 2);
  prim(G.bCap, M.c(base, M.t(-2.6 * U, 0, 0), along), COL.brass2, 1, true);
  prim(G.bBody, M.c(base, M.t(-0.6 * U, 0, 0), along), COL.brass, 1, true);
  prim(G.bTip, M.c(base, M.t(2.4 * U, 0, 0), along), COL.copper, 1, true);
}
function shell3d(k) {
  const p = Math.min(1, k.wt / k.w), h = 18 * G.R * (1 - p * p) + 1.5 * U;
  if (h > 22 * G.R) return;
  const base = M.c(M.t(k.x, h + 2.6 * U, k.y), M.ry(k.spin + k.wt * 3));
  prim(G.sBody, base, COL.shell, 1, true);
  prim(G.sBand, M.c(base, M.t(0, -0.9 * U, 0)), COL.yellow, 1, true);
  prim(G.sNose, M.c(base, M.t(0, -3.6 * U, 0)), COL.red, 1, true);
  prim(G.sFinA, M.c(base, M.t(0, 3.1 * U, 0)), COL.shell2, 1);
  prim(G.sFinB, M.c(base, M.t(0, 3.1 * U, 0)), COL.shell2, 1);
}

/* ---------- 배경: 경지마다 장소가 바뀐다 (지면 + 고정 소품) ---------- */
const STAGES = [
  { name: '시골 흙마당', floor: 'dirt', walls: true, pillars: true, props: true, grass: 110, grassCol: ['#7a9a3d', '#98b24a'], lamp: '255,226,150', vig: [70, 45, 20, 0.28],
    col: { wall: '#8a6a44', wall2: '#76593a', hz: '#a8834e', hzk: '#5a3f22', pillar: '#6e5032', pcap: '#5a3f22', lampc: '#ffe2a0', crate: '#d9bb62', barrel: '#8a5a32', barrel2: '#6e4a2a' } },
  { name: '도장 나무 마루', floor: 'wood', walls: true, pillars: true, props: true, grass: 0, lamp: '255,205,130', vig: [40, 22, 8, 0.4],
    col: { wall: '#efe4c8', wall2: '#e3d5b2', hz: '#4a2e1a', hzk: '#2e1c10', pillar: '#4e301c', pcap: '#2e1c10', lampc: '#fff0c8', crate: '#8a5a32', barrel: '#b0322a', barrel2: '#5a3820' } },
  { name: '활터', floor: 'sand', walls: true, pillars: true, props: false, grass: 160, grassCol: ['#6f9a3d', '#88b24a'], lamp: '255,240,200', vig: [60, 70, 30, 0.2],
    col: { wall: '#c9a878', wall2: '#b8976a', hz: '#3a3f4a', hzk: '#2a2e36', pillar: '#b8322a', pcap: '#3a3f4a', lampc: '#ffe9b0', crate: '#8a5a32', barrel: '#8a5a32', barrel2: '#6e4a2a' } },
  { name: '무관 연무장', floor: 'stone', walls: true, pillars: true, props: true, grass: 30, grassCol: ['#5f7a3a', '#7a9446'], lamp: '255,180,90', vig: [30, 25, 20, 0.32],
    col: { wall: '#8e8b84', wall2: '#7d7a73', hz: '#2f3540', hzk: '#222831', pillar: '#a8322a', pcap: '#2f3540', lampc: '#ffd28a', crate: '#7a5a3a', barrel: '#6e6a62', barrel2: '#5a564e' } },
  { name: '밤의 기와지붕', floor: 'roof', walls: true, pillars: false, props: false, grass: 0, lamp: '255,150,80', vig: [5, 8, 20, 0.55], night: true,
    col: { wall: '#2c3344', wall2: '#252b3a', hz: '#3c4558', hzk: '#1a1f2a', pillar: '#3a2a22', pcap: '#1a1f2a', lampc: '#ffb070', crate: '#3a2a22', barrel: '#3a2a22', barrel2: '#3a2a22' } },
  { name: '대나무 숲', floor: 'forest', walls: false, pillars: true, props: false, grass: 140, grassCol: ['#3f6a2e', '#5a8a3a'], lamp: '230,255,200', vig: [10, 30, 15, 0.45], mist: true,
    col: { wall: '#3f6a2e', wall2: '#355a27', hz: '#6a8a4a', hzk: '#2a3a20', pillar: '#8a8a80', pcap: '#6a6a62', lampc: '#fff6d0', crate: '#7a7a70', barrel: '#7a7a70', barrel2: '#6a6a62' } },
  { name: '설산 정상', floor: 'snow', walls: false, pillars: false, props: false, grass: 0, lamp: '200,220,255', vig: [40, 60, 100, 0.3], snow: true,
    col: { wall: '#8a909a', wall2: '#7a808a', hz: '#f4f8fc', hzk: '#c8d2de', pillar: '#7a808a', pcap: '#f4f8fc', lampc: '#e8f0ff', crate: '#8a909a', barrel: '#7a808a', barrel2: '#6a707a' } },
  { name: '구름 위 정자', floor: 'pavilion', walls: true, pillars: true, props: false, grass: 0, lamp: '255,190,120', vig: [120, 50, 40, 0.25],
    col: { wall: '#b8322a', wall2: '#a52a22', hz: '#f2c240', hzk: '#2a6a5a', pillar: '#b8322a', pcap: '#2a6a5a', lampc: '#ffe9b0', crate: '#8a5a32', barrel: '#8a5a32', barrel2: '#6e4a2a' } },
  { name: '밤하늘 위', floor: 'void', walls: false, pillars: true, props: false, grass: 0, lamp: '255,80,60', vig: [0, 0, 0, 0.6], night: true,
    col: { wall: '#1a1424', wall2: '#140f1c', hz: '#ff5a4a', hzk: '#1a1424', pillar: '#1c1428', pcap: '#ff5a4a', lampc: '#ff8a6a', crate: '#1a1424', barrel: '#1a1424', barrel2: '#1a1424' } }
];
let stageIdx = 0, bgFade = 0, bgDpr = 1;
const bgOld = document.createElement('canvas');
function setStage(i, fade) {
  i = clamp(i | 0, 0, STAGES.length - 1);
  if (i === stageIdx) return;
  if (fade && bgc.width) {
    bgOld.width = bgc.width; bgOld.height = bgc.height;
    bgOld.getContext('2d').drawImage(bgc, 0, 0);
    bgFade = 1;
  } else bgFade = 0;
  stageIdx = i; buildBg(bgDpr);
}
const bgc = document.createElement('canvas');
function buildBg(dpr) {
  bgDpr = dpr;
  const ST = STAGES[stageIdx];
  const AH = AD * SE, sc = Math.min(dpr, Math.sqrt(5e6 / (AW * AH)));
  bgc.width = Math.round(AW * sc); bgc.height = Math.round(AH * sc);
  const b = bgc.getContext('2d'); b.setTransform(sc, 0, 0, sc, 0, 0);
  let seed = 7 + stageIdx * 131; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const blob = (x, y, r, col, a) => { const g = b.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(' + col + ',' + a + ')'); g.addColorStop(1, 'rgba(' + col + ',0)'); b.fillStyle = g; b.fillRect(x - r, y - r * SE, r * 2, r * 2 * SE); };
  const savedCol = {}; for (const k in ST.col) { savedCol[k] = COL[k]; COL[k] = hex(ST.col[k]); }
  const lamps = [[10 * U, 10 * U], [AW - 10 * U, 10 * U], [10 * U, AD - 10 * U], [AW - 10 * U, AD - 10 * U], [AW / 2, 6 * U], [AW / 2, AD - 6 * U], [6 * U, AD / 2], [AW - 6 * U, AD / 2]];

  /* ===== 바닥 ===== */
  const F = ST.floor;
  if (F === 'dirt') {
    b.fillStyle = '#c4a272'; b.fillRect(0, 0, AW, AH);
    for (let i = 0; i < 70; i++) blob(rnd() * AW, rnd() * AH, (10 + rnd() * 40) * U, rnd() < 0.5 ? '120,85,45' : '235,210,160', 0.18);
    for (let i = 0; i < 500; i++) { b.fillStyle = rnd() < 0.5 ? 'rgba(110,80,50,0.45)' : 'rgba(240,220,180,0.5)'; b.beginPath(); b.ellipse(rnd() * AW, rnd() * AH, (0.3 + rnd() * 0.7) * U, (0.2 + rnd() * 0.5) * U * SE, 0, 0, 7); b.fill(); }
    b.lineWidth = 1.2; for (let i = 0; i < 220; i++) { const x = rnd() * AW, y = rnd() * AH, a = rnd() * 6, l = (1 + rnd() * 2) * U; b.strokeStyle = 'rgba(230,200,110,0.55)'; b.beginPath(); b.moveTo(x, y); b.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * SE); b.stroke(); }
  } else if (F === 'wood' || F === 'pavilion') {
    const base = F === 'wood' ? [176, 122, 72] : [150, 70, 45], ph = 6 * U * SE;
    b.fillStyle = 'rgb(' + base.join(',') + ')'; b.fillRect(0, 0, AW, AH);
    for (let y = 0, row = 0; y < AH; y += ph, row++) {
      let x = -rnd() * 40 * U;
      while (x < AW) {
        const len = (26 + rnd() * 40) * U, v = rnd() * 22 - 11;
        b.fillStyle = 'rgb(' + base.map(c => clamp(c + v, 0, 255) | 0).join(',') + ')'; b.fillRect(x + 1, y + 1, len - 2, ph - 2);
        b.strokeStyle = 'rgba(70,40,20,0.22)'; b.lineWidth = 1;
        for (let k = 0; k < 3; k++) { const gy = y + ph * (0.25 + k * 0.25) + (rnd() - 0.5) * 2; b.beginPath(); b.moveTo(x + 2, gy); b.bezierCurveTo(x + len * 0.3, gy + (rnd() - 0.5) * 3, x + len * 0.7, gy + (rnd() - 0.5) * 3, x + len - 2, gy); b.stroke(); }
        if (rnd() < 0.15) { b.fillStyle = 'rgba(70,40,20,0.35)'; b.beginPath(); b.ellipse(x + len * rnd(), y + ph / 2, 1.2 * U, 0.6 * U * SE, 0, 0, 7); b.fill(); }
        b.fillStyle = 'rgba(255,240,210,0.18)'; b.fillRect(x + 1, y + 1, len - 2, 1.5);
        b.fillStyle = 'rgba(40,20,10,0.5)'; b.fillRect(x + len - 1, y, 2, ph);
        x += len;
      }
      b.fillStyle = 'rgba(40,20,10,0.45)'; b.fillRect(0, y + ph - 1, AW, 1.5);
    }
    if (F === 'wood') {
      /* 가운데 수련용 원 표시 */
      b.save(); b.translate(AW / 2, AH / 2); b.scale(1, SE); b.strokeStyle = 'rgba(120,30,20,0.35)'; b.lineWidth = 2.5 * U;
      b.beginPath(); b.arc(0, 0, Math.min(AW, AD) * 0.28, 0, 7); b.stroke(); b.restore();
    } else {
      /* 정자 마루: 금빛 테두리 무늬 + 가장자리 구름 */
      b.strokeStyle = 'rgba(242,194,64,0.55)'; b.lineWidth = 1.2 * U; b.strokeRect(10 * U, 10 * U * SE, AW - 20 * U, AH - 20 * U * SE);
      b.strokeStyle = 'rgba(42,106,90,0.45)'; b.lineWidth = 0.8 * U; b.strokeRect(13 * U, 13 * U * SE, AW - 26 * U, AH - 26 * U * SE);
      const sun = b.createLinearGradient(0, 0, 0, AH); sun.addColorStop(0, 'rgba(255,170,90,0.28)'); sun.addColorStop(1, 'rgba(255,120,120,0.12)');
      b.fillStyle = sun; b.fillRect(0, 0, AW, AH);
      for (let i = 0; i < 90; i++) {
        const e = rnd() * 4 | 0, f = rnd(), d = rnd() * 7 * U;
        const cx = e === 0 ? f * AW : e === 1 ? AW - d : e === 2 ? f * AW : d, cy = (e === 0 ? d : e === 1 ? f * AD : e === 2 ? AD - d : f * AD) * SE;
        blob(cx, cy, (6 + rnd() * 10) * U, '255,240,235', 0.75);
      }
    }
  } else if (F === 'sand') {
    b.fillStyle = '#dcc596'; b.fillRect(0, 0, AW, AH);
    for (let i = 0; i < 60; i++) blob(rnd() * AW, rnd() * AH, (12 + rnd() * 40) * U, rnd() < 0.5 ? '170,140,90' : '250,235,200', 0.16);
    b.strokeStyle = 'rgba(150,120,80,0.18)'; b.lineWidth = 1.2;
    for (let y = 6 * U; y < AH; y += 3.2 * U * SE) { b.beginPath(); for (let x = 0; x <= AW; x += 8 * U) b.lineTo(x, y + Math.sin(x / (14 * U) + y) * 1.5); b.stroke(); }
    /* 위쪽: 과녁 줄 */
    for (let i = 0; i < 5; i++) {
      const tx = AW * (0.18 + i * 0.16), ty = 8 * U * SE;
      b.fillStyle = 'rgba(60,40,20,0.25)'; b.beginPath(); b.ellipse(tx + 2 * U, ty + 3.5 * U, 5 * U, 1.6 * U, 0, 0, 7); b.fill();
      b.fillStyle = '#7a5530'; b.fillRect(tx - 4.6 * U, ty - 1 * U, 1.2 * U, 4.6 * U); b.fillRect(tx + 3.4 * U, ty - 1 * U, 1.2 * U, 4.6 * U);
      b.fillStyle = '#f4efe2'; b.fillRect(tx - 4 * U, ty - 7 * U, 8 * U, 7 * U);
      b.fillStyle = '#1f2a3a'; b.fillRect(tx - 4 * U, ty - 7 * U, 8 * U, 1.4 * U); b.fillRect(tx - 4 * U, ty - 1.4 * U, 8 * U, 1.4 * U);
      b.fillStyle = '#c8322a'; b.beginPath(); b.arc(tx, ty - 3.5 * U, 1.6 * U, 0, 7); b.fill();
    }
  } else if (F === 'stone') {
    b.fillStyle = '#7d7a72'; b.fillRect(0, 0, AW, AH);
    const T = 22 * U, th = T * SE;
    for (let j = 0; j * th < AH; j++) for (let i = 0; i * T < AW + T; i++) {
      const x = i * T - (j % 2) * T * 0.5, y = j * th, v = rnd() * 18 - 9;
      b.fillStyle = 'rgb(' + [170 + v, 166 + v, 156 + v].map(c => c | 0).join(',') + ')'; b.fillRect(x + 2, y + 2, T - 4, th - 4);
      b.fillStyle = 'rgba(255,255,255,0.18)'; b.fillRect(x + 2, y + 2, T - 4, 2);
      b.fillStyle = 'rgba(40,35,30,0.25)'; b.fillRect(x + 2, y + th - 4, T - 4, 2);
      if (rnd() < 0.35) { b.strokeStyle = 'rgba(60,55,50,0.4)'; b.lineWidth = 1; b.beginPath(); let cx = x + rnd() * T, cy = y + rnd() * th; b.moveTo(cx, cy); for (let k = 0; k < 3; k++) { cx += (rnd() - 0.5) * 6 * U; cy += (rnd() - 0.5) * 4 * U * SE; b.lineTo(cx, cy); } b.stroke(); }
      if (rnd() < 0.2) blob(x + rnd() * T, y + th - 3, 3 * U, '90,120,60', 0.35);
    }
  } else if (F === 'roof') {
    b.fillStyle = '#323a4c'; b.fillRect(0, 0, AW, AH);
    const tw = 6 * U, rh = 4.2 * U * SE;
    for (let y = 0, r = 0; y < AH + rh; y += rh, r++) {
      for (let x = -(r % 2) * tw / 2; x < AW + tw; x += tw) {
        const v = (rnd() * 14 - 7) | 0;
        b.fillStyle = 'rgb(' + (52 + v) + ',' + (60 + v) + ',' + (80 + v) + ')';
        b.beginPath(); b.moveTo(x, y); b.quadraticCurveTo(x + tw / 2, y + rh * 1.5, x + tw, y); b.lineTo(x + tw, y - rh * 0.2); b.quadraticCurveTo(x + tw / 2, y + rh * 1.1, x, y - rh * 0.2); b.closePath(); b.fill();
        b.strokeStyle = 'rgba(160,180,220,0.22)'; b.lineWidth = 1.2; b.beginPath(); b.moveTo(x + 1, y - rh * 0.1); b.quadraticCurveTo(x + tw / 2, y + rh * 1.2, x + tw - 1, y - rh * 0.1); b.stroke();
      }
      if (r % 9 === 0) { b.fillStyle = 'rgba(20,24,34,0.85)'; b.fillRect(0, y - 1.4 * U * SE, AW, 2.2 * U * SE); b.fillStyle = 'rgba(170,190,230,0.25)'; b.fillRect(0, y - 1.4 * U * SE, AW, 1.5); }
    }
    blob(AW * 0.78, AH * 0.12, Math.max(AW, AH) * 0.45, '170,195,255', 0.22);
  } else if (F === 'forest') {
    b.fillStyle = '#5b6a3c'; b.fillRect(0, 0, AW, AH);
    for (let i = 0; i < 80; i++) blob(rnd() * AW, rnd() * AH, (8 + rnd() * 30) * U, rnd() < 0.5 ? '60,90,40' : '140,150,90', 0.25);
    for (let i = 0; i < 650; i++) { const x = rnd() * AW, y = rnd() * AH, a = rnd() * 6; b.save(); b.translate(x, y); b.rotate(a); b.scale(1, SE); b.fillStyle = rnd() < 0.6 ? 'rgba(130,140,60,0.55)' : 'rgba(80,110,50,0.6)'; b.beginPath(); b.ellipse(0, 0, (1.2 + rnd() * 1.4) * U, 0.35 * U, 0, 0, 7); b.fill(); b.restore(); }
    for (let i = 0; i < 26; i++) { const x = rnd() * AW, y = rnd() * AH, r = (1 + rnd() * 2.2) * U; b.fillStyle = 'rgba(30,40,25,0.3)'; b.beginPath(); b.ellipse(x + r * 0.3, y + r * 0.4 * SE, r, r * SE * 0.8, 0, 0, 7); b.fill(); b.fillStyle = '#8c8f80'; b.beginPath(); b.ellipse(x, y, r, r * SE * 0.85, 0, 0, 7); b.fill(); b.fillStyle = 'rgba(255,255,255,0.25)'; b.beginPath(); b.ellipse(x - r * 0.25, y - r * 0.25 * SE, r * 0.5, r * SE * 0.35, 0, 0, 7); b.fill(); }
  } else if (F === 'snow') {
    b.fillStyle = '#e9eff6'; b.fillRect(0, 0, AW, AH);
    for (let i = 0; i < 70; i++) blob(rnd() * AW, rnd() * AH, (10 + rnd() * 36) * U, rnd() < 0.6 ? '150,175,215' : '255,255,255', 0.25);
    b.strokeStyle = 'rgba(160,185,220,0.35)'; b.lineWidth = 1.3;
    for (let i = 0; i < 160; i++) { const x = rnd() * AW, y = rnd() * AH, l = (4 + rnd() * 12) * U; b.beginPath(); b.moveTo(x, y); b.quadraticCurveTo(x + l * 0.5, y - 2, x + l, y + 1); b.stroke(); }
    for (let i = 0; i < 46; i++) {
      const e = rnd() * 4 | 0, f = rnd(), d = rnd() * 10 * U, r = (2 + rnd() * 4) * U;
      const x = e === 0 ? f * AW : e === 1 ? AW - d : e === 2 ? f * AW : d, y = (e === 0 ? d : e === 1 ? f * AD : e === 2 ? AD - d : f * AD) * SE;
      b.fillStyle = 'rgba(80,100,140,0.25)'; b.beginPath(); b.ellipse(x + r * 0.3, y + r * 0.35, r * 1.1, r * 0.55, 0, 0, 7); b.fill();
      b.fillStyle = '#7c8390'; b.beginPath(); b.moveTo(x - r, y); b.lineTo(x - r * 0.4, y - r * 1.1); b.lineTo(x + r * 0.5, y - r * 0.9); b.lineTo(x + r, y); b.closePath(); b.fill();
      b.fillStyle = '#f6f9fc'; b.beginPath(); b.moveTo(x - r * 0.75, y - r * 0.45); b.lineTo(x - r * 0.4, y - r * 1.1); b.lineTo(x + r * 0.5, y - r * 0.9); b.lineTo(x + r * 0.7, y - r * 0.4); b.quadraticCurveTo(x, y - r * 0.6, x - r * 0.75, y - r * 0.45); b.fill();
    }
  } else if (F === 'void') {
    const vg0 = b.createLinearGradient(0, 0, 0, AH); vg0.addColorStop(0, '#120a20'); vg0.addColorStop(1, '#07040c');
    b.fillStyle = vg0; b.fillRect(0, 0, AW, AH);
    for (let i = 0; i < 14; i++) blob(rnd() * AW, rnd() * AH, (20 + rnd() * 50) * U, rnd() < 0.5 ? '120,40,160' : '180,40,40', 0.16);
    for (let i = 0; i < 700; i++) { const r = rnd(); b.fillStyle = 'rgba(255,255,255,' + (0.25 + r * 0.6).toFixed(2) + ')'; b.fillRect(rnd() * AW, rnd() * AH, r < 0.92 ? 1.2 : 2.4, r < 0.92 ? 1.2 : 2.4); }
    /* 바닥의 붉은 진법 문양 */
    b.save(); b.translate(AW / 2, AH / 2); b.scale(1, SE); b.strokeStyle = 'rgba(255,90,70,0.22)'; b.lineWidth = 1.5;
    const RR = Math.min(AW, AD) * 0.42;
    for (const f of [1, 0.78, 0.5]) { b.beginPath(); b.arc(0, 0, RR * f, 0, 7); b.stroke(); }
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; b.beginPath(); b.moveTo(Math.cos(a) * RR * 0.5, Math.sin(a) * RR * 0.5); b.lineTo(Math.cos(a) * RR, Math.sin(a) * RR); b.stroke(); }
    b.beginPath(); for (let k = 0; k <= 8; k++) { const a = k * Math.PI * 3 / 4; b[k ? 'lineTo' : 'moveTo'](Math.cos(a) * RR * 0.78, Math.sin(a) * RR * 0.78); } b.stroke();
    b.restore();
  }

  /* 조명 웅덩이 */
  if (ST.pillars) for (const [lx, ly] of lamps) blob(lx, ly * SE, 40 * U, ST.lamp, ST.night ? 0.42 : 0.3);
  /* 가장자리 어둡게 */
  const [vr, vgc, vb, va] = ST.vig;
  const vg = b.createRadialGradient(AW / 2, AH / 2, Math.min(AW, AH) * 0.35, AW / 2, AH / 2, Math.max(AW, AH) * 0.75);
  vg.addColorStop(0, 'rgba(' + vr + ',' + vgc + ',' + vb + ',0)'); vg.addColorStop(1, 'rgba(' + vr + ',' + vgc + ',' + vb + ',' + va + ')');
  b.fillStyle = vg; b.fillRect(0, 0, AW, AH);
  /* 풀 */
  for (let i = 0; i < ST.grass; i++) {
    const edge = rnd() * 4 | 0, f = rnd(), d = (6 + rnd() * 6) * U;
    const gx = edge === 0 ? f * AW : edge === 1 ? AW - d : edge === 2 ? f * AW : d, gy = edge === 0 ? d : edge === 1 ? f * AD : edge === 2 ? AD - d : f * AD;
    for (let k = 0; k < 7; k++) {
      const bx = gx + (rnd() - 0.5) * 3 * U, by = gy * SE, h = (1.6 + rnd() * 2) * U, lean = (rnd() - 0.5) * 1.6 * U;
      b.strokeStyle = rnd() < 0.5 ? ST.grassCol[0] : ST.grassCol[1]; b.lineWidth = 1.6; b.beginPath(); b.moveTo(bx, by); b.quadraticCurveTo(bx + lean * 0.3, by - h * 0.6, bx + lean, by - h); b.stroke();
    }
  }
  /* 대나무 (숲) */
  if (F === 'forest') {
    for (let i = 0; i < 80; i++) {
      const e = rnd() * 4 | 0, f = rnd(), d = rnd() * 6 * U;
      const x = e === 0 ? f * AW : e === 1 ? AW - d : e === 2 ? f * AW : d, y = (e === 0 ? d : e === 1 ? f * AD : e === 2 ? AD - d : f * AD) * SE;
      const h = (14 + rnd() * 22) * U, w = (0.9 + rnd() * 0.6) * U, g = 90 + rnd() * 50 | 0;
      b.fillStyle = 'rgba(20,30,15,0.25)'; b.beginPath(); b.ellipse(x + 1.5 * U, y + 0.6 * U, w * 1.4, w * 0.5, 0, 0, 7); b.fill();
      b.fillStyle = 'rgb(' + (g - 40) + ',' + g + ',' + (g - 60) + ')'; b.fillRect(x - w / 2, y - h, w, h);
      b.fillStyle = 'rgba(255,255,220,0.2)'; b.fillRect(x - w / 2, y - h, w * 0.3, h);
      for (let k = 1; k < 5; k++) { b.fillStyle = 'rgba(30,50,20,0.6)'; b.fillRect(x - w * 0.6, y - h * k / 5, w * 1.2, 1.4); }
    }
  }
  const shadow = (x, y, w, d) => { b.fillStyle = 'rgba(40,30,15,0.25)'; b.beginPath(); b.ellipse(x + w * 0.15, sy(y) + 3, w * 0.62, d * 0.62 * SE, 0, 0, Math.PI * 2); b.fill(); };
  /* 벽 */
  const wallLine = (x0, y0, x1, y1) => {
    const len = Math.hypot(x1 - x0, y1 - y0), cnt = Math.max(1, Math.round(len / (8 * U))), rot = Math.atan2(y1 - y0, x1 - x0);
    for (let i = 0; i < cnt; i++) {
      const f = (i + 0.5) / cnt, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f, m = M.c(M.t(x, 0, y), M.ry(-rot));
      prim(G.wall, M.c(m, M.t(0, 2.5 * U, 0)), i % 2 ? COL.wall : COL.wall2, 1);
      prim(G.cap, M.c(m, M.t(0, 5.5 * U, 0)), i % 2 ? COL.hz : COL.hzk, 1);
    }
  };
  if (ST.walls) {
    wallLine(0, 2.3 * U, AW, 2.3 * U);
    wallLine(2.3 * U, 4.6 * U, 2.3 * U, AD - 4.6 * U);
    wallLine(AW - 2.3 * U, 4.6 * U, AW - 2.3 * U, AD - 4.6 * U);
    wallLine(0, AD - 2.3 * U, AW, AD - 2.3 * U);
  }
  if (ST.pillars) for (const [lx, ly] of lamps) {
    const px = clamp(lx, 4 * U, AW - 4 * U), py = clamp(ly, 4 * U, AD - 4 * U);
    prim(G.pillar, M.t(px, 5.5 * U, py), COL.pillar, 1);
    prim(G.pcap, M.t(px, 11.7 * U, py), COL.pcap || COL.wall2, 1);
    prim(G.lamp, M.t(px, 13.6 * U, py), COL.lampc, 1, true);
  }
  if (ST.props) {
    const crate = (x, y, r) => { shadow(x, y, 8 * U, 8 * U); prim(G.crate, M.c(M.t(x, 3.5 * U, y), M.ry(r)), COL.crate, 1); };
    const barrel = (x, y, red) => { shadow(x, y, 5 * U, 5 * U); prim(G.barrel, M.t(x, 3 * U, y), red ? COL.barrel : COL.barrel2, 1, true); prim(G.band, M.t(x, 4.2 * U, y), COL.hzk, 1, true); prim(G.band, M.t(x, 1.6 * U, y), COL.hzk, 1, true); };
    crate(16 * U, 12 * U, 0.3); crate(24 * U, 11 * U, -0.1); barrel(16 * U, 20 * U, true);
    crate(AW - 16 * U, AD - 14 * U, 0.2); barrel(AW - 25 * U, AD - 12 * U, false); barrel(AW - 16 * U, AD - 22 * U, true);
    barrel(AW - 18 * U, 12 * U, false); crate(14 * U, AD - 15 * U, -0.25);
  }
  flush(b);
  if (ST.pillars) for (const [lx, ly] of lamps) {
    const px = clamp(lx, 4 * U, AW - 4 * U), py = clamp(ly, 4 * U, AD - 4 * U), yy = sy(py, 13.6 * U);
    const rg = b.createRadialGradient(px, yy, 0, px, yy, 7 * U); rg.addColorStop(0, 'rgba(' + ST.lamp + ',0.85)'); rg.addColorStop(1, 'rgba(' + ST.lamp + ',0)');
    b.fillStyle = rg; b.fillRect(px - 7 * U, yy - 7 * U, 14 * U, 14 * U);
  }
  /* 안개 (숲) */
  if (ST.mist) for (let i = 0; i < 9; i++) { const y = rnd() * AH; const mg = b.createLinearGradient(0, y - 10 * U, 0, y + 10 * U); mg.addColorStop(0, 'rgba(230,240,225,0)'); mg.addColorStop(0.5, 'rgba(230,240,225,0.16)'); mg.addColorStop(1, 'rgba(230,240,225,0)'); b.fillStyle = mg; b.fillRect(0, y - 10 * U, AW, 20 * U); }
  for (const k in savedCol) COL[k] = savedCol[k];
}
function rrp(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

/* ---------- 화면 크기 ---------- */
let P = null;
/* iOS 홈 화면 앱은 가로일 때 innerHeight가 상태바만큼 짧게 나오는 버그가 있어 화면 크기를 직접 씀 */
const IOS_APP = (navigator.standalone === true) || (/iP(hone|od|ad)/.test(navigator.userAgent) && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);
/* (꺼 둠) 세로 화면을 90도 돌려서 그리는 방식 */
let ROT = false;
function viewSize() {
  let w = innerWidth, h = innerHeight;
  if (IOS_APP && screen.width && screen.height) {
    const a = Math.max(screen.width, screen.height), b = Math.min(screen.width, screen.height);
    if (w > h) { w = a; h = b; } else { w = b; h = a; }
  }
  ROT = false;   /* 세로 화면을 돌려 그리는 방식은 아이폰에서 화면이 잘려서 끔: 세로면 '가로로 돌려 주세요' 안내 */
  return ROT ? { w: h, h: w } : { w, h };
}
/* 돌린 화면에서의 터치 좌표 → 게임 좌표 */
const PX = e => ROT ? e.clientY : e.clientX;
const PY = e => ROT ? H - e.clientX : e.clientY;
let UIZ = 1;
function resize() {
  const dpr = rdpr();
  const vs = viewSize(); W = vs.w; H = vs.h;
  document.documentElement.style.setProperty('--app-w', W + 'px');
  document.documentElement.style.setProperty('--app-h', H + 'px');
  document.documentElement.style.setProperty('--vh', H / 100 + 'px');
  document.documentElement.style.setProperty('--vw', W / 100 + 'px');
  /* 큰 화면(PC)에서는 글자·버튼을 화면 크기에 맞춰 키운다. 폰 크기에서는 1 그대로 */
  UIZ = Math.max(1, Math.min(1.7, W / 1050, H / 600));
  document.documentElement.style.setProperty('--uiz', UIZ.toFixed(3));
  document.body.classList.toggle('rot', ROT);
  /* 아이폰은 문서 높이보다 아래는 잘라서 그리므로, 돌렸을 때 문서 크기도 세로 화면 전체로 맞춘다 */
  document.documentElement.style.width = ROT ? H + 'px' : '';
  document.documentElement.style.height = ROT ? W + 'px' : '';
  document.body.style.transform = ROT ? 'translateX(' + H + 'px) rotate(90deg)' : '';
  GH = H / SE; AW = Math.round(W * 1.8); AD = GH * 1.8;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  U = clamp(Math.min(W, H) / 100, 3.2, 6);
  const cs = getComputedStyle($('safe'));
  const st = parseFloat(cs.paddingTop) || 0, sr = parseFloat(cs.paddingRight) || 0, sb = parseFloat(cs.paddingBottom) || 0, sl = parseFloat(cs.paddingLeft) || 0;
  /* 돌린 화면: 세로 화면의 위(노치)는 게임의 왼쪽, 아래(홈 막대)는 오른쪽이 된다 */
  SA = ROT ? { t: sr, r: sb, b: sl, l: st } : { t: st, r: sr, b: sb, l: sl };
  buildModels();
  buildBg(dpr);
  if (P) { P.r = G.R; P.hr = 2.8 * U; clampP(); updateCam(0, true); }
  checkRotate();
}
function clampP() {
  const R = G.R;
  P.x = clamp(P.x, 0.7 * R + 8 * U, AW - 0.7 * R - 8 * U);
  P.y = clamp(P.y, 1.2 * R + 7 * U, AD - 0.5 * R - 6 * U);
}
function updateCam(dt, snap) {
  if (!P) return;
  const tx = clamp(P.x - W / 2, 0, Math.max(0, AW - W)), ty = clamp(P.y - GH * 0.55, 0, Math.max(0, AD - GH));
  const k = snap ? 1 : 1 - Math.exp(-7 * dt);
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
}
function checkRotate() {
  const need = coarse && H > W;
  $('rotate').classList.toggle('hidden', !need);
  if (need && state === 'play') pause();
}
const playerSpeed = () => Math.max(W, H) / 3.2;
const TURN = 16, VTURN = 20;
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
/* 사용자 UI 배치: 위치는 화면 비율(0~1), s는 크기 배율. 조이스틱은 왼쪽 절반, 버튼은 오른쪽 절반 안에서만 */
let UIL = store.get('ui', {}) || {};
const uiS = k => (UIL[k] && UIL[k].s) || 1;
const JOY_R = () => clamp(H * 0.115, 38, 56) * uiS('joy');
const joyHome = () => {
  const JR = JOY_R();
  if (!UIL.joy) return { x: SA.l + JR + 18, y: H - SA.b - JR - 14 };
  return { x: clamp(UIL.joy.x * W, SA.l + JR + 4, W / 2 - JR - 4), y: clamp(UIL.joy.y * H, SA.t + JR + 4, H - SA.b - JR - 4) };
};
const actBtn = () => {
  const r = clamp(H * 0.09, 30, 44) * uiS('btn');
  if (!UIL.btn) return { x: W - SA.r - r - 18, y: H - SA.b - r - 14, r };
  return { x: clamp(UIL.btn.x * W, W / 2 + r + 4, W - SA.r - r - 4), y: clamp(UIL.btn.y * H, SA.t + r + 4, H - SA.b - r - 4), r };
};
/* 스킬 버튼: 패링 버튼과 같은 크기로 그 왼쪽에. 따로 위치·크기를 바꿀 수 있다 (오른쪽 절반 안) */
const sklBtn = () => {
  const r = clamp(H * 0.09, 30, 44) * uiS('skl');
  if (!UIL.skl) { const b = actBtn(); return { x: Math.max(W / 2 + r + 4, b.x - b.r - r - 16), y: b.y, r }; }
  return { x: clamp(UIL.skl.x * W, W / 2 + r + 4, W - SA.r - r - 4), y: clamp(UIL.skl.y * H, SA.t + r + 4, H - SA.b - r - 4), r };
};
let tierRect = null;
function drawTier(label, rk, compact) {
  const sc = uiS('tier');
  const fs = Math.round((compact ? clamp(H * 0.04, 13, 17) : clamp(H * 0.048, 16, 21)) * sc), ph = fs + 10;
  ctx.font = '700 ' + fs + 'px "Noto Sans KR", sans-serif';
  const lw = ctx.measureText(label).width + 20 + fs * 1.7;
  let lx, ly;
  if (UIL.tier) {
    lx = clamp(UIL.tier.x * W - lw / 2, SA.l + 2, W - SA.r - lw - 2); ly = clamp(UIL.tier.y * H - ph / 2, SA.t + 2, H - SA.b - ph - 2);
  } else if (compact) {
    const ssz = clamp(H * 0.1, 34, 60);
    ctx.font = Math.round(ssz) + 'px "Black Han Sans", sans-serif';
    const scW = Math.max(ctx.measureText(String(score)).width, ctx.measureText('00').width);
    ctx.font = '700 ' + fs + 'px "Noto Sans KR", sans-serif';
    lx = W / 2 - scW / 2 - 14 - lw; ly = SA.t + 10 + ssz * 0.5 - ph / 2 + 2;
  } else { lx = W / 2 - lw / 2; ly = SA.t + 12 + clamp(H * 0.13, 44, 84); }
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(30,24,12,0.5)'; rrp(ctx, lx, ly, lw, ph, ph / 2); ctx.fill();
  ctx.fillStyle = rk.color; ctx.fillText(label, lx + fs * 1.6 + 6, ly + 5);
  drawEmblem(ctx, lx + fs * 0.85, ly + ph / 2, fs * 2, rk.tier);
  ctx.textAlign = 'center';
  return (tierRect = { x: lx, y: ly, w: lw, h: ph });
}

/* ---------- 상태 ---------- */
let state = 'title';
let mode = coarse ? 'touch' : 'kb';
let bolts = [], blasts = [], lasers = [], missiles = [], parts = [], texts = [], ghosts = [], trail = [], clickFx = [];
let rankPop = 0, t = 0, score = 0, spawnT = 0, gauge = 0, accelT = 0, ghostT = 0, shake = 0, slow = 0, deadT = 0, pop = 0, btnFlash = 0, liveRank = 0;
let moveTarget = null, moveSrc = 'kb';
const AFX = [
  { tint: '30,110,255', ghost: '#5fd8ff', shock: 0 },
  { tint: '224,154,90', ghost: '#f0a868', shock: 1 },
  { tint: '200,220,245', ghost: '#eef4ff', shock: 1 },
  { tint: '255,190,40', ghost: '#ffc83d', shock: 2, lines: true },
  { tint: '60,220,200', ghost: '#4fe3d0', shock: 2, lines: true, stream: true },
  { tint: '50,220,120', ghost: '#38e889', shock: 2, lines: true, stream: true },
  { tint: '130,190,255', ghost: '#9fd0ff', shock: 3, lines: true, stream: true, shards: true },
  { tint: '90,30,150', ghost: '#c27bff', shock: 3, lines: true, stream: true, shards: true, bolt: true, dark: true },
  { tint: '150,20,10', ghost: '#ff5a4a', shock: 3, lines: true, stream: true, shards: true, bolt: true, dark: true }
];
let shocks = [];
const GAUGE_PER = 1 / 17, ACCEL_T = 3, WORLD_SLOW = 0.25;

/* ---------- 난이도 ---------- */
function interval() {
  if (t < 15) return 1.2;
  if (t < 45) return 0.9;
  if (t < 90) return 0.7;
  return Math.max(0.38, 0.7 - (t - 90) / 10 * 0.03);
}
function speedMul() {
  if (t < 45) return 1;
  if (t < 90) return 1.2;
  return Math.min(1.6, 1.2 + (t - 90) / 10 * 0.04);   /* 기본 속도를 올린 만큼 후반 상한은 살짝 낮춰 불가능해지지 않게 */
}
/* 무기 속도: 기본이 빠르고, 금종조 +25% · 심안 +20% */
const weapMul = () => 1;
/* 이동 속도: 기본은 예전의 75%, 경신술 +25%(= 예전 기본), 호신강기 -10%. 무기 속도는 그대로 */
const moveMul = () => 0.75 + (hasP('gyeongsin') ? 0.25 : 0) - (hasP('geumgang') ? 0.15 : 0);
const boltSpeed = () => playerSpeed() * 1.8 * speedMul() * weapMul();
const warnBolt = () => Math.max(0.35, 0.6 * (1 - t / 400));
const warnBlast = () => Math.max(0.55, 1.0 * (1 - t / 400));
const warnLaser = () => Math.max(0.6, 1.0 * (1 - t / 400));

/* ---------- 입력 ---------- */
const keys = new Set();
const MOVE_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
let joy = null;
const mouse = { x: 0, y: 0, rmb: false };
function setMode(m) { if (mode !== m) { mode = m; document.body.dataset.mode = m; hints(); } }
function hints() {
  $('tHint').textContent = mode === 'touch'
    ? '왼손으로 이동 · 오른쪽 탭으로 튕겨내기 · 왼쪽 버튼으로 스킬'
    : 'WASD·우클릭 이동 · Space/클릭 튕겨내기 · F 스킬 · Esc 일시정지';
  $('rHint').classList.toggle('hidden', mode === 'touch');
}
addEventListener('pointerdown', e => { setMode(e.pointerType === 'mouse' ? 'kb' : 'touch'); audio(); }, true);
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (state !== 'play' && e.target && e.target.tagName === 'BUTTON' && (k === 'enter' || k === ' ')) return;
  if (MOVE_KEYS.includes(k) || [' ', 'f', 'e', 'escape', 'p', 'enter'].includes(k)) e.preventDefault();
  setMode('kb'); audio();
  if (state === 'play') {
    if (MOVE_KEYS.includes(k)) { keys.add(k); moveSrc = 'kb'; moveTarget = null; }
    if (k === ' ' && !e.repeat) parry();
    if ((k === 'f' || k === 'e' || k === 'shift') && !e.repeat) useSkill();
    if (k === 'escape' || k === 'p') pause();
  } else if (state === 'pause') {
    if (k === 'escape' || k === 'p' || ((k === ' ' || k === 'enter') && !e.repeat)) resume();
  } else if (state === 'uiedit') { if (k === 'escape' || k === 'enter') closeUiEdit(); }
  else if (!$('maintOv').classList.contains('hidden')) { if (k === 'escape' || k === 'enter' || k === ' ') $('maintOv').classList.add('hidden'); }
  else if (!$('authOv').classList.contains('hidden')) { return; }
  else if (!$('splashOv').classList.contains('hidden')) { if ((k === ' ' || k === 'enter') && !e.repeat) splashTap(); }
  else if (!$('nickOv').classList.contains('hidden')) { return; }
  else if (!$('rankOv').classList.contains('hidden')) { if (k === 'escape') closeRanks(); }
  else if (!$('buildOv').classList.contains('hidden')) { if (k === 'escape') closeBuild(); }
  else if (!$('setOv').classList.contains('hidden')) { if (k === 'escape') closeSettings(); }
  else if (!$('skinOv').classList.contains('hidden')) { if (k === 'escape') closeSkins(); }
  else if ((state === 'title' || state === 'result') && (k === ' ' || k === 'enter') && !e.repeat) start(state === 'result' && practice);
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => { keys.clear(); mouse.rmb = false; if (state === 'play') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(); });
const toGround = (cx, cy) => ({ x: cx + cam.x, y: cy / SE + cam.y });
cv.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') {
    const g = toGround(PX(e), PY(e)); mouse.x = g.x; mouse.y = g.y;
    if (e.button === 2 && state === 'play') { mouse.rmb = true; setTarget(g.x, g.y, true); }
    if (e.button === 0 && state === 'play') parry();
    return;
  }
  if (state !== 'play') return;
  e.preventDefault();
  if (PX(e) < W / 2) {
    if (!joy) {
      const jh = joyHome(), near = Math.hypot(PX(e) - jh.x, PY(e) - jh.y) < JOY_R() * 1.6;
      joy = { id: e.pointerId, ox: near ? jh.x : PX(e), oy: near ? jh.y : PY(e), x: PX(e), y: PY(e) }; moveSrc = 'joy'; moveTarget = null;
    }
  } else {
    const sb = sklBtn(), ab = actBtn(), ds = Math.hypot(PX(e) - sb.x, PY(e) - sb.y), da = Math.hypot(PX(e) - ab.x, PY(e) - ab.y);
    if (runS && ds < sb.r * 1.2 && ds < da) useSkill(); else parry();
  }
});
addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') {
    const g = toGround(PX(e), PY(e)); mouse.x = g.x; mouse.y = g.y;
    if (mouse.rmb && state === 'play') setTarget(g.x, g.y, false);
    return;
  }
  if (joy && e.pointerId === joy.id) { joy.x = PX(e); joy.y = PY(e); }
});
const release = e => {
  if (e.pointerType === 'mouse') { if (e.button === 2 || !(e.buttons & 2)) mouse.rmb = false; return; }
  if (joy && e.pointerId === joy.id) joy = null;
};
addEventListener('pointerup', release);
addEventListener('pointercancel', release);
function setTarget(x, y, fx) {
  moveTarget = { x: clamp(x, 0, AW), y: clamp(y, 0, AD) }; moveSrc = 'mouse';
  if (fx) clickFx.push({ x: moveTarget.x, y: moveTarget.y, t: 0 });
}
function moveVec() {
  if (joy) {
    const dx = joy.x - joy.ox, dy = joy.y - joy.oy, l = Math.hypot(dx, dy), R = JOY_R(), dead = 8;
    if (l < dead) return { x: 0, y: 0, m: 0 };
    return { x: dx / l, y: dy / l, m: 1 };
  }
  let x = 0, y = 0;
  if (keys.has('a') || keys.has('arrowleft')) x--;
  if (keys.has('d') || keys.has('arrowright')) x++;
  if (keys.has('w') || keys.has('arrowup')) y--;
  if (keys.has('s') || keys.has('arrowdown')) y++;
  if (x || y) { const l = Math.hypot(x, y); return { x: x / l, y: y / l, m: 1 }; }
  if (moveTarget && P) {
    const dx = moveTarget.x - P.x, dy = moveTarget.y - P.y, l = Math.hypot(dx, dy);
    if (l < 2) { moveTarget = null; return { x: 0, y: 0, m: 0 }; }
    return { x: dx / l, y: dy / l, m: 1, cap: l };
  }
  return { x: 0, y: 0, m: 0 };
}

/* ---------- 행동 ---------- */
/* ---------- 빌드: 패링(고정) + 스킬 1칸 + 패시브 1칸 ----------
   수련치(판마다 점수 + 패링 수)가 쌓이면 정해진 순서대로 하나씩 열린다 */
const BUILD = {
  roll: { kind: 'skill', name: '섬보', desc: '번쩍하는 걸음으로 움직이는 방향을 향해 짧게 빠져나가요 (무적 없음)', cost: 0.3, tag: '게이지 적게' },
  geumgang: { kind: 'passive', name: '금강불괴', desc: '최대 목숨 2개. 목숨이 깎이면 1분마다 목숨을 채우는 영약이 떨어져요', minus: '이동 속도 -15%' },
  qinggong: { kind: 'skill', name: '경공', desc: '3초 동안 주변이 느려져요', cost: 1.0, tag: '게이지 많이' },
  chukji: { kind: 'skill', name: '축지법', desc: '움직이는 방향으로 짧게 순간이동', cost: 0.45, tag: '게이지 적게~중간' },
  gyeongsin: { kind: 'passive', name: '경신술', desc: '이동 속도 +25%, 피할 때 차는 게이지 +50%', minus: '튕겨내기 범위가 조금 좁아져요' },
  clone: { kind: 'skill', name: '분신술', desc: '3초 동안 분신이 곁을 지키며 다가오는 무기를 대신 쳐내요', cost: 1.0, tag: '게이지 많이' },
  simAn: { kind: 'passive', name: '심안', desc: '아슬·튕겨내기 범위가 크게(+50%) 넓어지고, 헛쳐도 0.4초 · 성공하면 바로 다시 튕겨낼 수 있어요', minus: '스킬을 쓸 수 없어요 (장착해도 꺼져요)' },
  muyeong: { kind: 'skill', name: '무영신법', desc: '몸이 그림자처럼 흐려져 3.5초 동안 무적', cost: 2.0, tag: '게이지 매우 많이' },
  hosin: { kind: 'skill', name: '호신강기', desc: '6초 동안 강기막이 몸을 감싸 처음 맞는 공격 1번을 막아 줘요 (막으면 주변도 튕겨냄). 막이 있는 동안은 제자리에서 움직일 수 없어요 (튕겨내기는 가능)', cost: 1.0, tag: '게이지 많이' },
  geomgi: { kind: 'skill', name: '검기', desc: '바라보는 방향으로 넓은 검기를 날려 궤적의 공격과 장애물을 지워요. 없앤 공격은 점수·콤보에 포함되지 않아요', cost: 1.0, tag: '게이지 많이' },
  whirl: { kind: 'skill', name: '회선검', desc: '원 안의 공격을 한꺼번에 쳐내요 (낙하물·검기·사슬추 포함). 회선검으로 쳐낸 공격은 내공 게이지를 채우지 않아요', cost: 0.7, tag: '게이지 조금 많이' },
  heupgi: { kind: 'passive', name: '흡기', desc: '튕겨내면 게이지 3배', minus: '그냥 피하기로는 게이지가 안 차요' },
  pacheon: { kind: 'passive', name: '파천', desc: '검기·자객·사슬추를 포함한 공격을 튕겨내요. 낙하 공격은 바닥 경고원이 하늘색일 때 튕겨낼 수 있어요', minus: '튕겨내기 재사용 대기시간 1.6초' }
};
/* 해금은 내공 몇 년에 열리는지로 정한다 (n년 = 수련치 10·n·(n+1)) */
const UNLOCK_Y = [['roll', 1], ['geumgang', 3], ['qinggong', 4], ['hosin', 5], ['chukji', 7], ['gyeongsin', 8], ['clone', 10], ['simAn', 11], ['geomgi', 12], ['whirl', 13], ['heupgi', 15], ['muyeong', 16], ['pacheon', 17]];
const UNLOCK = UNLOCK_Y.map(([id, y]) => [id, 10 * y * (y + 1), y]);
/* 예전부터 하던 사람은 최고 기록만큼 수련치를 미리 쌓아 둔다 (초가속을 잃지 않게) */
/* 내공: 누적 수련치로 끝없이 오르는 '오래 수련한 정도'. 1년 = 20, 2년 = 60, n년 = 10·n·(n+1).
   60년마다 갑자(일갑자, 이갑자 …)로 부른다. 실력·점수에는 영향 없음 */
const ngYears = x => Math.max(0, Math.floor((-1 + Math.sqrt(1 + 0.4 * Math.max(0, x))) / 2));
const ngNeed = n => 10 * n * (n + 1);
const GAPJA = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구', '십'];
const ngPct = x => { const n = ngYears(x), a = ngNeed(n), b = ngNeed(n + 1); return Math.floor((x - a) / (b - a) * 100); };
const ngLabel = x => { const n = ngYears(x), g = Math.floor(n / 60), r = n % 60; return g ? (GAPJA[g] || g + '') + '갑자' + (r ? ' ' + r + '년' : '') + ' 내공' : '내공 ' + n + '년'; };
const ngDisplay = x => ADM ? '무한 내공' : ngLabel(x), ngDisplayPct = x => ADM ? 100 : ngPct(x);
let xp = store.get('xp', plays ? Math.round(best * 1.5) : 0), eqS = store.get('eqS', null), eqP = store.get('eqP', null);
store.set('xp', xp);
const unlocked = id => { const u = UNLOCK.find(q => q[0] === id); return !!u && (ADM || xp >= u[1]); };
if (eqS && !unlocked(eqS)) eqS = null;
if (eqP && !unlocked(eqP)) eqP = null;
if (!eqS && unlocked('qinggong')) eqS = 'qinggong'; else if (!eqS && unlocked('roll')) eqS = 'roll';
let runS = null, runP = null;
const hasP = id => runP === id;
const gaugeCap = () => runS ? BUILD[runS].cost : 1;
const NEAR_U = () => (hasP('simAn') ? 5.2 : 3.5) * U;
const nextUnlock = () => UNLOCK.find(q => xp < q[1]) || null;
/* 목숨 · 보호막 · 영약 · 무적 */
let shieldT = 0, qiWaves = [];
let lives = 1, maxLives = 1, shield = 0, hosinCd = 0, invulT = 0, elixir = null, elixirT = 0, decoy = null, rollT = 0, rollVx = 0, rollVy = 0;
const tgt = () => P;
const parOK = b => b.par || hasP('pacheon');
function clearNear(R) {
  for (const b of bolts) if (b.fly && !b.ref && !b.dead && Math.hypot(b.x - P.x, b.y - P.y) < R) { b.dead = true; b.passed = true; burst(b.x, b.y, HB(), '#bff2ff', 4, 0.4); }
  for (const m of missiles) if (m.fly && !m.ref && !m.dead && Math.hypot(m.x - P.x, m.y - P.y) < R) { m.dead = true; burst(m.x, m.y, HB(), '#bff2ff', 6, 0.5); }
  shocks.push({ x: P.x, y: P.y, t: 0, col: '#bff2ff', rings: 1 });
}
function hurt() {
  if (invulT > 0) return false;
  if (pCombo) comboEnd('피격');
  if (shield > 0) {
    shield = 0; shieldT = 0; hosinCd = 40; invulT = 1.0; clearNear(parryR(null) * 2);
    popLabel('호신강기!', '#9fe8ff');
    sfx.clash(); sfx.thud(); shake = Math.max(shake, 8); buzz(40); return false;
  }
  if (lives > 1) {
    lives--; invulT = 1.5; clearNear(Math.min(W, GH) * 0.38);
    popLabel('목숨 -1', '#ff8a7a');
    sfx.hit(); shake = Math.max(shake, 12); buzz([50, 30, 50]);
    if (ELIXIR_ON && hasP('geumgang') && !elixir && elixirT <= 0) elixirT = ELIXIR_CD;
    return false;
  }
  die(); return true;
}
function useSkill() {
  if (state !== 'play' || !runS || accelT > 0 || gauge < gaugeCap()) return;
  if (runS === 'qinggong') { accel(); return; }
  gauge = 0; btnFlash = 0.25; buzz(20);
  const v = moveVec(), dx = v.m > 0 ? v.x : Math.cos(P.ang), dy = v.m > 0 ? v.y : Math.sin(P.ang);
  if (runS === 'roll') {
    const sp = playerSpeed() * 2.1; rollT = 0.2; rollGhostT = 0; rollVx = dx * sp; rollVy = dy * sp; sfx.swish();
  } else if (runS === 'chukji') {
    const d = Math.min(W, GH) * 0.3; ghosts.push({ x: P.x, y: P.y, a: 0.9, ang: P.ang, walk: P.walk }); burst(P.x, P.y, HB(), '#e8f4ff', 10, 0.6);
    P.x += dx * d; P.y += dy * d; clampP(); invulT = Math.max(invulT, 0.15); burst(P.x, P.y, HB(), '#e8f4ff', 10, 0.6); sfx.swish(); sfx.clash();
  } else if (runS === 'clone') {
    decoy = { x: P.x, y: P.y, ang: P.ang, walk: P.walk, t: 3, cd: 0, fx: 0, tx: 0, ty: 0 }; sfx.accel(); burst(P.x, P.y, HB(), '#e8f4ff', 12, 0.6);
    popLabel('분신술!', '#bfe6ff');
  } else if (runS === 'muyeong') {
    phaseT = 3.5; invulT = Math.max(invulT, 3.5); sfx.accel(); burst(P.x, P.y, HB(), '#e8f4ff', 12, 0.6);
    popLabel('무영신법!', '#e8f4ff');
  } else if (runS === 'hosin') {
    /* 호신강기: 6초 동안 공격 1번을 막는 강기막 */
    shield = 1; shieldT = 6; sfx.ready(); sfx.clash(); burst(P.x, P.y, HB(), '#ffe7a0', 14, 0.6);
    shocks.push({ x: P.x, y: P.y, t: 0, col: '#ffe7a0', rings: 1 });
    popLabel('호신강기!', '#ffe08a');
  } else if (runS === 'geomgi') {
    /* 검기: 바라보는(움직이는) 방향으로 초승달 검기를 날린다 */
    const v2 = Math.max(W, GH) * 1.15;
    qiWaves.push({ x: P.x + dx * 0.6 * G.R, y: P.y + dy * 0.6 * G.R, px: P.x, py: P.y, dx, dy, t: 0, life: 0.85, v: v2, hw: 2.3 * G.R, hit: 0, col: slashCol() });
    startSwing(Math.atan2(dy, dx), true); sfx.swish(); sfx.clang(); shake = Math.max(shake, 4);
    popLabel('검기!', '#ffe08a');
  } else if (runS === 'whirl') {
    /* 회선검: 원 안의 모든 공격을 쳐낸다 — 날아오는 것, 검기, 자객, 떨어지는 것, 폭탄, 사슬추까지 */
    let hit = 0; cosHits = -2; const R = WHIRL_HIT(), sc = g => { if (g) { g.parry = true; g.whirl = true; scoreOnce(g, true); } else addScore(true, 'whirl'); };
    for (const b of bolts) {
      if (b.ref || b.dead) continue;
      let q = Math.hypot(b.x - P.x, b.y - P.y);
      if (b.kind === 'wave') { const rx = P.x - b.x, ry = P.y - b.y; q = Math.hypot(Math.max(0, Math.abs(rx * b.dx + ry * b.dy) - 2 * U * WEAPON_SCALE.wave), Math.max(0, Math.abs(rx * b.dy - ry * b.dx) - b.hw * WEAPON_SCALE.wave)); }
      if (q > R) continue;
      if (!b.fly) { b.dead = true; b.passed = true; burst(b.x, b.y, HB(), '#bff2ff', 6, 0.4); }
      else if (b.kind === 'wave') { b.dead = true; b.passed = true; burst(b.x, b.y, b.hw * WEAPON_SCALE.wave, '#b9edff', 22, 0.8); burst(b.x, b.y, b.hw * WEAPON_SCALE.wave * 0.7, '#ffffff', 10, 0.5); }
      else { hitBolt(b); b.wref = true; }
      hit++; sc(b.grp); cosParry(b.x, b.y);
    }
    for (const m of missiles) if (!m.ref && !m.dead && Math.hypot(m.x - P.x, m.y - P.y) < R) { m.ref = true; m.wref = true; m.fly = true; m.a = Math.atan2(m.y - P.y, m.x - P.x); m.v *= 1.4; m.life = 1.6; hit++; sc(m.grp); }
    for (const k of blasts) if (!k.done && Math.hypot(k.x - P.x, k.y - P.y) < R + k.R * 0.5) { k.done = true; k.boom = 0.2; k.smash = true; hit++; addParryImpact(k.x, k.y, Math.atan2(k.y - P.y, k.x - P.x)); cosParry(k.x, k.y, 0.3 * G.R); burst(k.x, k.y, 2 * G.R, k.rock ? '#b8b2a6' : k.arrows ? '#c9a878' : '#ffb020', 12, 0.8); sc(k.grp); }
    for (const k of bombs) if (k.aimed && !k.dead && Math.hypot(k.tx - P.x, k.ty - P.y) < R + 6 * U) { k.dead = true; hit++; addParryImpact(k.tx, k.ty, Math.atan2(k.ty - P.y, k.tx - P.x)); cosParry(k.tx, k.ty, 0.3 * G.R); burst(k.tx, k.ty, 0.4 * G.R, '#ffb020', 10, 0.6); addScore(true, 'whirl'); }
    for (const sw of sweeps) {
      if (sw.over) continue;
      const rx = P.x - sw.px, ry = P.y - sw.py, along = rx * Math.cos(sw.a) + ry * Math.sin(sw.a), pd = Math.abs(-rx * Math.sin(sw.a) + ry * Math.cos(sw.a));
      const bx = sw.px + Math.cos(sw.a) * (sw.len || 0), by = sw.py + Math.sin(sw.a) * (sw.len || 0);
      /* 사슬이 원에 걸리거나, 아직 예고 중이라도 휘둘러지면 원 안까지 닿는 사슬추는 전부 끊는다 */
      const reach = Math.hypot(P.x - sw.px, P.y - sw.py) < (sw.len || 0) + 2.8 * U + R;
      if (sw.wt >= sw.warn ? !(reach && (pd <= R || Math.hypot(bx - P.x, by - P.y) < R)) && (along < 0 || along > (sw.len || 1e9) + 2.8 * U || pd > R) : !reach) continue;
      sw.over = true; hit++; cosParry(bx, by); burst(bx, by, HB(), '#bff2ff', 14, 0.7); addScore(true, 'whirl');
    }
    for (const z of lasers) {
      if (z.over) continue;
      const pd = Math.abs((P.x - z.x) * -z.dy + (P.y - z.y) * z.dx);
      if (pd > R) continue;
      z.over = true; hit++; burst(P.x - (P.x - z.x) * 0, P.y, HB(), '#bff2ff', 8, 0.5); addScore(true, 'whirl');
    }
    if (hit) gaugeAdd(hit * 0.8); /* 회선검으로 쳐낸 공격도 기운을 남긴다 */
    whirlFx = 0.45; startSwing(P.ang, true); if (hit) comboHit(hit); parryCount += hit; sfx.clang(); shake = Math.max(shake, 6);
    popLabel('회선검' + (hit ? ' ×' + hit : '') + '!', '#7fe3ff');
  }
}
/* ---------- 외형: 내공으로 열리는 패링 임팩트·장신구 (실력에는 영향 없음) ---------- */
const FXS = [
  { id: null, name: '기본', yr: 0 }, { id: 'fire', name: '화염참', yr: 5 }, { id: 'bolt', name: '뇌전', yr: 10 },
  { id: 'petal', name: '낙화', yr: 15 }, { id: 'ink', name: '묵향', yr: 20 }, { id: 'ice', name: '빙결', yr: 30 }, { id: 'taiji', name: '태극', yr: 60 }
];
const ACCS = [{ id: null, name: '없음', yr: 0 }, { id: 'band', name: '무사 머리띠', yr: 25 }, { id: 'hat', name: '삿갓', yr: 40 }, { id: 'cape', name: '망토와 등검', yr: 50 }];
const cosOk = it => ADM || ngYears(xp) >= it.yr;
const yrText = y => y >= 60 ? (GAPJA[Math.floor(y / 60)] || '') + '갑자' + (y % 60 ? ' ' + (y % 60) + '년' : '') : '내공 ' + y + '년';
let eqFx = null, eqAcc = null;
store.set('eqFx', null); store.set('eqAcc', null);
let cfx = [];
const TAU = Math.PI * 2, rr = (a, b) => a + Math.random() * (b - a);
/* 임팩트 입자: 좌표는 화면(월드) 픽셀, Q = 한 단위 크기 */
function cosBurst(L, k, X, Y, Q) {
  const n = lite() ? 0.5 : 1, N = m => Math.max(1, Math.round(m * n));
  if (k === 'fire') {
    for (let i = 0; i < N(40); i++) { const a = rr(0, TAU), v = rr(60, 260) * Q; L.push({ x: X, y: Y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40 * Q, l: rr(0.4, 0.9), t: 0, k: 'ember', r: rr(2, 5) * Q }); }
    for (let i = 0; i < 9; i++) L.push({ x: X, y: Y, a: i / 9 * TAU + rr(-0.2, 0.2), l: 0.45, t: 0, k: 'tongue', len: rr(40, 70) * Q });
    L.push({ x: X, y: Y, l: 0.3, t: 0, k: 'flash', c: '255,190,80', r: 60 * Q });
  } else if (k === 'bolt') {
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + rr(-0.3, 0.3), pts = [[X, Y]]; let px = X, py = Y; for (let j = 0; j < 6; j++) { px += Math.cos(a + rr(-0.7, 0.7)) * rr(12, 20) * Q; py += Math.sin(a + rr(-0.7, 0.7)) * rr(12, 20) * Q; pts.push([px, py]); } L.push({ k: 'zap', pts, l: 0.35, t: 0, w: Q }); }
    L.push({ x: X, y: Y, l: 0.25, t: 0, k: 'flash', c: '200,230,255', r: 80 * Q });
    for (let i = 0; i < N(14); i++) { const a = rr(0, TAU), v = rr(80, 220) * Q; L.push({ x: X, y: Y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0.4, t: 0, k: 'spark', r: 2 * Q }); }
  } else if (k === 'petal') {
    for (let i = 0; i < N(34); i++) { const a = rr(0, TAU), v = rr(40, 190) * Q; L.push({ x: X, y: Y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: rr(1, 1.6), t: 0, k: 'petal', rot: rr(0, TAU), vr: rr(-8, 8), r: rr(4, 7) * Q, g: 40 * Q }); }
    L.push({ x: X, y: Y, l: 0.5, t: 0, k: 'ring', c: '255,170,200', r: 70 * Q, w: Q });
  } else if (k === 'ink') {
    for (let i = 0; i < N(16); i++) { const a = rr(0, TAU), d = rr(10, 70); L.push({ x: X + Math.cos(a) * d * Q, y: Y + Math.sin(a) * d * Q, l: 1.1, t: 0, k: 'blot', r: (rr(3, 12) * (1 - d / 90) + 2) * Q }); }
    for (let i = 0; i < 4; i++) L.push({ x: X, y: Y, a: rr(0, TAU), l: 1, t: 0, k: 'streak', len: rr(50, 85) * Q, w: Q });
    L.push({ x: X, y: Y, l: 0.6, t: 0, k: 'brush', w: Q });
  } else if (k === 'ice') {
    for (let i = 0; i < N(14); i++) { const a = rr(0, TAU), v = rr(70, 200) * Q; L.push({ x: X, y: Y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0.8, t: 0, k: 'shard', rot: a, r: rr(5, 11) * Q }); }
    L.push({ x: X, y: Y, l: 0.9, t: 0, k: 'flake', w: Q }); L.push({ x: X, y: Y, l: 0.25, t: 0, k: 'flash', c: '190,240,255', r: 60 * Q });
  } else if (k === 'taiji') {
    L.push({ x: X, y: Y, l: 1.1, t: 0, k: 'taiji', w: Q }); L.push({ x: X, y: Y, l: 0.6, t: 0, k: 'ring', c: '255,210,90', r: 110 * Q, w: Q });
    for (let i = 0; i < N(20); i++) { const a = rr(0, TAU), v = rr(40, 140) * Q; L.push({ x: X, y: Y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0.8, t: 0, k: 'spark', r: 2.5 * Q, c: '255,215,110' }); }
  }
  if (L.length > 400) L.splice(0, L.length - 400);
}
function cosDraw(x, L, dt) {
  dt = Math.max(0, dt || 0);
  for (const p of L) {
    p.t += dt; const k = p.t / p.l, f = 1 - k; if (k >= 1) continue;
    if (p.vx != null) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.95; p.vy *= 0.95; if (p.k === 'petal') { p.vy += p.g * dt; p.rot += p.vr * dt; } if (p.k === 'ember') p.vy -= p.r * 8 * dt; }
    const w = p.w || 1;
    if (p.k === 'ember') { x.fillStyle = 'rgba(255,' + (140 + 100 * f | 0) + ',40,' + f.toFixed(2) + ')'; x.beginPath(); x.arc(p.x, p.y, p.r * f + 0.5, 0, TAU); x.fill(); }
    else if (p.k === 'tongue') { const Lg = p.len * Math.min(1, k * 3), q = p.len / 60; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = 'rgba(255,120,30,' + (f * 0.85).toFixed(2) + ')'; x.beginPath(); x.moveTo(0, -6 * f * q); x.quadraticCurveTo(Lg * 0.6, -10 * f * q, Lg, 0); x.quadraticCurveTo(Lg * 0.6, 10 * f * q, 0, 6 * f * q); x.fill(); x.fillStyle = 'rgba(255,230,120,' + f.toFixed(2) + ')'; x.beginPath(); x.moveTo(0, -3 * f * q); x.quadraticCurveTo(Lg * 0.4, -4 * f * q, Lg * 0.65, 0); x.quadraticCurveTo(Lg * 0.4, 4 * f * q, 0, 3 * f * q); x.fill(); x.restore(); }
    else if (p.k === 'flash') { x.fillStyle = 'rgba(' + p.c + ',' + (0.55 * f).toFixed(2) + ')'; x.beginPath(); x.arc(p.x, p.y, p.r * (0.5 + k), 0, TAU); x.fill(); }
    else if (p.k === 'zap') { x.lineJoin = 'miter'; x.strokeStyle = 'rgba(120,190,255,' + f.toFixed(2) + ')'; x.lineWidth = (6 * f + 1) * w; x.beginPath(); x.moveTo(p.pts[0][0], p.pts[0][1]); for (const q of p.pts) x.lineTo(q[0], q[1]); x.stroke(); x.strokeStyle = 'rgba(255,255,255,' + f.toFixed(2) + ')'; x.lineWidth = 2 * w; x.stroke(); }
    else if (p.k === 'spark') { x.fillStyle = 'rgba(' + (p.c || '220,240,255') + ',' + f.toFixed(2) + ')'; x.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); }
    else if (p.k === 'petal') { x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.fillStyle = 'rgba(255,' + (170 + 40 * Math.sin(p.rot) | 0) + ',205,' + Math.min(1, f * 2).toFixed(2) + ')'; x.beginPath(); x.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, TAU); x.fill(); x.restore(); }
    else if (p.k === 'ring') { x.strokeStyle = 'rgba(' + p.c + ',' + f.toFixed(2) + ')'; x.lineWidth = (5 * f + 1) * w; x.beginPath(); x.arc(p.x, p.y, p.r * (0.3 + 0.7 * k), 0, TAU); x.stroke(); }
    else if (p.k === 'blot') { x.fillStyle = 'rgba(20,18,24,' + Math.min(1, f * 1.6).toFixed(2) + ')'; x.beginPath(); x.arc(p.x, p.y, p.r * Math.min(1, k * 6), 0, TAU); x.fill(); }
    else if (p.k === 'streak') { const Lg = p.len * Math.min(1, k * 5); x.strokeStyle = 'rgba(20,18,24,' + Math.min(1, f * 1.6).toFixed(2) + ')'; x.lineCap = 'round'; x.lineWidth = (7 * f + 1) * w; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x + Math.cos(p.a) * Lg, p.y + Math.sin(p.a) * Lg); x.stroke(); }
    else if (p.k === 'brush') { x.strokeStyle = 'rgba(20,18,24,' + (f * 0.8).toFixed(2) + ')'; x.lineWidth = 14 * f * w + 0.5; x.lineCap = 'round'; x.beginPath(); x.arc(p.x - 10 * w, p.y + 10 * w, 48 * w, -2.4, -2.4 + 3.2 * Math.min(1, k * 4)); x.stroke(); }
    else if (p.k === 'shard') { x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.fillStyle = 'rgba(200,245,255,' + f.toFixed(2) + ')'; x.strokeStyle = 'rgba(80,170,220,' + f.toFixed(2) + ')'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(p.r, 0); x.lineTo(0, -p.r * 0.35); x.lineTo(-p.r * 0.6, 0); x.lineTo(0, p.r * 0.35); x.closePath(); x.fill(); x.stroke(); x.restore(); }
    else if (p.k === 'flake') { x.save(); x.translate(p.x, p.y); x.rotate(k); const R = 55 * w * Math.min(1, k * 3); x.strokeStyle = 'rgba(170,235,255,' + f.toFixed(2) + ')'; x.lineWidth = 4 * w; x.lineCap = 'round'; for (let i = 0; i < 6; i++) { x.rotate(TAU / 6); x.beginPath(); x.moveTo(0, 0); x.lineTo(R, 0); x.moveTo(R * 0.55, 0); x.lineTo(R * 0.75, -R * 0.18); x.moveTo(R * 0.55, 0); x.lineTo(R * 0.75, R * 0.18); x.stroke(); } x.restore(); }
    else if (p.k === 'taiji') {
      const R = 70 * w * Math.min(1, k * 3); x.save(); x.globalAlpha = Math.min(1, f * 1.8); x.translate(p.x, p.y); x.rotate(k * 5);
      x.fillStyle = 'rgba(255,215,110,.9)'; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fill();
      x.fillStyle = 'rgba(60,40,10,.85)'; x.beginPath(); x.arc(0, 0, R, -Math.PI / 2, Math.PI / 2); x.arc(0, R / 2, R / 2, Math.PI / 2, -Math.PI / 2, true); x.arc(0, -R / 2, R / 2, Math.PI / 2, -Math.PI / 2); x.fill();
      x.fillStyle = 'rgba(255,215,110,.95)'; x.beginPath(); x.arc(0, R / 2, R / 7, 0, TAU); x.fill(); x.fillStyle = 'rgba(60,40,10,.9)'; x.beginPath(); x.arc(0, -R / 2, R / 7, 0, TAU); x.fill();
      x.strokeStyle = 'rgba(255,240,180,.9)'; x.lineWidth = 3 * w; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.stroke(); x.restore();
    }
  }
  for (let i = L.length - 1; i >= 0; i--) if (L[i].t >= L[i].l) L.splice(i, 1);
}
/* 게임 안 크기: 미리보기 캐릭터(키 약 110px) 대비 */
const cosQ = () => G.R / 50;
let cosHits = 0, cfxT = 0;
function cosParry(wx, wy, h) { if (!eqFx || cosHits >= 3) return; cosHits++; cosBurst(cfx, eqFx, wx, sy(wy, h == null ? HB() : h), cosQ()); }
/* 장신구: phase 'back'(몸 뒤) / 'front'(몸 앞). 머리 중심 = 높이 1.82R */
function accDraw(c, id, x, y, ang, walk, phase, t) { return; /* 장신구 외형 기능 제거 */
  if (!id) return;
  const R = G.R, ca = Math.cos(ang), sa = Math.sin(ang), towardCam = sa > 0, OLc = '#141a2c';
  const hx = x, hy = sy(y, headH() * R + Math.abs(Math.cos(walk)) * 0.04 * R), HS = BP.headS;
  const RH = R * HS;
  c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
  /* 천 리본: 중심선 점들을 따라 폭이 줄어드는 띠, 끝은 사선으로 자른다 */
  const ribbon = (pts, w0, w1, col) => {
    const L = [], Rr = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], n = pts[Math.min(i + 1, pts.length - 1)], m = pts[Math.max(i - 1, 0)];
      let dx = n[0] - m[0], dy = n[1] - m[1]; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      const w = w0 + (w1 - w0) * i / (pts.length - 1);
      L.push([p[0] - dy * w, p[1] + dx * w]); Rr.push([p[0] + dy * w, p[1] - dx * w]);
    }
    const last = pts[pts.length - 1]; Rr[Rr.length - 1] = [last[0] + (Rr[Rr.length - 1][0] - last[0]) * 0.2, last[1] + (Rr[Rr.length - 1][1] - last[1]) * 0.2 + w1 * 1.6];
    c.beginPath(); c.moveTo(L[0][0], L[0][1]); for (const p of L) c.lineTo(p[0], p[1]); for (let i = Rr.length - 1; i >= 0; i--) c.lineTo(Rr[i][0], Rr[i][1]); c.closePath();
    c.fillStyle = col; c.fill(); c.strokeStyle = OLc; c.lineWidth = 0.05 * RH; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 0.025 * RH; c.beginPath(); c.moveTo(L[0][0], L[0][1]); for (const p of L.slice(0, -1)) c.lineTo(p[0], p[1]); c.stroke();
  };
  const redG = (y0, y1) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#ef5a48'); g.addColorStop(0.5, '#c8281e'); g.addColorStop(1, '#7e1410'); return g; };
  const goldG = (y0, y1) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#fff0b0'); g.addColorStop(0.45, '#e2b54e'); g.addColorStop(1, '#8a6420'); return g; };
  if (id === 'band') {
    /* 무사 머리띠: 두께 있는 붉은 천 + 뒤통수 매듭 + 리본 두 가닥 */
    const by = hy - 0.05 * RH, er = 0.405 * RH, ey = 0.17 * RH;
    if (phase === 'front') {
      c.strokeStyle = OLc; c.lineWidth = 0.23 * RH; c.beginPath(); c.ellipse(hx, by, er, ey, 0, 0.04, Math.PI - 0.04); c.stroke();
      c.strokeStyle = redG(by - 0.1 * RH, by + ey + 0.1 * RH); c.lineWidth = 0.16 * RH; c.stroke();
      c.strokeStyle = 'rgba(255,190,170,0.6)'; c.lineWidth = 0.035 * RH; c.beginPath(); c.ellipse(hx, by - 0.045 * RH, er, ey, 0, 0.25, Math.PI - 0.25); c.stroke();
    }
    if ((phase === 'back') === towardCam) {
      const kx = hx - ca * 0.36 * RH, ky = by - sa * SE * 0.15 * RH;
      for (const o of [0, 1]) {
        const pts = []; for (let i = 0; i <= 8; i++) { const dd = i * 0.15 * RH, wv = Math.sin(t * 8 - i * 0.7 + o * 1.8) * 0.06 * RH * i / 8;
          pts.push([kx - ca * dd + (o ? -1 : 1) * (0.05 + i * 0.012) * RH * Math.abs(sa) + wv, ky - sa * SE * dd + i * (0.045 + o * 0.02) * RH + o * 0.05 * RH]); }
        ribbon(pts, 0.085 * RH, 0.06 * RH, redG(ky - 0.2 * RH, ky + 0.6 * RH));
      }
      if (!towardCam) { /* 매듭: 뒤가 보일 때 */
        for (const s of [-1, 1]) { c.fillStyle = redG(ky - 0.1 * RH, ky + 0.1 * RH); c.strokeStyle = OLc; c.lineWidth = 0.05 * RH; c.beginPath(); c.ellipse(kx + s * 0.1 * RH * Math.abs(sa), ky - 0.02 * RH, 0.11 * RH, 0.07 * RH, s * 0.5, 0, TAU); c.fill(); c.stroke(); }
        c.fillStyle = '#9e1c14'; c.beginPath(); c.arc(kx, ky, 0.055 * RH, 0, TAU); c.fill(); c.stroke();
      }
    }
  } else if (id === 'hat') {
    if (phase !== 'front') { c.restore(); return; }
    /* 삿갓: 엮은 짚 원뿔 + 테두리 띠 + 아래로 늘어진 반투명 천 */
    const by = hy - 0.24 * RH, BR = 0.98 * RH, BY = BR * 0.42, top = by - 0.72 * RH, sw = Math.sin(t * 2.4) * 0.02 * RH;
    const vg = c.createLinearGradient(0, by, 0, by + 0.55 * RH); vg.addColorStop(0, 'rgba(230,236,248,0.30)'); vg.addColorStop(1, 'rgba(230,236,248,0.06)');
    c.fillStyle = vg; c.beginPath(); c.ellipse(hx, by, BR * 0.9, BY * 0.9, 0, 0, Math.PI); c.lineTo(hx - BR * 0.88 + sw, by + 0.5 * RH);
    for (let i = 0; i <= 10; i++) { const xx = hx - BR * 0.88 + i * BR * 0.176; c.lineTo(xx + sw, by + 0.5 * RH + BY * 0.55 * Math.sin(Math.PI * i / 10) + (i % 2 ? 0.03 : -0.01) * RH); }
    c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.2)'; c.lineWidth = 0.02 * RH;
    for (let i = 1; i < 10; i++) { const a = Math.PI * i / 10, ex = hx + Math.cos(a) * BR * 0.88, ey = by + Math.sin(a) * BY * 0.88; c.beginPath(); c.moveTo(ex, ey); c.lineTo(ex + sw, ey + 0.48 * RH - Math.sin(a) * BY * 0.3); c.stroke(); }
    const sg = c.createLinearGradient(hx - BR, 0, hx + BR, 0); sg.addColorStop(0, '#b8914a'); sg.addColorStop(0.45, '#ecd08a'); sg.addColorStop(1, '#9c7838');
    c.fillStyle = sg; c.strokeStyle = OLc; c.lineWidth = 0.11 * RH;
    c.beginPath(); c.ellipse(hx, by, BR, BY, 0, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(hx - BR * 0.985, by); c.quadraticCurveTo(hx - 0.15 * RH, top + 0.12 * RH, hx, top); c.quadraticCurveTo(hx + 0.15 * RH, top + 0.12 * RH, hx + BR * 0.985, by); c.ellipse(hx, by, BR * 0.985, BY * 0.985, 0, 0, Math.PI); c.closePath(); c.fill(); c.stroke();
    c.save(); c.clip();
    c.strokeStyle = 'rgba(110,74,28,0.5)'; c.lineWidth = 0.03 * RH;
    for (let i = -6; i <= 6; i++) { const a = Math.PI / 2 - i * 0.24; c.beginPath(); c.moveTo(hx, top); c.lineTo(hx + Math.cos(a) * BR, by + Math.sin(a) * BY); c.stroke(); }
    c.strokeStyle = 'rgba(255,240,200,0.35)'; for (const k of [0.35, 0.62]) { c.beginPath(); c.ellipse(hx, top + (by - top) * k + BY * k * 0.35, BR * k, BY * k, 0, 0.1, Math.PI - 0.1); c.stroke(); }
    c.restore();
    c.strokeStyle = '#6e4c1e'; c.lineWidth = 0.07 * RH; c.beginPath(); c.ellipse(hx, by, BR * 0.94, BY * 0.94, 0, 0.05, Math.PI - 0.05); c.stroke();
    c.fillStyle = goldG(top - 0.06 * RH, top + 0.06 * RH); c.beginPath(); c.arc(hx, top + 0.02 * RH, 0.06 * RH, 0, TAU); c.fill(); c.lineWidth = 0.04 * RH; c.strokeStyle = OLc; c.stroke();
  } else if (id === 'cape') {
    const px = -sa, py = ca, sh = (BP.hipH + BP.shY + 0.04) * R;
    /* 등검: 칼집(검정 + 금 입구·끝 + 묶은 끈 두 줄) + 능형 감기 자루. 칼자루는 머리를 가리지 않게 어깨 옆으로 */
    const bx = x - ca * 0.24 * R, byw = y - sa * 0.24 * R;
    const s0 = [bx + px * 0.3 * R, sy(byw + py * 0.3 * R, 0.62 * R)], s1 = [bx - px * 0.46 * R, sy(byw - py * 0.46 * R, (BP.hipH + BP.shY + 0.5) * R)];
    const sword = () => {
      const L = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]); if (L < 1) return;
      c.save(); c.translate(s0[0], s0[1]); c.rotate(Math.atan2(s1[1] - s0[1], s1[0] - s0[0]));
      const w = 0.085 * R, ol = (lw) => { c.strokeStyle = OLc; c.lineWidth = lw; c.stroke(); };
      const sbg = c.createLinearGradient(0, -w, 0, w); sbg.addColorStop(0, '#4a4a58'); sbg.addColorStop(0.5, '#22222c'); sbg.addColorStop(1, '#0e0e14');
      c.fillStyle = sbg; c.beginPath(); c.roundRect(0, -w, L * 0.7, 2 * w, w * 0.8); c.fill(); ol(0.045 * R);
      c.fillStyle = goldG(-w, w); c.beginPath(); c.roundRect(-0.02 * R, -w * 1.08, L * 0.09, 2.16 * w, w * 0.9); c.fill(); ol(0.035 * R);
      c.beginPath(); c.roundRect(L * 0.63, -w * 1.12, L * 0.07, 2.24 * w, w * 0.3); c.fill(); ol(0.035 * R);
      for (const k of [0.24, 0.5]) { c.fillStyle = '#6a3e22'; c.beginPath(); c.roundRect(L * k, -w * 1.35, L * 0.045, 2.7 * w, w * 0.3); c.fill(); ol(0.03 * R); }
      c.fillStyle = goldG(-w * 2, w * 2); c.beginPath(); c.ellipse(L * 0.715, 0, 0.045 * R, w * 2.1, 0, 0, TAU); c.fill(); ol(0.035 * R);
      const gg = c.createLinearGradient(0, -w, 0, w); gg.addColorStop(0, '#8a3326'); gg.addColorStop(1, '#4a1612');
      c.fillStyle = gg; c.beginPath(); c.roundRect(L * 0.74, -w * 0.85, L * 0.2, 1.7 * w, w * 0.5); c.fill(); ol(0.035 * R);
      c.fillStyle = 'rgba(236,214,160,0.9)'; for (let i = 0; i < 4; i++) { const cx = L * (0.77 + i * 0.045); c.beginPath(); c.moveTo(cx, -w * 0.6); c.lineTo(cx + w * 0.45, 0); c.lineTo(cx, w * 0.6); c.lineTo(cx - w * 0.45, 0); c.closePath(); c.fill(); }
      c.fillStyle = goldG(-w, w); c.beginPath(); c.ellipse(L * 0.96, 0, 0.05 * R, w * 1.05, 0, 0, TAU); c.fill(); ol(0.035 * R);
      c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 0.02 * R; c.beginPath(); c.moveTo(L * 0.1, -w * 0.45); c.lineTo(L * 0.62, -w * 0.45); c.stroke();
      c.restore();
    };
    if ((phase === 'back') === towardCam) {
      /* 망토: 어깨에서 무릎까지, 남색 그라데이션 + 금 테두리 + 주름 */
      const S1 = [x + px * 0.27 * R, sy(y + py * 0.27 * R, sh)], S2 = [x - px * 0.27 * R, sy(y - py * 0.27 * R, sh)];
      const tx = x - ca * 0.62 * R, ty = y - sa * 0.62 * R, wv = Math.sin(t * 5) * 0.07 * R, wv2 = Math.sin(t * 5 + 1.3) * 0.07 * R, hem = 0.42 * R;
      const T1 = [tx + px * 0.6 * R + wv, sy(ty + py * 0.6 * R, hem + wv2)], T2 = [tx - px * 0.6 * R - wv2, sy(ty - py * 0.6 * R, hem + wv)], Mm = [tx + wv2 * 0.5, sy(ty, hem - 0.06 * R + wv)];
      const cp = new Path2D(); cp.moveTo(S1[0], S1[1]); cp.quadraticCurveTo((S1[0] + T1[0]) / 2 + wv, (S1[1] + T1[1]) / 2, T1[0], T1[1]);
      cp.quadraticCurveTo((T1[0] + Mm[0]) / 2, Math.max(T1[1], Mm[1]) + 0.08 * R, Mm[0], Mm[1]); cp.quadraticCurveTo((T2[0] + Mm[0]) / 2, Math.max(T2[1], Mm[1]) + 0.08 * R, T2[0], T2[1]);
      cp.quadraticCurveTo((S2[0] + T2[0]) / 2 - wv2, (S2[1] + T2[1]) / 2, S2[0], S2[1]); cp.closePath();
      const top = Math.min(S1[1], S2[1]), bot = Math.max(T1[1], T2[1], Mm[1]);
      const cg = c.createLinearGradient(0, top, 0, bot); cg.addColorStop(0, '#24305a'); cg.addColorStop(0.5, '#33457c'); cg.addColorStop(1, '#1e2a50');
      c.fillStyle = cg; c.fill(cp);
      c.save(); c.clip(cp);
      c.strokeStyle = 'rgba(10,14,30,0.35)'; c.lineWidth = 0.05 * R;
      for (const k of [0.35, 0.65]) { const ax = S1[0] + (S2[0] - S1[0]) * k, ay = S1[1] + (S2[1] - S1[1]) * k, bx2 = T1[0] + (T2[0] - T1[0]) * k, by2 = T1[1] + (T2[1] - T1[1]) * k; c.beginPath(); c.moveTo(ax, ay + 0.15 * R); c.quadraticCurveTo((ax + bx2) / 2 + wv * 0.5, (ay + by2) / 2, bx2, by2); c.stroke(); }
      c.strokeStyle = 'rgba(160,180,230,0.18)'; c.lineWidth = 0.03 * R; c.beginPath(); c.moveTo(S1[0] + (S2[0] - S1[0]) * 0.2, top + 0.2 * R); c.lineTo(T1[0] + (T2[0] - T1[0]) * 0.2, bot - 0.1 * R); c.stroke();
      c.strokeStyle = goldG(top, bot); c.lineWidth = 0.13 * R; c.stroke(cp);
      c.strokeStyle = 'rgba(20,26,44,0.6)'; c.lineWidth = 0.02 * R; c.save(); c.scale(1, 1); c.stroke(cp); c.restore();
      c.restore();
      c.strokeStyle = OLc; c.lineWidth = 0.065 * R; c.stroke(cp);
      sword();
    }
  }
  c.restore();
}
/* ---------- 손에 든 무기: 내공으로 바꾸는 외형. 튕겨낼 때 날아오는 쪽으로 휘두른다 ---------- */
const WEPS = [{ id: 'jian', name: '장검', yr: 0, L: 1.15 }];
let eqWep = 'jian';
store.set('eqWep', 'jian');
const wepOf = id => WEPS.find(w => w.id === id) || WEPS[0];
let swingP = null;   /* 플레이어 휘두르기: { t, phi, s, full } */
function startSwing(phi, full) { swingP = { t: 0, phi, s: Math.cos(phi) >= -0.1 ? 1 : -1, full: !!full }; if (!full && P) slashAt(P.x + Math.cos(phi) * parryR(null) * 0.75, P.y + Math.sin(phi) * parryR(null) * 0.75, phi, true); }
/* 검흔: 튕겨낸 자리에 날아온 방향을 가로지르는 직선 칼자국이 쌩 생겼다 사라진다 */
/* 검흔·궤적 색: 기운이 없으면 흰색, 있으면 끼고 있는 기운 색 */
const slashCol = () => skinIdx >= 1 && SKINS[skinIdx] && SKINS[skinIdx].aura ? SKINS[skinIdx].aura : '#ffffff';
let slashes = [];
function slashAt(x, y, a, whiff) {
  if (whiff) slashes = slashes.filter(z => !z.whiff);
  slashes.push({ x, y, a, t: 0, whiff, flip: Math.random() < 0.5 ? 1 : -1 });
  if (slashes.length > 6) slashes.shift();
}
function hitSlash(bx, by) {
  /* 튕겨낸 바로 그 자리에, 날아온 방향을 가로지르는 직선 검흔 하나 */
  slashes = slashes.filter(z => !z.whiff || z.t > 0.05);
  slashAt(bx, by, Math.atan2(by - P.y, bx - P.x), false);
}
function drawParryImpacts(c) {
  for (const f of parryImpacts) {
    const p = clamp(f.t / f.life, 0, 1), fade = Math.pow(1 - p, 1.35), grow = 0.75 + p * 0.65;
    const [x, y] = scr([f.x, HB(), f.y]);
    c.save(); c.translate(x, y); c.scale(1, SE); c.lineCap = 'round';
    for (let i = 0; i < 18; i++) {
      const a = f.a + i * Math.PI * 2 / 18 + ((i % 3) - 1) * 0.08;
      const inner = (0.07 + (i % 4) * 0.018) * G.R, len = (0.34 + (i % 5) * 0.11) * G.R * grow;
      const x1 = Math.cos(a) * inner, y1 = Math.sin(a) * inner, x2 = Math.cos(a) * (inner + len), y2 = Math.sin(a) * (inner + len);
      c.globalAlpha = fade * 0.8; c.strokeStyle = '#e8b83f'; c.lineWidth = Math.max(1.6, 0.055 * G.R); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
      c.globalAlpha = fade; c.strokeStyle = i % 4 === 0 ? '#fffdf0' : '#ffe9a3'; c.lineWidth = Math.max(1, 0.026 * G.R); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2 * 0.88, y2 * 0.88); c.stroke();
    }
    const ring = (0.11 + 0.34 * p) * G.R;
    c.globalAlpha = fade * 0.9; c.strokeStyle = '#fff1bd'; c.lineWidth = Math.max(1.3, 0.04 * G.R); c.beginPath(); c.arc(0, 0, ring, 0, Math.PI * 2); c.stroke();
    c.globalAlpha = fade; c.fillStyle = '#fffef4'; c.beginPath(); c.moveTo(0, -0.2 * G.R); c.lineTo(0.09 * G.R, -0.06 * G.R); c.lineTo(0.24 * G.R, 0); c.lineTo(0.09 * G.R, 0.06 * G.R); c.lineTo(0, 0.2 * G.R); c.lineTo(-0.09 * G.R, 0.06 * G.R); c.lineTo(-0.24 * G.R, 0); c.lineTo(-0.09 * G.R, -0.06 * G.R); c.closePath(); c.fill();
    c.globalAlpha = 1; c.restore();
  }
}
function drawSlashes(c, dt) {
  /* 검흔: 맞은 자리를 대각선으로 길게 가르는 칼자국(양끝 뾰족) + 옆으로 가는 실선 두어 가닥 + 사방으로 튀는 짧은 불똥 선 */
  const R = G.R, au = slashCol();
  for (const z of slashes) {
    z.t += dt; const life = z.whiff ? 0.2 : 0.36; if (z.t > life) continue;
    if (!z.sp) { z.sp = []; const n = z.whiff ? 0 : 9; for (let i = 0; i < n; i++) z.sp.push({ a: Math.random() * Math.PI * 2, l: 0.18 + Math.random() * 0.3, d: 0.15 + Math.random() * 0.25 }); }
    const grow = easeO(Math.min(1, z.t / 0.05)), f = 1 - Math.max(0, z.t - 0.06) / (life - 0.06), L = (z.whiff ? 0.7 : 1.25) * R;
    const c0 = scr([z.x, HB(), z.y]);
    /* 화면에서 날아온 방향에 수직인 축을 30도쯤 기울여 대각선으로 */
    const da = Math.atan2(Math.sin(z.a) * SE, Math.cos(z.a)), ang = da + Math.PI / 2 + 0.5 * z.flip;
    c.save(); c.translate(c0[0], c0[1]); c.rotate(ang);
    const hl = L * grow;
    const lens = (len, w, off) => { c.beginPath(); c.moveTo(-len, off); c.quadraticCurveTo(0, off - w, len, off); c.quadraticCurveTo(0, off + w, -len, off); c.fill(); };
    c.fillStyle = au === '#ffffff' ? 'rgba(235,240,245,' + (0.6 * f).toFixed(2) + ')' : hexA(au, 0.55 * f); lens(hl, 0.2 * R * f + 0.5, 0);
    c.fillStyle = 'rgba(255,255,255,' + (0.95 * f).toFixed(2) + ')'; lens(hl * 0.92, 0.06 * R * f + 0.4, 0);
    /* 옆으로 나란히 그어진 가는 칼선 */
    c.strokeStyle = 'rgba(20,18,24,' + (0.55 * f).toFixed(2) + ')'; c.lineWidth = 0.025 * R + 0.5; c.lineCap = 'round';
    for (const [k, off] of [[0.85, 0.13], [0.7, -0.16], [0.55, 0.26]]) { c.beginPath(); c.moveTo(-hl * k, off * R); c.lineTo(hl * k * 0.9, (off - 0.03) * R); c.stroke(); }
    c.strokeStyle = hexA(au, 0.8 * f); c.lineWidth = 0.03 * R + 0.5;
    c.beginPath(); c.moveTo(-hl * 0.75, -0.08 * R); c.lineTo(hl * 0.8, -0.1 * R); c.stroke();
    c.restore();
    /* 불똥 선 */
    if (z.sp.length) {
      const k = Math.min(1, z.t / 0.22);
      c.strokeStyle = hexA(au, 0.9 * f); c.lineWidth = 0.035 * R + 0.6; c.lineCap = 'round';
      for (const q of z.sp) {
        const r0 = (q.d + 0.5 * k) * R, r1 = r0 + q.l * R * (1 - k * 0.5), ca = Math.cos(q.a), sa = Math.sin(q.a);
        c.beginPath(); c.moveTo(c0[0] + ca * r0, c0[1] + sa * r0 * 0.8); c.lineTo(c0[0] + ca * r1, c0[1] + sa * r1 * 0.8); c.stroke();
      }
    }
  }
  slashes = slashes.filter(z => z.t <= 0.36);
}
function swingTarget() {
  let best = null, bd = parryR(null) * 3;
  for (const b of bolts) { if (!b.fly || b.ref || b.dead) continue; const d = Math.hypot(b.x - P.x, b.y - P.y); if (d < bd) { bd = d; best = b; } }
  for (const m of missiles) { if (!m.fly || m.ref || m.dead) continue; const d = Math.hypot(m.x - P.x, m.y - P.y); if (d < bd) { bd = d; best = m; } }
  return best ? Math.atan2(best.y - P.y, best.x - P.x) : P.ang;
}
const easeO = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
/* 휘두르는 중이면 팔 방향(월드 [x, 높이, y])과 칼 궤적 각도 범위 */
function swingPose(sw, ang, wid) {
  if (!sw) return null;
  const t = sw.t;
  if (wid === 'spear' && !sw.full) {
    /* 창: 휘두르지 않고 그 방향으로 찌른다 */
    if (t > 0.34) return null;
    const D = [Math.cos(sw.phi), -0.04, Math.sin(sw.phi)], ext = t < 0.08 ? easeO(t / 0.08) : 1 - easeO((t - 0.08) / 0.26);
    return { D, a0: sw.phi, a1: sw.phi, tr: ext, ext, thrust: true };
  }
  if (wid === 'flying' && !sw.full) {
    /* 이기어검: 손가락으로 가리키기만 하고, 떠 있는 검이 날아간다 */
    if (t > 0.4) return null;
    return { D: [Math.cos(sw.phi) * 0.6, 0.8, Math.sin(sw.phi) * 0.6], a0: sw.phi, a1: sw.phi, tr: 0, point: true };
  }
  if (sw.full) {
    if (t > 0.42) return null;
    const k = easeO(t / 0.3), a = sw.phi + sw.s * Math.PI * 2 * k;
    return { D: [Math.cos(a), -0.05, Math.sin(a)], a0: sw.phi, a1: a, tr: t < 0.3 ? 1 : 1 - (t - 0.3) / 0.12, full: true };
  }
  const a0 = sw.phi - sw.s * 2.0, a1 = sw.phi + sw.s * 0.5;
  if (t < 0.12) { const a = a0 + (a1 - a0) * easeO(t / 0.12); return { D: [Math.cos(a), -0.05, Math.sin(a)], a0, a1: a, tr: 1 }; }
  if (t < 0.4) {
    const k = easeO((t - 0.12) / 0.28), e = [Math.cos(a1), -0.05, Math.sin(a1)], r = [Math.cos(ang) * 0.35, -0.94, Math.sin(ang) * 0.35];
    const D = [e[0] + (r[0] - e[0]) * k, e[1] + (r[1] - e[1]) * k, e[2] + (r[2] - e[2]) * k], l = Math.hypot(D[0], D[1], D[2]);
    return { D: [D[0] / l, D[1] / l, D[2] / l], a0, a1, tr: 1 - k };
  }
  return null;
}
/* 무기를 쥔 손 위치를 그리기 전에 미리 계산 (soldier와 같은 계산) */
function handPos(x, y, ang, walk, run, D) {
  const R = G.R, sw = Math.sin(walk) * run, bob = Math.abs(Math.cos(walk)) * 0.06 * R * run + Math.sin(clock * 2.2) * 0.012 * R * (1 - run);
  const pelvis = M.c(M.t(x, 0, y), M.ry(-ang), M.t(0, BP.hipH * R + bob, 0)), torso = M.c(pelvis, M.rz(-0.2 * run)), AL = (BP.upArm + BP.foreArm) * R;
  if (D) { const sp = ap(M.c(torso, M.t(0, BP.shY * R, BP.shW * R)), [0, 0, 0]), UA = BP.upArm * R; return { p: [sp[0] + D[0] * AL, sp[1] + D[1] * AL, sp[2] + D[2] * AL], s: sp, d: D, e: [sp[0] + D[0] * UA, sp[1] + D[1] * UA, sp[2] + D[2] * UA] }; }
  const swing = -sw * 0.75, sh = M.c(torso, M.t(0, BP.shY * R, BP.shW * R), M.rx(-(0.85 - 0.55 * run)), M.rz(swing));
  const elbow = M.c(sh, M.t(0, -BP.upArm * R, 0)), fore = M.c(elbow, M.rx(0.25 * (1 - run)), M.rz(0.05 + 0.7 * run + Math.max(0, swing) * 0.25)), wrist = M.c(fore, M.t(0, -BP.foreArm * R, 0));
  const p = ap(wrist, [0, 0, 0]), f0 = ap(fore, [0, 0, 0]), f1 = ap(fore, [0, -1, 0]);
  /* 평소엔 몸 바깥쪽 아래로 칼을 늘어뜨려 쥔다 (칼날이 다리 옆으로) */
  const s0 = ap(sh, [0, 0, 0]); let ox = s0[0] - x, oy = s0[2] - y; const ol = Math.hypot(ox, oy) || 1; ox /= ol; oy /= ol;
  /* 옆모습(바깥쪽이 화면 안쪽/바깥쪽)일수록 칼끝을 앞으로 더 기울여, 손이 몸 뒤에 있어도 칼날은 몸 밖으로 보이게 */
  const fw = 0.3 + 0.75 * Math.abs(oy);
  let d = [ox * 0.55 + Math.cos(ang) * fw, -0.62, oy * 0.55 + Math.sin(ang) * fw]; const l = Math.hypot(d[0], d[1], d[2]); d = [d[0] / l, d[1] / l, d[2] / l];
  return { p, s: s0, d, idle: true, e: f0 };
}
const scr = v => [v[0], v[2] * SE - v[1] * CE];
/* 무기 그림: 손(월드)에서 방향 d로 길이 L·R. 끼고 있는 기운(skinIdx)에 따라 칼날이 빛난다
   기운 1+: 날 테두리에 기운 색 / 2+: 은은한 빛 / 4+: 칼날을 따라 흐르는 빛 / 6+: 날리는 기 / 8: 검붉은 불꽃 */
function bladePath(id, Ls, q) {
  const P = new Path2D();
  if (id === 'dagger') { P.moveTo(5 * q, -3.8 * q); P.quadraticCurveTo(Ls * 0.55, -3.9 * q, Ls * 0.8, -2.6 * q); P.quadraticCurveTo(Ls * 0.94, -1.3 * q, Ls, 0); P.quadraticCurveTo(Ls * 0.94, 1.3 * q, Ls * 0.8, 2.6 * q); P.quadraticCurveTo(Ls * 0.55, 3.9 * q, 5 * q, 3.8 * q); }
  else if (id === 'dao') { /* 환도: 등은 곧다가 끝에서 살짝 들리고, 날은 끝으로 갈수록 넓어지는 외날 */
    P.moveTo(5 * q, -3.4 * q); P.quadraticCurveTo(Ls * 0.6, -3.6 * q, Ls * 0.86, -6.4 * q); P.quadraticCurveTo(Ls * 0.97, -7.6 * q, Ls, -8.6 * q);
    P.quadraticCurveTo(Ls * 0.95, -1.5 * q, Ls * 0.82, 2.6 * q); P.quadraticCurveTo(Ls * 0.5, 5.4 * q, 5 * q, 3.6 * q); }
  else { P.moveTo(5 * q, -3.6 * q); P.lineTo(Ls - 11 * q, -3.2 * q); P.quadraticCurveTo(Ls - 4 * q, -2.6 * q, Ls, 0); P.quadraticCurveTo(Ls - 4 * q, 2.6 * q, Ls - 11 * q, 3.2 * q); P.lineTo(5 * q, 3.6 * q); }
  P.closePath(); return P;
}
/* 무기에도 캐릭터처럼 바깥 검은 테두리: 빛 효과를 뺀 모양을 따로 그려 검게 칠한 뒤 둘레에 찍는다 */
let wepSil = false, noTassel = false;
const wofA = document.createElement('canvas'), wofB = document.createElement('canvas');
function drawWepOL(c, id, hp, d, Lo) {
  const w = wepOf(id), R = G.R, Lw = ((Lo || w.L) + 0.25) * R, a = scr(hp), b = scr([hp[0] + d[0] * Lw, hp[1] + d[1] * Lw, hp[2] + d[2] * Lw]);
  const m = (id === 'fan' ? 0.9 : 0.55) * R, x0 = Math.min(a[0], b[0]) - m, y0 = Math.min(a[1], b[1]) - m, ww = Math.abs(a[0] - b[0]) + m * 2, hh = Math.abs(a[1] - b[1]) + m * 2;
  const dpr = offPR ? Math.min(offPR, 2048 / Math.max(ww, hh)) : c === ctx ? rdpr() : Math.min(2, window.devicePixelRatio || 1), pw = Math.ceil(ww * dpr), ph = Math.ceil(hh * dpr);
  if (pw < 2 || ph < 2 || pw > 2048 || ph > 2048) { drawWep(c, id, hp, d, Lo); return; }
  for (const cv of [wofA, wofB]) { if (cv.width < pw) cv.width = pw; if (cv.height < ph) cv.height = ph; }
  const A = wofA.getContext('2d'), B = wofB.getContext('2d');
  A.setTransform(1, 0, 0, 1, 0, 0); A.clearRect(0, 0, pw + 2, ph + 2); A.setTransform(dpr, 0, 0, dpr, -x0 * dpr, -y0 * dpr);
  wepSil = true; drawWep(A, id, hp, d, Lo); wepSil = false;
  B.setTransform(1, 0, 0, 1, 0, 0); B.clearRect(0, 0, pw + 2, ph + 2); B.globalCompositeOperation = 'source-over'; B.drawImage(wofA, 0, 0, pw, ph, 0, 0, pw, ph);
  B.globalCompositeOperation = 'source-in'; B.fillStyle = '#121829'; B.fillRect(0, 0, pw, ph); B.globalCompositeOperation = 'source-over';
  /* 외곽선: 16방향 + 안쪽 한 바퀴로 찍어서 가는 부분(칼날 끝·술)도 톱니 없이 매끈하게 */
  const ow = Math.max(1.6, R * 0.065), n = lite() ? 8 : 16;
  for (let i = 0; i < n; i++) { const an = i / n * Math.PI * 2; c.drawImage(wofB, 0, 0, pw, ph, x0 + Math.cos(an) * ow, y0 + Math.sin(an) * ow, ww, hh); }
  if (!lite()) for (let i = 0; i < 8; i++) { const an = (i + 0.5) / 8 * Math.PI * 2; c.drawImage(wofB, 0, 0, pw, ph, x0 + Math.cos(an) * ow * 0.55, y0 + Math.sin(an) * ow * 0.55, ww, hh); }
  drawWep(c, id, hp, d, Lo);
}
function drawWep(c, id, hp, d, Lo) {
  const w = wepOf(id), R = G.R, Lw = (Lo || w.L) * R, tip = [hp[0] + d[0] * Lw, hp[1] + d[1] * Lw, hp[2] + d[2] * Lw];
  const a = scr(hp), b = scr(tip), Ls0 = Math.max(0.15 * R, Math.hypot(b[0] - a[0], b[1] - a[1])), q = R / 50, OLc = '#141a2c';
  const tier = skinIdx, aura = (SKINS[tier] && SKINS[tier].aura) || '#bfe6ff', dark = tier >= 7;
  const rot = Math.atan2(b[1] - a[1], b[0] - a[0]);
  c.save(); c.translate(a[0], a[1]); c.rotate(rot); c.lineJoin = 'round'; c.lineCap = 'round';
  /* 손잡이가 주먹 속을 지나가게: 코등이는 주먹 바로 바깥 */
  c.translate(11.5 * q, 0); const Ls = Math.max(8 * q, Ls0 - 11.5 * q);
  /* ---- 공통 재료 (제미나이 무기 시트 기준) ---- */
  const goldG = (y0, y1) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#fff0b0'); g.addColorStop(0.45, '#e2b54e'); g.addColorStop(1, '#8a6420'); return g; };
  const steelG = (hw) => { const g = c.createLinearGradient(0, -hw, 0, hw);
    if (dark) { g.addColorStop(0, '#5a5262'); g.addColorStop(0.5, '#2e2836'); g.addColorStop(1, '#1a1620'); }
    else if (id === 'qing') { g.addColorStop(0, '#f2fcff'); g.addColorStop(0.5, '#a8dcf2'); g.addColorStop(1, '#6aa8c8'); }
    else if (id === 'shen') { g.addColorStop(0, '#fff8e0'); g.addColorStop(0.5, '#e8c878'); g.addColorStop(1, '#a8822e'); }
    else { g.addColorStop(0, '#fbfdff'); g.addColorStop(0.42, '#dfe5ee'); g.addColorStop(0.58, '#a9b4c3'); g.addColorStop(1, '#7d8898'); }
    return g; };
  const ol = (lw) => { c.strokeStyle = OLc; c.lineWidth = lw * q; c.stroke(); };
  /* 손잡이: 감은 끈 무늬 + 꼭지 */
  const gripCols = id === 'jian' || id === 'qing' ? ['#8a3326', '#4a1612'] : id === 'shen' ? ['#5a3010', '#2a1406'] : id === 'spear' || id === 'fan' ? null : ['#3a3a44', '#15151b'];
  if (gripCols) {
    const gg = c.createLinearGradient(0, -3.3 * q, 0, 3.3 * q); gg.addColorStop(0, gripCols[0]); gg.addColorStop(1, gripCols[1]);
    c.fillStyle = gg; c.beginPath(); c.roundRect(-21.5 * q, -3.3 * q, 21.5 * q, 6.6 * q, 1.6 * q); c.fill(); ol(1);
    /* 능형 감기: 손잡이를 감은 끈 사이로 마름모 무늬가 보인다 */
    c.save(); c.beginPath(); c.roundRect(-21.5 * q, -3.3 * q, 21.5 * q, 6.6 * q, 1.6 * q); c.clip();
    const wc = tier >= 1 ? hexA(aura, 0.85) : 'rgba(236,214,160,0.9)';
    for (let i = 0; i < 6; i++) { const cx = -18.5 * q + i * 3.4 * q;
      c.fillStyle = wc; c.beginPath(); c.moveTo(cx, -2.4 * q); c.lineTo(cx + 1.3 * q, 0); c.lineTo(cx, 2.4 * q); c.lineTo(cx - 1.3 * q, 0); c.closePath(); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.moveTo(cx, 0.6 * q); c.lineTo(cx + 1.3 * q, 0); c.lineTo(cx, 2.4 * q); c.closePath(); c.fill(); }
    c.restore();
    /* 꼭지: 장검·환도는 금 고리, 단검은 금 마개 */
    c.fillStyle = goldG(-3.6 * q, 3.6 * q);
    if (id === 'dagger') { c.beginPath(); c.roundRect(-24 * q, -3.6 * q, 3.4 * q, 7.2 * q, 1.4 * q); c.fill(); ol(0.9); }
    else { c.beginPath(); c.ellipse(-23 * q, 0, 2.6 * q, 3.8 * q, 0, 0, TAU); c.fill(); ol(0.9);
      c.fillStyle = gripCols[1]; c.beginPath(); c.ellipse(-23 * q, 0, 1.1 * q, 1.7 * q, 0, 0, TAU); c.fill(); }
  }
  if (id === 'spear') {
    /* 창: 나무 자루(금 띠 두 곳) + 금 소켓 + 잎 모양 창날(가운데 능선) */
    const sg = c.createLinearGradient(0, -2.4 * q, 0, 2.4 * q); sg.addColorStop(0, '#9a6a3c'); sg.addColorStop(1, '#4e321a');
    c.fillStyle = sg; c.beginPath(); c.roundRect(-24 * q, -2.4 * q, Ls - 15 * q + 24 * q, 4.8 * q, 2 * q); c.fill(); ol(1.1);
    c.strokeStyle = 'rgba(255,230,190,0.35)'; c.lineWidth = 0.8 * q; c.beginPath(); c.moveTo(-22 * q, -1.2 * q); c.lineTo(Ls - 17 * q, -1.2 * q); c.stroke();
    for (const x0 of [-24, Ls / q * 0.42]) { c.fillStyle = goldG(-2.9 * q, 2.9 * q); c.beginPath(); c.roundRect(x0 * q, -2.9 * q, 3.6 * q, 5.8 * q, 1 * q); c.fill(); ol(0.8); }
    const hx0 = Ls - 18 * q;
    if (tier >= 2 && !wepSil) { c.fillStyle = hexA(aura, 0.3 + 0.1 * Math.sin(clock * 5)); c.beginPath(); c.ellipse(hx0 + 12 * q, 0, 18 * q, 9 * q, 0, 0, TAU); c.fill(); }
    c.fillStyle = goldG(-3.4 * q, 3.4 * q); c.beginPath(); c.moveTo(hx0 - 5 * q, -3.2 * q); c.lineTo(hx0 + 1 * q, -3.8 * q); c.lineTo(hx0 + 1 * q, 3.8 * q); c.lineTo(hx0 - 5 * q, 3.2 * q); c.closePath(); c.fill(); ol(0.9);
    const LP = new Path2D(); LP.moveTo(hx0 + 1 * q, -2 * q); LP.bezierCurveTo(hx0 + 8 * q, -6.5 * q, hx0 + 14 * q, -5 * q, Ls + 5 * q, 0); LP.bezierCurveTo(hx0 + 14 * q, 5 * q, hx0 + 8 * q, 6.5 * q, hx0 + 1 * q, 2 * q); LP.closePath();
    c.fillStyle = steelG(6 * q); c.fill(LP); c.strokeStyle = OLc; c.lineWidth = 1.3 * q; c.stroke(LP);
    c.strokeStyle = 'rgba(80,92,110,0.7)'; c.lineWidth = 0.9 * q; c.beginPath(); c.moveTo(hx0 + 2 * q, 0); c.lineTo(Ls + 2 * q, 0); c.stroke();
    if (!wepSil) { c.save(); c.clip(LP); c.translate(0, 1.1 * q); c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 1 * q; c.stroke(LP); c.restore(); }
    if (tier >= 1) { c.strokeStyle = hexA(aura, 0.9); c.lineWidth = 0.9 * q; c.stroke(LP); }
    c.restore(); return;
  }
  if (id === 'fan') {
    /* 쇠부채: 검은 쇠살 9개 + 짙은 천 + 금 테두리, 사북에 붉은 술 */
    const Rf = Ls, A0 = 0.78;
    /* 접힌 겉살 두 개가 손잡이가 된다 */
    const hg = c.createLinearGradient(0, -2.6 * q, 0, 2.6 * q); hg.addColorStop(0, '#3e3e4a'); hg.addColorStop(1, '#15151b');
    c.fillStyle = hg; c.beginPath(); c.roundRect(-17 * q, -2.6 * q, 18 * q, 5.2 * q, 1.6 * q); c.fill(); ol(1);
    c.strokeStyle = '#c9a24a'; c.lineWidth = 0.8 * q; c.beginPath(); c.moveTo(-16 * q, 0); c.lineTo(0, 0); c.stroke();
    const pg = c.createRadialGradient(0, 0, Rf * 0.2, 0, 0, Rf); pg.addColorStop(0, '#3a3a46'); pg.addColorStop(1, '#22222c');
    c.fillStyle = pg; c.beginPath(); c.moveTo(Math.cos(-A0) * Rf * 0.28, Math.sin(-A0) * Rf * 0.28); c.arc(0, 0, Rf * 0.97, -A0, A0); c.arc(0, 0, Rf * 0.28, A0, -A0, true); c.closePath(); c.fill(); ol(1.2);
    for (let i = -4; i <= 4; i++) { const an = i / 4 * A0; c.strokeStyle = i % 2 ? '#14141a' : '#4a4a58'; c.lineWidth = (i % 2 ? 1.1 : 0.8) * q; c.beginPath(); c.moveTo(Math.cos(an) * 3 * q, Math.sin(an) * 3 * q); c.lineTo(Math.cos(an) * Rf * 0.95, Math.sin(an) * Rf * 0.95); c.stroke(); }
    if (tier >= 2 && !wepSil) { c.strokeStyle = hexA(aura, 0.5); c.lineWidth = 5 * q; c.beginPath(); c.arc(0, 0, Rf * 0.97, -A0, A0); c.stroke(); }
    c.strokeStyle = OLc; c.lineWidth = 4.6 * q; c.beginPath(); c.arc(0, 0, Rf * 0.96, -A0, A0); c.stroke();
    c.strokeStyle = tier >= 1 ? aura : '#e2b54e'; c.lineWidth = 2.8 * q; c.beginPath(); c.arc(0, 0, Rf * 0.96, -A0, A0); c.stroke();
    for (const s of [-1, 1]) { c.strokeStyle = OLc; c.lineWidth = 3.2 * q; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(s * A0) * Rf * 0.97, Math.sin(s * A0) * Rf * 0.97); c.stroke(); c.strokeStyle = '#c9a24a'; c.lineWidth = 1.6 * q; c.stroke(); }
    c.fillStyle = goldG(-3 * q, 3 * q); c.beginPath(); c.arc(0, 0, 3 * q, 0, TAU); c.fill(); ol(0.9);
    if (!noTassel && !wepSil) { const gx = Math.sin(rot), gy = Math.cos(rot), sw = Math.sin(clock * 3.2) * 1.4 * q;
      c.strokeStyle = '#c62828'; c.lineWidth = 2 * q; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(gx * 6 * q - 2 * q, gy * 6 * q, gx * 13 * q + sw, gy * 13 * q); c.stroke(); }
    c.restore(); return;
  }
  /* ---- 칼날 (단검·장검·환도) ---- */
  const kind = id === 'dagger' ? 'dagger' : id === 'dao' ? 'dao' : 'jian', P = bladePath(kind, Ls, q), hw = (kind === 'dao' ? 7 : 4) * q;
  const glowC = id === 'qing' ? '#7fdcff' : id === 'shen' ? '#ffd45a' : aura;
  const gl = Math.max(id === 'qing' || id === 'shen' ? 3 : 0, tier >= 2 ? Math.min(8, tier) : 0);
  if (gl && !wepSil) {
    const pulse = 0.75 + 0.25 * Math.sin(clock * 5);
    c.save(); c.strokeStyle = hexA(glowC, 0.26 * pulse); c.lineWidth = (3 + gl * 1.8) * q; c.stroke(P); c.strokeStyle = hexA(glowC, 0.45 * pulse); c.lineWidth = (1.5 + gl * 0.8) * q; c.stroke(P); c.restore();
  }
  c.fillStyle = steelG(hw); c.fill(P);
  c.save(); c.clip(P);
  /* 피홈(가운데 홈): 장검·단검은 가운데, 환도는 등 쪽 */
  c.strokeStyle = dark ? 'rgba(10,8,14,0.6)' : 'rgba(70,82,100,0.55)'; c.lineWidth = 1.3 * q;
  c.beginPath(); if (kind === 'dao') { c.moveTo(7 * q, -1.6 * q); c.quadraticCurveTo(Ls * 0.5, -2.6 * q, Ls * 0.78, -5.2 * q); } else { c.moveTo(6 * q, 0); c.lineTo(Ls * (kind === 'dagger' ? 0.55 : 0.74), 0); } c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 0.6 * q; c.save(); c.translate(0, -1 * q); c.stroke(); c.restore();
  if (tier >= 4 || id === 'shen') {
    const ph = (clock * 1.4) % 1.6 - 0.3, gx = ph * Ls;
    const g = c.createLinearGradient(gx - 14 * q, 0, gx + 14 * q, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(gx - 14 * q, -20 * q, 28 * q, 40 * q);
  }
  c.restore();
  c.strokeStyle = OLc; c.lineWidth = 1.5 * q; c.stroke(P);
  if (!wepSil) {
    c.save(); c.clip(P); c.translate(0, 1.2 * q); c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 1 * q; c.stroke(P); c.restore();
    const gx = Ls * 0.7; c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(255,255,255,0.8)';
    c.beginPath(); c.moveTo(gx, -3.8 * q); c.lineTo(gx + 0.7 * q, -0.7 * q); c.lineTo(gx + 3.6 * q, 0); c.lineTo(gx + 0.7 * q, 0.7 * q); c.lineTo(gx, 3.8 * q); c.lineTo(gx - 0.7 * q, 0.7 * q); c.lineTo(gx - 3.6 * q, 0); c.lineTo(gx - 0.7 * q, -0.7 * q); c.closePath(); c.fill(); c.restore();
  }
  if (tier >= 1) { c.strokeStyle = hexA(aura, tier >= 3 ? 0.95 : 0.6); c.lineWidth = 0.9 * q; c.stroke(P); }
  /* 날밑 금장식(칼날 뿌리) */
  c.fillStyle = goldG(-hw, hw); c.beginPath(); c.roundRect(3 * q, -(kind === 'dao' ? 3.6 : 3.8) * q, 3.4 * q, (kind === 'dao' ? 7.4 : 7.6) * q, 0.8 * q); c.fill(); ol(0.8);
  /* 코등이: 장검은 양 끝이 뾰족한 금 날개, 단검은 작은 십자, 환도는 둥근 날밑 */
  const gcol = id === 'shen' ? '#ffd45a' : tier >= 5 ? aura : null;
  c.fillStyle = gcol || goldG(-11 * q, 11 * q); c.beginPath();
  if (kind === 'dao') { c.ellipse(1.6 * q, 0, 2.4 * q, 7.6 * q, 0, 0, TAU); }
  else { const H = kind === 'dagger' ? 6.8 : 10.5; c.moveTo(-0.5 * q, -H * 0.62 * q); c.quadraticCurveTo(1 * q, -H * q, 4.2 * q, -H * q); c.quadraticCurveTo(2.6 * q, -H * 0.55 * q, 3.4 * q, 0); c.quadraticCurveTo(2.6 * q, H * 0.55 * q, 4.2 * q, H * q); c.quadraticCurveTo(1 * q, H * q, -0.5 * q, H * 0.62 * q); c.closePath(); }
  c.fill(); ol(1);
  if (!wepSil) { c.fillStyle = '#c62828'; c.beginPath(); c.arc(1.6 * q, 0, 1.2 * q, 0, TAU); c.fill(); }
  /* 술: 장검류만. 칼 방향과 상관없이 화면 아래로 늘어진다 */
  if (!noTassel && (id === 'jian' || id === 'qing' || id === 'shen')) {
    c.strokeStyle = id === 'shen' ? '#ffd45a' : tier >= 2 ? aura : '#c62828';
    const gx = Math.sin(rot), gy = Math.cos(rot), sw = Math.sin(clock * 3.2) * 1.6 * q, x0 = -25 * q;
    for (const [len, off, lw] of [[14, 0, 2.2], [12, 1.6, 1.5]]) {
      const ex = x0 + gx * len * q - 2.5 * q + sw, ey = gy * len * q + off * q;
      c.lineWidth = lw * q; c.beginPath(); c.moveTo(x0, 0); c.quadraticCurveTo(x0 + gx * len * 0.45 * q - 3 * q, gy * len * 0.45 * q, ex, ey); c.stroke();
    }
    c.fillStyle = goldG(-1.5 * q, 1.5 * q); c.beginPath(); c.arc(x0 + gx * 3 * q, gy * 3 * q, 1.4 * q, 0, TAU); c.fill();
  }
  if (tier >= 6 && !lite() && !wepSil) {
    for (let i = 0; i < 5; i++) {
      const ph = (clock * 0.9 + i * 0.21) % 1, px = Ls * (0.15 + 0.8 * ((i * 0.37 + clock * 0.1) % 1)), py = -(4 + ph * 14) * q;
      c.globalAlpha = (1 - ph) * 0.8; c.fillStyle = tier >= 8 && i % 2 ? '#2a1018' : aura; c.beginPath(); c.arc(px, py, (2.2 - ph * 1.4) * q, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  }
  if (tier >= 8 && !wepSil) {
    c.fillStyle = 'rgba(255,70,50,0.35)';
    for (let i = 0; i < 4; i++) { const x0 = Ls * (0.2 + i * 0.2), h = (6 + Math.sin(clock * 9 + i * 2) * 3) * q; c.beginPath(); c.moveTo(x0 - 5 * q, -2 * q); c.quadraticCurveTo(x0, -h * 1.6, x0 + 5 * q, -2 * q); c.fill(); }
  }
  c.restore();
}
const WEP_TRAIL = { qing: '120,220,255', shen: '255,210,90' };
function drawSwingTrail(c, id, sp, pose) {
  /* 보통 튕겨내기는 칼 궤적 대신 검흔(drawSlashes)만. 큰 궤적은 회선검 한 바퀴에만 */
  if (!pose || pose.tr <= 0.02 || pose.point || !pose.full) return;
  if (pose.thrust) {
    const R = G.R, L0 = (BP.upArm + BP.foreArm) * R, L1 = L0 + wepOf(id).L * R + pose.ext * 0.45 * R, D = pose.D;
    const a = scr([sp[0] + D[0] * L0, sp[1] + D[1] * L0, sp[2] + D[2] * L0]), b = scr([sp[0] + D[0] * (L1 + 0.5 * R), sp[1] + D[1] * L1, sp[2] + D[2] * (L1 + 0.5 * R)]);
    const au = slashCol();
    c.lineCap = 'round'; c.strokeStyle = hexA(au, 0.45 * pose.tr); c.lineWidth = 0.4 * R * pose.tr; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,' + (0.8 * pose.tr).toFixed(2) + ')'; c.lineWidth = 0.12 * R * pose.tr + 1; c.stroke();
    return;
  }
  const R = G.R, rad = (BP.upArm + BP.foreArm) * R + wepOf(id).L * R, a0 = pose.a0, a1 = pose.a1, n = 18, au = skinIdx >= 1 ? slashCol() : null;
  const col = WEP_TRAIL[id] || (au ? parseInt(au.slice(1, 3), 16) + ',' + parseInt(au.slice(3, 5), 16) + ',' + parseInt(au.slice(5, 7), 16) : '170,230,255');
  for (const [rr, lw, al] of [[rad * 0.82, 0.5, 0.5], [rad, 0.22, 0.85]]) {
    c.strokeStyle = 'rgba(' + (lw > 0.3 ? col : '245,252,255') + ',' + (al * pose.tr).toFixed(2) + ')'; c.lineWidth = lw * R * pose.tr + 1; c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, pt = scr([sp[0] + Math.cos(a) * rr, sp[1] - 0.05 * rr, sp[2] + Math.sin(a) * rr]); i ? c.lineTo(pt[0], pt[1]) : c.moveTo(pt[0], pt[1]); }
    c.stroke();
  }
}
/* 이기어검: 몸 주위를 도는 검 세 자루. 튕겨낼 때 가장 가까운 검이 그쪽으로 날아갔다 돌아온다 */
function flyingSwords(x, y, sw, t) {
  /* 평소: 장검 세 자루가 칼끝을 바깥 위로 기울인 채 몸 주위를 돈다.
     튕겨낼 때: 세 자루가 동시에 튕겨내기 원 끝까지 퍼지며 주인공 둘레를 한 바퀴 휙 돈다 (회선검은 더 크게 두 바퀴) */
  const R = G.R, out = [];
  let go = 0, spin = 0, rr = 0.95 * R, sgn = 1;
  if (sw) {
    const tt = sw.t, T1 = sw.full ? 0.5 : 0.34;
    go = tt < 0.07 ? easeO(tt / 0.07) : tt < T1 ? 1 : tt < T1 + 0.16 ? 1 - easeO((tt - T1) / 0.16) : 0;
    spin = Math.PI * 2 * (sw.full ? 2 : 1) * easeO(Math.min(1, tt / T1)); sgn = sw.s || 1;
    rr = 0.95 * R + ((sw.full ? WHIRL_R() : parryR(null)) - 0.95 * R) * go;
  }
  for (let i = 0; i < 3; i++) {
    const th = t * 1.3 + i * Math.PI * 2 / 3 + sgn * spin, bob = Math.sin(t * 2.4 + i * 2) * 0.08 * R * (1 - go);
    const p = [x + Math.cos(th) * rr, 1.45 * R + (HB() - 1.45 * R) * go + bob, y + Math.sin(th) * rr];
    const idle = [Math.cos(th) * 0.6, 0.7, Math.sin(th) * 0.6], tan = [-Math.sin(th) * sgn, 0, Math.cos(th) * sgn];
    let d = [idle[0] + (tan[0] - idle[0]) * go, idle[1] + (tan[1] - idle[1]) * go, idle[2] + (tan[2] - idle[2]) * go]; const l = Math.hypot(d[0], d[1], d[2]); d = [d[0] / l, d[1] / l, d[2] / l];
    /* 도는 중엔 지나온 자리에 잔상 */
    let trail = null;
    if (go > 0.3) { const th0 = th - sgn * 0.9; trail = [[x + Math.cos(th0) * rr, p[1], y + Math.sin(th0) * rr], p, th0, th, rr]; }
    out.push({ p, d, trail });
  }
  return out;
}
function flyPick(t, phi) { let bi = 0, bd = 9; for (let i = 0; i < 3; i++) { const th = t * 1.3 + i * Math.PI * 2 / 3, dd = Math.abs(Math.atan2(Math.sin(th - phi), Math.cos(th - phi))); if (dd < bd) { bd = dd; bi = i; } } return bi; }
function drawFlyTrail(c, tr) {
  if (!tr) return; const au = slashCol(), [, p, a0, a1, rr] = tr, cx = p[0] - Math.cos(a1) * rr, cy = p[2] - Math.sin(a1) * rr;
  c.lineCap = 'round';
  for (const [lw, al] of [[0.32, 0.3], [0.1, 0.8]]) {
    c.strokeStyle = lw > 0.2 ? hexA(au, al) : 'rgba(255,255,255,' + al + ')'; c.lineWidth = lw * G.R; c.beginPath();
    for (let k = 0; k <= 10; k++) { const a = a0 + (a1 - a0) * k / 10, q = scr([cx + Math.cos(a) * rr, p[1], cy + Math.sin(a) * rr]); k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }
    c.stroke();
  }
}
/* 캐릭터 + 장신구 + 무기를 한 번에 그린다 */
const wepLayer = document.createElement('canvas');
function drawHeroGear(c, x, y, ang, walk, run, sw, acc, wid, t) {
  const pose = swingPose(sw, ang, wid), hp = handPos(x, y, ang, walk, run, pose && pose.D), d = pose ? pose.D : hp.d;
  let wp = hp.p;
  if (pose && pose.thrust) { const e = pose.ext * 0.45 * G.R; wp = [hp.p[0] + d[0] * e, hp.p[1] + d[1] * e, hp.p[2] + d[2] * e]; }
  const flying = wid === 'flying', fs = flying ? flyingSwords(x, y, sw && (sw.t < 0.45) ? sw : null, t) : null;
  /* 칼이 몸 앞(카메라 쪽)인지 뒤인지: 손과 칼 가운데의 깊이로 정한다. 서 있을 때는 손이 분명히 앞쪽일 때만 앞으로 */
  /* 칼이 몸 앞인지 뒤인지: 손(주먹)의 깊이로 정한다. 경계에서 앞뒤로 깜빡이지 않게 여유(±0.06R)를 둔다 */
  const wz = hp.p[2] + d[2] * wepOf(wid).L * G.R * 0.35 - y, was = c._wf == null ? wz > 0 : c._wf;
  const front = was ? wz > -0.06 * G.R : wz > 0.06 * G.R; c._wf = front;
  if (flying) { for (const f of fs) if (f.p[2] < y) { drawFlyTrail(c, f.trail); drawWepOL(c, 'jian', f.p, f.d, 1.35); } }
  else if (!front) { noTassel = true; drawWepOL(c, wid, wp, d); noTassel = false; }   /* 몸 뒤의 칼: 술은 몸에 가려지므로 그리지 않는다 (틈새로 삐죽 보이지 않게) */
  accDraw(c, acc, x, y, ang, walk, 'back', t);
  armOvG = pose ? pose.D : null; drawHero(c, x, y, ang, walk, run); armOvG = null;
  accDraw(c, acc, x, y, ang, walk, 'front', t);
  if (flying) { for (const f of fs) if (f.p[2] >= y) { drawFlyTrail(c, f.trail); drawWepOL(c, 'jian', f.p, f.d, 1.35); } }
  else if (front) {
    /* 칼을 따로 한 장에 그리고, 쥔 팔의 팔뚝+주먹 모양만큼 지운 뒤 얹는다:
       칼자루는 주먹 속으로 들어가고, 팔뚝 쪽으로 향한 칼자루 끝은 팔 아래로 숨는다 (몸 그림은 그대로) */
    const cv = c.canvas, L2 = wepLayer.getContext('2d');
    if (wepLayer.width !== cv.width || wepLayer.height !== cv.height) { wepLayer.width = cv.width; wepLayer.height = cv.height; }
    L2.setTransform(1, 0, 0, 1, 0, 0); L2.clearRect(0, 0, cv.width, cv.height); L2.setTransform(c.getTransform());
    drawWepOL(L2, wid, wp, d);
    armOvG = pose ? pose.D : null; drawHero(L2, x, y, ang, walk, run, { kind: 'arm', side: 1, mask: true }); armOvG = null;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(wepLayer, 0, 0); c.restore();
  }
  if (!flying) drawSwingTrail(c, wid, hp.s, pose);
}
let whirlFx = 0, rollGhostT = 0, phaseT = 0;
/* 분신술: 분신이 곁을 따라다니며 다가오는 무기를 하나씩 쳐낸다 (0.22초마다 하나, 분신이 친 것은 게이지 없음) */
const CLONE_RATE = 0.22;
function updateDecoy(dt) {
  const d = decoy; d.t -= dt; d.cd -= dt; d.fx = Math.max(0, d.fx - dt);
  if (d.t <= 0) { burst(d.x, d.y, HB(), '#e8f4ff', 10, 0.5); decoy = null; return; }
  /* 평소엔 플레이어 옆을 따라가고, 칠 때는 무기 쪽으로 튀어나갔다 돌아온다 */
  const side = P.ang + Math.PI * 0.6, hx = P.x + Math.cos(side) * 4.5 * U, hy = P.y + Math.sin(side) * 4.5 * U;
  const gx = d.fx > 0 ? (hx + d.tx) / 2 : hx, gy = d.fx > 0 ? (hy + d.ty) / 2 : hy, k = 1 - Math.exp(-(d.fx > 0 ? 30 : 12) * dt);
  d.walk = P.walk; d.x += (gx - d.x) * k; d.y += (gy - d.y) * k; d.ang = d.fx > 0 ? Math.atan2(d.ty - d.y, d.tx - d.x) : P.ang;
  if (d.cd > 0) return;
  const CR = parryR(null) * 1.8; let best = null, bd = CR, isM = false;
  for (const b of bolts) {
    if (!b.fly || !b.par || b.ref || b.dead) continue;
    const q = Math.min(Math.hypot(b.x - P.x, b.y - P.y), Math.hypot(b.x - d.x, b.y - d.y));
    if (q < bd) { bd = q; best = b; isM = false; }
  }
  for (const m of missiles) {
    if (!m.fly || !m.bido || m.ref || m.dead) continue;
    const q = Math.min(Math.hypot(m.x - P.x, m.y - P.y), Math.hypot(m.x - d.x, m.y - d.y));
    if (q < bd) { bd = q; best = m; isM = true; }
  }
  if (!best) return;
  d.cd = CLONE_RATE; d.fx = 0.16; d.tx = best.x; d.ty = best.y;
  if (isM) { best.ref = true; best.a = Math.atan2(best.y - P.y, best.x - P.x); best.v *= 1.4; best.life = 1.6; best.cref = true; }
  else { reflectBolt(best); best.cref = true; }
  if (best.grp) { best.grp.clone = true; scoreOnce(best.grp, false); } else addScore(false, 'clone');
  burst(best.x, best.y, HB(), '#bfe6ff', 8, 0.45); sfx.clang();
}
function startBuild() {
  runS = eqS; runP = eqP;
  if (runP === 'simAn') runS = null;   /* 심안의 대가: 스킬을 쓸 수 없다 */
  maxLives = 1 + (hasP('geumgang') ? 1 : 0); lives = maxLives;
  shield = 0; shieldT = 0; qiWaves = []; hosinCd = 0; invulT = 0; elixir = null; elixirT = 0; decoy = null; rollT = 0; whirlFx = 0; phaseT = 0;
}
/* 검기가 이번 프레임에 지나간 띠(이전 위치→지금 위치, 폭 hw) 안에 있으면 맞은 것 */
function inQi(w, ox, oy, ex) {
  const rx = ox - w.px, ry = oy - w.py, seg = Math.hypot(w.x - w.px, w.y - w.py);
  const al = rx * w.dx + ry * w.dy, pd = Math.abs(-rx * w.dy + ry * w.dx);
  return al >= -ex - 0.8 * G.R && al <= seg + ex + 0.4 * G.R && pd <= w.hw + ex;
}
function updateQi(dt) {
  for (const w of qiWaves) {
    w.px = w.x; w.py = w.y; w.t += dt;
    w.x += w.dx * w.v * dt; w.y += w.dy * w.v * dt;
    /* 검기로 없앤 것은 점수·반탄 콤보·게이지 모두 없음: 그 묶음은 점수가 나지 않게 막아 둔다 */
    let hit = 0; const sc = g => { if (g) g.scored = true; };
    for (const b of bolts) {
      if (b.ref || b.dead) continue;
      if (!inQi(w, b.x, b.y, b.kind === 'wave' ? (b.hw || 0) * WEAPON_SCALE.wave : 0.6 * G.R)) continue;
      if (b.fly && HUMAN[b.kind]) vanishBolt(b); else { b.dead = true; b.passed = true; }
      burst(b.x, b.y, HB(), w.col, 8, 0.5); cosParry(b.x, b.y); hit++; sc(b.grp);
    }
    for (const m of missiles) if (!m.ref && !m.dead && inQi(w, m.x, m.y, 0.8 * G.R)) { m.dead = true; burst(m.x, m.y, HB(), w.col, 8, 0.5); hit++; sc(m.grp); }
    for (const k of blasts) if (!k.done && inQi(w, k.x, k.y, k.R * 0.5)) { k.done = true; k.boom = 0.2; k.smash = true; hit++; cosParry(k.x, k.y, 0.3 * G.R); burst(k.x, k.y, 2 * G.R, k.rock ? '#b8b2a6' : k.arrows ? '#c9a878' : '#ffb020', 12, 0.8); sc(k.grp); }
    for (const k of bombs) if (k.aimed && !k.dead && inQi(w, k.tx, k.ty, 6 * U)) { k.dead = true; hit++; burst(k.tx, k.ty, 0.4 * G.R, '#ffb020', 10, 0.6); sc(k.grp); }
    for (const sw of sweeps) {
      if (sw.over) continue;
      const bx = sw.px + Math.cos(sw.a) * (sw.len || 0), by = sw.py + Math.sin(sw.a) * (sw.len || 0);
      if (!inQi(w, bx, by, 2.8 * U) && !inQi(w, sw.px, sw.py, 2 * U)) continue;
      sw.over = true; hit++; cosParry(bx, by); burst(bx, by, HB(), w.col, 12, 0.6); sc(sw.grp);
    }
    if (hit) { w.hit += hit; sfx.clang(); }
    if (w.t >= w.life || w.x < -4 * G.R || w.x > AW + 4 * G.R || w.y < -4 * G.R || w.y > AD + 4 * G.R) {
      w.done = true; if (w.hit > 1) popLabel('검기 ×' + w.hit + '!', '#ffe08a');
    }
  }
  if (qiWaves.length) qiWaves = qiWaves.filter(w => !w.done);
}
function drawQi(w) {
  /* 초승달 검기: 진행 방향으로 볼록한 빛의 날 + 잔상 */
  const a = Math.atan2(w.dy * SE, w.dx), k = w.t / w.life, al = k < 0.8 ? 1 : (1 - k) / 0.2, hw = w.hw;
  for (let i = 2; i >= 0; i--) {
    const back = i * 0.9 * G.R, cx = w.x - w.dx * back, cy = sy(w.y - w.dy * back, HB());
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
    ctx.globalAlpha = al * (i ? 0.28 / i : 1);
    ctx.fillStyle = i ? w.col : '#fffdf4'; ctx.shadowColor = w.col; ctx.shadowBlur = i ? 0 : 18;
    ctx.beginPath(); ctx.moveTo(-hw * 0.35, -hw);
    ctx.quadraticCurveTo(hw * 0.75, 0, -hw * 0.35, hw);
    ctx.quadraticCurveTo(hw * 0.25, 0, -hw * 0.35, -hw); ctx.fill();
    if (!i) { ctx.shadowBlur = 0; ctx.strokeStyle = w.col; ctx.lineWidth = 2.5; ctx.stroke(); }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
function updateBuild(dt) {
  if (qiWaves.length) updateQi(dt);
  if (shieldT > 0) { shieldT -= dt; if (shieldT <= 0) { shieldT = 0; if (runS === 'hosin' && shield) { shield = 0; burst(P.x, P.y, HB(), '#ffe7a0', 6, 0.4); } } }
  invulT = Math.max(0, invulT - dt); whirlFx = Math.max(0, whirlFx - dt); phaseT = Math.max(0, phaseT - dt);
  if (decoy) updateDecoy(dt);
  if (ELIXIR_ON && hasP('geumgang') && lives < maxLives) {
    if (!elixir) {
      elixirT -= dt;
      if (elixirT <= 0) {
        /* 영약: 일부러 조금 떨어진 곳에 떨어진다 */
        const a = Math.random() * Math.PI * 2, d = Math.min(W, GH) * (0.35 + Math.random() * 0.2);
        elixir = { x: clamp(P.x + Math.cos(a) * d, 10 * U, AW - 10 * U), y: clamp(P.y + Math.sin(a) * d, 10 * U, AD - 10 * U), t: 8 };
        sfx.ready(); texts.push({ x: W / 2, y: H * 0.3, s: '영약이 떨어졌어요!', t: 0, c: '#b8f06a', big: false });
      }
    }
  }
  if (elixir) {
    elixir.t -= dt;
    if (Math.hypot(P.x - elixir.x, P.y - elixir.y) < P.hr + 3.5 * U) {
      lives = Math.min(maxLives, lives + 1); burst(elixir.x, elixir.y, HB(), '#c8ff7a', 18, 0.8); sfx.up();
      popLabel('영약! 목숨 +1', '#c8ff7a');
      elixir = null; elixirT = lives < maxLives ? ELIXIR_CD : 0;
    } else if (elixir.t <= 0) { elixir = null; elixirT = ELIXIR_CD; }
  }
}
function drawElixirWorld() {
  if (!elixir) return;
  const k = elixir.t / 8, bob = Math.sin(clock * 4) * 0.8 * U, X = elixir.x, Y = sy(elixir.y);
  ctx.strokeStyle = 'rgba(200,255,120,0.7)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(X, Y, 4 * U, 4 * U * SE, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke();
  glowCircle(X, Y - 3 * U + bob, 3.6 * U, '#c8ff7a', 0.3 + 0.15 * Math.sin(clock * 8));
  /* 호리병 */
  const gx = X, gy = Y - 3 * U + bob;
  ctx.fillStyle = '#e8c25a'; ctx.strokeStyle = '#3a2a10'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(gx, gy + 0.9 * U, 1.5 * U, 0, 7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(gx, gy - 0.9 * U, 0.95 * U, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c8322a'; ctx.fillRect(gx - 0.35 * U, gy - 2.3 * U, 0.7 * U, 0.6 * U);
}
function drawElixirEdge() {
  /* 화면 밖에 있으면 가장자리에 방향 표시 (공격 예고와 다른 연두·금빛) */
  if (!elixir) return;
  const sx0 = elixir.x - cam.x, sy0 = (elixir.y - cam.y) * SE, m = 30;
  if (sx0 > 0 && sx0 < W && sy0 > 0 && sy0 < H) return;
  const cx = W / 2, cy = H / 2, dx = sx0 - cx, dy = sy0 - cy, sc = Math.min((W / 2 - m) / Math.abs(dx || 1e-6), (H / 2 - m) / Math.abs(dy || 1e-6));
  const ex = cx + dx * sc, ey = cy + dy * sc, a = Math.atan2(dy, dx), k = elixir.t / 8, blink = elixir.t < 2.5 && Math.floor(elixir.t * 6) % 2 === 0;
  if (blink) return;
  const r = 10 + 8 * k;
  glowCircle(ex, ey, r + 6, '#c8ff7a', 0.25);
  ctx.fillStyle = 'rgba(30,40,10,0.75)'; ctx.beginPath(); ctx.arc(ex, ey, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#c8ff7a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(ex, ey, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke();
  ctx.save(); ctx.translate(ex, ey); ctx.rotate(a); ctx.fillStyle = '#e8ffb0'; ctx.beginPath(); ctx.moveTo(r + 9, 0); ctx.lineTo(r + 1, -6); ctx.lineTo(r + 1, 6); ctx.closePath(); ctx.fill(); ctx.restore();
  ctx.fillStyle = '#e8c25a'; ctx.beginPath(); ctx.arc(ex, ey + 2, r * 0.38, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(ex, ey - r * 0.35, r * 0.24, 0, 7); ctx.fill();
}
/* ---------- 패링: 아슬 범위에 들어온 순간 누르면 튕겨낸다 ---------- */
const PARRY_WIN = 0.14, PARRY_CD = 1.0, PARRY_CD_HIT = 0.1;
let parryCdMax = PARRY_CD;
let parryT = 0, parryCd = 0, parryFx = 0, parryCount = 0;
let parryImpacts = [], parryFlash = 0, hitStop = 0, hitStopFrame = false, gameClock = 0;
const parryR = b => (P ? P.hr : 2.8 * U) + (b ? b.r : 1.5 * U) + (hasP('simAn') ? 8.9 : hasP('gyeongsin') ? 3.3 : 4.5) * U;   /* 패링은 고수용: 범위는 좁게 */
function gaugeAdd(n) {
  if (!runS || accelT > 0 || gauge >= gaugeCap()) return;
  n *= Math.max(0.5, 1 - t / 360);
  gauge = Math.min(gaugeCap(), gauge + GAUGE_PER * n * (practice ? 6 : 1));
  if (gauge >= gaugeCap()) { sfx.ready(); popLabel(BUILD[runS].name + ' 준비', '#3fd0ff'); }
}
/* 영약: 금강불괴 전용, 목숨이 깎여 있으면 1분마다 하나 */
const ELIXIR_ON = true, ELIXIR_CD = 60;
function parry() {
  if (state !== 'play' || parryCd > 0) return;
  startSwing(swingTarget()); parryT = PARRY_WIN; parryHit = false; parryCd = parryCdMax = hasP('pacheon') ? 1.6 : hasP('simAn') ? 0.4 : PARRY_CD; parryFx = 0.22; sfx.swish();
  tryParry();
}
function addParryImpact(x, y, angle) {
  parryImpacts.push({ x, y, a: angle, t: 0, life: 0.22 });
  if (parryImpacts.length > 3) parryImpacts.shift();
}
/* 사람(자객 등)은 패링하면 튕겨 나가지 않고 연기로 사라진다 */
const HUMAN = { assassin: true };
function vanishBolt(b) {
  b.dead = true; b.passed = true;
  burst(b.x, b.y, HB(), '#6d6a72', 16, 0.9); burst(b.x, b.y, 0.5 * G.R, '#3a3740', 10, 0.7); burst(b.x, b.y, HB(), '#bff2ff', 5, 0.4);
  texts.push({ x: b.x, y: sy(b.y, 2 * G.R), s: '퇴각!', t: 0, c: '#d8d2e0', big: false, rise: true, world: true });
}
const hitBolt = b => HUMAN[b.kind] ? vanishBolt(b) : reflectBolt(b);
const WHIRL_R = () => parryR(null) * 2.4;
/* 판정은 보이는 원보다 살짝 넉넉하게 (무기 그림 크기만큼) */
const WHIRL_HIT = () => WHIRL_R() + 2.5 * U;
function reflectBolt(b) {
  const ax = b.x - P.x, ay = b.y - P.y, l = Math.hypot(ax, ay) || 1;
  /* 날아오던 반대 방향과 플레이어에서 멀어지는 방향을 섞어서 되돌려 보낸다 */
  let nx = -b.dx * 0.5 + ax / l * 0.5, ny = -b.dy * 0.5 + ay / l * 0.5; const nl = Math.hypot(nx, ny) || 1;
  b.dx = nx / nl; b.dy = ny / nl; b.v *= 1.3; b.ref = true; b.curve = 0; b.passed = true;
}
/* 파천: 떨어지는 것은 땅에 닿기 0.5초 전부터 부술 수 있다 */
const PAC_WIN = 0.5;
/* 패링 콤보: 2.5초 안에 다음 패링을 성공하면 이어진다. 헛치거나 시간이 지나거나 맞으면 끝.
   콤보 3부터 패링마다 +1점, 10부터 +2점 보너스 */
const COMBO_WIN = 2.5;
let pCombo = 0, comboT = 0, comboPts = 0, maxCombo = 0, parryHit = false, comboFx = 0;
function comboHit(n) {
  for (let i = 0; i < n; i++) {
    pCombo++; const ex = pCombo >= 10 ? 2 : pCombo >= 3 ? 1 : 0;
    if (ex && !practice) { score += ex; comboPts += ex; }
  }
  comboT = COMBO_WIN; comboFx = 1; maxCombo = Math.max(maxCombo, pCombo);
  if (pCombo === 3 || pCombo === 10 || (pCombo >= 20 && pCombo % 10 === 0)) sfx.ready();
}
function comboEnd(why) {
  if (pCombo >= 3) popLabel('콤보 ' + pCombo + (comboPts ? ' · +' + comboPts + '점' : '') + (why ? ' (' + why + ')' : ''), '#ffcf5a');
  pCombo = 0; comboT = 0; comboPts = 0;
}
function tryParry() {
  let hit = 0; cosHits = 0;
  for (const b of bolts) {
    if (!b.fly || !parOK(b) || b.ref || b.dead) continue;
    if (b.kind === 'wave') {
      /* 검기는 옆으로 넓으니 날 어디든 원 안에 걸리면 */
      const rx = P.x - b.x, ry = P.y - b.y, along = Math.abs(rx * b.dx + ry * b.dy), lat = Math.abs(rx * b.dy - ry * b.dx);
      if (along > parryR(b) || lat > b.hw + parryR(b) * 0.5) continue;
    } else if (Math.hypot(b.x - P.x, b.y - P.y) > parryR(b)) continue;
    if (b.kind === 'wave') { b.dead = true; b.passed = true; burst(b.x, b.y, b.hw * WEAPON_SCALE.wave, '#b9edff', 22, 0.8); burst(b.x, b.y, b.hw * WEAPON_SCALE.wave * 0.7, '#ffffff', 10, 0.5); }
    else hitBolt(b);
    hit++; addParryImpact(b.x, b.y, Math.atan2(b.y - P.y, b.x - P.x)); cosParry(b.x, b.y); if (swingP && swingP.t < 0.08 && hit === 1) swingP.phi = Math.atan2(b.y - P.y, b.x - P.x); if (hit <= 2) hitSlash(b.x, b.y);
    if (b.grp) { b.grp.parry = true; scoreOnce(b.grp, true); } else addScore(true, 'parry');
  }
  for (const m of missiles) {
    if (!m.fly || !(m.bido || hasP('pacheon')) || m.ref || m.dead) continue;
    if (Math.hypot(m.x - P.x, m.y - P.y) > parryR(null) + U) continue;
    m.ref = true; m.a = Math.atan2(m.y - P.y, m.x - P.x); m.v *= 1.4; m.life = 1.6; hit++; addParryImpact(m.x, m.y, m.a); cosParry(m.x, m.y); if (hit <= 2) hitSlash(m.x, m.y);
    if (m.grp) { m.grp.parry = true; scoreOnce(m.grp, true); } else addScore(true, 'parry');
  }
  /* 사슬추의 약점 고리가 닿았을 때는 파천 없이도 타이밍 패링이 가능하다. */
  for (const sw of sweeps) {
    if (!sw.chain || sw.over || sw.wt < sw.warn) continue;
    const rx = P.x - sw.px, ry = P.y - sw.py, along = rx * Math.cos(sw.a) + ry * Math.sin(sw.a), pd = Math.abs(-rx * Math.sin(sw.a) + ry * Math.cos(sw.a));
    if (along < sw.len * 0.38 || along > sw.len * 0.72 || pd > parryR(null) + sw.w * 0.35) continue;
    const wx = sw.px + Math.cos(sw.a) * along, wy = sw.py + Math.sin(sw.a) * along;
    sw.over = true; hit++; addParryImpact(wx, wy, Math.atan2(wy - P.y, wx - P.x)); cosParry(wx, wy); burst(wx, wy, HB(), '#bff2ff', 18, 0.85); burst(wx, wy, 1.8 * U, '#ffe08a', 10, 0.7); addScore(true, 'parry');
  }
  if (hasP('pacheon')) {
    /* 파천: 모든 공격을 패링 — 떨어지는 것은 땅에 닿기 0.2초 전부터 원 안에 있으면 부순다 */
    for (const k of blasts) {
      if (k.done || k.w - k.wt > PAC_WIN) continue;
      if (Math.hypot(P.x - k.x, P.y - k.y) > k.R + parryR(null)) continue;
      k.done = true; k.boom = 0.2; k.smash = true; hit++; cosParry(k.x, k.y, 0.3 * G.R);
      burst(k.x, k.y, 2 * G.R, k.rock ? '#b8b2a6' : k.arrows ? '#c9a878' : '#ffb020', 14, 0.9); sfx.thud();
      if (k.grp) { k.grp.parry = true; scoreOnce(k.grp, true); } else addScore(true, 'parry');
    }
    /* 날아오는 폭탄: 떨어지기 직전 */
    for (const k of bombs) {
      if (!k.fly || k.dead || k.ft - k.t > PAC_WIN || Math.hypot(P.x - k.tx, P.y - k.ty) > 6 * U + parryR(null)) continue;
      k.dead = true; hit++; cosParry(k.tx, k.ty, 0.3 * G.R); burst(k.tx, k.ty, 0.4 * G.R, '#ffb020', 14, 0.8); sfx.thud(); addScore(true, 'parry');
    }
    /* 사슬추: 사슬 어디든 원 안에 들어오면 쳐서 끊어 버린다 */
    for (const sw of sweeps) {
      if (sw.over || sw.wt < sw.warn) continue;
      const rx = P.x - sw.px, ry = P.y - sw.py, along = rx * Math.cos(sw.a) + ry * Math.sin(sw.a), pd = Math.abs(-rx * Math.sin(sw.a) + ry * Math.cos(sw.a));
      if (along < 0 || along > (sw.len || 1e9) + 2.8 * U || pd > parryR(null) + sw.w / 2) continue;
      sw.over = true; hit++; addParryImpact(sw.px + Math.cos(sw.a) * (sw.len || 0), sw.py + Math.sin(sw.a) * (sw.len || 0), sw.a); cosParry(sw.px + Math.cos(sw.a) * (sw.len || 0), sw.py + Math.sin(sw.a) * (sw.len || 0));
      const bx = sw.px + Math.cos(sw.a) * (sw.len || along), by = sw.py + Math.sin(sw.a) * (sw.len || along);
      burst(bx, by, HB(), '#bff2ff', 16, 0.8); burst(P.x + Math.cos(Math.atan2(-ry, -rx)) * 3 * U, P.y, HB(), '#ffffff', 8, 0.5);
      addScore(true, 'parry');
    }
  }
  if (hit) {
    parryHit = true; comboHit(hit);
    parryT = 0; parryCd = hasP('simAn') ? 0 : PARRY_CD_HIT; parryCdMax = Math.max(0.01, parryCd); parryCount += hit;
    sfx.clang(); buzz(20); hitStop = Math.max(hitStop, 0.075); parryFlash = Math.max(parryFlash, 0.12); slow = Math.max(slow, 0.07);
    popLabel(hit > 1 ? '튕겨냄 ×' + hit + '!' : '튕겨냄!', '#7fe3ff');
    burst(P.x, P.y, HB(), '#bff2ff', 12, 0.7);
  }
  return hit;
}
/* 튕긴 투사체가 다른 투사체와 부딪히면 둘 다 사라진다 */
function clashAt(x, y) { burst(x, y, HB(), '#bff2ff', 10, 0.55); burst(x, y, HB(), '#ffffff', 6, 0.4); sfx.clash(); }
function refHits(x, y, r, self) {
  for (const o of bolts) {
    if (o === self || o.ref || !o.fly || o.dead || o.kind === 'wave' || o.kind === 'assassin') continue;
    if (Math.hypot(o.x - x, o.y - y) < o.r + r + 1.2 * U) {
      o.dead = true; clashAt((o.x + x) / 2, (o.y + y) / 2);
      if (!o.passed) { o.passed = true; if (o.grp) scoreOnce(o.grp, false); else addScore(false); }
      if (!(self && (self.cref || self.wref))) { gaugeAdd(1.6); if (state === 'play') comboHit(1); } texts.push({ x: o.x, y: sy(o.y, 2 * G.R), s: '격파!', t: 0, c: '#bff2ff', big: false, rise: true, world: true });
      return true;
    }
  }
  for (const m of missiles) {
    if (m.ref || !m.fly || m.dead || m === self) continue;
    if (Math.hypot(m.x - x, m.y - y) < 2.6 * U + r) {
      m.dead = true; clashAt((m.x + x) / 2, (m.y + y) / 2);
      if (m.grp) scoreOnce(m.grp, false); else addScore(false);
      if (!(self && (self.cref || self.wref))) { gaugeAdd(1.6); if (state === 'play') comboHit(1); } texts.push({ x: m.x, y: sy(m.y, 2 * G.R), s: '격파!', t: 0, c: '#bff2ff', big: false, rise: true, world: true });
      return true;
    }
  }
  return false;
}
function accel() {
  if (state !== 'play' || gauge < gaugeCap() || accelT > 0) return;
  const fx = AFX[skinIdx];
  accelT = ACCEL_T; gauge = 0; btnFlash = 0.25; ghostT = 0;
  sfx.accel();
  buzz(25);
  shocks.push({ x: P.x, y: P.y, t: 0, col: fx.ghost, rings: skinIdx >= 3 ? 2 : 1 });
}
/* 머리 위 글씨가 한곳에 겹치지 않게: 설명 글씨는 위로 한 줄씩 쌓고, +1은 오른쪽에서 하나로 합쳐 센다 */
function popLabel(str, col) {
  /* 같은 말이 이미 떠 있으면 새로 띄우지 않음 (패링 직후의 '아슬!' 등) */
  if (str === '아슬!' && texts.some(x => x.lab && x.t < 0.4 && /튕겨냄|회선검/.test(x.s))) return;
  const lh = clamp(U * 6, 22, 36) * 0.95, busy = texts.filter(x => x.lab && x.t < 0.5).length;
  texts.push({ x: P.x, y: sy(P.y, (headH() + 0.39 * BP.headS + 1.34) * G.R) - busy * lh, s: str, t: 0, c: col, big: false, rise: true, world: true, lab: true });
}
function popPlus(nearMiss) {
  const cur = texts.find(x => x.plus && x.t < 0.45);
  if (cur) { cur.n++; cur.s = '+' + cur.n; cur.t = Math.min(cur.t, 0.12); cur.x = P.x + G.R * 1.25; cur.y = sy(P.y, 2.1 * G.R); if (nearMiss) cur.c = '#ffd23f'; cur.scale = Math.min(1.6, 1 + cur.n * 0.08); return; }
  texts.push({ x: P.x + G.R * 1.25, y: sy(P.y, 2.1 * G.R), s: '+1', n: 1, t: 0, c: nearMiss ? '#ffd23f' : '#ffffff', big: false, rise: true, world: true, plus: true, scale: nearMiss ? 1.2 : 1 });
}
function addScore(nearMiss, how) {
  score++; pop = 1; sfx.dodge();
  popPlus(nearMiss);
  if (nearMiss && how !== 'parry' && how !== 'whirl') {
    popLabel('아슬!', '#ffd23f');
    if (accelT <= 0) slow = 0.12;
    sfx.near(); buzz(15);
  }
  {
    /* 게이지: 피하기는 조금, 패링은 그보다 조금 더 (많이 날아오는 후반엔 더 줄어듦) */
    let f = how === 'parry' ? 1.6 : nearMiss ? 0.8 : 0.4;
    if (!how && !nearMiss && hasP('heupgi')) f = 0;
    if (how === 'clone' || how === 'whirl') f = 0;   /* 분신·회선검으로 쳐낸 것은 게이지 없음 */
    if (how !== 'parry' && hasP('gyeongsin')) f *= 1.5;
    if (how === 'parry' && hasP('heupgi')) f *= 3;
    if (f) gaugeAdd(f);
  }
  const r = rankIdx(score);
  if (r > liveRank && !practice) {
    const tierUp = LADDER[r].tier !== LADDER[liveRank].tier;
    liveRank = r;
    texts.push({ x: W / 2, y: H * 0.34, s: rankName(score) + (tierUp ? '!' : ''), t: 0, c: LADDER[r].color, big: tierUp, tier: tierUp ? LADDER[r].tier : null });
    rankPop = 1;
    (tierUp ? sfx.up : sfx.small)();
    if (tierUp) burst(P.x, P.y, 0.4 * G.R, LADDER[r].color, 30, 1.2);
    if (tierUp && LADDER[r].tier === 8) { maxLives++; lives++; texts.push({ x: W / 2, y: H * 0.62, s: '생사경 · 목숨 +1', t: 0, c: '#ff8a7a', big: false }); }
    if (tierUp) { setStage(LADDER[r].tier, true); texts.push({ x: W / 2, y: H * 0.45, s: '― ' + STAGES[stageIdx].name + ' ―', t: 0, c: '#fff6e0', big: false }); const nw = WEAPONS.filter(w => w[1] === LADDER[r].tier).map(w => WEAPON_NAME[w[0]]); if (nw.length) texts.push({ x: W / 2, y: H * 0.54, s: TIER_FOE[LADDER[r].tier] + ' 등장 · ' + nw.join(', '), t: 0, c: '#ffd8b0', big: false }); }
  }
}
function die() {
  state = 'dead'; deadT = 0; shake = 16; joy = null; keys.clear(); mouse.rmb = false;
  burst(P.x, P.y, HB(), '#ffffff', 36, 1.3); burst(P.x, P.y, HB(), '#ffb020', 22, 1.1); burst(P.x, P.y, HB(), '#e0342f', 18, 1.0);
  sfx.hit(); buzz([60, 40, 140]);
  $('pauseBtn').classList.add('hidden');
}
function burst(x, y, h, c, n, pw) {
  if (lite()) n = Math.ceil(n / 2);
  if (parts.length > (lite() ? 120 : 260)) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = (40 + Math.random() * 220) * pw * U / 4;
    parts.push({ x, y, h, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vh: (Math.random() * 1.2) * s, life: 0.45 + Math.random() * 0.5, age: 0, c, r: (0.4 + Math.random() * 0.8) * U * 0.55, grav: true });
  }
}

/* ---------- 스폰 ---------- */
function edgePoint() {
  const m = 30, s = Math.random() * 4 | 0, vx = cam.x, vy = cam.y;
  if (s === 0) return { x: vx + Math.random() * W, y: vy - m };
  if (s === 1) return { x: vx + W + m, y: vy + Math.random() * GH };
  if (s === 2) return { x: vx + Math.random() * W, y: vy + GH + m };
  return { x: vx - m, y: vy + Math.random() * GH };
}
function spawnBullets(n, gap) {
  const s = edgePoint(), bs = boltSpeed() * (n > 1 ? 1.1 : 1);
  let ax = P.x, ay = P.y;
  if (Math.random() < 0.3) {
    const v = moveVec(), d = Math.hypot(ax - s.x, ay - s.y) / bs + warnBolt();
    ax += v.x * playerSpeed() * d * 0.5; ay += v.y * playerSpeed() * d * 0.5;
  }
  const dx = ax - s.x, dy = ay - s.y, l = Math.hypot(dx, dy) || 1, w = warnBolt(), grp = n > 1 ? { scored: false, size: n } : null;
  for (let i = 0; i < n; i++) {
    bolts.push({ x: s.x, y: s.y, sx: s.x, sy: s.y, dx: dx / l, dy: dy / l, v: bs, r: 1.5 * U, w0: w + i * gap, wt: 0, fly: false, min: 1e9, passed: false, dead: false, grp });
  }
}
function spawnBlast() {
  const R = (11 + Math.random() * 4) * U, a = Math.random() * Math.PI * 2, o = Math.random() * R * 0.5;
  blasts.push({ x: clamp(P.x + Math.cos(a) * o, 0, AW), y: clamp(P.y + Math.sin(a) * o, 0, AD), R, w: warnBlast(), wt: 0, boom: 0, done: false, spin: Math.random() * 6 });
}
function spawnLaser() {
  const a = Math.random() * Math.PI, o = (Math.random() - 0.5) * 8 * U;
  lasers.push({ x: P.x - Math.sin(a) * o, y: P.y + Math.cos(a) * o, dx: Math.cos(a), dy: Math.sin(a), w: 4.5 * U, warn: warnLaser(), wt: 0, beam: 0, fired: false });
}
function spawnMissile() {
  const s = edgePoint();
  missiles.push({ x: s.x, y: s.y, sx: s.x, sy: s.y, a: Math.atan2(P.y - s.y, P.x - s.x), v: playerSpeed() * 0.95 * speedMul(), w0: warnBolt() + 0.2, wt: 0, fly: false, life: 4.5, min: 1e9, smoke: 0, dead: false });
}
function scoreOnce(g, near) {
  g.left = (g.left || 0) + 1; g.near = g.near || near;
  if (!g.scored && g.left >= g.size) { g.scored = true; addScore(g.near, g.whirl ? 'whirl' : g.parry ? 'parry' : g.clone ? 'clone' : null); }
}
/* ---------- 냉병기: 경지가 오를 때마다 새 무기가 등장하고, 이전 무기는 계속 쌓인다 ----------
   kind: star 표창 / dagger 단검 / arrow 화살 / spear 창 / bido 비도(추적) / moon 원월륜(돌아옴)
         wave 검기(패링 불가) / assassin 그림자 자객(패링 불가) / jsword 검진의 칼
   par: 패링으로 튕겨낼 수 있는지 (3단계에서 사용) */
const runTier = () => practice ? 7 : LADDER[rankIdx(score)].tier;
function aimAt(s, lead) {
  const T = tgt(); let ax = T.x, ay = T.y;
  if (lead) { const v = moveVec(), d = Math.hypot(ax - s.x, ay - s.y) / lead; ax += v.x * playerSpeed() * d * 0.5; ay += v.y * playerSpeed() * d * 0.5; }
  const dx = ax - s.x, dy = ay - s.y, l = Math.hypot(dx, dy) || 1; return { dx: dx / l, dy: dy / l };
}
const WEAPON_SCALE = Object.freeze({ star: 1, dagger: 1.2, arrow: 1.5, spear: 1.5, moon: 2, wave: 3, jsword: 1.2 });
function addBolt(o) {
  if (o.r) o.r *= 1.1 * (WEAPON_SCALE[o.kind] || 1);
  bolts.push(Object.assign({ wt: 0, fly: false, min: 1e9, passed: false, dead: false, grp: null, spin: Math.random() * 6 }, o));
}
function spawnStar() {
  const ti = runTier(), s = edgePoint(), v = boltSpeed() * 0.62, n = ti >= 3 && Math.random() < 0.3 ? 3 : 1;
  const d = aimAt(s, Math.random() < 0.3 ? v : 0), curve = ti >= 5 && Math.random() < 0.35 ? (Math.random() < 0.5 ? -1 : 1) * 0.45 : 0, w = warnBolt();
  const grp = n > 1 ? { scored: false, size: n } : null;
  for (let i = 0; i < n; i++) addBolt({ kind: 'star', par: true, x: s.x, y: s.y, sx: s.x, sy: s.y, dx: d.dx, dy: d.dy, v, r: 1.5 * U, w0: w + i * 0.16, curve, grp });
}
function spawnFan() {
  const ti = runTier(), s = edgePoint(), v = boltSpeed() * 0.7, n = ti >= 4 ? 5 : 3, spread = 0.2, base = aimAt(s, 0), a0 = Math.atan2(base.dy, base.dx), w = warnBolt() + 0.1;
  const grp = { scored: false, size: n };
  for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * spread; addBolt({ kind: 'dagger', par: true, x: s.x, y: s.y, sx: s.x, sy: s.y, dx: Math.cos(a), dy: Math.sin(a), v, r: 1.3 * U, w0: w, grp }); }
}
function spawnArrow() {
  const s = edgePoint(), v = boltSpeed() * 1.25, d = aimAt(s, 0);
  addBolt({ kind: 'arrow', par: true, line: true, x: s.x, y: s.y, sx: s.x, sy: s.y, dx: d.dx, dy: d.dy, v, r: 1.2 * U, w0: warnBolt() + 0.3 });
}
function lineThroughPlayer(off) {
  /* 플레이어 근처를 지나는 직선: 화면 밖 시작점과 방향 */
  const T = tgt(), a = Math.random() * Math.PI * 2, o = (Math.random() - 0.5) * off, px = T.x - Math.sin(a) * o, py = T.y + Math.cos(a) * o, L = Math.max(W, GH) * 0.75;
  return { x: px - Math.cos(a) * L, y: py - Math.sin(a) * L, dx: Math.cos(a), dy: Math.sin(a) };
}
function spawnSpear() {
  const l = lineThroughPlayer(6 * U);
  addBolt({ kind: 'spear', par: true, line: true, x: l.x, y: l.y, sx: l.x, sy: l.y, dx: l.dx, dy: l.dy, v: boltSpeed() * 2.4, r: 1.5 * U, w0: warnLaser() * 0.9 });
}
function spawnMoon() {
  const s = edgePoint(), d = aimAt(s, 0), dist = Math.hypot(P.x - s.x, P.y - s.y);
  addBolt({ kind: 'moon', par: true, x: s.x, y: s.y, sx: s.x, sy: s.y, dx: d.dx, dy: d.dy, v: boltSpeed() * 0.85, r: 2 * U, w0: warnBolt() + 0.1, L: dist + Math.max(W, GH) * 0.3, trav: 0, ret: false, grp: { scored: false, size: 1 } });
}
function spawnWave() {
  const s = edgePoint(), d = aimAt(s, 0);
  addBolt({ kind: 'wave', par: true, x: s.x, y: s.y, sx: s.x, sy: s.y, dx: d.dx, dy: d.dy, v: boltSpeed() * 1.0, r: 2 * U, hw: 8 * U, w0: warnBolt() + 0.2 });
}
function spawnFormation() {
  /* 검진: 칼들이 원을 그리며 떠 있다가 가운데로 모여든다. 연속된 3자루가 빠진 틈이 탈출구 */
  const n = 16, gap = Math.random() * n | 0, rr = Math.min(W, GH) * 0.48, grp = { scored: false, size: n - 3 }, v = boltSpeed() * 0.62;
  for (let i = 0; i < n; i++) {
    const k = (i - gap + n) % n; if (k === 0 || k === 1 || k === n - 1) continue;
    const a = i / n * Math.PI * 2, x = P.x + Math.cos(a) * rr, y = P.y + Math.sin(a) * rr;
    addBolt({ kind: 'jsword', par: true, hover: true, x, y, sx: x, sy: y, dx: -Math.cos(a), dy: -Math.sin(a), v, r: 1.4 * U, w0: 1.2, grp });
  }
}
function spawnRock() {
  const ti = runTier(), n = ti >= 2 && Math.random() < 0.35 ? 3 : 1, grp = n > 1 ? { scored: false, size: n } : null;
  for (let i = 0; i < n; i++) {
    const R = (7 + Math.random() * 3) * U, a = Math.random() * Math.PI * 2, o = i === 0 ? Math.random() * R * 0.5 : (12 + Math.random() * 6) * U;
    blasts.push({ rock: true, grp, x: clamp(P.x + Math.cos(a) * o, 0, AW), y: clamp(P.y + Math.sin(a) * o, 0, AD), R, w: warnBlast() * 1.15 + i * 0.25, wt: 0, boom: 0, done: false, spin: Math.random() * 6 });
  }
}
function spawnVolley() {
  /* 화살비: 플레이어 주변 여러 곳에 작은 원으로 쏟아진다 (패링 불가) */
  const n = 5 + (Math.random() * 3 | 0), grp = { scored: false, size: n };
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, o = i === 0 ? Math.random() * 3 * U : (6 + Math.random() * 12) * U;
    blasts.push({ arrows: true, grp, x: clamp(P.x + Math.cos(a) * o, 0, AW), y: clamp(P.y + Math.sin(a) * o, 0, AD), R: 4.6 * U, w: 0.95 + i * 0.12, wt: 0, boom: 0, done: false, spin: Math.random() * 6 });
  }
}
function spawnChain() {
  /* 사슬추: 화면 가장자리 쪽 축을 중심으로 반원을 그리며 휘둘러진다 */
  const len = Math.min(W, GH) * 0.62, a = Math.random() * Math.PI * 2, px = P.x - Math.cos(a) * len * 0.75, py = P.y - Math.sin(a) * len * 0.75;
  const dir = Math.random() < 0.5 ? 1 : -1, start = a - dir * 1.2;
  /* 예고를 길게(1.6초), 휘두르는 속도는 느리게(초당 1.3라디안) — 잘 움직이면 피할 수 있게 */
  sweeps.push({ chain: true, px, py, a: start, a0: start, om: dir * 1.3, w: 3.2 * U, len, warn: 1.6, wt: 0, dur: 2.4 / 1.3, t: 0, min: 1e9 });
}
function spawnBido() {
  const s = edgePoint();
  missiles.push({ bido: true, x: s.x, y: s.y, sx: s.x, sy: s.y, a: Math.atan2(P.y - s.y, P.x - s.x), v: playerSpeed() * 1.05 * speedMul() * weapMul(), w0: warnBolt() + 0.2, wt: 0, fly: false, life: 4.2, min: 1e9, smoke: 0, dead: false });
}
const WEAPONS = [
  // [이름, 등장 경지, 가중치, 함수]
  ['star', 0, 3.0, spawnStar], ['rock', 0, 1.2, spawnRock],
  ['fan', 1, 1.6, spawnFan],
  ['arrow', 2, 1.5, spawnArrow], ['volley', 2, 0.8, spawnVolley],
  ['spear', 3, 1.3, spawnSpear], ['chain', 3, 0.7, spawnChain],
  ['bido', 4, 1.0, spawnBido], ['moon', 4, 1.0, spawnMoon],
  ['wave', 5, 1.1, spawnWave],
  ['formation', 7, 0.45, spawnFormation]
];
const WEAPON_NAME = { star: '표창', rock: '돌팔매', fan: '단검', arrow: '화살', volley: '화살비', spear: '창', chain: '사슬추', bido: '비도', moon: '원월륜', wave: '검기', formation: '검진' };
const TIER_FOE = ['동네 수련생', '도장 문하생', '궁수', '창술가', '암살자', '검객', '자객단', '절세고수', '생사경의 그림자'];
function spawnOne() {
  const ti = runTier(), pool = WEAPONS.filter(w => w[1] <= ti);
  /* 막 열린 무기는 조금 더 자주 나와서 새로 배울 수 있게 */
  let tot = 0; const ws = pool.map(w => { const x = w[2] * (w[1] === ti && ti > 0 ? 1.6 : 1); tot += x; return x; });
  let r = Math.random() * tot;
  for (let i = 0; i < pool.length; i++) { r -= ws[i]; if (r <= 0) { pool[i][3](); return; } }
  pool[0][3]();
}
/* ---------- 상위 티어 전용 패턴: 일반 공격 위에 겹쳐 나오고, 점수가 오를수록 더 자주 · 더 많이 섞인다 ---------- */
let tut = null;
let practice = false, practiceIdx = 0, practiceCleared = 0;
const PRACTICE_ORDER = ['carpet', 'cluster'];
const PATTERN_NAME = { carpet: '융단 폭격', cluster: '파편 폭탄' };
let bombs = [], sweeps = [], special = null, specialCd = 0, quiet = 0, unlockD = false, unlockM = false;
const RING_SP = () => boltSpeed() * 0.62;
/* 다이아 진입(220점) 0 → 420점 1: 특수 패턴 위에 섞이는 일반 공격 양과 특수 패턴 빈도 */
const mixK = () => clamp((score - 220) / 200, 0, 1);
function spawnMixed(kind) {
  /* 폭탄 패턴 중에는 일반 폭격만 빼고 섞는다 */
  const r = Math.random();
  if (r < 0.14) spawnMissile();
  else if (r < 0.32) spawnLaser();
  else if (r < 0.62) spawnBullets(3, 0.12);
  else spawnBullets(1, 0);
}
function startSpecial() {
  const R = G.R, master = score >= 300;
  /* 특수 패턴은 융단 폭격과 파편 폭탄 두 가지만. 마스터에서는 파편 폭탄이 3발로 늘어난다 */
  const pool = ['carpet', 'cluster'];
  const kind = practice ? PRACTICE_ORDER[practiceIdx++ % PRACTICE_ORDER.length] : pool[Math.random() * pool.length | 0];
  if (practice) texts.push({ x: W / 2, y: H * 0.34, s: PATTERN_NAME[kind], t: 0, c: '#ffffff', big: true });
  let dur = 3;
  if (kind === 'cluster') {
    /* 파편 폭탄: 화면 밖에서 포물선으로 날아와 떨어진 자리에서 사방으로 파편이 퍼진다.
       떨어질 자리는 미리 표시되고, 다음 폭탄은 앞 폭탄이 터진 뒤 그때 위치를 노린다 */
    const n = master ? 3 : 2;
    for (let i = 0; i < n; i++) bombs.push({ i, w0: 0.5 + i * 1.25, wt: 0, fly: false, ft: 1.25, t: 0, aimed: false, shards: master ? 16 : 14 });
    dur = 0.5 + (n - 1) * 1.25 + 1.25 + 2.4;
  } else if (kind === 'carpet') {
    const g = { size: 7 }, a = Math.random() * Math.PI, step = 2.6 * R;
    for (let i = 0; i < 7; i++) {
      const o = (i - 3) * step;
      blasts.push({ x: clamp(P.x + Math.cos(a) * o, 0, AW), y: clamp(P.y + Math.sin(a) * o, 0, AD), R: 10 * U, w: 1.0 + i * 0.2, wt: 0, boom: 0, done: false, spin: Math.random() * 6, grp: g });
    }
    dur = 1.0 + 1.2 + 0.5;
  }
  special = { kind, t: 0, dur };
}
function updateSpecial(dt, wd) {
  return;   /* 예전 특수 패턴(융단 폭격·파편 폭탄)은 무협 무기 체계로 대체 */
  if (practice) { unlockD = unlockM = true; }
  if (score >= 220 && !unlockD) { unlockD = true; specialCd = 2.5; texts.push({ x: W / 2, y: H * 0.34, s: '화경 패턴 해금!', t: 0, c: '#86acff', big: true, tier: 6 }); sfx.up(); }
  if (score >= 300 && !unlockM) { unlockM = true; specialCd = Math.min(specialCd, 2.5); texts.push({ x: W / 2, y: H * 0.34, s: '파편 폭탄 강화!', t: 0, c: '#c98cff', big: true, tier: 7 }); sfx.up(); }
  if (!unlockD) return;
  if (special) {
    special.t += wd;
    if (special.t >= special.dur) {
      special = null; specialCd = practice ? 2.2 : (12 - 5 * mixK()) + Math.random() * (4 - 2 * mixK());
      if (practice) quiet = 0.8;
      if (practice) practiceCleared++;
    }
    return;
  }
  specialCd -= wd;
  if (practice && specialCd <= 1.3 && quiet <= 0 && specialCd > 0) quiet = specialCd;
  if (specialCd <= 0) {
    /* 같은 특수 패턴끼리는 겹치지 않게: 파편 폭탄이 아직 남아 있으면 잠깐 기다린다 */
    if (bombs.length || sweeps.length || (practice && (missiles.length || lasers.length || blasts.some(k => !k.done)))) return;
    startSpecial();
  }
}

/* ---------- 진행 ---------- */
/* 안드로이드: 첫 시작 때 전체화면 + 가로 고정을 시도한다 (아이폰 사파리는 웹에서 화면 방향을 바꿀 수 없음) */
const IS_IOS = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
function tryLockLandscape() {
  if (!coarse || IS_IOS || !screen.orientation || !screen.orientation.lock) return;
  const lock = () => screen.orientation.lock('landscape').catch(() => {});
  if (document.fullscreenElement || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) { lock(); return; }
  const el = document.documentElement;
  if (el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).then(lock).catch(() => {});
}
function start(prac) {
  if (typeof maint !== 'undefined' && blocked()) { goSplash(); maintPopup(); return; }
  tryLockLandscape();
  audio();
  practice = prac === true; practiceIdx = 0; practiceCleared = 0;
  P = { x: AW / 2, y: AD / 2, r: G.R, hr: 2.8 * U, ang: Math.PI / 2, walk: 0, moving: false, run: 0, idle: 0, px: null, py: null };
  clampP(); updateCam(0, true);
  cfx = []; swingP = null; slashes = []; bolts = []; blasts = []; lasers = []; missiles = []; parts = []; trailGhosts = []; shocks = []; parryImpacts = []; parryFlash = 0; hitStop = 0; sweeps = []; bombs = []; special = null; specialCd = 0; quiet = 0; unlockD = false; unlockM = false; texts = []; ghosts = []; trail = []; clickFx = [];
  t = 0; score = 0; spawnT = 1.5; gauge = practice ? 1 : 0; accelT = 0; shake = 0; slow = 0; pop = 0;
  if (practice) specialCd = 1.5;
  moveTarget = null; joy = null; keys.clear();
  liveRank = 0; startBuild(); parryT = 0; parryCd = 0; parryFx = 0; parryCount = 0; pCombo = 0; comboT = 0; comboPts = 0; maxCombo = 0;
  setStage(practice ? bestTier() : 0, false);
  state = 'play';
  ['title', 'result', 'pause'].forEach(id => $(id).classList.add('hidden'));
  $('pauseBtn').classList.remove('hidden');
  sfx.start(); combo = 0;
  tut = !practice && !store.get('tutDone', false) ? { step: 0, t: 0, shown: 0 } : null;
  if (tut) spawnT = 2.8;
  if (mode === 'touch') {
    try { const el = document.documentElement; if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(() => {}); } catch (e) {}
    try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (e) {}
  }
}
function pause() {
  if (state !== 'play') return;
  state = 'pause'; joy = null; keys.clear(); mouse.rmb = false;
  $('pause').classList.remove('hidden'); $('pauseBtn').classList.add('hidden');
}
function resume() {
  if (state !== 'pause') return;
  state = 'play'; $('pause').classList.add('hidden'); $('pauseBtn').classList.remove('hidden');
  last = performance.now();
}
function home() {
  state = 'title'; P = null;
  ['result', 'pause'].forEach(id => $(id).classList.add('hidden'));
  $('pauseBtn').classList.add('hidden');
  setStage(bestTier(), true);
  paintTitle(); $('title').classList.remove('hidden');
}
function showResult() {
  state = 'result';
  $('rNew').parentNode.firstChild.nodeValue = practice ? '피한 공격 ' : '이번 판 점수 ';
  if (practice) {
    $('rScore').textContent = score;
    $('rNew').classList.add('hidden'); $('rPromo').classList.add('hidden');
    $('rMeta').textContent = '무기 연습 · 모든 무기가 나와요 · 기록에는 반영되지 않아요';
    setBadge($('rBadge'), null, '연습 모드', '#e3d6bb'); $('rBar').style.width = '0%'; $('rNext').textContent = t.toFixed(1) + '초 버텼어요';
    $('result').classList.remove('hidden');
    setTimeout(() => { if (state === 'result') $('againBtn').focus({ preventScroll: true }); }, 50);
    return;
  }
  if (tut || !store.get('tutDone', false)) store.set('tutDone', true); tut = null;
  if (seasonCheck()) {
    /* 판 도중에 새 시즌이 시작됐다 */
    best = 0; bestTime = 0; bestRun = 0; myRank = 0; rk = { season: SEASON, best: 0, run: 0, s: null, p: null }; store.set('rk', rk);
  }
  const prevBest = best, isNew = score > best;
  if (score > topBest) { topBest = score; store.set('topBest', topBest); }
  plays++;
  if (isNew) { best = score; bestRun = +t.toFixed(1); store.set('bestRun', bestRun); store.set('bestBuild', { s: runS, p: runP }); }
  const rkNew = score > rk.best;
  if (rkNew) { rk = { season: SEASON, best: score, run: +t.toFixed(1), s: runS, p: runP }; store.set('rk', rk); store.set('pending', true); }
  bestTime = Math.max(bestTime, t);
  store.set('best', best); store.set('bestTime', bestTime); store.set('plays', plays);
  {
    /* 수련치 */
    const gain = score + parryCount, before = xp; xp += gain; store.set('xp', xp);
    const ngUp = ngYears(xp) - ngYears(before);
    const newly = UNLOCK.filter(q => before < q[1] && xp >= q[1]).map(q => q[0]);
    for (const id of newly) { if (BUILD[id].kind === 'skill' && !eqS) { eqS = id; store.set('eqS', eqS); } if (BUILD[id].kind === 'passive' && !eqP) { eqP = id; store.set('eqP', eqP); } }
    const nx = nextUnlock();
    $('rXp').textContent = ADM ? '무한 내공 · 관리자 · 모든 빌드와 외형 해금' : ngLabel(xp) + (ngUp ? ' (+' + ngUp + '년!)' : '') + ' · 다음 해까지 ' + ngPct(xp) + '%' + (nx ? ' · 다음 해금 ' + BUILD[nx[0]].name + ' (내공 ' + nx[2] + '년)' : '');
    if (canRank()) submitXp();
    $('rUnlock').classList.toggle('hidden', !newly.length);
    $('rUnlock').textContent = newly.length ? '새로 열림! ' + newly.map(id => BUILD[id].name + (BUILD[id].kind === 'skill' ? '(스킬)' : '(패시브)')).join(', ') + ' · 처음 화면 [빌드]에서 장착해요' : '';
    if (newly.length) sfx.up();
    if (ngUp) {
      const by = ngYears(before), ny = ngYears(xp), cos = [...WEPS, ...FXS, ...ACCS].filter(it => it.yr > by && it.yr <= ny);
      if (cos.length) { $('rUnlock').classList.remove('hidden'); $('rUnlock').textContent = ($('rUnlock').textContent ? $('rUnlock').textContent + ' / ' : '') + '새 외형! ' + cos.map(it => it.name).join(', ') + ' · [외형]에서 장착해요'; sfx.up(); }
      else if (!newly.length) sfx.small();
    }
  }
  resultRank(rkNew);
  const ri = rankIdx(score), r = LADDER[ri];
  $('rScore').textContent = score;
  $('rNew').classList.toggle('hidden', !isNew);
  $('rMeta').textContent = '버틴 시간 ' + t.toFixed(1) + '초 · 최고 기록 ' + best + '점' + (maxCombo >= 3 ? ' · 최대 콤보 ' + maxCombo : '');
  const pr = $('rPromo');
  if (isNew && ri > rankIdx(prevBest)) {
    pr.style.color = r.color; pr.innerHTML = '';
    pr.append(document.createTextNode('최고 경지 갱신!'));
    if (r.tier >= 7) { const sm = document.createElement('small'); sm.textContent = r.tier === 8 ? '생사경 · 삶과 죽음의 경계를 넘었어요' : '현경 · 회피의 달인 칭호를 얻었어요'; pr.append(sm); }
    pr.classList.remove('hidden');
    pr.style.animation = 'none'; void pr.offsetWidth; pr.style.animation = '';
  } else pr.classList.add('hidden');
  paintRank($('rBadge'), $('rBar'), $('rNext'), score);
  $('result').classList.remove('hidden');
  setTimeout(() => { if (state === 'result') $('againBtn').focus({ preventScroll: true }); }, 50);
}
let skinRAF = 0;
let skinTab = 'aura';
function openSkins(tab) {
  if (tab) skinTab = tab;
  $('skinOv').classList.remove('hidden'); $('title').classList.add('hidden');
  skinTab = 'aura';
  $('skTabAura').classList.add('on');
  $('skinInfo').textContent = '도달한 최고 경지에 따라 기운이 열려요';
  const grid = $('skinGrid'); grid.innerHTML = '';
  SKINS.forEach((sk, i) => {
    const ok = skinOk(i), b = document.createElement('button');
    b.className = 'skc' + (ok ? '' : ' lock'); b.setAttribute('aria-pressed', String(i === skinIdx));
    const cvs = document.createElement('canvas'), nm = document.createElement('span'), st = document.createElement('small');
    { const im = document.createElement('img'); im.src = emblemURL(i); im.alt = ''; im.className = 'emb'; nm.append(im, document.createTextNode(sk.name)); }
    st.textContent = i === skinIdx ? '사용 중' : ok ? '선택하기' : tierName(i) + ' 도달 시';
    b.append(cvs, nm, st);
    b.addEventListener('click', () => { if (!ok) return; skinIdx = i; store.set('skin', i); openSkins(); });
    grid.append(b);
  });
  cancelAnimationFrame(skinRAF);
  const loop = tm => {
    if ($('skinOv').classList.contains('hidden')) return;
    const now = tm / 1000, cs = grid.querySelectorAll('canvas'), dpr = Math.min(2, window.devicePixelRatio || 1), R = G.R;
    cs.forEach((cvs, i) => {
      const sz = 88; if (cvs.width !== sz * dpr) { cvs.width = sz * dpr; cvs.height = sz * dpr; }
      const c = cvs.getContext('2d'), k = sz / (R * 3.3);
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, sz, sz);
      c.save(); c.scale(k, k); offPR = k * dpr;
      const x = R * 1.65, y = (R * 2.5) / SE, sk = SKINS[i], keep = clock; clock = now;
      c.fillStyle = 'rgba(234,216,175,0.9)'; c.beginPath(); c.ellipse(x, sy(y), R * 1.3, R * 1.3 * SE, 0, 0, Math.PI * 2); c.fill();
      auraBack(c, x, y, sk, now + i, 1);
      drawHero(c, x, y, Math.PI / 2 + Math.sin(now * 0.8 + i) * 0.6, now * 9, 0.85);
      if (sk.flame) for (let f = 0; f < 6 * sk.flame; f++) {
        const ph = (now * 0.9 + f * 0.37 + i * 0.1) % 1, fx = x + Math.sin(f * 7.3) * R * 0.45, fy = sy(y, ph * 2 * R);
        c.globalCompositeOperation = sk.dark && f % 3 === 0 ? 'source-over' : 'lighter';
        c.globalAlpha = (1 - ph) * 0.8; c.fillStyle = sk.dark && f % 3 === 0 ? '#2a1840' : sk.aura;
        c.beginPath(); c.arc(fx, fy, (1.2 - ph * 0.8) * U, 0, Math.PI * 2); c.fill();
      }
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      offPR = 0; c.restore(); clock = keep;
    });
    skinRAF = requestAnimationFrame(loop);
  };
  skinRAF = requestAnimationFrame(loop);
}
/* 패링 임팩트 · 장신구 고르기 (내공으로 열림) */
function openCos() {
  const isFx = skinTab === 'fx', isWep = skinTab === 'wep', list = isWep ? WEPS : isFx ? FXS : ACCS, cur = isWep ? eqWep : isFx ? eqFx : eqAcc, grid = $('skinGrid'); grid.innerHTML = '';
  $('skinInfo').textContent = (isWep ? '손에 들고 휘두르는 무기예요 (모양만 달라요)' : isFx ? '튕겨내면 터지는 효과예요' : '머리·등에 다는 장신구예요') + ' · 지금 ' + ngDisplay(xp);
  list.forEach(it => {
    const ok = cosOk(it), b = document.createElement('button');
    b.className = 'skc' + (ok ? '' : ' lock'); b.setAttribute('aria-pressed', String(it.id === cur));
    const cvs = document.createElement('canvas'), nm = document.createElement('span'), st = document.createElement('small');
    nm.textContent = it.name; st.textContent = it.id === cur ? '사용 중' : ok ? '선택하기' : yrText(it.yr) + '에 열려요';
    cvs.dataset.id = it.id || ''; b.append(cvs, nm, st);
    b.addEventListener('click', () => { if (!ok) return; sfx.click(); if (isWep) { eqWep = it.id; store.set('eqWep', eqWep); } else if (isFx) { eqFx = it.id; store.set('eqFx', eqFx); } else { eqAcc = it.id; store.set('eqAcc', eqAcc); } openCos(); });
    grid.append(b);
  });
  cancelAnimationFrame(skinRAF);
  let last = performance.now() / 1000;
  const loop = tm => {
    if ($('skinOv').classList.contains('hidden')) return;
    const now = tm / 1000, dt = Math.max(0, Math.min(0.05, now - last)); last = now;
    const cs = grid.querySelectorAll('canvas'), dpr = Math.min(2, window.devicePixelRatio || 1), R = G.R;
    cs.forEach((cvs, i) => {
      const sz = 88; if (cvs.width !== sz * dpr) { cvs.width = sz * dpr; cvs.height = sz * dpr; }
      const c = cvs.getContext('2d'), k = sz / (R * 3.3), id = cvs.dataset.id || null;
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, sz, sz);
      c.save(); c.scale(k, k);
      const x = R * 1.65, y = (R * 2.5) / SE, ang = isFx ? 0.25 : Math.PI / 2 + Math.sin(now * 0.8 + i) * 1.2;
      c.fillStyle = 'rgba(234,216,175,0.9)'; c.beginPath(); c.ellipse(x, sy(y), R * 1.3, R * 1.3 * SE, 0, 0, Math.PI * 2); c.fill();
      if (isWep) {
        /* 2.4초마다 한 번씩, 칸마다 조금씩 엇갈려서 휘두른다 */
        if (cvs._t === undefined) cvs._t = (i * 0.37) % 2.4; cvs._t += dt; if (cvs._t > 2.4) { cvs._t -= 2.4; cvs._sw = { t: 0, phi: 0.1, s: 1, full: false }; }
        if (cvs._sw) { cvs._sw.t += dt; if (cvs._sw.t > 0.5) cvs._sw = null; }
        drawHeroGear(c, x - 0.15 * R, y, Math.PI / 2 - 0.35, 0, 0, cvs._sw, null, id, now);
      } else if (isFx) {
        cvs._L = cvs._L || []; if (cvs._t === undefined) cvs._t = (i * 0.37) % 2.4; cvs._t += dt;
        /* 칼을 휘두르고, 칼이 닿는 순간 효과가 터진다 */
        if (cvs._t > 2.4) { cvs._t -= 2.4; cvs._sw = { t: 0, phi: 0.1, s: 1, full: false }; cvs._hit = false; }
        if (cvs._sw) { cvs._sw.t += dt; if (!cvs._hit && cvs._sw.t > 0.09) { cvs._hit = true; cvs._h0 = 0; if (id) cosBurst(cvs._L, id, x + 0.75 * R, sy(y, 1.15 * R), R / 50); } if (cvs._sw.t > 0.5) cvs._sw = null; }
        if (cvs._hit) cvs._h0 = (cvs._h0 || 0) + dt;
        drawHeroGear(c, x - 0.2 * R, y, ang, 0, 0, cvs._sw, null, eqWep, now);
        if (!id && cvs._hit && cvs._h0 < 0.25) { c.fillStyle = 'rgba(191,242,255,' + (0.8 - cvs._h0 * 3).toFixed(2) + ')'; c.beginPath(); c.arc(x + 0.75 * R, sy(y, 1.15 * R), 0.5 * R * (1 + cvs._h0 * 3), 0, TAU); c.fill(); }
        cosDraw(c, cvs._L, dt);
      } else {
        accDraw(c, id, x, y, ang, now * 9, 'back', now); drawHero(c, x, y, ang, now * 9, 0.85); accDraw(c, id, x, y, ang, now * 9, 'front', now);
      }
      c.restore();
    });
    skinRAF = requestAnimationFrame(loop);
  };
  skinRAF = requestAnimationFrame(loop);
}
function closeSkins() { cancelAnimationFrame(skinRAF); $('skinOv').classList.add('hidden'); paintTitle(); $('title').classList.remove('hidden'); }
/* 처음 화면 가운데: 지금 낀 무기·장신구·기운 그대로 선 내 캐릭터. 3초마다 한 번씩 칼을 휘두른다 */
let tHeroRAF = 0;
/* 로비 캐릭터: 손가락·마우스로 좌우로 끌면 360도 돌려 볼 수 있다 (놓으면 관성으로 조금 더 돌다 멈춤) */
let tAng = Math.PI / 2 - 0.3, tVel = 0, tDrag = null;
window.__lobbyAng = () => tAng;
(() => {
  const cvs = $('tHero'); if (!cvs) return;
  cvs.addEventListener('pointerdown', e => { tDrag = { x: e.clientX, t: performance.now() }; tVel = 0; try { cvs.setPointerCapture(e.pointerId); } catch (er) {} $('tSpin') && $('tSpin').classList.add('gone'); e.preventDefault(); });
  cvs.addEventListener('pointermove', e => {
    if (!tDrag) return;
    const now = performance.now(), dx = e.clientX - tDrag.x, dt = Math.max(1, now - tDrag.t);
    const k = 6.5 / Math.max(200, cvs.clientWidth);   /* 캔버스 폭만큼 끌면 약 한 바퀴 */
    tAng -= dx * k; tVel = -dx * k / (dt / 1000);
    tDrag.x = e.clientX; tDrag.t = now;
  });
  const up = () => { if (tDrag && performance.now() - tDrag.t > 80) tVel = 0; tDrag = null; };
  cvs.addEventListener('pointerup', up); cvs.addEventListener('pointercancel', up); cvs.addEventListener('lostpointercapture', up);
})();
function titleHero() {
  cancelAnimationFrame(tHeroRAF);
  const cvs = $('tHero'); if (!cvs) return;
  let last = performance.now() / 1000, sw = null;
  const loop = tm => {
    if ($('title').classList.contains('hidden')) return;
    const now = tm / 1000, dt = Math.max(0, Math.min(0.05, now - last)); last = now;
    const cssW = cvs.clientWidth || 200, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cvs.width !== Math.round(cssW * dpr)) { cvs.width = Math.round(cssW * dpr); cvs.height = Math.round(cssW * dpr); }
    const c = cvs.getContext('2d'), R = G.R, k = cssW / (R * 3.0);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, cssW, cssW);
    if (!tDrag && Math.abs(tVel) > 0.01) { tAng += tVel * dt; tVel *= Math.pow(0.04, dt); } else if (!tDrag) tVel = 0;
    tVel = clamp(tVel, -14, 14);
    c.save(); c.scale(k, k);
    const x = R * 1.5, y = (R * 2.55) / SE, ang = tAng;
    if (skinIdx > 0 && AFX[skinIdx]) { const col = AFX[skinIdx].ghost; c.fillStyle = hexA(col, 0.18 + 0.06 * Math.sin(now * 2.5)); c.beginPath(); c.ellipse(x, sy(y), R * 1.25, R * 1.25 * SE, 0, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.ellipse(x, sy(y), R * 0.75, R * 0.75 * SE, 0, 0, Math.PI * 2); c.fill();
    offPR = k * dpr; drawHeroGear(c, x, y, ang, 0, 0, sw, eqAcc, eqWep, now); offPR = 0;
    c.restore();
    tHeroRAF = requestAnimationFrame(loop);
  };
  tHeroRAF = requestAnimationFrame(loop);
}
function paintTitle() {
  $('skinNow').textContent = SKINS[skinIdx].name;
  /* 무기 이름 표시 없음 */
  const r = LADDER[rankIdx(best)];
  if (seasonCheck()) { best = 0; bestTime = 0; bestRun = 0; myRank = 0; rk = { season: SEASON, best: 0, run: 0, s: null, p: null }; store.set('rk', rk); }
  if (SEASONS_ON) {
    if (best > 0) setBadge($('tBadge'), r.tier, '시즌 ' + SEASON + ' 최고 · ' + rankName(best), r.color); else setBadge($('tBadge'), null, plays ? '시즌 ' + SEASON + ' · 경지 없음' : '경지 없음', '#e3d6bb');
    $('tNext').textContent = best > 0 ? '이번 시즌 최고 ' + best + '점 · ' + bestTime.toFixed(1) + '초' : plays ? '이번 시즌 기록 없음 · ' + seasonLeft() : '피한 공격 수로 이번 판 경지가 정해져요';
  } else {
    if (best > 0) setBadge($('tBadge'), r.tier, rankName(best), r.color); else setBadge($('tBadge'), null, '경지 없음', '#e3d6bb');
    $('tNext').textContent = best > 0 ? '최고 기록 ' + best + '점 · ' + bestTime.toFixed(1) + '초' : plays ? '최고 기록 없음' : '날아오는 무기를 피하고 튕겨내요';
  }
  paintMyTitle();
  $('tBest').textContent = plays ? '지금까지 ' + plays + '판 · ' + ngDisplay(xp) : '';
  /* 프로필: 이름 · 내공 막대 */
  $('tName').textContent = nick || '이름 없는 무인';
  $('tNgTxt').textContent = ngDisplay(xp); $('tNgFill').style.width = ngDisplayPct(xp) + '%';
  /* 로비에서는 무기 이름을 표시하지 않음 */
  /* 장착한 스킬·패시브 아이콘 (없으면 빈칸) */
  const sS = eqP === 'simAn' ? null : eqS;
  for (const [el, id, kind] of [[$('tEqS'), sS, '스킬'], [$('tEqP'), eqP, '패시브']]) {
    el.innerHTML = id ? iconSVG(id) : ''; el.classList.toggle('empty', !id); el.dataset.id = id || ''; el.dataset.kind = kind;
  }
  $('tTip').classList.add('hidden');
  titleHero();
  hints();
}
$('startBtn').addEventListener('click', () => { start(false); try { musicTick(); } catch (e) {} });
/* 장착 아이콘을 누르면 옆에 짧은 설명 */
let tipT = 0;
for (const el of [$('tEqS'), $('tEqP')]) el.addEventListener('click', e => {
  e.stopPropagation(); sfx.click();
  const tip = $('tTip'), id = el.dataset.id, kind = el.dataset.kind;
  if (!tip.classList.contains('hidden') && tip.dataset.for === el.id) { tip.classList.add('hidden'); return; }
  const it = id && BUILD[id];
  tip.innerHTML = '';
  const b = document.createElement('b'), d = document.createElement('span'), m = document.createElement('small');
  if (it) { b.textContent = kind + ' · ' + it.name; d.textContent = it.desc; m.textContent = kind === '스킬' ? '게이지: ' + it.tag : '대가: ' + it.minus; }
  else { b.textContent = kind + ' 칸이 비어 있어요'; d.textContent = eqP === 'simAn' && kind === '스킬' ? '심안을 끼면 스킬을 쓸 수 없어요' : '[빌드]에서 ' + kind + '을 골라 장착해요'; }
  tip.append(b, d); if (it) tip.append(m);
  tip.style.left = (el.offsetLeft) + 'px'; tip.dataset.for = el.id; tip.classList.remove('hidden');
  clearTimeout(tipT); tipT = setTimeout(() => tip.classList.add('hidden'), 4000);
});
addEventListener('pointerdown', e => { const tip = $('tTip'); if (tip && !tip.contains(e.target) && !e.target.closest('.eqs')) tip.classList.add('hidden'); });
$('practiceBtn').addEventListener('click', () => { start(true); try { musicTick(); } catch (e) {} });
$('skinBtn').addEventListener('click', () => { audio(); sfx.click(); openSkins(); });
$('skinClose').addEventListener('click', closeSkins);
$('skTabAura').addEventListener('click', () => { sfx.click(); openSkins('aura'); });
$('againBtn').addEventListener('click', () => { start(practice); try { musicTick(); } catch (e) {} });
$('homeBtn').addEventListener('click', () => { home(); try { musicTick(); } catch (e) {} });
$('resumeBtn').addEventListener('click', resume);
$('quitBtn').addEventListener('click', home);
$('pauseBtn').addEventListener('click', pause);

/* ---------- 온라인 랭킹 (Supabase) ----------
   RANK_URL / RANK_KEY가 비어 있으면 랭킹 화면에 '준비 중'만 보인다.
   기기마다 무작위 ID를 하나 만들어 두고, 최고 기록이 바뀔 때만 서버에 보낸다. */
const RANK_URL = 'https://eqvkmhhxaiafssqmzqtl.supabase.co';
const RANK_KEY = 'sb_publishable_DmFZkq451nZF-5n3gz6evA_TOUa0MLT';
const rankOn = () => !!(RANK_URL && RANK_KEY);
let bestRun = store.get('bestRun', bestTime);
/* 랭킹 시즌: 서버 랭킹을 초기화하면 SEASON을 올린다. 랭킹에는 이번 시즌 최고 기록만 올라가고,
   내 최고 기록·경지·스킨·수련치는 그대로 남는다 */
let rk = store.get('rk', null);
if (!rk || rk.season !== SEASON) { rk = { season: SEASON, best: 0, run: 0, s: null, p: null }; store.set('rk', rk); }
if (!SEASONS_ON && best > rk.best) { const bb = store.get('bestBuild', null) || {}; rk = { season: SEASON, best, run: bestRun, s: bb.s || null, p: bb.p || null }; store.set('rk', rk); }
let devId = store.get('dev', null);
if (!devId) {
  devId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
  store.set('dev', devId);
}
let nick = store.get('nick', ''), myRank = store.get('myRank', 0);
function sbHeaders() {
  const h = { apikey: RANK_KEY, 'Content-Type': 'application/json' };
  if (RANK_KEY.startsWith('eyJ')) h.Authorization = 'Bearer ' + RANK_KEY;
  return h;
}
async function sbRpc(fn, body) {
  const r = await fetch(RANK_URL.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers: sbHeaders(), body: JSON.stringify(body) });
  if (!r.ok) throw new Error(r.status + ' ' + await r.text());
  return r.json();
}
/* 시즌이 끝나기까지 남은 시간 */
function seasonLeft() {
  const ms = Math.max(0, seasonEnd(SEASON) - Date.now()), d = Math.floor(ms / 86400000), h = Math.floor(ms / 3600000) % 24, m = Math.floor(ms / 60000) % 60;
  return '초기화까지 ' + (d ? d + '일 ' + h + '시간' : h ? h + '시간 ' + m + '분' : m + '분');
}
/* 칭호: 지난 시즌 1위 = 천하제일, 2~10위 = 무림10대고수 */
let titles = {}, titlesAt = 0;
const TITLE_COL = { '천하제일': '#ffd45a', '무림10대고수': '#d6a8ff' };
async function loadTitles() {
  if (!SEASONS_ON) { titles = {}; return titles; }
  if (!rankOn() || Date.now() - titlesAt < 60000) return titles;
  try {
    const r = await fetch(RANK_URL + '/rest/v1/season_titles?season=eq.' + (SEASON - 1) + '&select=name,rnk,title', { headers: sbHeaders() });
    if (r.ok) { const m = {}; for (const t of await r.json()) m[t.name] = t; titles = m; titlesAt = Date.now(); store.set('titles', { s: SEASON, m }); }
  } catch (e) {}
  return titles;
}
{ const c = store.get('titles', null); if (SEASONS_ON && c && c.s === SEASON) titles = c.m; }
function titleTag(name) {
  const t = titles[name]; if (!t) return null;
  const e = document.createElement('em'); e.className = 'ttl'; e.textContent = t.title; e.style.color = TITLE_COL[t.title] || '#fff'; e.style.borderColor = TITLE_COL[t.title] || '#fff';
  return e;
}
function paintMyTitle() {
  const el = $('tTitle'); if (!el) return;
  const t = nick && titles[nick]; el.innerHTML = '';
  if (!t) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const b = document.createElement('b'); b.textContent = t.title; b.style.color = TITLE_COL[t.title];
  const sm = document.createElement('small'); sm.textContent = '지난 시즌 ' + t.rnk + '위';
  el.append(b, sm);
}
async function sbTop() {
  const sel = 'name,best,best_time,best_skill,best_passive';
  if (!SEASONS_ON) {
    for (const q of [sel + ',xp', sel, 'name,best,best_time']) {
      try { const r = await fetch(RANK_URL + '/rest/v1/players?best=gt.0&order=best.desc,best_time.asc&limit=50&select=' + q, { headers: sbHeaders() }); if (r.ok) return r.json(); } catch (e) {}
    }
    throw new Error('rank');
  }
  for (const q of [sel + ',xp', sel]) {
    try {
      const r = await fetch(RANK_URL + '/rest/v1/season_ranking?season=eq.' + SEASON + '&order=best.desc,best_time.asc&limit=50&select=' + q, { headers: sbHeaders() });
      if (r.ok) return r.json();
    } catch (e) {}
  }
  /* 서버에 시즌 표가 아직 없으면 예전 방식으로 */
  const base = RANK_URL.replace(/\/$/, '') + '/rest/v1/players?best=gt.0&order=best.desc,best_time.asc&limit=50&select=';
  let r = await fetch(base + 'name,best,best_time,best_skill,best_passive', { headers: sbHeaders() });
  if (!r.ok) r = await fetch(base + 'name,best,best_time', { headers: sbHeaders() });
  if (!r.ok) throw new Error(r.status + ' ' + await r.text());
  return r.json();
}
/* 랭킹에 올릴 수 있는 사람 = Google(또는 예전 아이디)로 로그인했고 닉네임이 있는 사람. 게스트는 안 올라간다 */
function canRank() { return !ADM && !!(typeof auth !== 'undefined' && auth) && !!nick; }
async function submitXp() {
  if (typeof auth !== 'undefined' && auth && !adminAsked) await checkAdmin();
  if (!rankOn() || !canRank() || xp <= 0) return null;
  try { return await sbRpc('submit_xp', { p_device: devId, p_xp: Math.floor(xp) }); } catch (e) { return null; }
}
async function sbXpTop() {
  const r = await fetch(RANK_URL + '/rest/v1/players?xp=gt.0&order=xp.desc&limit=50&select=name,xp', { headers: sbHeaders() });
  if (!r.ok) throw new Error('xp ' + r.status);
  return r.json();
}
async function submitBest() {
  if (typeof auth !== 'undefined' && auth && !adminAsked) await checkAdmin();
  if (!rankOn() || !canRank() || !(rk.best > 0)) return null;
  try {
    let r;
    try { r = await sbRpc('submit_score', { p_device: devId, p_score: rk.best, p_time: rk.run, p_skill: rk.s || null, p_passive: rk.p || null }); }
    catch (e) { r = await sbRpc('submit_score', { p_device: devId, p_score: rk.best, p_time: rk.run }); }
    myRank = +r || 0; store.set('myRank', myRank); store.set('pending', false);
    return myRank;
  } catch (e) { store.set('pending', true); return null; }
}
/* 결과 화면 아래 한 줄: 랭킹 순위 또는 닉네임 등록 버튼 */
function resultRank(isNew) {
  const el = $('rRank'); el.innerHTML = '';
  if (!rankOn()) return;
  if (ADM) { const sp = document.createElement('span'); sp.textContent = '관리자 · 랭킹에 올라가지 않아요'; el.append(sp); return; }
  if (!auth) {
    const b = document.createElement('button'); b.className = 'ghost'; b.textContent = 'Google 로그인하고 랭킹에 올리기';
    b.addEventListener('click', () => openAuth()); el.append(b); return;
  }
  if (!nick) {
    const b = document.createElement('button'); b.className = 'ghost'; b.textContent = '랭킹 이름 정하고 올리기';
    b.addEventListener('click', () => openNick(true)); el.append(b); return;
  }
  const sp = document.createElement('span'); el.append(sp);
  if (isNew || store.get('pending', false)) {
    sp.textContent = '랭킹에 올리는 중…';
    submitBest().then(r => { sp.textContent = r ? '전체 랭킹 ' + r + '위' + (isNew ? ' · 최고 기록 등록!' : '') : '지금은 랭킹 서버에 연결할 수 없어요 · 다음에 다시 올릴게요'; });
  } else sp.textContent = myRank ? '전체 랭킹 ' + myRank + '위' : '';
}
let nickThen = false;
function openNick(fromResult) {
  if (!auth) { openAuth(); return; }
  nickThen = fromResult;
  $('nickIn').value = nick; $('nickErr').textContent = '2~8글자 · 다른 사람과 겹치지 않는 이름이어야 해요'; $('nickErr').style.color = '';
  $('nickOv').classList.remove('hidden');
  setTimeout(() => $('nickIn').focus(), 30);
}
function closeNick() { $('nickOv').classList.add('hidden'); }
let nickBusy = false;
async function saveNick() {
  if (nickBusy) return;
  const v = $('nickIn').value.trim().replace(/\s+/g, ' '), err = $('nickErr');
  const bad = m => { err.textContent = m; err.style.color = '#ff9a8a'; };
  if (v.length < 2 || v.length > 8) return bad('이름은 2~8글자로 정해 주세요');
  if (v === nick) { closeNick(); return; }
  if (!rankOn()) return bad('랭킹 서버 연결을 준비하고 있어요');
  nickBusy = true; err.textContent = '확인하는 중…'; err.style.color = '';
  let res = null;
  try { res = await sbRpc('set_name', { p_device: devId, p_name: v }); } catch (e) { res = 'net'; }
  nickBusy = false;
  if (res === 'taken') return bad('이미 다른 사람이 쓰는 이름이에요');
  if (res !== 'ok') return bad(res === 'bad' ? '이름은 2~8글자로 정해 주세요' : '서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요');
  nick = v; store.set('nick', nick); closeNick(); sfx.click(); syncSettings();
  clearTimeout(cloudT); await cloudSave();
  submitXp();
  if (rk.best > 0) { store.set('pending', true); await submitBest(); }
  if (nickThen && state === 'result') resultRank(false);
  if (!$('rankOv').classList.contains('hidden')) loadRanks();
}
function rankRow(i, name, sc, tm, me, sk, ps, rx) {
  const row = document.createElement('div'); row.className = 'rrow' + (me ? ' me' : '');
  const no = document.createElement('b'); no.textContent = i; if (i <= 3) no.className = 'medal m' + i;
  const im = document.createElement('img'); im.src = emblemURL(LADDER[rankIdx(sc)].tier); im.alt = '';
  const nm = document.createElement('span'); nm.className = 'rn';
  const nt = document.createElement('span'); nt.textContent = name; const tg = titleTag(name); if (tg) nt.prepend(tg); nm.append(nt);
  /* 그 기록을 낸 판의 빌드 */
  const bs = [rx > 0 ? ngLabel(rx) : '', sk && BUILD[sk] ? BUILD[sk].name : '', ps && BUILD[ps] ? BUILD[ps].name : ''].filter(Boolean);
  if (bs.length) { const bl = document.createElement('i'); bl.className = 'rbuild'; bl.textContent = bs.join(' · '); nm.append(bl); }
  const scv = document.createElement('span'); scv.className = 'rs'; scv.textContent = sc + '점';
  const tv = document.createElement('small'); tv.textContent = (+tm).toFixed(1) + '초';
  row.append(no, im, nm, scv, tv); return row;
}
/* 랭킹 탭: 시즌(점수) / 수련(내공) */
let rankTab = 'season';
function xpRow(i, name, x, me) {
  const row = document.createElement('div'); row.className = 'rrow xrow' + (me ? ' me' : '');
  const no = document.createElement('b'); no.textContent = i; if (i <= 3) no.className = 'medal m' + i;
  const ic = document.createElement('i'); ic.className = 'ngic'; ic.textContent = '氣';
  const nm = document.createElement('span'); nm.className = 'rn';
  const nt = document.createElement('span'); nt.textContent = name; const tg = titleTag(name); if (tg) nt.prepend(tg); nm.append(nt);
  const lv = document.createElement('span'); lv.className = 'rs'; lv.textContent = ngLabel(x);
  const tv = document.createElement('small'); tv.textContent = '';
  row.append(no, ic, nm, lv, tv); return row;
}
async function loadXpRanks() {
  const list = $('rankList'), meEl = $('rankMe'); list.innerHTML = '<div class="rmsg">불러오는 중…</div>'; meEl.textContent = '';
  $('rankSeason').textContent = '판마다 쌓이는 내공 순위 · 시즌과 상관없이 계속 쌓여요 · 60년마다 1갑자';
  await loadTitles();
  if (canRank()) await submitXp();
  try {
    const rows = await sbXpTop(); list.innerHTML = '';
    if (!rows.length) list.innerHTML = '<div class="rmsg">아직 기록이 없어요</div>';
    let mine = 0;
    rows.forEach((r, i) => { const me = canRank() && r.name === nick; if (me) mine = i + 1; list.append(xpRow(i + 1, r.name, r.xp, me)); });
    if (canRank()) { meEl.innerHTML = ''; const r = xpRow(mine || '-', nick, xp, true); meEl.append(r); } else meEl.textContent = ADM ? '관리자 계정은 랭킹에 올라가지 않아요' : auth ? '닉네임을 정하면 내 내공이 올라가요' : '게스트는 랭킹에 올라가지 않아요 · Google로 로그인해 보세요';
  } catch (e) { list.innerHTML = '<div class="rmsg">내공 랭킹은 서버 업데이트(supabase-ranking-v3.sql) 뒤에 열려요</div>'; }
}
function setRankTab(t) {
  rankTab = t; $('tabSeason').classList.toggle('on', t === 'season'); $('tabXp').classList.toggle('on', t === 'xp');
  if (t === 'xp') loadXpRanks(); else loadRanks();
}
async function loadRanks() {
  if (rankTab === 'xp') return loadXpRanks();
  const list = $('rankList'), meEl = $('rankMe'); list.innerHTML = ''; meEl.textContent = '';
  $('nickBtn').textContent = !auth ? 'Google 로그인' : nick ? '이름 바꾸기' : '랭킹 이름 정하기';
  if (!rankOn()) { list.innerHTML = '<div class="rmsg">랭킹 서버 연결을 준비하고 있어요</div>'; return; }
  list.innerHTML = '<div class="rmsg">불러오는 중…</div>';
  $('rankSeason').textContent = SEASONS_ON ? '시즌 ' + SEASON + ' · 매주 월요일 새벽 5시 ' + seasonLeft() + ' · 1위 천하제일, 2~10위 무림10대고수' : '한 판 최고 기록 순위 · 점수가 같으면 더 빨리 낸 사람이 위';
  await loadTitles(); paintMyTitle();
  if (canRank() && store.get('pending', false)) await submitBest();
  try {
    const rows = await sbTop(); list.innerHTML = '';
    if (!rows.length) list.innerHTML = '<div class="rmsg">아직 기록이 없어요. 첫 번째 주인공이 되어 보세요!</div>';
    let meIn = false;
    rows.forEach((r, i) => {
      const me = canRank() && r.name === nick && r.best === rk.best;
      if (me) meIn = true;
      list.append(rankRow(i + 1, r.name, r.best, r.best_time, me, r.best_skill, r.best_passive, r.xp));
    });
    if (canRank() && rk.best > 0) {
      /* 내 줄은 목록 아래에 항상 고정해서 보여 준다 */
      let pos = 0; [...list.children].forEach((el, k) => { if (el.classList.contains('me')) pos = k + 1; });
      if (!pos) pos = (await submitBest()) || 0;
      meEl.innerHTML = '';
      if (pos) meEl.append(rankRow(pos, nick, rk.best, rk.run, true, rk.s, rk.p, xp));
      else meEl.textContent = '내 기록 ' + rk.best + '점';
    } else if (ADM) meEl.textContent = '관리자 계정은 랭킹에 올라가지 않아요';
    else if (!auth) meEl.textContent = '게스트는 랭킹에 올라가지 않아요 · Google로 로그인해 보세요';
    else if (!nick) meEl.textContent = '닉네임을 정하면 내 최고 기록이 올라가요';
  } catch (e) { list.innerHTML = '<div class="rmsg">랭킹을 불러오지 못했어요. 인터넷 연결을 확인해 주세요</div>'; }
}
function openRanks() { $('title').classList.add('hidden'); $('rankOv').classList.remove('hidden'); $('rankTime').textContent = ''; loadRanks(); }
function closeRanks() { $('rankOv').classList.add('hidden'); paintTitle(); $('title').classList.remove('hidden'); }
$('rankBtn').addEventListener('click', () => { audio(); sfx.click(); openRanks(); });
$('rankClose').addEventListener('click', () => { sfx.click(); closeRanks(); });
$('tabSeason').addEventListener('click', () => { sfx.click(); setRankTab('season'); });
$('tabXp').addEventListener('click', () => { sfx.click(); setRankTab('xp'); });
$('rankRefresh').addEventListener('click', async () => {
  sfx.click(); const b = $('rankRefresh'); if (b.classList.contains('spin')) return;
  b.classList.add('spin'); titlesAt = 0;
  try { await (rankTab === 'xp' ? loadXpRanks() : loadRanks()); } finally { setTimeout(() => b.classList.remove('spin'), 400); }
  const d = new Date(); $('rankTime').textContent = '갱신 ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0');
});
$('nickBtn').addEventListener('click', () => openNick(false));
$('nickOk').addEventListener('click', saveNick);
$('nickCancel').addEventListener('click', closeNick);
$('nickIn').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') saveNick(); if (e.key === 'Escape') closeNick(); });

/* ---------- 업데이트 ---------- */
function auraTick(dt) {
  const sk = SKINS[skinIdx], R = G.R;
  if (sk.trail && P.run > 0.3) {
    P.tg = (P.tg || 0) - dt;
    if (P.tg <= 0 && !lite()) { P.tg = 0.1; trailGhosts.push({ x: P.x, y: P.y, ang: P.ang, walk: P.walk, a: 0.32 }); if (trailGhosts.length > 3) trailGhosts.shift(); }
  }
  if (sk.flame) {
    flameAcc += dt * sk.flame * 38;
    while (flameAcc >= 1) {
      flameAcc--;
      const dark = sk.dark && Math.random() < 0.4;
      parts.push({ x: P.x + (Math.random() - 0.5) * R * 0.7, y: P.y + (Math.random() - 0.5) * R * 0.35, h: Math.random() * 0.6 * R, vx: 0, vy: 0, vh: 0,
        rise: (6 + Math.random() * 8) * U, life: 0.45 + Math.random() * 0.4, age: 0, c: dark ? '#2a1840' : sk.aura, r: (0.7 + Math.random() * 0.8) * U, grav: false, add: !dark, shrink: true });
    }
  }
  if (sk.sparkle && Math.random() < dt * 14) parts.push({ x: P.x + (Math.random() - 0.5) * R * 1.4, y: P.y + (Math.random() - 0.5) * R * 0.6, h: Math.random() * 2 * R, vx: 0, vy: 0, vh: 0, rise: 2 * U, life: 0.5, age: 0, c: '#ffffff', r: 0.55 * U, grav: false, add: true, star: true });
}
function updFx(dt) {
  for (const p of parts) {
    p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.93; p.vy *= 0.93;
    if (p.grav) { p.h += p.vh * dt; p.vh -= 900 * dt * U / 4; if (p.h < 0) { p.h = 0; p.vh *= -0.3; } }
    else p.h += (p.rise != null ? p.rise : 10 * U) * dt;
  }
  parts = parts.filter(p => p.age < p.life);
  for (const x of texts) x.t += dt;
  texts = texts.filter(x => x.t < (x.big ? 1.4 : 0.8));
  for (const g of ghosts) g.a -= dt * 1.6;
  for (const g of trailGhosts) g.a -= dt * 1.4;
  trailGhosts = trailGhosts.filter(g => g.a > 0);
  ghosts = ghosts.filter(g => g.a > 0);
  for (const c of clickFx) c.t += dt;
  for (const k of shocks) k.t += dt;
  shocks = shocks.filter(k => k.t < 1.0);
  clickFx = clickFx.filter(c => c.t < 0.45);
  for (const f of parryImpacts) f.t += dt;
  parryImpacts = parryImpacts.filter(f => f.t < f.life);
  parryFlash = Math.max(0, parryFlash - dt);
  shake = Math.max(0, shake - dt * 40);
  pop = Math.max(0, pop - dt * 6);
  btnFlash = Math.max(0, btnFlash - dt);
  rankPop = Math.max(0, rankPop - dt * 2.5);
}
function update(dt) {
  updFx(dt);
  if (state === 'dead') { deadT += dt; if (deadT > 1.0) showResult(); return; }
  if (state !== 'play') return;
  t += dt;
  if (accelT > 0) {
    accelT -= dt; ghostT -= dt;
    if (ghostT <= 0) { ghostT = 0.09; ghosts.push({ x: P.x, y: P.y, a: 0.32, ang: P.ang, walk: P.walk }); if (ghosts.length > 5) ghosts.shift(); }
    if (accelT <= 0) { accelT = 0; sfx.accelEnd(); }
  }
  const wd = accelT > 0 ? dt * WORLD_SLOW : dt;
  const rippleR = accelT > 0 ? (ACCEL_T - accelT) * Math.max(W, GH) * 3.2 : -1;
  const wdAt = d => accelT <= 0 ? dt : d < rippleR ? dt * WORLD_SLOW : dt;

  /* 호신강기를 쓰는 동안(막이 깨지거나 사라지기 전까지)은 제자리: 몸만 돌릴 수 있다 */
  const rooted = runS === 'hosin' && shield > 0 && shieldT > 0;
  const v = moveVec(), sp = rooted ? 0 : playerSpeed() * (accelT > 0 ? 1.15 : 1) * moveMul();
  if (v.m > 0) {
    const want = Math.atan2(v.y, v.x);
    if (v.cap !== undefined) {
      /* 우클릭 이동: 먼저 몸을 돌리고, 거의 다 돌면 일정한 속도로 직선 이동 */
      const diff = wrapA(want - P.ang), mt = TURN * dt;
      P.ang = wrapA(P.ang + clamp(diff, -mt, mt));
      const a = Math.abs(wrapA(want - P.ang));
      const f = a < 0.35 ? 1 : a < 1.2 ? 0.3 : 0;
      const d = Math.min(sp * dt * f, v.cap); P.x += v.x * d; P.y += v.y * d;
    } else {
      const diff = wrapA(want - P.ang), mt = VTURN * dt;
      P.ang = wrapA(P.ang + clamp(diff, -mt, mt));
      P.x += v.x * sp * dt; P.y += v.y * sp * dt;
    }
  }
  clampP();
  const moved = P.px == null ? 0 : Math.hypot(P.x - P.px, P.y - P.py);
  P.walk += moved / (G.R * 0.38);
  P.moving = moved > 0.05;
  P.run += ((P.moving ? 1 : 0) - P.run) * (1 - Math.exp(-12 * dt));
  P.idle = P.moving ? 0 : P.idle + dt;
  if (P.idle > 0.6 && !moveTarget) { const d = wrapA(Math.PI / 2 - P.ang); P.ang = wrapA(P.ang + clamp(d, -4 * dt, 4 * dt)); }
  auraTick(dt);
  P.px = P.x; P.py = P.y;
  trail.push({ x: P.x, y: P.y }); if (trail.length > 14) trail.shift();
  updateCam(dt, false);

  if (tut) {
    tut.t += dt;
    if (tut.step === 0 && (P.run > 0.5 || tut.t > 5)) { tut.step = 1; tut.t = 0; }
    else if (tut.step === 1 && (score > 0 && tut.t > 1.5 || tut.t > 7)) { tut.step = 2; tut.t = 0; }
    else if (tut.step === 2 && (parryCount > 0 && tut.t > 1 || tut.t > 10)) { tut.step = 3; tut.t = 0; }
    else if (tut.step === 3 && (!runS || gauge >= gaugeCap())) { tut.step = runS ? 4 : 5; tut.t = 0; if (!runS) store.set('tutDone', true); }
    else if (tut.step === 4 && (accelT > 0 || tut.t > 7)) { tut.step = 5; tut.t = 0; store.set('tutDone', true); }
    else if (tut.step === 5 && tut.t > 2.5) tut = null;
  }
  updateBuild(dt);
  if (rollT > 0) {
    rollT -= dt; P.x += rollVx * dt; P.y += rollVy * dt; clampP();
    /* 잔상은 0.08초마다 하나, 최대 3개만 (매 프레임 만들면 렉이 걸림) */
    rollGhostT -= dt; if (rollGhostT <= 0 && ghosts.length < 3) { rollGhostT = 0.08; ghosts.push({ x: P.x, y: P.y, a: 0.45, ang: P.ang, walk: P.walk }); }
  }
  parryCd = Math.max(0, parryCd - dt); parryFx = Math.max(0, parryFx - dt);
  if (parryT > 0) { parryT -= dt; tryParry(); if (parryT <= 0 && !parryHit && pCombo) comboEnd('헛침'); }
  if (pCombo) { comboT -= dt; if (comboT <= 0) comboEnd(); }
  comboFx = Math.max(0, comboFx - dt * 4);
  if (swingP) { swingP.t += dt; if (swingP.t > 0.5) swingP = null; }
  updateSpecial(dt, wd);
  quiet = Math.max(0, quiet - wd);
  spawnT -= wd;
  if (spawnT <= 0) {
    spawnT = interval();
    const breather = (t % 30) > 28 || quiet > 0;
    if (!breather) {
      if (!special) { spawnOne(); if (t > 45 && Math.random() < 0.25) spawnOne(); }
      /* 특수 패턴 중에도 일반 공격이 섞인다: 처음엔 35%, 점수가 오를수록 평소만큼 */
      else if (special.t > 0.6 && Math.random() < 0.35 + 0.65 * mixK()) spawnMixed(special.kind);
    }
  }

  for (const b of bolts) {
    if (b.dead) continue;
    const bw = wdAt(Math.hypot(b.x - P.x, b.y - P.y));
    if (b.ref) {
      b.x += b.dx * b.v * bw; b.y += b.dy * b.v * bw;
      if (refHits(b.x, b.y, b.r, b)) b.dead = true;
      if (b.x < cam.x - W || b.x > cam.x + 2 * W || b.y < cam.y - GH || b.y > cam.y + 2 * GH) b.dead = true;
      continue;
    }
    if (!b.fly) { b.wt += bw; if (b.wt >= b.w0) { b.fly = true; b.hover = false; if (b.kind === 'spear') sfx.swish && sfx.swish(); } continue; }
    if (b.curve) { const c = Math.cos(b.curve * bw), sn = Math.sin(b.curve * bw), nx = b.dx * c - b.dy * sn; b.dy = b.dx * sn + b.dy * c; b.dx = nx; }
    b.x += b.dx * b.v * bw; b.y += b.dy * b.v * bw;
    if (b.kind === 'moon') {
      b.trav += b.v * bw;
      if (!b.ret && b.trav >= b.L) { b.ret = true; b.dx = -b.dx; b.dy = -b.dy; b.passed = false; b.min = 1e9; }
    }
    const rx = P.x - b.x, ry = P.y - b.y;
    let d = Math.hypot(rx, ry);
    if (b.kind === 'wave') {
      /* 검기: 진행 방향에 수직으로 넓은 초승달 */
      const along = rx * b.dx + ry * b.dy, lat = Math.abs(rx * b.dy - ry * b.dx);
      if (Math.abs(along) < 2 * U * WEAPON_SCALE.wave + P.hr * 0.6 && lat < b.hw * WEAPON_SCALE.wave + P.hr * 0.5) { if (hurt()) return; }
      d = Math.abs(along) < 6 * U * WEAPON_SCALE.wave ? Math.max(0, lat - b.hw * WEAPON_SCALE.wave) + P.hr + b.r : d;
    } else if (d < P.hr + b.r) { if (hurt()) return; }
    if (d < b.min) b.min = d;
    if (!b.passed && rx * b.dx + ry * b.dy < 0) {
      b.passed = true;
      const nm = b.min < P.hr + b.r + NEAR_U();
      if (b.kind === 'moon' && !b.ret) { b.nearOut = nm; }
      else if (!b.grp) addScore(nm); else scoreOnce(b.grp, nm || !!b.nearOut);
    }
    if (b.x < cam.x - W || b.x > cam.x + 2 * W || b.y < cam.y - GH || b.y > cam.y + 2 * GH) { b.dead = true; if (!b.passed && b.grp) { b.passed = true; scoreOnce(b.grp, false); } }
  }
  bolts = bolts.filter(b => !b.dead);

  for (const m of missiles) {
    if (m.dead) continue;
    const mw = wdAt(Math.hypot(m.x - P.x, m.y - P.y));
    if (m.ref) {
      m.x += Math.cos(m.a) * m.v * mw; m.y += Math.sin(m.a) * m.v * mw; m.life -= mw;
      if (refHits(m.x, m.y, 2 * U, m) || m.life <= 0) m.dead = true;
      continue;
    }
    if (!m.fly) { m.wt += mw; if (m.wt >= m.w0) { m.fly = true; sfx.launch(); } continue; }
    const T = tgt(), want = Math.atan2(T.y - m.y, T.x - m.x), mt = 0.6 * mw;
    m.a = wrapA(m.a + clamp(wrapA(want - m.a), -mt, mt));
    m.x += Math.cos(m.a) * m.v * mw; m.y += Math.sin(m.a) * m.v * mw;
    m.life -= mw; m.smoke -= mw;
    if (m.smoke <= 0 && !m.bido) {
      m.smoke = 0.035;
      parts.push({ x: m.x - Math.cos(m.a) * 5.5 * U, y: m.y - Math.sin(m.a) * 5.5 * U, h: HB(), vx: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 10, vh: 0, life: 0.8, age: 0, c: '#b5afa4', r: 2 * U, grav: false });
    }
    const d = Math.hypot(P.x - m.x, P.y - m.y);
    if (d < m.min) m.min = d;
    if (d < P.hr + 2.6 * U) { if (hurt()) return; }
    if (m.life <= 0) { m.dead = true; if (m.bido) burst(m.x, m.y, HB(), '#c9ced8', 8, 0.5); else { burst(m.x, m.y, HB(), '#ffb020', 16, 0.7); sfx.boom(); } if (m.grp) scoreOnce(m.grp, m.min < P.hr + 5 * U); else addScore(m.min < P.hr + 5 * U); }
  }
  missiles = missiles.filter(m => !m.dead);

  for (const k of bombs) {
    if (!k.aimed) {
      k.wt += wd;
      if (k.wt >= k.w0 - 0.5) {
        /* 떨어질 자리를 정하고 0.5초 동안 땅에 먼저 보여준 뒤 발사 */
        k.aimed = true;
        const off = Math.random() * 2 * U, oa = Math.random() * Math.PI * 2;
        k.tx = clamp(P.x + Math.cos(oa) * off, 0, AW); k.ty = clamp(P.y + Math.sin(oa) * off, 0, AD);
        const la = Math.random() * Math.PI * 2, ld = Math.max(W, GH) * 0.75;
        k.sx = k.tx + Math.cos(la) * ld; k.sy = k.ty + Math.sin(la) * ld; k.rot = Math.random() * Math.PI * 2;
      }
      continue;
    }
    if (!k.fly) { k.wt += wdAt(Math.hypot(k.tx - P.x, k.ty - P.y)); if (k.wt >= k.w0) { k.fly = true; sfx.launch(); } continue; }
    k.t += wdAt(Math.hypot(k.tx - P.x, k.ty - P.y));
    if (k.t >= k.ft) {
      k.dead = true; sfx.boom(); buzz(12); shake = Math.max(shake, 5);
      burst(k.tx, k.ty, 0.4 * G.R, '#ffb020', 12, 0.6);
      blasts.push({ x: k.tx, y: k.ty, R: 6 * U, w: 1, wt: 1, boom: 0.32, done: true, spin: 0 });
      const d = Math.hypot(P.x - k.tx, P.y - k.ty);
      if (d < 6 * U + P.hr * 0.5) { if (hurt()) return; }
      const g = { size: k.shards }, v = boltSpeed() * 0.5;
      for (let i = 0; i < k.shards; i++) {
        const a = k.rot + i / k.shards * Math.PI * 2;
        bolts.push({ x: k.tx + Math.cos(a) * 2 * U, y: k.ty + Math.sin(a) * 2 * U, sx: k.tx, sy: k.ty, dx: Math.cos(a), dy: Math.sin(a), v, r: 1.4 * U, w0: 0, wt: 0, fly: true, min: 1e9, passed: false, dead: false, grp: g, shard: true, spin: Math.random() * 6 });
      }
    }
  }
  bombs = bombs.filter(k => !k.dead);

  for (const k of blasts) {
    if (!k.done) {
      k.wt += wdAt(Math.hypot(k.x - P.x, k.y - P.y) - k.R);
      if (k.wt >= k.w) {
        k.done = true; k.boom = 0.32;
        if (k.rock) { sfx.thud(); burst(k.x, k.y, 0.3 * G.R, '#9a8466', 10, 0.5); }
        else if (k.arrows) { sfx.thunk(); burst(k.x, k.y, 0.2 * G.R, '#b8a888', 5, 0.35); }
        else { sfx.boom(); burst(k.x, k.y, 0.5 * G.R, '#ffb020', 10, 0.6); }
        const d = Math.hypot(P.x - k.x, P.y - k.y);
        if ((k.rock || k.arrows) && hasP('geumjong')) {
          /* 금종조: 떨어지는 공격은 몸에 닿아도 튕겨 나가고, 점수도 없다 */
          if (d < k.R + P.hr * 0.5) { burst(P.x, P.y, 2.2 * G.R, '#f2c240', 10, 0.6); sfx.clash(); }
          continue;
        }
        if (d < k.R + P.hr * 0.5) { if (hurt()) return; }
        if (k.grp) scoreOnce(k.grp, d < k.R + NEAR_U()); else addScore(d < k.R + NEAR_U());
      }
    } else k.boom -= dt;
  }
  blasts = blasts.filter(k => !k.done || k.boom > 0);

  for (const z of lasers) {
    const pd = Math.abs((P.x - z.x) * -z.dy + (P.y - z.y) * z.dx);
    if (!z.fired) {
      z.wt += wdAt(pd);
      if (z.wt >= z.warn) { z.fired = true; z.beam = 0.25; sfx.laser(); buzz(8); }
    } else {
      z.beam -= wdAt(pd);
      if (pd < z.w / 2 + P.hr * 0.6) { if (hurt()) return; }
      if (z.beam <= 0) { z.over = true; if (z.grp) scoreOnce(z.grp, pd < z.w / 2 + P.hr + NEAR_U()); else addScore(pd < z.w / 2 + P.hr + NEAR_U()); }
    }
  }
  lasers = lasers.filter(z => !z.over);

  for (const sw of sweeps) {
    const w2 = wdAt(Math.hypot(P.x - sw.px, P.y - sw.py));
    if (sw.wt < sw.warn) { sw.wt += w2; continue; }
    sw.t += w2; sw.a += sw.om * w2;
    const rx = P.x - sw.px, ry = P.y - sw.py, along = rx * Math.cos(sw.a) + ry * Math.sin(sw.a), pd = Math.abs(-rx * Math.sin(sw.a) + ry * Math.cos(sw.a));
    if (along > -sw.w && along < (sw.len ? sw.len + 2.8 * U : 1e9) && pd < (sw.chain && along > sw.len * 0.38 && along < sw.len * 0.72 ? 0.75 * U : sw.w / 2) + P.hr * 0.6) { if (hurt()) return; }
    if (along > 0) sw.min = Math.min(sw.min, pd);
    if (sw.t >= sw.dur) { sw.over = true; addScore(sw.min < sw.w / 2 + P.hr + NEAR_U()); }
  }
  sweeps = sweeps.filter(sw => !sw.over);
}

/* 저장소의 투사체 원화를 실제 전투에서도 사용한다. 이미지가 준비되기 전에는 기존 Canvas 그림을 유지한다. */
const WEAPON_ART = { star: 'enemy_01_shuriken.svg', dagger: 'enemy_03_dagger.svg', arrow: 'enemy_04_arrow.svg', spear: 'enemy_06_spear.svg', moon: 'enemy_09_ring_blade.svg', wave: 'enemy_10_sword_wave.svg', jsword: 'enemy_12_sword_array.svg' };
const WEAPON_ART_IMAGES = {};
for (const k in WEAPON_ART) { const im = new Image(); im.decoding = 'async'; im.src = 'design/' + WEAPON_ART[k]; WEAPON_ART_IMAGES[k] = im; }
/* ---------- 냉병기 그리기 ---------- */
const STEEL = (c, x0, y0, x1, y1) => { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, '#f4f6f9'); g.addColorStop(0.5, '#b9c0ca'); g.addColorStop(1, '#6b7380'); return g; };
function drawWeapon(b, hb) {
  const k = b.kind, ref = b.ref, X = b.x, Y = sy(b.y, hb), ang = Math.atan2(b.dy * SE, b.dx), weaponScale = WEAPON_SCALE[k] || 1, u = U * 1.3, ol = '#1d1a16';   /* 그림과 충돌 반경을 무기별 확대 비율에 맞춘다 */
  const art = WEAPON_ART[k], artImg = art && WEAPON_ART_IMAGES[k];
  if (artImg && artImg.complete && artImg.naturalWidth) {
    ctx.save(); ctx.translate(X, Y);
    /* 가벼운 잔상: 최근 궤적 대신 2개의 짧은 반투명 속도선을 그려 프레임 비용을 제한 */
    if (b.fly && k !== 'assassin') { ctx.save(); ctx.rotate(ang); ctx.lineCap = 'round'; const trailCol = k === 'wave' ? '#9de8ff' : (k === 'arrow' || k === 'spear' || k === 'moon') ? '#ffe08a' : '#fff0c4'; for (let i = 0; i < 3; i++) { ctx.globalAlpha = 0.34 - i * 0.09; ctx.strokeStyle = trailCol; ctx.lineWidth = Math.max(1.4, U * (1.05 - i * 0.15)); ctx.beginPath(); ctx.moveTo(-(4 + i * 5.5) * U, 0); ctx.lineTo(-(9 + i * 5.5) * U, 0); ctx.stroke(); } ctx.restore(); ctx.globalAlpha = 1; }
    if (k !== 'volley') ctx.rotate(k === 'moon' ? b.spin + clock * 16 : ang + (k === 'star' ? b.spin + clock * 14 : 0));
    if (ref) glowCircle(0, 0, 5.4 * U * weaponScale, '#5fd8ff', 0.42);
    ctx.drawImage(artImg, -5 * U * weaponScale, -5 * U * weaponScale, 10 * U * weaponScale, 10 * U * weaponScale);
    ctx.restore(); return;
  }
  ctx.save(); ctx.translate(X, Y); if (weaponScale !== 1) ctx.scale(weaponScale, weaponScale); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (ref) glowCircle(0, 0, 4.2 * u, '#5fd8ff', 0.35);
  if (k === 'star') {
    ctx.save(); ctx.rotate(ang); ctx.strokeStyle = 'rgba(220,225,235,0.35)'; ctx.lineWidth = 1.2 * u; ctx.beginPath(); ctx.moveTo(-1 * u, 0); ctx.lineTo(-6 * u, 0); ctx.stroke(); ctx.restore();
    ctx.rotate(b.spin + clock * 14);
    ctx.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 0.75 * u : 2.7 * u, a = i * Math.PI / 4; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath();
    ctx.fillStyle = ref ? '#9fe8ff' : STEEL(ctx, -2 * u, -2 * u, 2 * u, 2 * u); ctx.fill(); ctx.lineWidth = Math.max(1.2, 0.35 * u); ctx.strokeStyle = ref ? '#1a6a8a' : ol; ctx.stroke();
    ctx.fillStyle = ol; ctx.beginPath(); ctx.arc(0, 0, 0.45 * u, 0, 7); ctx.fill();
  } else if (k === 'dagger' || k === 'jsword') {
    ctx.rotate(ang); const sc = k === 'jsword' ? 1.35 : 1; ctx.scale(sc, sc);
    if (k === 'jsword' && b.hover) glowCircle(0, 0, 3.6 * u, '#ff3a2a', 0.25 + 0.15 * Math.sin(clock * 12));
    ctx.beginPath(); ctx.moveTo(3.4 * u, 0); ctx.lineTo(-1.1 * u, -0.55 * u); ctx.lineTo(-1.1 * u, 0.55 * u); ctx.closePath();
    ctx.fillStyle = ref ? '#9fe8ff' : STEEL(ctx, 0, -0.6 * u, 0, 0.6 * u); ctx.fill(); ctx.lineWidth = Math.max(1, 0.25 * u); ctx.strokeStyle = ol; ctx.stroke();
    ctx.fillStyle = '#e0b04a'; ctx.fillRect(-1.5 * u, -1.1 * u, 0.45 * u, 2.2 * u); ctx.strokeRect(-1.5 * u, -1.1 * u, 0.45 * u, 2.2 * u);
    ctx.fillStyle = k === 'jsword' ? '#2a2e3a' : '#8a1e1a'; ctx.fillRect(-3.1 * u, -0.35 * u, 1.6 * u, 0.7 * u);
    ctx.fillStyle = '#e0b04a'; ctx.beginPath(); ctx.arc(-3.2 * u, 0, 0.42 * u, 0, 7); ctx.fill();
  } else if (k === 'arrow') {
    ctx.rotate(ang);
    ctx.strokeStyle = '#7a5530'; ctx.lineWidth = Math.max(1.4, 0.4 * u); ctx.beginPath(); ctx.moveTo(-7 * u, 0); ctx.lineTo(2 * u, 0); ctx.stroke();
    ctx.fillStyle = ref ? '#9fe8ff' : '#c7ccd4'; ctx.beginPath(); ctx.moveTo(3.8 * u, 0); ctx.lineTo(1.6 * u, -0.8 * u); ctx.lineTo(1.6 * u, 0.8 * u); ctx.closePath(); ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = ol; ctx.stroke();
    for (const sd of [-1, 1]) { ctx.fillStyle = sd < 0 ? '#d23a2a' : '#f4efe2'; ctx.beginPath(); ctx.moveTo(-5.2 * u, 0); ctx.lineTo(-7.2 * u, sd * 1.1 * u); ctx.lineTo(-6.4 * u, 0); ctx.closePath(); ctx.fill(); }
  } else if (k === 'spear') {
    ctx.rotate(ang);
    ctx.strokeStyle = ol; ctx.lineWidth = Math.max(2.4, 0.95 * u); ctx.beginPath(); ctx.moveTo(-11 * u, 0); ctx.lineTo(1.6 * u, 0); ctx.stroke();
    ctx.strokeStyle = '#9a6a3a'; ctx.lineWidth = Math.max(1.4, 0.6 * u); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4.8 * u, 0); ctx.quadraticCurveTo(2.6 * u, -1.1 * u, 1.2 * u, -0.4 * u); ctx.lineTo(1.2 * u, 0.4 * u); ctx.quadraticCurveTo(2.6 * u, 1.1 * u, 4.8 * u, 0); ctx.closePath();
    ctx.fillStyle = ref ? '#9fe8ff' : STEEL(ctx, 1 * u, -1 * u, 1 * u, 1 * u); ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = ol; ctx.stroke();
    ctx.fillStyle = '#d23a2a'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(0.6 * u - i * 0.5 * u, (i - 1.5) * 0.35 * u, 0.9 * u, 0.3 * u, 0.4, 0, 7); ctx.fill(); }
  } else if (k === 'moon') {
    ctx.rotate(b.spin + clock * 16);
    glowCircle(0, 0, 3.4 * u, '#ffd56a', 0.25);
    for (let i = 0; i < 4; i++) { ctx.save(); ctx.rotate(i * Math.PI / 2); ctx.beginPath(); ctx.moveTo(2 * u, -0.7 * u); ctx.quadraticCurveTo(3.8 * u, -0.6 * u, 3.6 * u, 1.2 * u); ctx.lineTo(2 * u, 0.5 * u); ctx.closePath(); ctx.fillStyle = ref ? '#9fe8ff' : '#dfe4ea'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = ol; ctx.stroke(); ctx.restore(); }
    ctx.strokeStyle = ol; ctx.lineWidth = Math.max(2.6, 0.9 * u); ctx.beginPath(); ctx.arc(0, 0, 2.1 * u, 0, 7); ctx.stroke();
    ctx.strokeStyle = ref ? '#9fe8ff' : '#e8b84a'; ctx.lineWidth = Math.max(1.6, 0.55 * u); ctx.stroke();
  } else if (k === 'wave') {
    ctx.rotate(ang); const hw = b.hw; glowCircle(1.5 * u, 0, hw * 0.9, '#7fd8ff', 0.18);
    for (let i = 3; i >= 0; i--) {
      ctx.globalAlpha = i ? 0.12 * (4 - i) : 1; ctx.save(); ctx.translate(-i * 2.4 * u, 0);
      ctx.beginPath(); ctx.moveTo(-1 * u, -hw); ctx.quadraticCurveTo(5 * u, 0, -1 * u, hw); ctx.quadraticCurveTo(1.6 * u, 0, -1 * u, -hw); ctx.closePath();
      ctx.fillStyle = i ? '#7fd8ff' : '#e8fbff'; ctx.fill();
      if (!i) { ctx.strokeStyle = '#5fc8ff'; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  } else if (k === 'assassin') {
    /* 그림자 자객: 몸을 낮추고 칼을 앞으로 뻗은 채 돌진. 붉은 눈, 휘날리는 붉은 목도리와 검은 망토, 보랏빛 잔상 */
    const R = G.R, fx = b.dx >= 0 ? 1 : -1, tt = clock * 14 + (b.spin || 0);
    for (let i = 3; i >= 1; i--) {
      ctx.save(); ctx.translate(-b.dx * i * 3.6 * u, -b.dy * i * 3.6 * u * SE); ctx.globalAlpha = 0.12 * (4 - i);
      assassinBody(ctx, R, fx, tt - i, '#4a2a6a', false); ctx.restore();
    }
    ctx.globalAlpha = 1; assassinBody(ctx, R, fx, tt, '#141019', true);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
function assassinBody(c, R, fx, tt, col, full) {
  c.save(); c.scale(fx, 1);
  const fl = Math.sin(tt), fl2 = Math.sin(tt * 1.3 + 1);
  if (full) {
    /* 망토: 등 뒤로 길게 펄럭 */
    c.fillStyle = '#1b1424'; c.strokeStyle = '#5a2f7a'; c.lineWidth = 0.06 * R;
    c.beginPath(); c.moveTo(0.05 * R, -1.75 * R); c.quadraticCurveTo(-0.9 * R, -1.9 * R + fl * 0.15 * R, -1.75 * R, -1.35 * R + fl * 0.25 * R);
    c.lineTo(-1.45 * R, -1.05 * R + fl2 * 0.2 * R); c.lineTo(-1.6 * R, -0.75 * R + fl * 0.2 * R); c.quadraticCurveTo(-0.7 * R, -0.95 * R, -0.15 * R, -1.05 * R); c.closePath(); c.fill(); c.stroke();
    /* 목도리 두 가닥 */
    c.strokeStyle = '#c4211c'; c.lineCap = 'round'; c.lineWidth = 0.13 * R;
    for (const o of [0, 0.22]) { c.beginPath(); c.moveTo(0.2 * R, -1.85 * R + o * R * 0.3); for (let j = 1; j <= 7; j++) c.lineTo(0.2 * R - j * 0.3 * R, -1.85 * R + o * R + Math.sin(tt * 1.4 - j * 0.9 + o * 9) * 0.07 * R * j); c.stroke(); }
  }
  c.fillStyle = col; c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
  /* 다리: 뒷다리는 길게 뻗고 앞다리는 굽힘 */
  c.lineWidth = 0.24 * R; c.beginPath(); c.moveTo(-0.05 * R, -0.95 * R); c.lineTo(-0.55 * R, -0.45 * R); c.lineTo(-1.0 * R, -0.1 * R);
  c.moveTo(0.05 * R, -0.95 * R); c.lineTo(0.5 * R, -0.55 * R); c.lineTo(0.42 * R, -0.05 * R); c.stroke();
  /* 몸통: 앞으로 숙인 자세 */
  c.save(); c.translate(0.12 * R, -1.35 * R); c.rotate(0.75); c.beginPath(); c.ellipse(0, 0, 0.34 * R, 0.55 * R, 0, 0, 7); c.fill(); c.restore();
  /* 뒷팔 */
  c.lineWidth = 0.17 * R; c.beginPath(); c.moveTo(0.1 * R, -1.6 * R); c.lineTo(-0.35 * R, -1.25 * R); c.lineTo(-0.7 * R, -1.35 * R); c.stroke();
  /* 머리: 두건 + 뒤로 뻗은 두건 끝 */
  c.beginPath(); c.arc(0.55 * R, -1.85 * R, 0.33 * R, 0, 7); c.fill();
  c.beginPath(); c.moveTo(0.4 * R, -2.12 * R); c.quadraticCurveTo(0.05 * R, -2.2 * R, -0.25 * R, -2.0 * R + fl * 0.06 * R); c.lineTo(0.3 * R, -1.7 * R); c.fill();
  /* 앞팔 + 칼 */
  c.lineWidth = 0.17 * R; c.beginPath(); c.moveTo(0.35 * R, -1.6 * R); c.lineTo(0.75 * R, -1.3 * R); c.lineTo(1.1 * R, -1.25 * R); c.stroke();
  if (full) {
    const hx = 1.12 * R, hy = -1.25 * R;
    c.strokeStyle = '#3a2a1a'; c.lineWidth = 0.12 * R; c.beginPath(); c.moveTo(hx - 0.12 * R, hy + 0.04 * R); c.lineTo(hx + 0.1 * R, hy - 0.02 * R); c.stroke();
    c.strokeStyle = '#c9a24a'; c.lineWidth = 0.1 * R; c.beginPath(); c.moveTo(hx + 0.12 * R, hy - 0.16 * R); c.lineTo(hx + 0.16 * R, hy + 0.12 * R); c.stroke();
    c.strokeStyle = '#dfe6ee'; c.lineWidth = 0.1 * R; c.beginPath(); c.moveTo(hx + 0.16 * R, hy - 0.02 * R); c.lineTo(hx + 1.35 * R, hy - 0.32 * R); c.stroke();
    c.strokeStyle = '#ffffff'; c.lineWidth = 0.035 * R; c.beginPath(); c.moveTo(hx + 0.2 * R, hy - 0.05 * R); c.lineTo(hx + 1.3 * R, hy - 0.33 * R); c.stroke();
    /* 칼끝 번쩍 */
    const gl = 0.5 + 0.5 * Math.sin(tt * 0.7);
    c.fillStyle = 'rgba(255,255,255,' + (0.5 * gl).toFixed(2) + ')'; c.beginPath(); c.arc(hx + 1.35 * R, hy - 0.32 * R, 0.12 * R * (1 + gl), 0, 7); c.fill();
    /* 붉게 빛나는 눈 */
    c.fillStyle = 'rgba(255,60,40,0.35)'; c.beginPath(); c.ellipse(0.72 * R, -1.9 * R, 0.2 * R, 0.09 * R, -0.2, 0, 7); c.fill();
    c.strokeStyle = '#ff4a30'; c.lineWidth = 0.06 * R; c.beginPath(); c.moveTo(0.6 * R, -1.88 * R); c.lineTo(0.82 * R, -1.94 * R); c.stroke();
    /* 발밑 먼지 */
    c.fillStyle = 'rgba(80,60,90,0.25)'; for (let j = 0; j < 3; j++) { c.beginPath(); c.arc(-1.1 * R - j * 0.35 * R, -0.08 * R - Math.abs(Math.sin(tt * 0.5 + j)) * 0.15 * R, (0.18 - j * 0.04) * R, 0, 7); c.fill(); }
  }
  c.restore();
}
function drawWarnLine(b) {
  /* 창·자객·화살: 지나갈 길을 붉은 선으로 미리 보여 준다 */
  const p = Math.min(1, b.wt / b.w0), L = AW + AD, x0 = b.sx, y0 = sy(b.sy), x1 = b.sx + b.dx * L, y1 = sy(b.sy + b.dy * L);
  ctx.lineCap = 'butt';
  if (b.kind !== 'arrow') { ctx.strokeStyle = 'rgba(210,30,30,' + (0.08 + 0.16 * p) + ')'; ctx.lineWidth = 4 * U; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(200,20,20,' + (0.35 + 0.55 * p) + ')'; ctx.lineWidth = b.kind === 'arrow' ? 1.2 : 1.5 + p;
  ctx.setLineDash(b.kind === 'arrow' ? [4, 8] : [10, 8]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]);
}
/* ---------- 그리기 ---------- */
function glowCircle(x, y, r, c, a) {
  ctx.globalAlpha = a; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
}
function groundEllipse(x, y, r, fill, a) {
  ctx.globalAlpha = a; ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(x, sy(y), r, r * SE, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
}
function edgeWarn(lx, ly, dx, dy, p, big, small) {
  const m = (big ? 4.2 : small ? 2.4 : 3.4) * U, ex = clamp(lx - cam.x, m + 2, W - m - 2), ey = clamp(sy(ly, HB()) - cam.y * SE, m + 2, H - m - 2);
  const pulse = 1 + Math.sin(p * 18) * 0.08;
  glowCircle(ex, ey, m * 1.5 * pulse, '#e8321e', 0.18 + 0.3 * p);
  ctx.save(); ctx.translate(ex, ey);
  ctx.fillStyle = '#e8321e'; ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, U * 0.5); ctx.lineJoin = 'round';
  if (big) {
    ctx.beginPath(); ctx.moveTo(0, -m); ctx.lineTo(m * 0.95, m * 0.75); ctx.lineTo(-m * 0.95, m * 0.75); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '900 ' + Math.round(m * 1.1) + 'px "Noto Sans KR", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, m * 0.12);
  } else {
    ctx.beginPath(); ctx.arc(0, 0, m * 0.75, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.rotate(Math.atan2(dy * SE, dx)); ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(m * 0.5, 0); ctx.lineTo(-m * 0.25, -m * 0.38); ctx.lineTo(-m * 0.1, 0); ctx.lineTo(-m * 0.25, m * 0.38); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function draw(now) {
  clock = now;
  ctx.save();
  ctx.fillStyle = '#d9c497'; ctx.fillRect(0, 0, W, H);
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  ctx.save(); ctx.translate(-Math.round(cam.x), -Math.round(cam.y * SE));
  {
    /* 배경은 화면에 보이는 부분만 잘라서 그린다 */
    const k = bgc.width / AW, vx = clamp(Math.round(cam.x) - 2, 0, AW), vy = clamp(Math.round(cam.y * SE) - 2, 0, AD * SE), vw = Math.min(W + 4, AW - vx), vh = Math.min(H + 4, AD * SE - vy);
    if (vw > 0 && vh > 0) ctx.drawImage(bgc, vx * k, vy * k, vw * k, vh * k, vx, vy, vw, vh);
  }
  if (bgFade > 0 && bgOld.width) { ctx.globalAlpha = bgFade; const k = bgOld.width / AW, vx = clamp(Math.round(cam.x) - 2, 0, AW), vy = clamp(Math.round(cam.y * SE) - 2, 0, AD * SE), vw = Math.min(W + 4, AW - vx), vh = Math.min(H + 4, AD * SE - vy); if (vw > 0 && vh > 0) ctx.drawImage(bgOld, vx * k, vy * k, vw * k, vh * k, vx, vy, vw, vh); ctx.globalAlpha = 1; }
  const R = G.R, hb = HB();

  /* 지면 표시: 폭격 범위, 레이저 경고, 클릭 표시, 그림자 */
  for (const k of blasts) {
    if (!k.done) {
      const p = k.wt / k.w, yy = sy(k.y);
      ctx.fillStyle = 'rgba(210,40,25,0.12)'; ctx.beginPath(); ctx.ellipse(k.x, yy, k.R, k.R * SE, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(210,40,25,' + (0.15 + 0.25 * p) + ')'; ctx.beginPath(); ctx.ellipse(k.x, yy, k.R * p, k.R * p * SE, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(190,30,20,' + (0.55 + 0.45 * p) + ')'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(k.x, yy, k.R, k.R * SE, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1.5; ctx.beginPath();
      ctx.moveTo(k.x - k.R * 0.35, yy); ctx.lineTo(k.x + k.R * 0.35, yy); ctx.moveTo(k.x, yy - k.R * 0.35 * SE); ctx.lineTo(k.x, yy + k.R * 0.35 * SE); ctx.stroke();
      if (hasP('pacheon') && state === 'play' && k.w - k.wt <= PAC_WIN) {
        /* 파천: 지금 치면 부술 수 있다는 표시 */
        ctx.strokeStyle = 'rgba(140,230,255,' + (0.7 + 0.3 * Math.sin(clock * 30)).toFixed(2) + ')'; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.ellipse(k.x, yy, k.R + 1.5, (k.R + 1.5) * SE, 0, 0, Math.PI * 2); ctx.stroke();
      }
    } else {
      const q = 1 - k.boom / 0.32, yy = sy(k.y);
      ctx.globalAlpha = 0.4 * (1 - q); ctx.fillStyle = '#4a3b2c'; ctx.beginPath(); ctx.ellipse(k.x, yy, k.R * 1.05, k.R * 1.05 * SE, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  for (const z of lasers) {
    if (z.fired) continue;
    const p = z.wt / z.warn, L = AW + AD;
    const x0 = z.x - z.dx * L, y0 = sy(z.y - z.dy * L), x1 = z.x + z.dx * L, y1 = sy(z.y + z.dy * L);
    const ang = Math.atan2(z.dy * SE, z.dx), wpx = z.w * Math.hypot(Math.sin(ang), Math.cos(ang) * SE);
    ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgba(210,30,30,' + (0.1 + 0.18 * p) + ')'; ctx.lineWidth = wpx;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,20,20,' + (0.5 + 0.5 * p) + ')'; ctx.lineWidth = 1.5 + p;
    ctx.setLineDash([10, 8]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const b of bolts) if (!b.fly && b.line) drawWarnLine(b);
  for (const sw of sweeps) {
    const L = sw.len || AW + AD, ca = Math.cos(sw.a), sa = Math.sin(sw.a);
    if (sw.chain && sw.wt < sw.warn) {
      /* 사슬추 예고: 휘둘러질 반원 */
      const p = sw.wt / sw.warn, a2 = sw.a0 + sw.om * sw.dur;
      ctx.fillStyle = 'rgba(210,25,25,' + (0.14 + 0.28 * p) + ')'; ctx.beginPath(); ctx.moveTo(sw.px, sy(sw.py));
      for (let i = 0; i <= 24; i++) { const aa = sw.a0 + (a2 - sw.a0) * p * i / 24; ctx.lineTo(sw.px + Math.cos(aa) * L, sy(sw.py + Math.sin(aa) * L)); }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(200,20,20,' + (0.4 + 0.5 * p) + ')'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]);
      ctx.beginPath(); for (let i = 0; i <= 24; i++) { const aa = sw.a0 + (a2 - sw.a0) * i / 24, X = sw.px + Math.cos(aa) * L, Y = sy(sw.py + Math.sin(aa) * L); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); } ctx.stroke(); ctx.setLineDash([]);
      groundEllipse(sw.px, sw.py, 2.6 * U, '#3a2a1a', 0.6);
      /* 쇠추가 처음 나타날 자리: 흐린 사슬 + 깜빡이는 쇠추 윤곽 + 휘두를 방향 화살표 */
      const ca0 = Math.cos(sw.a0), sa0 = Math.sin(sw.a0), bx0 = sw.px + ca0 * L, by0 = sy(sw.py + sa0 * L), blink = 0.5 + 0.5 * Math.sin(clock * 14);
      ctx.strokeStyle = 'rgba(60,40,30,' + (0.25 + 0.3 * p) + ')'; ctx.lineWidth = Math.max(1.5, 0.5 * U); ctx.setLineDash([4, 5]);
      ctx.beginPath(); ctx.moveTo(sw.px, sy(sw.py)); ctx.lineTo(bx0, by0); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(210,30,30,' + (0.18 + 0.25 * blink) + ')'; ctx.beginPath(); ctx.ellipse(bx0, by0, 3.6 * U, 3.6 * U * SE, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(200,20,20,' + (0.6 + 0.4 * blink) + ')'; ctx.lineWidth = 2.5; ctx.stroke();
      const an = sw.a0 + sw.om * 0.35, ax = sw.px + Math.cos(an) * L, ay = sy(sw.py + Math.sin(an) * L), dirA = Math.atan2((ay - by0), ax - bx0);
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(dirA); ctx.fillStyle = 'rgba(200,20,20,' + (0.5 + 0.4 * p) + ')';
      ctx.beginPath(); ctx.moveTo(3.2 * U, 0); ctx.lineTo(-1.6 * U, -2.2 * U); ctx.lineTo(-1.6 * U, 2.2 * U); ctx.closePath(); ctx.fill(); ctx.restore();
      continue;
    }
    if (sw.chain) {
      const p = clamp(sw.wt / sw.warn, 0, 1), span = sw.om * sw.dur;
      const base = sw.wt < sw.warn ? sw.a0 : sw.a;
      const hx = sw.px + Math.cos(base) * sw.len, hy = sw.py + Math.sin(base) * sw.len;
      groundEllipse(sw.px, sw.py, 2.6 * U, '#3a2a1a', 0.6);
      /* 붉은 호가 쇠추의 휘두름을 미리 보여 주고, 금빛 고리가 약점이다. */
      ctx.save(); ctx.setLineDash([9, 7]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(220,45,32,' + (0.45 + 0.45 * p) + ')'; ctx.beginPath();
      for (let i = 0; i <= 32; i++) { const aa = sw.a0 + span * i / 32, x = sw.px + Math.cos(aa) * sw.len, y = sy(sw.py + Math.sin(aa) * sw.len); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke(); ctx.setLineDash([]);
      groundEllipse(hx, hy, (1.35 + p * 0.45) * U, '#e8321e', 0.35 + p * 0.4);

      ctx.restore(); continue;
    }
    if (sw.wt < sw.warn) {
      const p = sw.wt / sw.warn;
      ctx.strokeStyle = 'rgba(200,20,20,' + (0.45 + 0.5 * p) + ')'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]);
      ctx.beginPath(); ctx.moveTo(sw.px, sy(sw.py)); ctx.lineTo(sw.px + ca * L, sy(sw.py + sa * L)); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(200,20,20,' + (0.3 + 0.4 * p) + ')'; ctx.lineWidth = 3;
      const r = 3 * G.R, a1 = sw.a, a2 = sw.a + sw.om * 1.2;
      ctx.beginPath(); for (let i = 0; i <= 12; i++) { const aa = a1 + (a2 - a1) * i / 12; const X = sw.px + Math.cos(aa) * r, Y = sy(sw.py + Math.sin(aa) * r); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); } ctx.stroke();
    }
    groundEllipse(sw.px, sw.py, 2.6 * U, '#7a1010', 0.6);
  }
  if (special && special.kind === 'spiral') {
    const p = Math.min(1, special.t / 1.0);
    groundEllipse(special.ex, special.ey, (2 + 3 * p) * U, '#c81e1e', 0.25 + 0.35 * p);
    ctx.strokeStyle = 'rgba(200,20,20,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(special.ex, sy(special.ey), 6 * U, 6 * U * SE, 0, 0, Math.PI * 2); ctx.stroke();
  }
  for (const c of clickFx) {
    const q = c.t / 0.45, rr = (1.6 + 4 * (1 - q)) * U, s = 1.5 * U, yy = sy(c.y);
    ctx.globalAlpha = 1 - q * q; ctx.fillStyle = '#1fa44a';
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4, cx = c.x + Math.cos(a) * rr, cy = yy + Math.sin(a) * rr * SE;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(a) * s * 0.2, cy - Math.sin(a) * s * 0.2 * SE);
      ctx.lineTo(cx + Math.cos(a + 2.5) * s, cy + Math.sin(a + 2.5) * s * SE);
      ctx.lineTo(cx + Math.cos(a - 2.5) * s, cy + Math.sin(a - 2.5) * s * SE);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = '#1fa44a'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(c.x, yy, (1 + 2 * q) * U, (1 + 2 * q) * U * SE, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (const b of bolts) if (b.fly) groundEllipse(b.x, b.y, 1.6 * U, '#3c2a12', 0.25);
  if (P && (state === 'play' || state === 'pause')) drawElixirWorld();
  if (P && (state === 'play' || state === 'pause')) {
    /* 패링 범위: 준비됐을 때 은은하게, 누르는 순간 밝게 */
    const pr = parryR(null), a = parryFx > 0 ? 0.6 * parryFx / 0.22 + 0.15 : parryCd <= 0 ? 0.16 : 0.05;
    ctx.strokeStyle = 'rgba(200,240,255,' + a.toFixed(3) + ')'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.ellipse(P.x, sy(P.y), pr, pr * SE, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const k of blasts) if (!k.done) { const p = Math.min(1, k.wt / k.w); groundEllipse(k.x, k.y, (1.5 + 2.5 * p) * U, '#3c2a12', 0.15 + 0.3 * p); }
  for (const m of missiles) if (m.fly) groundEllipse(m.x, m.y, 4.5 * U, '#3c2a12', 0.25);
  for (const k of bombs) {
    if (!k.aimed) continue;
    const p = k.fly ? 0.35 + 0.65 * Math.min(1, k.t / k.ft) : 0.35 * Math.min(1, (k.wt - (k.w0 - 0.5)) / 0.5), yy = sy(k.ty), rr = 6 * U;
    ctx.fillStyle = 'rgba(232,50,30,' + (0.1 + 0.22 * p).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(k.tx, yy, rr * p, rr * p * SE, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(232,50,30,0.85)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(k.tx, yy, rr, rr * SE, 0, 0, Math.PI * 2); ctx.stroke();
    /* 파편이 퍼질 방향을 짧은 선으로 미리 보여 준다 */
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(232,50,30,' + (0.35 + 0.4 * p).toFixed(3) + ')';
    for (let i = 0; i < k.shards; i++) {
      const a = k.rot + i / k.shards * Math.PI * 2, r1 = rr * 1.25, r2 = rr * (1.25 + 0.6 * p);
      ctx.beginPath(); ctx.moveTo(k.tx + Math.cos(a) * r1, yy + Math.sin(a) * r1 * SE); ctx.lineTo(k.tx + Math.cos(a) * r2, yy + Math.sin(a) * r2 * SE); ctx.stroke();
    }
    if (k.fly) { const q = k.t / k.ft; groundEllipse(k.sx + (k.tx - k.sx) * q, k.sy + (k.ty - k.sy) * q, (2 + 2 * q) * U, '#3c2a12', 0.12 + 0.2 * q); }
  }

  const live = P && (state === 'play' || state === 'pause');
  if (live) {
    groundEllipse(P.x + R * 0.12, P.y + R * 0.08, R * 0.62, '#3c2a12', 0.3);
    for (const k of shocks) {
      const big = Math.hypot(Math.max(W, GH), Math.max(W, GH));
      for (let i = 0; i < k.rings; i++) {
        const tt = k.t - i * 0.12; if (tt < 0) continue;
        const q = Math.min(1, tt / 0.75), rr = R * 0.6 + big * (1 - Math.pow(1 - q, 2.2));
        ctx.globalAlpha = (1 - q) * (i ? 0.45 : 0.9); ctx.strokeStyle = k.col; ctx.lineWidth = Math.max(2, U * (i ? 0.8 : 1.6)) * (1 - q * 0.5);
        ctx.beginPath(); ctx.ellipse(k.x, sy(k.y), rr, rr * SE, 0, 0, Math.PI * 2); ctx.stroke();
        if (!i) { ctx.globalAlpha = (1 - q) * 0.12; ctx.fillStyle = k.col; ctx.fill(); }
        ctx.globalAlpha = 1;
      }
    }
  }

  /* 공중: 레이저 광선, 미사일, 총알, 폭발, 파편 */
  for (const z of lasers) {
    if (!z.fired) continue;
    const q = Math.max(0, z.beam / 0.25), L = AW + AD;
    const x0 = z.x - z.dx * L, y0 = sy(z.y - z.dy * L, hb), x1 = z.x + z.dx * L, y1 = sy(z.y + z.dy * L, hb);
    ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgba(230,30,30,' + (0.6 * q) + ')'; ctx.lineWidth = z.w * 1.8;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,245,' + q + ')'; ctx.lineWidth = z.w * 0.55;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
  for (const sw of sweeps) {
    if (sw.wt < sw.warn) continue;
    if (sw.chain) {
      /* 사슬 + 쇠추 */
      const L = sw.len, ca = Math.cos(sw.a), sa = Math.sin(sw.a), n = Math.round(L / (2.2 * U));
      for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, X = sw.px + ca * L * f, Y = sy(sw.py + sa * L * f, hb * 0.8); ctx.strokeStyle = f >= 0.38 && f <= 0.72 ? '#e8bf50' : '#3a3a40'; ctx.lineWidth = f >= 0.38 && f <= 0.72 ? Math.max(2.2, 0.75 * U) : Math.max(1.4, 0.45 * U); ctx.beginPath(); ctx.ellipse(X, Y, 0.9 * U, 0.55 * U, Math.atan2(sa * SE, ca) + (i % 2 ? Math.PI / 2 : 0), 0, 7); ctx.stroke(); }
      const bx = sw.px + ca * L, by = sy(sw.py + sa * L, hb * 0.8);
      ctx.fillStyle = '#2a2a30'; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + clock * 6; ctx.beginPath(); ctx.moveTo(bx + Math.cos(a) * 4 * U, by + Math.sin(a) * 4 * U); ctx.lineTo(bx + Math.cos(a + 0.3) * 2.2 * U, by + Math.sin(a + 0.3) * 2.2 * U); ctx.lineTo(bx + Math.cos(a - 0.3) * 2.2 * U, by + Math.sin(a - 0.3) * 2.2 * U); ctx.fill(); }
      const bg = ctx.createRadialGradient(bx - U, by - U, 0.3 * U, bx, by, 2.8 * U); bg.addColorStop(0, '#8a8e96'); bg.addColorStop(1, '#1e1f24');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(bx, by, 2.8 * U, 0, 7); ctx.fill(); ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5; ctx.stroke();
      continue;
    }
    const L = AW + AD, x0 = sw.px, y0 = sy(sw.py, hb), x1 = sw.px + Math.cos(sw.a) * L, y1 = sy(sw.py + Math.sin(sw.a) * L, hb);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(230,30,30,0.55)'; ctx.lineWidth = sw.w * 1.9; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = '#fff0f2'; ctx.lineWidth = sw.w * 0.55; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    glowCircle(x0, y0, 3.2 * U, '#ff5a5a', 0.8);
  }
  for (const m of missiles) {
    if (!m.fly) continue;
    if (m.bido) {
      const X = m.x, Y = sy(m.y, hb), sa2 = Math.atan2(Math.sin(m.a) * SE, Math.cos(m.a));
      ctx.save(); ctx.translate(X, Y); ctx.rotate(sa2); ctx.strokeStyle = '#d23a2a'; ctx.lineWidth = Math.max(1.4, 0.45 * U); ctx.beginPath();
      for (let i = 0; i <= 12; i++) { const xx = -2.5 * U - i * 0.7 * U, yy = Math.sin(clock * 18 - i * 0.7) * 0.9 * U * (i / 12); i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); } ctx.stroke(); ctx.restore();
      drawWeapon({ kind: 'dagger', x: m.x, y: m.y, dx: Math.cos(m.a), dy: Math.sin(m.a), ref: m.ref, fly: true }, hb);
      continue;
    }
    const tx = m.x - Math.cos(m.a) * 4.6 * U, ty = sy(m.y - Math.sin(m.a) * 4.6 * U, hb), sa = Math.atan2(Math.sin(m.a) * SE, Math.cos(m.a)), fl = 0.75 + Math.random() * 0.5, fln = 6 * U * fl;
    ctx.save(); ctx.translate(tx, ty); ctx.rotate(sa);
    const fg = ctx.createLinearGradient(-fln, 0, 0, 0);
    fg.addColorStop(0, 'rgba(255,120,20,0)'); fg.addColorStop(0.5, 'rgba(255,150,30,0.85)'); fg.addColorStop(1, '#fff6c8');
    ctx.fillStyle = fg; ctx.beginPath(); ctx.moveTo(0, -1.4 * U); ctx.lineTo(-fln, 0); ctx.lineTo(0, 1.4 * U); ctx.closePath(); ctx.fill();
    ctx.restore();
    glowCircle(tx, ty, 1.6 * U, '#ffb020', 0.5);
    missile3d(m);
  }
  for (const b of bolts) {
    if (b.kind && (b.fly || b.hover)) { drawWeapon(b, hb); continue; }
    if (!b.fly) continue;
    if (b.shard) {
      /* 파편: 빙글빙글 도는 뜨거운 쇳조각 + 불씨 꼬리 */
      const X = b.x, Y = sy(b.y, hb * 0.8), ang = b.spin + clock * 11, rr = 2.3 * U, tl = 6 * U;
      ctx.save(); ctx.translate(X, Y); ctx.rotate(Math.atan2(b.dy * SE, b.dx));
      const sg = ctx.createLinearGradient(-tl, 0, 0, 0);
      sg.addColorStop(0, 'rgba(255,80,20,0)'); sg.addColorStop(1, 'rgba(255,90,30,0.7)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(-tl, 0); ctx.lineTo(-0.5 * U, -0.9 * U); ctx.lineTo(-0.5 * U, 0.9 * U); ctx.closePath(); ctx.fill();
      ctx.restore();
      glowCircle(X, Y, 3.4 * U, '#ff4a1a', 0.35);
      ctx.save(); ctx.translate(X, Y); ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(rr, 0); ctx.lineTo(rr * 0.15, rr * 0.55); ctx.lineTo(-rr * 0.8, rr * 0.35); ctx.lineTo(-rr * 0.45, -rr * 0.2); ctx.lineTo(-rr * 0.7, -rr * 0.75); ctx.lineTo(rr * 0.3, -rr * 0.5);
      ctx.closePath();
      ctx.fillStyle = '#3a2418'; ctx.fill();
      ctx.lineWidth = Math.max(1.5, 0.45 * U); ctx.strokeStyle = '#ff7a2a'; ctx.stroke();
      ctx.fillStyle = '#ffd36a'; ctx.beginPath(); ctx.arc(rr * 0.05, 0, rr * 0.28, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      continue;
    }
    const tl = 7 * U * 2;
    ctx.save(); ctx.translate(b.x, sy(b.y, hb)); ctx.rotate(Math.atan2(b.dy * SE, b.dx));
    const sg = ctx.createLinearGradient(-tl, 0, 0, 0);
    sg.addColorStop(0, 'rgba(255,200,120,0)'); sg.addColorStop(1, 'rgba(255,140,50,0.8)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(-tl, 0); ctx.lineTo(-2 * U, -1.1 * U); ctx.lineTo(-2 * U, 1.1 * U); ctx.closePath(); ctx.fill();
    ctx.restore();
    glowCircle(b.x, sy(b.y, hb), 3.6 * U, '#ff7a1a', 0.25);
    bullet3d(b);
  }
  flush(ctx);
  for (const k of bombs) {
    if (!k.fly) continue;
    const q = Math.min(1, k.t / k.ft), gx = k.sx + (k.tx - k.sx) * q, gy = k.sy + (k.ty - k.sy) * q, h = 16 * G.R * 4 * q * (1 - q) + 2 * U;
    const X = gx, Y = sy(gy, h), r = 3.4 * U;
    /* 둥근 폭탄 몸통 + 빨간 띠 + 타들어가는 심지 */
    const bg = ctx.createRadialGradient(X - r * 0.35, Y - r * 0.4, r * 0.1, X, Y, r);
    bg.addColorStop(0, '#6a6f78'); bg.addColorStop(1, '#1d1f24');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(X, Y, r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#111'; ctx.stroke();
    ctx.strokeStyle = '#e8321e'; ctx.lineWidth = Math.max(2, 0.7 * U);
    ctx.beginPath(); ctx.ellipse(X, Y, r * 0.98, r * 0.32, 0, 0, Math.PI); ctx.stroke();
    ctx.fillStyle = '#2a2c30'; ctx.fillRect(X - r * 0.22, Y - r * 1.25, r * 0.44, r * 0.35);
    const fl = 0.7 + 0.3 * Math.sin(clock * 40 + k.i);
    glowCircle(X + r * 0.15, Y - r * 1.4, 2.2 * U * fl, '#ffb020', 0.85);
    glowCircle(X + r * 0.15, Y - r * 1.4, 0.9 * U, '#fff3d0', 1);
  }
  for (const k of blasts) {
    if (!k.done) continue;
    const q = 1 - k.boom / 0.32, yy = sy(k.y);
    if (k.rock || k.arrows) {
      /* 흙먼지 */
      ctx.globalAlpha = 0.6 * (1 - q); ctx.fillStyle = k.rock ? '#8a7356' : '#a89878';
      ctx.beginPath(); ctx.ellipse(k.x, yy, k.R * (0.7 + 0.5 * q), k.R * (0.7 + 0.5 * q) * SE, 0, 0, Math.PI * 2); ctx.fill();
      glowCircle(k.x, yy - k.R * 0.3 * q, k.R * (0.35 + 0.3 * q), '#d8c8a8', 0.5 * (1 - q));
      ctx.globalAlpha = 1; continue;
    }
    ctx.globalAlpha = 0.8 * (1 - q); ctx.fillStyle = '#ff9a1f';
    ctx.beginPath(); ctx.ellipse(k.x, yy, k.R * (0.9 + 0.3 * q), k.R * (0.9 + 0.3 * q) * SE, 0, 0, Math.PI * 2); ctx.fill();
    glowCircle(k.x, yy - k.R * 0.35 * q, k.R * (0.45 + 0.25 * q), '#fff3d0', 0.85 * (1 - q));
    glowCircle(k.x, yy - k.R * 0.6 * q, k.R * (0.35 + 0.3 * q), '#ffb020', 0.6 * (1 - q));
    ctx.globalAlpha = 1;
  }
  for (const p of parts) {
    const q = p.age / p.life, rr = p.shrink ? p.r * (1 - q * 0.7) : p.r;
    if (p.add) ctx.globalCompositeOperation = 'lighter';
    if (p.star) {
      ctx.globalAlpha = 1 - q; ctx.fillStyle = p.c; const X = p.x, Y = sy(p.y, p.h), r2 = rr * 2.2;
      ctx.beginPath(); ctx.moveTo(X, Y - r2); ctx.lineTo(X + rr * 0.4, Y - rr * 0.4); ctx.lineTo(X + r2, Y); ctx.lineTo(X + rr * 0.4, Y + rr * 0.4); ctx.lineTo(X, Y + r2); ctx.lineTo(X - rr * 0.4, Y + rr * 0.4); ctx.lineTo(X - r2, Y); ctx.lineTo(X - rr * 0.4, Y - rr * 0.4); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
    } else glowCircle(p.x, sy(p.y, p.h), rr, p.c, (p.add ? 0.75 : 1) * (1 - q));
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();

  for (const m of missiles) if (!m.fly) edgeWarn(m.sx, m.sy, Math.cos(m.a), Math.sin(m.a), m.wt / m.w0, true);
  for (const b of bolts) if (!b.fly && !b.hover) edgeWarn(b.sx, b.sy, b.dx, b.dy, b.wt / b.w0, false, b.ring);

  if (accelT > 0 && live) {
    const fx = AFX[skinIdx], k = Math.min(1, accelT / 0.3, (ACCEL_T - accelT) / 0.35);
    ctx.fillStyle = 'rgba(' + fx.tint + ',' + (0.07 * k) + ')'; ctx.fillRect(-20, -20, W + 40, H + 40);
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(' + fx.tint + ',0)'); vg.addColorStop(1, 'rgba(' + fx.tint + ',' + (0.22 * k) + ')');
    ctx.fillStyle = vg; ctx.fillRect(-20, -20, W + 40, H + 40);
  }

  /* 요원(3D) */
  ctx.save(); ctx.translate(-Math.round(cam.x), -Math.round(cam.y * SE));
  if (live) {
    const sk = SKINS[skinIdx];
    for (const gh of trailGhosts) soldier(gh.x, gh.y, gh.ang, gh.walk, 1, Math.max(0, gh.a), hex(sk.aura));
    for (const gh of ghosts) soldier(gh.x, gh.y, gh.ang, gh.walk, 1, Math.min(1, Math.max(0, gh.a)) * 0.55, hex(AFX[skinIdx].ghost));
    flush(ctx);
    auraBack(ctx, P.x, P.y, sk, now, 1);
    if (decoy) {
      const fade = Math.min(1, decoy.t * 2);
      soldier(decoy.x, decoy.y, decoy.ang, decoy.walk, 0, (0.55 + 0.12 * Math.sin(clock * 10)) * fade, hex('#bfe6ff')); flush(ctx);
      if (decoy.fx > 0) {
        /* 분신의 검격 */
        const k = 1 - decoy.fx / 0.16, a0 = Math.atan2((decoy.ty - decoy.y) * SE, decoy.tx - decoy.x), cx = decoy.x, cy = sy(decoy.y, 1.2 * G.R), rr = 4.5 * U;
        ctx.strokeStyle = 'rgba(200,236,255,' + (0.9 * (1 - k)).toFixed(2) + ')'; ctx.lineWidth = 1.4 * U; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(cx, cy, rr, a0 - 1.1 + k * 0.4, a0 + 1.1 * k); ctx.stroke();
      }
    }
    if (phaseT > 0) {
      /* 무영신법: 반투명한 몸 + 흔들리는 잔영 */
      ctx.globalAlpha = 0.35 + 0.1 * Math.sin(clock * 20);
      drawHeroGear(ctx, P.x, P.y, P.ang, P.walk, P.run, swingP, eqAcc, eqWep, clock);
      ctx.globalAlpha = 1;
      glowCircle(P.x, sy(P.y, G.R), G.R * 1.4, '#dff2ff', 0.15 * Math.min(1, phaseT * 2));
    } else if (!(invulT > 0 && rollT <= 0 && Math.floor(clock * 14) % 2 === 0)) {
      drawHeroGear(ctx, P.x, P.y, P.ang, P.walk, P.run, swingP, eqAcc, eqWep, clock);
    }
    { const nt = performance.now() / 1000, sdt = Math.max(0, Math.min(0.05, nt - (window.__slT || nt))); window.__slT = nt; if (slashes.length) drawSlashes(ctx, state === 'pause' || hitStopFrame ? 0 : sdt); }
    if (cfx.length) { const nt = performance.now() / 1000, cdt = Math.max(0, Math.min(0.05, nt - cfxT)); cfxT = nt; cosDraw(ctx, cfx, state === 'pause' || hitStopFrame ? 0 : cdt); } else cfxT = performance.now() / 1000;
    if (shield > 0 && !(shieldT > 0 && shieldT < 1.5 && Math.floor(clock * 10) % 2 === 0)) {
      /* 호신강기: 몸을 감싸는 금빛 강기막 (끝나기 1.5초 전부터 깜빡임) */
      const yy = sy(P.y, 1.15 * G.R), rr = G.R * 1.45, pu = 0.5 + 0.5 * Math.sin(clock * 6);
      const gr = ctx.createRadialGradient(P.x, yy, rr * 0.3, P.x, yy, rr * 1.25);
      gr.addColorStop(0, 'rgba(255,231,160,0)'); gr.addColorStop(0.75, 'rgba(255,231,160,' + (0.10 + 0.05 * pu).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,231,160,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(P.x, yy, rr * 1.25, rr * 1.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,224,138,' + (0.55 + 0.25 * pu).toFixed(3) + ')'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(P.x, yy, rr, rr * 1.25, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,250,230,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(P.x, yy, rr * 0.92, rr * 1.15, 0, clock * 2, clock * 2 + 1.2); ctx.stroke();
      if (runS === 'hosin' && shieldT > 0) {
        /* 발밑의 금빛 진: 제자리에 묶여 있다는 표시 */
        ctx.save(); ctx.translate(P.x, sy(P.y)); ctx.scale(1, SE);
        ctx.strokeStyle = 'rgba(255,224,138,0.7)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, G.R * 1.05, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([0.5 * G.R, 0.35 * G.R]); ctx.lineDashOffset = -clock * 8;
        ctx.beginPath(); ctx.arc(0, 0, G.R * 0.8, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        ctx.restore();
      }
    }
    for (const w of qiWaves) drawQi(w);
    if (runS === 'whirl' && state === 'play' && whirlFx <= 0) {
      /* 회선검 범위를 늘 바닥에 흐리게 보여주고, 게이지가 차면 또렷하게 */
      const ready = gauge >= gaugeCap(), R = WHIRL_R();
      ctx.save(); ctx.translate(P.x, sy(P.y, HB())); ctx.scale(1, SE);
      ctx.setLineDash([2.2 * U, 1.6 * U]); ctx.lineDashOffset = -clock * 12 * U;
      ctx.strokeStyle = ready ? 'rgba(150,230,255,' + (0.55 + 0.2 * Math.sin(clock * 6)).toFixed(3) + ')' : 'rgba(150,230,255,0.16)';
      ctx.lineWidth = ready ? 2.5 : 1.5; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      if (ready) { ctx.fillStyle = 'rgba(150,230,255,0.06)'; ctx.fill(); }
      ctx.restore();
    }
    if (whirlFx > 0) {
      const k = 1 - whirlFx / 0.45, R = WHIRL_R(), rr = R * (0.85 + 0.15 * k);
      ctx.save(); ctx.translate(P.x, sy(P.y, HB())); ctx.scale(1, SE);
      /* 실제로 쳐낸 범위: 바닥에 꽉 찬 원 + 테두리 */
      ctx.fillStyle = 'rgba(160,235,255,' + (0.22 * (1 - k)).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(230,250,255,' + (0.95 * (1 - k)).toFixed(3) + ')'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      ctx.save(); ctx.translate(P.x, sy(P.y, G.R)); ctx.scale(1, SE);
      ctx.strokeStyle = 'rgba(220,248,255,' + (0.8 * (1 - k)).toFixed(3) + ')'; ctx.lineWidth = 6 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(0, 0, rr, clock * 20, clock * 20 + Math.PI * 1.6); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, rr * 0.8, clock * -16, clock * -16 + Math.PI * 1.3); ctx.stroke();
      ctx.restore();
    }
    if (parryFx > 0) {
      /* 칼을 휘두르는 궤적 */
      const k = 1 - parryFx / 0.22, cx = P.x, cy = sy(P.y, 1.2 * G.R), rr = parryR(null);
      ctx.save(); ctx.translate(cx, cy); ctx.scale(1, SE * 1.2);
      ctx.strokeStyle = 'rgba(220,248,255,' + (0.9 * (1 - k)).toFixed(3) + ')'; ctx.lineWidth = 5 * (1 - k) + 1; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, rr * 0.9, P.ang - 2.2 + k * 1.2, P.ang - 2.2 + k * 1.2 + 4.4 * Math.min(1, k * 2.2)); ctx.stroke();
      ctx.restore();
    }
    drawParryImpacts(ctx);
    const rk = LADDER[rankIdx(score)], es = G.R * 0.95 * (1 + Math.max(0, rankPop) * 0.6);
    drawEmblem(ctx, P.x, sy(P.y, (headH() + 0.39 * BP.headS + 0.34) * G.R) - es * 0.55 + (P.run ? Math.abs(Math.cos(P.walk)) * -0.04 * G.R : 0), es, rk.tier);
  }
  for (const k of blasts) if (!k.done) {
    const p = Math.min(1, k.wt / k.w), h = 18 * G.R * (1 - p * p) + 1.5 * U;
    if (k.rock) {
      /* 돌팔매: 하늘에서 떨어지는 바위 */
      const X = k.x, Y = sy(k.y, h), r = 2.6 * U;
      const rg = ctx.createRadialGradient(X - r * 0.4, Y - r * 0.4, r * 0.2, X, Y, r); rg.addColorStop(0, '#b8b2a6'); rg.addColorStop(1, '#5a5348');
      ctx.fillStyle = rg; ctx.beginPath();
      for (let i = 0; i < 9; i++) { const a = k.spin + k.wt * 4 + i / 9 * Math.PI * 2, rr = r * (0.82 + 0.18 * Math.sin(i * 2.7 + k.spin)); ctx.lineTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#2a2620'; ctx.lineWidth = 1.5; ctx.stroke();
    } else if (k.arrows) {
      /* 화살비: 위에서 꽂혀 내려오는 화살 3개 */
      for (let i = 0; i < 3; i++) {
        const ox = (i - 1) * k.R * 0.45, X = k.x + ox, Y = sy(k.y + (i % 2 ? 0.25 : -0.2) * k.R, h * (0.9 + i * 0.08));
        ctx.strokeStyle = '#7a5530'; ctx.lineWidth = Math.max(1.4, 0.4 * U); ctx.beginPath(); ctx.moveTo(X, Y - 6 * U); ctx.lineTo(X, Y); ctx.stroke();
        ctx.fillStyle = '#c7ccd4'; ctx.beginPath(); ctx.moveTo(X, Y + 1.6 * U); ctx.lineTo(X - 0.7 * U, Y); ctx.lineTo(X + 0.7 * U, Y); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#d23a2a'; ctx.beginPath(); ctx.moveTo(X, Y - 5 * U); ctx.lineTo(X - 0.9 * U, Y - 6.6 * U); ctx.lineTo(X + 0.9 * U, Y - 6.6 * U); ctx.closePath(); ctx.fill();
      }
    } else shell3d(k);
  }
  flush(ctx);

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (const x of texts) {
    if (!x.world) continue;
    const q = x.t / 0.8, ty = x.y - (x.rise ? (x.plus ? 7 : 4) * U * (1 - (1 - q) * (1 - q)) : 0);
    ctx.globalAlpha = 1 - q * q * q;
    const ps = x.plus ? (x.t < 0.08 ? 0.6 + x.t / 0.08 * 0.6 : 1.2 - Math.min(0.2, (x.t - 0.08) * 1.5)) * (x.scale || 1) : x.lab ? 0.85 : 1;
    ctx.font = Math.round(clamp(U * 6, 22, 36) * ps) + 'px "Black Han Sans", sans-serif';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(30,22,10,0.8)'; ctx.strokeText(x.s, x.x, ty);
    ctx.fillStyle = x.c; ctx.fillText(x.s, x.x, ty);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  for (const x of texts) {
    if (x.world) continue;
    if (x.big) {
      const q = x.t / 1.4, s = x.t < 0.15 ? 0.6 + x.t / 0.15 * 0.4 : 1;
      ctx.globalAlpha = q > 0.7 ? (1 - q) / 0.3 : 1;
      if (x.tier != null) { const es = clamp(H * 0.2, 60, 130) * s; drawEmblem(ctx, x.x, x.y - es * 0.72, es, x.tier); }
      ctx.font = Math.round(clamp(H * 0.1, 30, 60) * s) + 'px "Black Han Sans", sans-serif';
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(30,22,10,0.8)'; ctx.strokeText(x.s, x.x, x.y);
      ctx.fillStyle = x.c; ctx.fillText(x.s, x.x, x.y);
    } else {
      const q = x.t / 0.8, ty = x.y - (x.rise ? q * 4 * U : 0);
      ctx.globalAlpha = 1 - q * q;
      ctx.font = Math.round(clamp(U * 6, 22, 36)) + 'px "Black Han Sans", sans-serif';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(30,22,10,0.8)'; ctx.strokeText(x.s, x.x, ty);
      ctx.fillStyle = x.c; ctx.fillText(x.s, x.x, ty);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  if (parryFlash > 0 && state === 'play') {
    const a = parryFlash / 0.12;
    ctx.fillStyle = 'rgba(255,246,215,' + (0.035 * a).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,231,162,' + (0.72 * a).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, 2 * a); ctx.strokeRect(3, 3, W - 6, H - 6);
  }
  /* HUD */
  if (state === 'play' || state === 'pause' || state === 'dead') {
    const compact = mode === 'touch';
    const sz = (compact ? clamp(H * 0.1, 34, 60) : clamp(H * 0.13, 44, 84)) * (1 + pop * 0.18);
    ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round';
    ctx.font = Math.round(sz) + 'px "Black Han Sans", sans-serif';
    ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(30,22,10,0.75)';
    ctx.strokeText(String(score), W / 2, SA.t + 10);
    ctx.fillStyle = '#ffffff'; ctx.fillText(String(score), W / 2, SA.t + 10);
    const rk = LADDER[rankIdx(score)], label = practice ? '무기 연습  ·  ' + t.toFixed(1) + '초' : rankName(score) + '  ·  ' + t.toFixed(1) + '초';
    drawTier(label, rk, compact);
    if (pCombo >= 2) {
      /* 패링 콤보: 화면 왼쪽 위, 남은 시간 막대 */
      const cs = (compact ? clamp(H * 0.07, 22, 36) : clamp(H * 0.085, 28, 48)) * (1 + comboFx * 0.25), cx = SA.l + (compact ? 16 : 24), cy = SA.t + H * 0.2;
      const col = pCombo >= 10 ? '#ff7a3a' : pCombo >= 3 ? '#ffcf5a' : '#bff2ff';
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.font = '900 ' + Math.round(cs * 0.42) + 'px "Noto Sans KR", sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(30,22,10,0.75)';
      ctx.strokeText('반탄 콤보', cx, cy); ctx.fillStyle = '#fff6e0'; ctx.fillText('반탄 콤보', cx, cy);
      ctx.font = Math.round(cs) + 'px "Black Han Sans", sans-serif'; ctx.lineWidth = 6;
      const tx = '×' + pCombo; ctx.strokeText(tx, cx, cy + cs); ctx.fillStyle = col; ctx.fillText(tx, cx, cy + cs);
      const bw = Math.max(ctx.measureText(tx).width, cs * 2), by = cy + cs + 8;
      ctx.fillStyle = 'rgba(30,22,10,0.55)'; ctx.fillRect(cx, by, bw, 5); ctx.fillStyle = col; ctx.fillRect(cx, by, bw * Math.max(0, comboT / COMBO_WIN), 5);
      if (pCombo >= 3) { ctx.font = '700 ' + Math.round(cs * 0.36) + 'px "Noto Sans KR", sans-serif'; ctx.lineWidth = 3; const st = '튕겨낼 때마다 +' + (pCombo >= 10 ? 2 : 1) + '점'; ctx.strokeText(st, cx, by + 6 + cs * 0.4); ctx.fillStyle = '#fff6e0'; ctx.fillText(st, cx, by + 6 + cs * 0.4); }
    }
  }
  if (tut && state === 'play') {
    const msgs = mode === 'touch'
      ? ['왼쪽 화면을 누르고 끌어서 움직여요', '빨간 표시 쪽에서 공격이 날아와요 · 피하면 +1', '쇠 무기가 점선 원 안에 들어온 순간 오른쪽을 탭하면 튕겨내요!', '피하고 튕겨낼수록 스킬 버튼의 게이지가 차요', '게이지가 찼어요! 스킬 버튼을 탭하면 스킬 발동', '좋아요! 이제 최대한 오래 버텨 보세요']
      : ['WASD·방향키 또는 우클릭으로 움직여요', '빨간 표시 쪽에서 공격이 날아와요 · 피하면 +1', '쇠 무기가 점선 원 안에 들어온 순간 Space(또는 클릭)로 튕겨내요!', '피하고 튕겨낼수록 스킬 버튼의 게이지가 차요', '게이지가 찼어요! F를 누르면 스킬 발동', '좋아요! 이제 최대한 오래 버텨 보세요'];
    const msg = msgs[tut.step], fa = Math.min(1, tut.t / 0.25), fs2 = Math.round(mode === 'touch' ? clamp(H * 0.04, 13, 17) : clamp(H * 0.05, 16, 22));
    ctx.globalAlpha = fa; ctx.font = '700 ' + fs2 + 'px "Noto Sans KR", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(msg).width + 36, ty = (mode === 'touch' ? H - SA.b - fs2 - 12 : H * 0.74) - (1 - fa) * 8;
    ctx.fillStyle = 'rgba(25,18,8,0.62)'; rrp(ctx, W / 2 - tw / 2, ty - fs2, tw, fs2 * 2, fs2); ctx.fill();
    ctx.fillStyle = tut.step === 4 || tut.step === 2 ? '#7fe3ff' : '#ffffff'; ctx.fillText(msg, W / 2, ty);
    if (tut.step === 0 && mode === 'touch') { const JR = JOY_R(), jh = joyHome(), jx = jh.x, jy = jh.y, pu = Math.sin(now * 6) * 6; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(jx, jy, JR * 0.5 + pu, 0, Math.PI * 2); ctx.stroke(); }
    if (tut.step === 4 || tut.step === 2) { const db2 = tut.step === 4 ? sklBtn() : actBtn(), br2 = db2.r, bx2 = db2.x, by2 = db2.y; ctx.strokeStyle = '#7fe3ff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(bx2, by2, br2 + 10 + Math.sin(now * 6) * 5, 0, Math.PI * 2); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  if (state === 'play' || state === 'pause') { drawElixirEdge(); drawLives(); drawControls(now, mode === 'touch'); }
  if (state === 'uiedit') drawEdit(now);
}
function drawLives() {
  /* 목숨이 2개 이상일 때만: 점수 오른쪽에 작은 영약 아이콘 */
  if (maxLives <= 1 && !hasP('hosin')) return;
  const compact = mode === 'touch', sz = compact ? clamp(H * 0.1, 34, 60) : clamp(H * 0.13, 44, 84), y0 = SA.t + 10 + sz * 0.5, r = compact ? 7 : 9;
  ctx.font = Math.round(sz) + 'px "Black Han Sans", sans-serif';
  let x = W / 2 + Math.max(ctx.measureText(String(score)).width, ctx.measureText('00').width) / 2 + 18;
  for (let i = 0; i < maxLives; i++) {
    const on = i < lives; ctx.globalAlpha = on ? 1 : 0.3;
    ctx.fillStyle = on ? '#e8c25a' : '#888'; ctx.strokeStyle = '#2a1e0a'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y0 + r * 0.35, r * 0.8, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y0 - r * 0.6, r * 0.5, 0, 7); ctx.fill(); ctx.stroke();
    x += r * 2.2;
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = '800 ' + Math.round(r * 1.5) + 'px "Noto Sans KR", sans-serif'; ctx.lineJoin = 'round';
  const tag = (txt, col) => { ctx.globalAlpha = 1; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(25,18,8,0.75)'; ctx.strokeText(txt, x, y0); ctx.fillStyle = col; ctx.fillText(txt, x, y0); x += ctx.measureText(txt).width + 10; };
  /* 다음 영약까지 남은 시간 */
  if (ELIXIR_ON && hasP('geumgang') && lives < maxLives) tag(elixir ? '영약 ' + Math.ceil(elixir.t) + '초 남음' : '영약 ' + Math.max(0, Math.ceil(elixirT)) + '초', '#c8ff7a');
  if (hasP('hosin')) {
    ctx.globalAlpha = shield ? 1 : 0.35; ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x + r * 0.9, y0, r * 0.9, 0, 7); ctx.stroke();
    if (!shield) { ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(x + r * 0.9, y0, r * 0.9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - hosinCd / 40)); ctx.stroke(); }
    x += r * 2.1;
    tag(shield ? '보호막' : Math.ceil(hosinCd) + '초', '#9fe8ff');
  }
  ctx.globalAlpha = 1;
}
function drawControls(now, touch) {
    const db = actBtn(), cap = gaugeCap(), ready = gauge >= cap && accelT <= 0, active = accelT > 0, skName = runS ? BUILD[runS].name : '';
    if (touch) {
      const JR = JOY_R();
      if (joy) {
        const dx = joy.x - joy.ox, dy = joy.y - joy.oy, l = Math.hypot(dx, dy), k = l > JR ? JR / l : 1;
        ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(joy.ox, joy.oy, JR, 0, Math.PI * 2); ctx.stroke();
        glowCircle(joy.ox + dx * k, joy.oy + dy * k, JR * 0.4, '#ffffff', 0.55);
      } else {
        const jh = joyHome();
        ctx.strokeStyle = state === 'uiedit' ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(jh.x, jh.y, JR, 0, Math.PI * 2); ctx.stroke();
        glowCircle(jh.x, jh.y, JR * 0.4, '#ffffff', state === 'uiedit' ? 0.45 : 0.2);
      }
    }
    /* 패링 버튼 (크게) */
    const br = db.r, bx = db.x, by = db.y, noPar = false, pready = parryCd <= 0 && !noPar;
    glowCircle(bx, by, br, '#1e1a10', pready ? 0.42 : 0.28);
    if (parryFx > 0) glowCircle(bx, by, br * (1 + parryFx), '#bff2ff', parryFx * 2);
    ctx.strokeStyle = pready ? 'rgba(234,246,255,0.75)' : 'rgba(255,255,255,0.25)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.stroke();
    if (noPar) { ctx.strokeStyle = 'rgba(255,120,100,0.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(bx - br * 0.6, by - br * 0.6); ctx.lineTo(bx + br * 0.6, by + br * 0.6); ctx.stroke(); }
    else if (!pready) { ctx.strokeStyle = '#eaf6ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(bx, by, br, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - parryCd / parryCdMax)); ctx.stroke(); }
    /* 칼 아이콘 */
    ctx.save(); ctx.translate(bx, by - (touch ? 0 : br * 0.12)); ctx.rotate(-Math.PI / 4); ctx.globalAlpha = pready ? 1 : 0.45;
    const s2 = br * 0.42; ctx.fillStyle = '#eaf6ff'; ctx.beginPath(); ctx.moveTo(0, -s2); ctx.lineTo(s2 * 0.16, s2 * 0.45); ctx.lineTo(-s2 * 0.16, s2 * 0.45); ctx.closePath(); ctx.fill();
    ctx.fillRect(-s2 * 0.38, s2 * 0.45, s2 * 0.76, s2 * 0.12); ctx.fillRect(-s2 * 0.08, s2 * 0.57, s2 * 0.16, s2 * 0.38);
    ctx.restore(); ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (!touch) { ctx.font = '700 ' + Math.round(br * 0.25) + 'px "Noto Sans KR", sans-serif'; ctx.fillStyle = 'rgba(234,246,255,0.6)'; ctx.fillText('Space', bx, by + br * 0.6); }
    /* 스킬 버튼: 장착한 스킬이 있을 때만 */
    if (!runS && state !== 'uiedit') return;
    const sb = sklBtn(), sr = sb.r, sx2 = sb.x, sy2 = sb.y;
    const pulse = ready ? 1 + Math.sin(now * 6) * 0.06 : 1;
    glowCircle(sx2, sy2, sr, '#1e1a10', ready || active ? 0.45 : 0.25);
    glowCircle(sx2, sy2, sr * (1 + btnFlash) * pulse, active ? AFX[skinIdx].ghost : ready ? '#3fd0ff' : '#ffffff', ready || active ? 0.35 : 0.06);
    ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(sx2, sy2, sr, 0, Math.PI * 2); ctx.stroke();
    const frac = active ? accelT / ACCEL_T : gauge / cap;
    ctx.strokeStyle = active ? AFX[skinIdx].ghost : '#3fd0ff'; ctx.lineWidth = ready ? 4 : 3;
    ctx.beginPath(); ctx.arc(sx2, sy2, sr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke();
    /* 스킬 아이콘 + 아래에 이름(준비됨) / 퍼센트 */
    const sim = iconImg(runS || 'whirl');
    if (sim) { const isz = sr * 0.9; ctx.globalAlpha = ready || active ? 1 : 0.55; ctx.drawImage(sim, sx2 - isz / 2, sy2 - isz * 0.68, isz, isz); ctx.globalAlpha = 1; }
    ctx.fillStyle = ready || active ? '#eaf6ff' : 'rgba(234,246,255,0.7)';
    ctx.font = '900 ' + Math.round(sr * 0.3) + 'px "Noto Sans KR", sans-serif';
    ctx.fillText(active ? accelT.toFixed(1) : ready ? (skName || '스킬') : Math.floor(gauge / cap * 100) + '%', sx2, sy2 + sr * 0.5);
    if (!touch) { ctx.font = '700 ' + Math.round(sr * 0.26) + 'px "Noto Sans KR", sans-serif'; ctx.fillStyle = 'rgba(234,246,255,0.55)'; ctx.fillText('F', sx2 + sr * 0.62, sy2 - sr * 0.62); }
}
/* ---------- UI 배치 편집 화면 ---------- */
let edSel = 'joy', edDrag = null;
function edRects() {
  const jh = joyHome(), JR = JOY_R(), db = actBtn(), tr = tierRect || { x: 0, y: 0, w: 0, h: 0 };
  return {
    joy: { x: jh.x - JR, y: jh.y - JR, w: JR * 2, h: JR * 2, cx: jh.x, cy: jh.y },
    btn: { x: db.x - db.r, y: db.y - db.r, w: db.r * 2, h: db.r * 2, cx: db.x, cy: db.y },
    skl: (() => { const b = sklBtn(); return { x: b.x - b.r, y: b.y - b.r, w: b.r * 2, h: b.r * 2, cx: b.x, cy: b.y }; })(),
    tier: { x: tr.x, y: tr.y, w: tr.w, h: tr.h, cx: tr.x + tr.w / 2, cy: tr.y + tr.h / 2 }
  };
}
function drawEdit(now) {
  const compact = mode === 'touch';
  ctx.fillStyle = 'rgba(25,18,8,0.25)'; ctx.fillRect(0, 0, W, H);
  /* 왼쪽 · 오른쪽 경계 */
  ctx.save(); ctx.setLineDash([8, 8]); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke(); ctx.restore();
  /* 점수 자리 (참고용) */
  const sz = compact ? clamp(H * 0.1, 34, 60) : clamp(H * 0.13, 44, 84);
  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round';
  ctx.font = Math.round(sz) + 'px "Black Han Sans", sans-serif';
  ctx.globalAlpha = 0.55; ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(30,22,10,0.75)';
  ctx.strokeText('0', W / 2, SA.t + 10); ctx.fillStyle = '#ffffff'; ctx.fillText('0', W / 2, SA.t + 10); ctx.globalAlpha = 1;
  const keepS = score; score = 0;
  drawTier(LADDER[0].name + '  ·  12.3초', LADDER[0], compact);
  score = keepS;
  const kg = gauge, ka = accelT; gauge = 0.75; accelT = 0;
  drawControls(now, true);
  gauge = kg; accelT = ka;
  const rs = edRects(), r = rs[edSel], pad = 8;
  ctx.save(); ctx.setLineDash([10, 6]); ctx.lineDashOffset = -now * 30; ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 3;
  rrp(ctx, r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2, 14); ctx.stroke(); ctx.restore();
}
function edPick(x, y) {
  const rs = edRects();
  let best = null, bd = 1e9;
  for (const k of ['tier', 'skl', 'btn', 'joy']) {
    const r = rs[k], m = 16;
    if (x >= r.x - m && x <= r.x + r.w + m && y >= r.y - m && y <= r.y + r.h + m) {
      const d = Math.hypot(x - r.cx, y - r.cy); if (d < bd) { bd = d; best = k; }
    }
  }
  return best;
}
function edMaterialize(k) {
  if (UIL[k]) return;
  const r = edRects()[k];
  UIL[k] = { x: r.cx / W, y: r.cy / H, s: 1 };
}
function edPlace() {
  const pn = document.querySelector('.edPanel'); if (!pn) return;
  const pw = pn.offsetWidth, ph = pn.offsetHeight, px = (W - pw) / 2, rs = edRects();
  const cands = [(H - ph) / 2, SA.t + 8, H - SA.b - ph - 8];
  let bestT = cands[0], bo = 1e18;
  for (const top of cands) {
    let o = 0;
    for (const k in rs) { const r = rs[k], m = 12;
      const ix = Math.max(0, Math.min(px + pw, r.x + r.w + m) - Math.max(px, r.x - m)), iy = Math.max(0, Math.min(top + ph, r.y + r.h + m) - Math.max(top, r.y - m));
      o += ix * iy; }
    if (o < bo - 1) { bo = o; bestT = top; }
  }
  pn.style.top = Math.round(bestT) + 'px';
}
const ED_NAME = { joy: '조이스틱', btn: '튕겨내기 버튼', skl: '스킬 버튼', tier: '경지 표시' };
function edSync() {
  $('edName').textContent = ED_NAME[edSel];
  const v = Math.round(uiS(edSel) * 100);
  $('edSize').value = v; $('edSizeV').textContent = v + '%';
  document.querySelectorAll('#edTabs button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === edSel)));
  edPlace();
}
function openUiEdit() {
  $('setOv').classList.add('hidden'); $('title').classList.add('hidden');
  $('uiEd').classList.remove('hidden'); state = 'uiedit'; draw(performance.now() / 1000); edSync();
}
function closeUiEdit() {
  store.set('ui', UIL); $('uiEd').classList.add('hidden'); state = 'title';
  $('setOv').classList.remove('hidden');
}
$('uiEd').addEventListener('pointerdown', e => {
  if (e.target !== $('uiEd')) return;
  const k = edPick(PX(e), PY(e)); if (!k) return;
  e.preventDefault(); edSel = k; edMaterialize(k); edSync();
  const r = edRects()[k];
  edDrag = { id: e.pointerId, dx: r.cx - PX(e), dy: r.cy - PY(e) };
  $('uiEd').classList.add('dragging');
  try { $('uiEd').setPointerCapture(e.pointerId); } catch (er) {}
});
$('uiEd').addEventListener('pointermove', e => {
  if (!edDrag || e.pointerId !== edDrag.id) return;
  UIL[edSel].x = (PX(e) + edDrag.dx) / W; UIL[edSel].y = (PY(e) + edDrag.dy) / H;
  /* 제한된 위치로 다시 맞춰 둬서 손을 떼도 튀지 않게 */
  const r = edRects()[edSel]; if (edSel !== 'tier') { UIL[edSel].x = r.cx / W; UIL[edSel].y = r.cy / H; }
});
const edEnd = e => { if (edDrag && e.pointerId === edDrag.id) { edDrag = null; $('uiEd').classList.remove('dragging'); store.set('ui', UIL); edPlace(); } };
$('uiEd').addEventListener('pointerup', edEnd); $('uiEd').addEventListener('pointercancel', edEnd);
$('edSize').addEventListener('input', () => { edMaterialize(edSel); UIL[edSel].s = +$('edSize').value / 100; $('edSizeV').textContent = $('edSize').value + '%'; store.set('ui', UIL); edPlace(); });
document.querySelectorAll('#edTabs button').forEach(b => b.addEventListener('click', () => { edSel = b.dataset.k; edSync(); }));
$('edReset').addEventListener('click', () => { UIL = {}; store.set('ui', UIL); edSync(); sfx.click(); });
$('edDone').addEventListener('click', () => { sfx.click(); closeUiEdit(); });
/* ---------- 빌드 화면 ---------- */
function buildLabel() { return runLabel(eqP === 'simAn' ? null : eqS, eqP); }
function runLabel(sk, ps) { return !sk && !ps ? (xp >= UNLOCK[0][1] ? '장착 안 함' : '수련 중') : (sk ? BUILD[sk].name : '—') + ' / ' + (ps ? BUILD[ps].name : '—'); }
/* ---------- 스킬·패시브 아이콘 (32x32 선 그림, 흰 선 + 금색 포인트) ---------- */
const ICONS = {
  roll: '<path d="M6 16h14" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/><path d="M17 9l8 7-8 7" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 10h7M2 22h8" stroke="#e8c15a" stroke-width="2.4" stroke-linecap="round"/><path d="M27 6l-2 4h3l-2 4" fill="none" stroke="#e8c15a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  qinggong: '<path d="M5 12c5-6 13-6 18-1M4 18c6-5 16-5 22 1M6 24c4-3 10-3 15 0" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/><circle cx="26" cy="9" r="3" fill="#e8c15a"/><path d="M23 26l4-3" stroke="#e8c15a" stroke-width="2.6" stroke-linecap="round"/>',
  chukji: '<ellipse cx="8" cy="22" rx="3.2" ry="5" fill="#fff" opacity=".45"/><ellipse cx="24" cy="10" rx="3.2" ry="5" fill="#fff"/><path d="M11 17l5-1-3 4 6-2" fill="none" stroke="#e8c15a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 9h5M5 5h4" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".6"/>',
  clone: '<circle cx="11" cy="9" r="4" fill="none" stroke="#e8c15a" stroke-width="2.4" stroke-dasharray="3 2"/><path d="M11 14v9M6 18h10M11 23l-3 5M11 23l3 5" stroke="#e8c15a" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="3 2"/><circle cx="21" cy="9" r="4" fill="#fff"/><path d="M21 14v9M16 18h10M21 23l-3 5M21 23l3 5" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>',
  hosin: '<circle cx="16" cy="16" r="12" fill="none" stroke="#e8c15a" stroke-width="2.6"/><circle cx="16" cy="16" r="8.5" fill="none" stroke="#fff" stroke-width="1.6" opacity=".55"/><circle cx="16" cy="11" r="2.6" fill="#fff"/><path d="M16 14v7M12.5 17h7M16 21l-2.5 4M16 21l2.5 4" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>',
  geomgi: '<path d="M9 4c9 3 13 8 13 12s-4 9-13 12c5-4 7-8 7-12S14 8 9 4z" fill="#fff"/><path d="M4 10h6M3 16h8M4 22h6" stroke="#e8c15a" stroke-width="2.4" stroke-linecap="round"/><path d="M24 9l4 7-4 7" fill="none" stroke="#e8c15a" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  whirl: '<circle cx="16" cy="16" r="11" fill="none" stroke="#e8c15a" stroke-width="2" stroke-dasharray="4 3"/><path d="M16 4l2.5 7h-5zM28 16l-7 2.5v-5zM16 28l-2.5-7h5zM4 16l7-2.5v5z" fill="#fff"/><circle cx="16" cy="16" r="3" fill="#e8c15a"/>',
  muyeong: '<path d="M16 4c-5 0-8 4-8 8v14l3-2 2.5 2 2.5-2 2.5 2 2.5-2 3 2V12c0-4-3-8-8-8z" fill="none" stroke="#fff" stroke-width="2.6" stroke-dasharray="4 2.5" stroke-linejoin="round"/><circle cx="13" cy="13" r="1.8" fill="#e8c15a"/><circle cx="19" cy="13" r="1.8" fill="#e8c15a"/>',
  geumgang: '<path d="M16 3l11 4v8c0 7-5 12-11 14C10 27 5 22 5 15V7z" fill="none" stroke="#fff" stroke-width="2.8" stroke-linejoin="round"/><path d="M16 9l5 6-5 7-5-7z" fill="#e8c15a"/>',
  gyeongsin: '<path d="M27 5C17 6 10 12 7 22l4-1c1-4 4-8 8-10-3 3-5 6-6 9l4-1c2-5 6-9 10-14z" fill="#fff"/><path d="M3 27h9M5 23h5" stroke="#e8c15a" stroke-width="2.4" stroke-linecap="round"/>',
  simAn: '<path d="M3 16c4-6 8-9 13-9s9 3 13 9c-4 6-8 9-13 9S7 22 3 16z" fill="none" stroke="#fff" stroke-width="2.8" stroke-linejoin="round"/><circle cx="16" cy="16" r="5" fill="#e8c15a"/><circle cx="16" cy="16" r="2" fill="#1d1a16"/>',
  heupgi: '<path d="M16 16c1-1 2 0 2 1 0 2-2 3-4 3-3 0-4-3-4-5 0-4 3-6 6-6 5 0 8 4 8 8 0 5-4 9-9 9" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M4 6l4 4M28 6l-4 4M4 26l4-4" stroke="#e8c15a" stroke-width="2.4" stroke-linecap="round"/>',
  pacheon: '<circle cx="12" cy="20" r="8" fill="none" stroke="#fff" stroke-width="2.6"/><path d="M8 16l4 4-2 4M12 20l5-2" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M28 4L15 17" stroke="#e8c15a" stroke-width="3.4" stroke-linecap="round"/><path d="M24 4l4 4" stroke="#e8c15a" stroke-width="2.4" stroke-linecap="round"/>',
  lock: '<rect x="8" y="14" width="16" height="13" rx="3" fill="none" stroke="#9a907c" stroke-width="2.6"/><path d="M11 14v-3a5 5 0 0 1 10 0v3" fill="none" stroke="#9a907c" stroke-width="2.6"/>'
};
const iconSVG = id => '<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">' + (ICONS[id] || '') + '</svg>';
const ICON_IMG = {};
function iconImg(id) {
  if (!ICONS[id]) return null;
  if (!ICON_IMG[id]) { const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(iconSVG(id).replace('<svg ', '<svg width="96" height="96" ')); ICON_IMG[id] = im; }
  return ICON_IMG[id].complete ? ICON_IMG[id] : null;
}
function paintBuild() {
  const nx = nextUnlock(), prev = nx ? (UNLOCK[UNLOCK.indexOf(nx) - 1] || [null, 0])[1] : 0;
  $('bXp').textContent = ADM ? '무한 내공 · 관리자 · 모두 열림' : ngLabel(xp) + ' · 다음 해까지 ' + ngPct(xp) + '%' + (nx ? ' · 다음 해금: ' + BUILD[nx[0]].name + ' (내공 ' + nx[2] + '년)' : ' · 모두 해금했어요!');
  $('bBar').style.width = (ADM ? 100 : nx ? clamp((xp - prev) / (nx[1] - prev), 0, 1) * 100 : 100) + '%';
  for (const kind of ['skill', 'passive']) {
    const grid = $(kind === 'skill' ? 'bSkills' : 'bPass'); grid.innerHTML = '';
    UNLOCK.filter(u => BUILD[u[0]].kind === kind).forEach(([id, need]) => {
      const it = BUILD[id], ok = ADM || xp >= need, on = (kind === 'skill' ? eqS : eqP) === id, b = document.createElement('button');
      b.className = 'bc' + (on ? ' on' : '') + (ok ? '' : ' lock'); b.setAttribute('aria-pressed', String(on));
      const hd = document.createElement('div'); hd.className = 'bhd';
      const ic = document.createElement('i'); ic.className = 'bic'; ic.innerHTML = iconSVG(ok ? id : 'lock');
      const nm = document.createElement('b'); nm.textContent = ok ? it.name : '잠김'; hd.append(ic, nm);
      const ds = document.createElement('span'); ds.textContent = ok ? it.desc : '내공 ' + ngYears(need) + '년에 열려요';
      const tg = document.createElement('small'); tg.textContent = ok ? (kind === 'skill' ? '게이지: ' + it.tag : '대가: ' + it.minus) : '순서 ' + (UNLOCK.findIndex(q => q[0] === id) + 1);
      const st = document.createElement('em'); st.textContent = !ok ? '' : on ? '장착 중' : '장착하기';
      b.append(hd, ds, tg, st);
      b.addEventListener('click', () => {
        if (!ok) return; sfx.click();
        if (kind === 'skill') { eqS = on ? null : id; store.set('eqS', eqS); } else { eqP = on ? null : id; store.set('eqP', eqP); }
        paintBuild(); paintTitle();
      });
      grid.append(b);
    });
  }
}
function openBuild() { paintBuild(); $('title').classList.add('hidden'); $('buildOv').classList.remove('hidden'); }
function closeBuild() { $('buildOv').classList.add('hidden'); paintTitle(); $('title').classList.remove('hidden'); }
$('buildBtn').addEventListener('click', () => { audio(); sfx.click(); openBuild(); });
$('buildClose').addEventListener('click', () => { sfx.click(); closeBuild(); });
/* ---------- 설정 화면 ---------- */
const GQ_NAME = ['고화질', '중화질', '저화질', '최저'];
/* 소리 막대: 채워진 부분을 금색으로 (UI 키트) */
const paintRange = r => r.style.setProperty('--fill', ((r.value - r.min) / (r.max - r.min) * 100) + '%');
document.querySelectorAll('input[type=range]').forEach(r => { paintRange(r); r.addEventListener('input', () => paintRange(r)); });
setInterval(() => document.querySelectorAll('input[type=range]').forEach(paintRange), 1000);
document.querySelectorAll('#gqBtns button').forEach(b => b.addEventListener('click', () => {
  const q = b.dataset.q; gqMode = q === 'auto' ? 'auto' : +q; store.set('gq', gqMode);
  gq = gqMode === 'auto' ? 0 : gqMode; store.set('gqAuto', 0); fqCool = 2; resize(); sfx.click(); syncSettings();
}));
function syncSettings() {
  document.querySelectorAll('#gqBtns button').forEach(b => b.setAttribute('aria-pressed', String(String(gqMode) === b.dataset.q)));
  $('gqV').textContent = gqMode === 'auto' ? GQ_NAME[gq] : '';
  if ($('acName')) {
    $('acName').textContent = auth ? (nick || '닉네임을 정해 주세요') : '게스트';
    $('acSub').textContent = auth ? (ADM ? '관리자 · ' : '') + (auth.g ? 'Google · ' : '') + auth.id : '기록이 이 기기에만 저장돼요 · 랭킹 제외';
    $('acAv').textContent = auth ? ((nick || auth.id || '?').trim()[0] || '?').toUpperCase() : '客';
    $('nameBtn').classList.toggle('hidden', !auth);
    $('nameBtn').textContent = nick ? '닉네임 바꾸기' : '닉네임 정하기';
  }
  if ($('delAcct')) { $('delAcct').classList.toggle('hidden', !auth); if (!$('delAcct').dataset.sure) $('delAcct').textContent = '계정 삭제'; $('delMsg').textContent = ''; }
  if ($('acctBtn') && !$('acctBtn').dataset.sure) { $('acctBtn').textContent = auth ? '로그아웃' : 'Google로 로그인'; $('acctBtn').classList.toggle('gold', !auth); }
  $('sfxR').value = Math.round(sfxVol * 100); $('sfxV').textContent = Math.round(sfxVol * 100);
  $('musR').value = Math.round(musVol * 100); $('musV').textContent = Math.round(musVol * 100);
}
function openSettings() { syncSettings(); $('title').classList.add('hidden'); $('setOv').classList.remove('hidden'); }
function closeSettings() { $('setOv').classList.add('hidden'); paintTitle(); $('title').classList.remove('hidden'); }
$('setBtn').addEventListener('click', () => { audio(); sfx.click(); openSettings(); });
$('setClose').addEventListener('click', () => { sfx.click(); closeSettings(); });
$('uiEditBtn').addEventListener('click', () => { sfx.click(); openUiEdit(); });
$('tutorialBtn').addEventListener('click', () => { sfx.click(); store.set('tutDone', false); closeSettings(); showToast('다음 판에서 조작 튜토리얼을 다시 보여 드려요'); });
$('nameBtn').addEventListener('click', () => { sfx.click(); openNick(false); });
$('sfxR').addEventListener('input', () => { sfxVol = +$('sfxR').value / 100; store.set('sfxVol', sfxVol); applyVol(); store.set('soundMode', soundMode); syncSettings(); });
$('sfxR').addEventListener('change', () => { audio(); sfx.click(); });
$('musR').addEventListener('input', () => { musVol = +$('musR').value / 100; store.set('musVol', musVol); applyVol(); store.set('soundMode', soundMode); syncSettings(); });

/* ---------- 루프 ---------- */
let last = performance.now(), acc = 0;
const STEP = 1 / 120;
let lastRaw = 0, fqT = 0, fqN = 0, fqSlow = 0, fqCool = 0;
function autoQuality(now, raw) {
  /* 자동: 1.5초 동안 평균 프레임이 너무 느리면 한 단계씩 낮춘다 (올리지는 않음) */
  if (gqMode !== 'auto' || gq >= 3 || raw > 0.25 || raw <= 0 || document.hidden) return;
  if (state !== 'play') return;
  fqT += raw; fqN++; if (raw > 0.024) fqSlow++;
  if (fqCool > 0) { fqCool -= raw; fqT = fqN = fqSlow = 0; return; }
  if (fqT >= 1.5) {
    if (fqSlow / fqN > 0.35) { gq++; store.set('gqAuto', gq); resize(); fqCool = 2; }
    fqT = fqN = fqSlow = 0;
  }
}
let lobbyOn = null;
(() => { const box = $('lbStars'); if (!box) return; for (let i = 0; i < 70; i++) { const e = document.createElement('i'), big = Math.random() < 0.12; if (big) e.className = 'x'; e.style.left = (Math.random() * 100).toFixed(1) + '%'; e.style.top = (Math.random() * 72).toFixed(1) + '%'; if (!big) { const sz = (1 + Math.random() * 2).toFixed(1) + 'px'; e.style.width = e.style.height = sz; } e.style.animationDuration = (2.5 + Math.random() * 4).toFixed(1) + 's'; e.style.animationDelay = (-Math.random() * 6).toFixed(1) + 's'; box.append(e); } })();
(() => { const box = $('lbSparks'); if (!box) return; for (let i = 0; i < 22; i++) { const e = document.createElement('i'); e.style.left = (Math.random() * 100).toFixed(1) + '%'; e.style.animationDuration = (7 + Math.random() * 9).toFixed(1) + 's'; e.style.animationDelay = (-Math.random() * 16).toFixed(1) + 's'; e.style.setProperty('--dx', ((Math.random() - 0.5) * 120).toFixed(0) + 'px'); const sz = (2 + Math.random() * 3).toFixed(1) + 'px'; e.style.width = e.style.height = sz; box.append(e); } })();
function frame(now) {
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  hitStopFrame = hitStop > 0;
  let ts = 1;
  if (hitStopFrame) { hitStop = Math.max(0, hitStop - dt); ts = 0; }
  else { gameClock += dt; if (slow > 0) { slow -= dt; ts = 0.35; } }
  acc += dt * ts;
  let n = 0;
  while (acc >= STEP && n < 8 && hitStop <= 0) { update(STEP); acc -= STEP; n++; }
  if (n >= 8) acc = 0;
  if (state !== 'title') autoQuality(now, (now - lastRaw) / 1000); lastRaw = now;
  if (bgFade > 0) bgFade = Math.max(0, bgFade - dt / 1.4);
  /* 로비(시작 전)에는 게임 판 대신 로비 전용 배경을 보여 주고, 판은 그리지 않는다 */
  const lobby = state === 'title';
  if (lobby !== lobbyOn) { lobbyOn = lobby; $('lobbyBg').classList.toggle('hidden', !lobby); }
  if (!lobby) draw(gameClock);
  requestAnimationFrame(frame);
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => { [80, 300, 700].forEach(d => setTimeout(resize, d)); });
setTimeout(resize, 300); setTimeout(resize, 1000);
/* 아이폰 등 낮은 가로 화면: 창 내용이 화면보다 길면 잘리지 않게 통째로 줄여서 맞춘다 */
function fitCards() {
  document.querySelectorAll('.ov:not(.hidden) > .card:not(.bcard):not(.skcard)').forEach(c => {
    c.style.transform = ''; c.style.maxHeight = 'none';
    const ov = c.parentElement, cs = getComputedStyle(ov);
    const avail = ov.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const z = parseFloat(getComputedStyle(c).zoom) || 1;
    const k = Math.min(1, avail / (c.scrollHeight * z));
    if (k < 0.999) c.style.transform = 'scale(' + k.toFixed(3) + ')';
  });
}
let fitQ = 0;
const fitSoon = () => { if (!fitQ) fitQ = requestAnimationFrame(() => { fitQ = 0; fitCards(); }); };
new MutationObserver(fitSoon).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
addEventListener('resize', () => setTimeout(fitSoon, 120));
if (document.fonts) document.fonts.ready.then(fitSoon);
document.body.dataset.mode = mode;
stageIdx = clamp(bestTier(), 0, STAGES.length - 1);
/* ---------- 계정: 아이디·비밀번호로 로그인하고, 진행 상황을 서버에 저장 ----------
   Supabase Auth를 쓰되 이메일 대신 '아이디@evasion.game'을 내부 주소로 쓴다 (이메일 확인은 서버 설정에서 꺼야 함).
   진행 상황 = localStorage의 evasion.* 값들 (기기마다 다른 화면·화질 설정과 로그인 정보는 빼고) */
const SYNC_SKIP = new Set(['auth', 'guestOk', 'wipeId', 'adm', 'gq', 'gqAuto', 'ui', 'sfxVol', 'musVol', 'titles', 'pending']);
let auth = store.get('auth', null);   /* { id, uid, at, rt, exp } */
let cloudT = 0, cloudBusy = false, cloudSaveAgain = false, cloudSavePromise = null;
const authURL = p => RANK_URL.replace(/\/$/, '') + p;
async function authPost(path, body) {
  const r = await fetch(authURL(path), { method: 'POST', headers: { apikey: RANK_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch (e) {}
  return { ok: r.ok, status: r.status, j: j || {} };
}
function keepSession(id, j, g) {
  auth = { id, uid: (j.user && j.user.id) || (auth && auth.uid), g: g || (auth && auth.g) || false, at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  store.set('auth', auth);
}
async function freshToken() {
  if (!auth) return null;
  if (Date.now() < auth.exp - 60000) return auth.at;
  const r = await authPost('/auth/v1/token?grant_type=refresh_token', { refresh_token: auth.rt });
  if (!r.ok || !r.j.access_token) return null;
  keepSession(auth.id, r.j); return auth.at;
}
async function authFetch(path, opts) {
  const at = await freshToken(); if (!at) throw new Error('nologin');
  const h = Object.assign({ apikey: RANK_KEY, Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' }, (opts && opts.headers) || {});
  return fetch(authURL(path), Object.assign({}, opts, { headers: h }));
}
function snapshot() {
  const d = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i); if (!k || !k.startsWith('evasion.')) continue;
    const kk = k.slice(8); if (SYNC_SKIP.has(kk)) continue;
    try { d[kk] = JSON.parse(localStorage.getItem(k)); } catch (e) {}
  }
  return d;
}
/* ---- 한 계정은 한 기기에서만: 새로 접속한 기기가 세션을 가져가면 예전 기기는 튕긴다 ----
   이 기기(이 탭)의 세션 번호. 같은 탭에서 새로고침해도 유지된다 */
let SID = null; try { SID = sessionStorage.getItem('evSid'); } catch (e) {}
if (!SID) { SID = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now(); try { sessionStorage.setItem('evSid', SID); } catch (e) {} }
let claimed = false, sessOff = false, kickedOnce = false;
async function claimSession() {
  try {
    const r = await authFetch('/rest/v1/rpc/claim_session', { method: 'POST', body: JSON.stringify({ p_sid: SID }) });
    if (r.status === 404) sessOff = true;   /* 서버에 아직 세션 기능이 없으면 그냥 넘어간다 */
  } catch (e) {}
  claimed = true;
}
async function sessionOk() {
  if (sessOff || !auth) return true;
  try {
    const r = await authFetch('/rest/v1/rpc/session_ok', { method: 'POST', body: JSON.stringify({ p_sid: SID }) });
    if (!r.ok) return true;
    return (await r.json()) !== false;
  } catch (e) { return true; }
}
function kicked() {
  if (kickedOnce) return; kickedOnce = true;
  claimed = false; clearTimeout(cloudT); auth = null;
  if (state === 'play') pause();
  /* 이 기기의 진행 기록은 지운다 (최신 기록은 서버에). 서버에는 아무것도 쓰지 않는다 */
  const keep = new Set(['gq', 'gqAuto', 'ui', 'sfxVol', 'musVol', 'muted', 'tutDone', 'wipeId', 'resetId']);
  const ks = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('evasion.') && !keep.has(k.slice(8))) ks.push(k); }
  ks.forEach(k => localStorage.removeItem(k));
  $('kickOv').classList.remove('hidden'); sfx.thud && sfx.thud();
}
async function checkKick() { if (auth && claimed && !kickedOnce && !(await sessionOk())) kicked(); }
setInterval(checkKick, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkKick(); });
async function cloudSave() {
  if (!auth || !rankOn() || !claimed) return false;
  if (cloudSavePromise) { cloudSaveAgain = true; return cloudSavePromise; }
  cloudBusy = true;
  cloudSavePromise = (async () => {
    let ok = false;
    do {
      cloudSaveAgain = false;
      if (!auth || !claimed) break;
      if (!(await sessionOk())) { kicked(); break; }
      try {
        const r = await authFetch('/rest/v1/saves', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ user_id: auth.uid, device: devId, data: snapshot(), updated_at: new Date().toISOString() }) });
        ok = r.ok;
      } catch (e) {}
    } while (cloudSaveAgain && auth && claimed);
    return ok;
  })();
  try { return await cloudSavePromise; }
  finally { cloudBusy = false; cloudSavePromise = null; }
}
/* 무언가 저장될 때마다 2초 뒤 한 번에 서버로 */
window.__cloudDirty = k => { if (!auth || SYNC_SKIP.has(k)) return; clearTimeout(cloudT); cloudT = setTimeout(cloudSave, 2000); };
addEventListener('pagehide', () => { if (auth) cloudSave(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && auth) cloudSave(); });
/* 서버 저장본과 이 기기의 기록을 합친다: 수련(내공)·판 수·최고 기록은 더 큰 쪽, 나머지는 서버 쪽 */
function mergeSave(local, srv) {
  const out = Object.assign({}, local, srv);
  for (const k of ['xp', 'plays', 'topBest']) out[k] = Math.max(+local[k] || 0, +srv[k] || 0);
  if ((+local.best || 0) > (+srv.best || 0)) for (const k of ['best', 'bestTime', 'bestRun', 'bestBuild', 'rk']) if (k in local) out[k] = local[k];
  /* 빌드와 외형은 항목별 마지막 변경 시각으로 기기 간 충돌을 정리한다.
     구버전 기기에 변경 시각이 없다면, 명시적으로 저장된 로컬 선택을 먼저 살려 서버 기본값으로 되돌아가지 않게 한다. */
  const localAt = local._prefAt || {}, serverAt = srv._prefAt || {}, mergedAt = Object.assign({}, localAt, serverAt);
  for (const k of PREF_KEYS) {
    const hasLocal = Object.prototype.hasOwnProperty.call(local, k);
    const hasServer = Object.prototype.hasOwnProperty.call(srv, k);
    const lt = +localAt[k] || 0, st = +serverAt[k] || 0;
    const takeLocal = hasLocal && (!hasServer || lt > st || (!lt && local[k] !== srv[k]));
    if (takeLocal) out[k] = local[k];
    if (hasLocal || hasServer) mergedAt[k] = Math.max(lt, st, takeLocal && local[k] !== srv[k] ? Date.now() : 0);
  }
  out._prefAt = mergedAt;
  if (srv.nick) { out.nick = srv.nick; if (srv.dev) out.dev = srv.dev; }
  return out;
}
async function cloudLoadAndMerge() {
  const r = await authFetch('/rest/v1/saves?select=data,device,updated_at&user_id=eq.' + auth.uid, { method: 'GET' });
  if (!r.ok) throw new Error('load ' + r.status);
  const rows = await r.json();
  if (!rows.length) { await cloudSave(); return false; }
  const m = mergeSave(snapshot(), rows[0].data || {});
  cloudMergeApplying = true;
  try { for (const k in m) store.set(k, m[k]); }
  finally { cloudMergeApplying = false; }
  /* 로그인 직후 합친 값이 다음 기기에서도 기준이 되도록, 세션 확보 뒤 서버에 즉시 반영한다. */
  clearTimeout(cloudT);
  if (claimed) await cloudSave();
  return true;
}
/* ---- 로그인 화면: Google 또는 게스트 ---- */
function openAuth() {
  $('authOv').classList.remove('hidden');
  $('auGErr').textContent = ''; $('auGErr').style.color = '';
  if (!G_OK_HOST) { $('auGErr').textContent = '인터넷에 연결된 상태에서만 로그인할 수 있어요'; }
}
function closeAuth() { $('authOv').classList.add('hidden'); }
async function logout() {
  if (!auth) return;
  await cloudSave();
  /* 이 기기에 남은 진행 기록은 지운다 (서버에 저장돼 있음). 화면·소리 설정은 남긴다 */
  const keep = new Set(['gq', 'gqAuto', 'ui', 'sfxVol', 'musVol', 'tutDone']);
  const ks = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('evasion.') && !keep.has(k.slice(8))) ks.push(k); }
  ks.forEach(k => localStorage.removeItem(k));
  location.reload();
}
$('auGuest').addEventListener('click', () => { sfx.click(); store.set('guestOk', true); closeAuth(); paintSplash(); });
$('acctBtn').addEventListener('click', () => { sfx.click(); if (auth) { if (confirmLogout()) logout(); } else { closeSettings(); openAuth(); } });
/* 계정 삭제: 서버의 계정·저장본·랭킹 기록을 지우고, 이 기기의 진행 기록도 지운다 (두 번 눌러야 실행) */
let delBusy = false;
$('delAcct').addEventListener('click', async () => {
  const b = $('delAcct'), msg = $('delMsg');
  if (!auth || delBusy) return;
  sfx.click();
  if (b.dataset.sure !== '1') {
    b.dataset.sure = '1'; b.textContent = '정말 지울까요? 모든 기록이 사라져요 · 한 번 더 누르면 삭제';
    setTimeout(() => { if (!delBusy) { b.dataset.sure = ''; b.textContent = '계정 삭제'; } }, 5000);
    return;
  }
  delBusy = true; b.textContent = '삭제하는 중…'; msg.style.color = ''; msg.textContent = '';
  let ok = false;
  try { const r = await authFetch('/rest/v1/rpc/delete_my_account', { method: 'POST', body: '{}' }); ok = r.ok; } catch (e) {}
  if (!ok) { delBusy = false; b.dataset.sure = ''; b.textContent = '계정 삭제'; msg.style.color = '#ff9a8a'; msg.textContent = '삭제하지 못했어요. 잠시 뒤 다시 해 주세요'; return; }
  clearTimeout(cloudT); auth = null;
  const keep = new Set(['gq', 'gqAuto', 'ui', 'sfxVol', 'musVol', 'muted', 'tutDone', 'wipeId', 'resetId']);
  const ks = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('evasion.') && !keep.has(k.slice(8))) ks.push(k); }
  ks.forEach(k => localStorage.removeItem(k));
  location.reload();
});
function confirmLogout() {
  const b = $('acctBtn');
  if (b.dataset.sure === '1') return true;
  b.dataset.sure = '1'; b.textContent = '한 번 더 누르면 로그아웃'; setTimeout(() => { b.dataset.sure = ''; syncSettings(); }, 3000);
  return false;
}
/* ---- Google 로그인 ----
   Supabase가 구글 로그인 화면으로 보냈다가, 끝나면 이 페이지 주소 뒤(#access_token=…)에 열쇠를 붙여 돌려보낸다 */
var G_OK_HOST = /^https:$/.test(location.protocol);
function gBack() { return location.origin + location.pathname; }
function googleLogin() {
  sfx.click();
  $('auGErr').style.color = ''; $('auGErr').textContent = 'Google로 이동하는 중…';
  store.set('gGo', Date.now());
  const q = new URLSearchParams({ provider: 'google', redirect_to: gBack(), queryParams: JSON.stringify({ prompt: 'select_account' }) });
  location.href = authURL('/auth/v1/authorize?' + q.toString());
}
async function googleReturn() {
  const h = new URLSearchParams((location.hash || '').replace(/^#/, ''));
  const q = new URLSearchParams(location.search || '');
  const err = h.get('error_description') || q.get('error_description') || h.get('error') || q.get('error');
  const at = h.get('access_token');
  if (!at && !err) return false;
  history.replaceState(null, '', gBack());   /* 주소창의 열쇠는 바로 지운다 */
  store.set('gGo', 0);
  if (err) { openAuth(); $('auGErr').style.color = '#ff9a8a'; $('auGErr').textContent = 'Google 로그인을 마치지 못했어요 (' + err.replace(/\+/g, ' ') + ')'; return true; }
  let u = null;
  try { const r = await fetch(authURL('/auth/v1/user'), { headers: { apikey: RANK_KEY, Authorization: 'Bearer ' + at } }); if (r.ok) u = await r.json(); } catch (e) {}
  if (!u || !u.id) { openAuth(); $('auGErr').style.color = '#ff9a8a'; $('auGErr').textContent = '서버에 연결하지 못했어요. 다시 눌러 주세요'; return true; }
  keepSession(u.email || 'Google', { user: u, access_token: at, refresh_token: h.get('refresh_token'), expires_in: +h.get('expires_in') || 3600 }, true);
  store.set('guestOk', false);
  checkAdmin();
  let had = false;
  try { had = await cloudLoadAndMerge(); } catch (e) {}
  if (had) { location.reload(); return true; }
  /* 처음 온 구글 계정: 이 기기에 닉네임이 없으면 정하게 한다 */
  closeAuth(); paintSplash();
  return true;
}
$('auGoogle').addEventListener('click', () => { if (G_OK_HOST) googleLogin(); });
/* ---- 시작 화면(터치해서 시작)과 서버 점검 ----
   로그인 창 → 시작 화면 → 터치하면 점검인지 서버에 물어보고, 점검이면 점검 창, 아니면 처음 화면으로.
   게임 중에 점검이 켜지면 그 판은 끝까지 하게 두고, 끝난 뒤 시작 화면으로 돌려보낸다. 서버에 닿지 않으면(오프라인) 막지 않는다 */
let maint = null, splBusy = false, isAdmin = ADM, adminAsked = false;
/* 관리자 확인: 명단은 서버에만 있고, 로그인한 사람의 토큰을 보고 서버가 답한다 */
async function checkAdmin() {
  if (!auth || adminAsked) return isAdmin;
  try {
    const r = await authFetch('/rest/v1/rpc/am_i_admin', { method: 'POST', body: '{}' });
    if (r.ok) {
      isAdmin = (await r.json()) === true; adminAsked = true;
      if (isAdmin !== ADM) { ADM = isAdmin; store.set('adm', ADM); if (state === 'title') { paintTitle(); syncSettings(); } }
      if (typeof paintSplash === 'function') paintSplash();
    }
  } catch (e) {}
  return isAdmin;
}
const blocked = () => !!maint && !isAdmin;
function showToast(t) {
  const el = document.createElement('div'); el.textContent = t;
  el.style.cssText = 'position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top));transform:translateX(-50%);z-index:40;background:rgba(23,28,43,.94);color:#fbf8f1;border:2px solid #e8c15a;border-radius:12px;padding:8px 16px;font-weight:800;font-size:14px;pointer-events:none;transition:opacity .4s';
  document.body.append(el); setTimeout(() => { el.style.opacity = '0'; }, 2600); setTimeout(() => el.remove(), 3100);
}
async function maintCheck() {
  if (!rankOn()) return false;
  try {
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 4000);
    const r = await fetch(authURL('/rest/v1/app_config?id=eq.1&select=maintenance,message,until'), { headers: { apikey: RANK_KEY, 'Cache-Control': 'no-cache' }, signal: ctl.signal });
    clearTimeout(to);
    if (!r.ok) return !!maint;
    const rows = await r.json(); const c = rows && rows[0];
    maint = c && c.maintenance ? c : null;
  } catch (e) { return !!maint; }
  if (!maint) $('maintOv').classList.add('hidden');
  return !!maint;
}
function maintPopup() {
  $('maintMsg').textContent = (maint && maint.message) || '더 나은 게임을 위해 잠시 서버를 손보고 있어요';
  let u = '';
  if (maint && maint.until) { const d = new Date(maint.until); if (!isNaN(d)) u = '예정 종료 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  $('maintUntil').textContent = u;
  $('maintOv').classList.remove('hidden');
}
function splashOn() { return !$('splashOv').classList.contains('hidden'); }
function paintSplash() {
  $('splAcc').textContent = auth ? (isAdmin ? '관리자 · ' : '') + (auth.g ? 'Google · ' : '') + auth.id : store.get('guestOk', false) ? '게스트로 하는 중 · 기록은 이 기기에만 저장돼요' : '';
}
function goSplash() {
  for (const id of ['rankOv', 'buildOv', 'setOv', 'skinOv', 'nickOv']) { const el = $(id); if (el) el.classList.add('hidden'); }
  if (state === 'result') { $('result').classList.add('hidden'); state = 'title'; $('title').classList.remove('hidden'); }
  paintSplash(); $('splTap').textContent = '화면을 터치해서 시작'; $('splTap').classList.remove('busy');
  $('splashOv').classList.remove('hidden');
}
async function splashTap() {
  if (splBusy || !$('authOv').classList.contains('hidden') || !$('maintOv').classList.contains('hidden')) return;
  splBusy = true; audio(); sfx.click();
  const tap = $('splTap'); tap.textContent = '서버 확인 중…'; tap.classList.add('busy');
  let m = await maintCheck();
  if (m && await checkAdmin()) m = false;
  splBusy = false; tap.textContent = '화면을 터치해서 시작'; tap.classList.remove('busy');
  if (m) { maintPopup(); return; }
  if (auth && !claimed) {
    /* 이 기기가 계정을 가져온다: 다른 기기에서 더 해 둔 기록이 있으면 먼저 받아서 합친다 */
    splBusy = true; tap.textContent = '계정 불러오는 중…'; tap.classList.add('busy');
    await claimSession();
    const before = JSON.stringify(snapshot());
    try { await cloudLoadAndMerge(); } catch (e) {}
    splBusy = false; tap.textContent = '화면을 터치해서 시작'; tap.classList.remove('busy');
    let again = false; try { again = sessionStorage.getItem('evAuto') === '1'; sessionStorage.removeItem('evAuto'); } catch (e) {}
    if (!again && JSON.stringify(snapshot()) !== before) { try { sessionStorage.setItem('evAuto', '1'); } catch (e) {} location.reload(); return; }
  }
  $('splashOv').classList.add('hidden');
  paintTitle(); syncSettings();
  if (maint && isAdmin) showToast('관리자 · 점검 중이지만 들어왔어요');
  if (auth && !nick) openNick(false);
}
$('splashOv').addEventListener('click', splashTap);
$('kickOk').addEventListener('click', () => location.reload());
try { if (sessionStorage.getItem('evAuto') === '1') setTimeout(splashTap, 300); } catch (e) {}
$('maintOk').addEventListener('click', () => { sfx.click(); $('maintOv').classList.add('hidden'); });
/* 켜 둔 동안 점검이 켜지면: 판이 끝난 뒤 시작 화면으로 */
setInterval(maintCheck, 60000);
setInterval(() => {
  if (!blocked() || splashOn()) return;
  if (state === 'title' || state === 'result') { goSplash(); maintPopup(); }
}, 1500);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !splashOn()) maintCheck(); });
/* 처음 켤 때: 로그인 안 했고 '로그인 없이 하기'도 안 골랐으면 로그인 화면부터 */
paintSplash();
googleReturn().then(back => {
  if (back) return;
  if (!auth && !store.get('guestOk', false)) openAuth();
});
if (auth) { freshToken().then(t => { if (!t) { auth = null; store.set('auth', null); ADM = false; store.set('adm', false); } else { cloudSave(); checkAdmin(); } }); }
resize(); paintTitle();
if (SEASONS_ON) loadTitles().then(() => { if (state === 'title') paintMyTitle(); });
/* 켜자마자 내 내공을 서버에 올려 둔다 */
setTimeout(() => { if (canRank()) submitXp(); }, 1500);
/* 켜 둔 채로 월요일 5시가 지나도 처음 화면이 새 시즌으로 바뀌게 */
if (SEASONS_ON) setInterval(() => { if (state === 'title' && seasonNow() !== SEASON) paintTitle(); }, 30000);
requestAnimationFrame(frame);
}
