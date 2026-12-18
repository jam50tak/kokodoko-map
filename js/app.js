/* 画面の流れ。出題と写真の取得は engine.js、動きの部品は fx.js（DokoFX）。 */
(function () {
  'use strict';
  const FX = window.DokoFX, sfx = FX.sfx, wait = FX.wait;
  const $ = id => document.getElementById(id);
  const app = $('app'), play = $('s-play');

  /* ---------- 出題（engine.js が毎回ネットから写真を取ってくる） ---------- */
  const JP = window.DokoJP, E = window.Engine, N = E.ROUNDS, MAXP = 10000;  /* 1問の満点 */
  let Q = [], qGame = 0;
  const qKey = () => (S.region === 'jp' ? 'j' : '') + (S.mode === 'coord' ? 'coord' + S.level : S.mode);
  /* i問目を取る。同じゲームの中で一度だけ取りに行き、結果を使い回す */
  function need(i) {
    const g = qGame;
    const jp = S.region === 'jp';
    if (!Q[i]) Q[i] = E.make(qKey()).then(r => {
      /* 日本版では「国」の代わりに都道府県で判定する */
      const hit = jp ? JP.find({ lat: r.lat, lng: r.lng }, .08) : FX.findCountry({ lat: r.lat, lng: r.lng }, .6);
      r.cid = hit ? hit.id : null;
      if (jp && hit) { r.pref = hit.name; r.region = hit.region; r.country = hit.name; }
      return r;
    }).catch(err => { if (g === qGame) Q[i] = null; throw err; });
    return Q[i];
  }
  const ROUNDS = [];
  const BLOB = 'M9 23c3-10 14-15 25-12s18 9 17 19-7 17-18 19-22-2-25-11 0-11 1-15z';
  const MODES = [
    { id: 'country', no: '01', name: '国', sub: 'どこの国？', q: 'ここは、どこの国？',
      desc: '有名な観光地の写真が出る。地図で国をタップして、国が合っていれば満点。',
      glyph: '<path class="g-hit" d="' + BLOB + '"/>' },
    { id: 'city', no: '02', name: '都市', sub: 'どの街？', q: 'ここは、どの街？',
      desc: '世界の大都市の写真が出る。ピンが街に近いほど点が高い。同じ国でも遠ければ点は伸びない。',
      glyph: '<path class="g-land" d="' + BLOB + '"/><circle class="g-hit" cx="30" cy="30" r="11"/>' },
    { id: 'place', no: '03', name: '地名', sub: 'どの場所？', q: 'ここは、どの場所？',
      desc: '世界遺産や名所の写真が出る。数十kmずれると点が下がる。',
      glyph: '<path class="g-land" d="' + BLOB + '"/><circle class="g-hit" cx="30" cy="30" r="5.500"/>' },
    { id: 'coord', no: '04', name: '座標', sub: 'ピンポイント', q: 'この写真は、どこで撮った？',
      desc: '位置情報つきの写真が出る。地図を拡大すると道路や地名が見えるので、1km単位で場所をしぼる。',
      glyph: '<path class="g-land" d="' + BLOB + '"/><path class="g-x" d="M30 12v36M12 30h36"/><circle class="g-hit" cx="30" cy="30" r="3"/>',
      levels: ['大都市の街なかで撮った写真が出る。看板や建物が手がかりになる。', '中くらいの街の写真が出る。文字の手がかりは少なめ。', '地方の町の写真が出る。植物や道路の形から考える。', '町から20kmほど離れた郊外や田舎の写真が出る。', '町から40km以上離れた場所の写真が出る。手がかりはほとんどない。'] },
  ];
  /* 日本版のむずかしさ。id は世界版と同じで、中身だけ日本向け */
  const MODES_JP = [
    { id: 'country', no: '01', name: '都道府県', sub: 'どの県？', q: 'ここは、どの都道府県？',
      desc: '日本の有名な名所の写真が出る。地図で都道府県をタップして、合っていれば満点。',
      glyph: MODES[0].glyph },
    { id: 'city', no: '02', name: '都市', sub: 'どの市？', q: 'ここは、どの市？',
      desc: '日本の市の写真が出る。ピンが市に近いほど点が高い。',
      glyph: MODES[1].glyph },
    { id: 'place', no: '03', name: '名所', sub: 'どの場所？', q: 'ここは、どの場所？',
      desc: '寺や神社、城、山、橋などの写真が出る。数kmずれると点が下がる。',
      glyph: MODES[2].glyph },
    { id: 'coord', no: '04', name: '座標', sub: 'ピンポイント', q: 'この写真は、どこで撮った？',
      desc: '位置情報つきの写真が出る。地図を拡大すると道路や地名が見えるので、100m単位で場所をしぼる。',
      glyph: MODES[3].glyph,
      levels: ['人口50万人以上の大都市で撮った写真が出る。', '人口15万〜50万人の市の写真が出る。', '人口3万〜15万人の町の写真が出る。', '町から10kmほど離れた郊外や田舎の写真が出る。', '町から20km以上離れた場所の写真が出る。手がかりはほとんどない。'] },
  ];
  const modes = () => S.region === 'jp' ? MODES_JP : MODES;
  const SCALE_W = { country: 2500, city: 1200, place: 400, coord: [300, 200, 120, 60, 25] };
  const FULL_W = { city: 25, place: 5, coord: [2, 1, .5, .2, .1] };
  /* 日本は国土が小さいので、点が下がる距離を短くする */
  const SCALE_J = { country: 150, city: 150, place: 60, coord: [40, 30, 20, 12, 8] };
  const FULL_J = { city: 3, place: 1, coord: [.5, .3, .2, .1, .1] };
  function score(km, hit) {
    const m = S.mode, jp = S.region === 'jp', SCALE = jp ? SCALE_J : SCALE_W, FULL = jp ? FULL_J : FULL_W;
    if (m === 'country') return hit ? 5000 : Math.round(2500 * Math.exp(-km / SCALE.country));
    const full = m === 'coord' ? FULL.coord[S.level - 1] : FULL[m], sc = m === 'coord' ? SCALE.coord[S.level - 1] : SCALE[m];
    return km <= full ? 5000 : Math.round(5000 * Math.exp(-(km - full) / sc));
  }
  function verdict(pts, hit) {
    if (S.mode === 'country') return hit ? { t: 'せいかい', best: true } : { t: 'ざんねん' };
    if (pts >= 4990) return { t: 'どんぴしゃ', best: true };
    if (pts >= 4000) return { t: 'かなりちかい' };
    if (pts >= 2500) return { t: 'おしい' };
    if (pts >= 800) return { t: 'まだとおい' };
    return { t: 'ちきゅうはひろい' };
  }
  function rank(total) {
    const r = total / (N * MAXP);
    if (r >= .9) return { t: 'ちきゅうマスター', lv: 3, best: true };
    if (r >= .7) return { t: 'たびじょうず', lv: 2 };
    if (r >= .45) return { t: 'いいセンス', lv: 1 };
    if (r >= .2) return { t: 'ほうこうおんち', lv: 0 };
    return { t: 'まいご', lv: 0 };
  }

  /* ---------- 状態 ---------- */
  const S = { region: 'world', mode: 'country', level: 1, round: 0, total: 0, results: [], phase: 'idle', guess: null, picked: null, screen: 'title' };
  let map = null, fmap = null, pinM = null, pickLayer = null, roundLayers = [], finalLayers = [], busy = false, token = 0;
  const modeOf = id => modes().find(m => m.id === id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const bestKey = () => 'dokopin.best10k.' + (S.region === 'jp' ? 'j' : '') + S.mode + (S.mode === 'coord' ? S.level : '');
  const getBest = k => { try { return parseInt(localStorage.getItem(k || bestKey()), 10) || 0; } catch (e) { return 0; } };

  /* ---------- 寸法 ---------- */
  function measure() {
    const r = app.getBoundingClientRect();
    app.style.setProperty('--app-w', r.width + 'px'); app.style.setProperty('--app-h', r.height + 'px');
    const mini = Math.round(Math.min(132, Math.max(108, r.width * .32)));
    app.style.setProperty('--mini', mini + 'px'); app.style.setProperty('--mini-s', (mini / r.width).toFixed(4));
    if (map) { map.invalidateSize({ pan: false }); map.setMinZoom(baseZoom()); }
    if (fmap) fmap.invalidateSize({ pan: false });
    updatePan();
  }
  const appW = () => app.getBoundingClientRect().width, appH = () => app.getBoundingClientRect().height;
  const baseZoom = () => Math.log2(appW() / 256);
  addEventListener('resize', measure);

  /* ---------- 画面の切りかえ ---------- */
  function show(name) {
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('is-active', s.id === 's-' + name));
    S.screen = name;
  }
  async function go(name, before) {
    if (busy) return; busy = true;
    await FX.wipe($('wipe'), async () => { show(name); if (before) await before(); });
    busy = false;
  }

  /* ---------- タイトル ---------- */
  const soundIcon = on => on
    ? '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4zM16.500 8.500a5 5 0 010 7M19 6a8.500 8.500 0 010 12" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    : '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4zM17 9.500l5 5M22 9.500l-5 5" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function applyName() {
    const name = window.GAME_NAME || 'ドコピン', chars = [...name], half = Math.ceil(chars.length / 2);
    document.title = name;
    const logo = document.querySelector('.logo'), pin = logo.querySelector('.logo-pin');
    logo.setAttribute('aria-label', name);
    const rows = [chars.slice(0, half), chars.slice(half)].filter(r => r.length);
    logo.innerHTML = rows.map(r => '<span class="logo-row">' + r.map(c => '<b>' + esc(c) + '</b>').join('') + '</span>').join('');
    logo.lastChild.appendChild(pin);
  }
  function initTitle() {
    applyName();
    const b = $('btn-sound-t'); b.innerHTML = soundIcon(sfx.on); b.setAttribute('aria-pressed', sfx.on);
    b.onclick = () => { const on = sfx.toggle(); b.innerHTML = soundIcon(on); b.setAttribute('aria-pressed', on); };
    $('btn-start').onclick = () => { sfx.select(); setRegion('world'); go('mode', enterMode); };
    $('btn-start-jp').onclick = async () => {
      sfx.select(); const b = $('btn-start-jp');
      try { b.disabled = true; await JP.load(); } catch (e) { b.disabled = false; return; }
      b.disabled = false; setRegion('jp');
      ['jcountry', 'jcity', 'jplace'].forEach(k => E.warm(k)); /* 名所の一覧は初回だけ時間がかかるので先に取りに行く */
      go('mode', enterMode);
    };
    $('btn-howto').onclick = () => { sfx.tap(); $('howto').classList.add('is-on'); $('howto').setAttribute('aria-hidden', 'false'); };
    const closeHow = () => { sfx.tap(); $('howto').classList.remove('is-on'); $('howto').setAttribute('aria-hidden', 'true'); };
    $('howto-close').onclick = closeHow; $('howto').onclick = e => { if (e.target === $('howto')) closeHow(); };
    refreshBest();
    const box = $('t-pins');
    setInterval(() => {
      if (S.screen !== 'title' || document.hidden || FX.reduced()) return;
      const x = 8 + Math.random() * 84, y = 22 + Math.random() * 60, w = document.createElement('div');
      w.innerHTML = FX.pinHTML('is-drop'); const p = w.firstChild; p.style.left = x + '%'; p.style.top = y + '%'; box.appendChild(p);
      const lat = 70 - (y - 16) / 72 * 125, lng = ((x / 100 * 144 + performance.now() / 90000 * 360) % 360) - 180;
      $('t-coord').textContent = Math.abs(lat).toFixed(4) + '°' + (lat >= 0 ? 'N' : 'S') + ' ' + Math.abs(lng).toFixed(4) + '°' + (lng >= 0 ? 'E' : 'W');
      setTimeout(() => { p.style.transition = 'opacity 600ms'; p.style.opacity = 0; setTimeout(() => p.remove(), 620); }, 3600);
    }, 1300);
  }
  function refreshBest() {
    let best = 0;
    ['country', 'city', 'place', 'coord1', 'coord2', 'coord3', 'coord4', 'coord5'].forEach(k => { best = Math.max(best, getBest('dokopin.best10k.' + k), getBest('dokopin.best10k.j' + k)); });
    $('t-best').textContent = best ? fmt(best) : '—';
  }

  /* ---------- むずかしさ ---------- */
  function setRegion(r) {
    if (S.region === r && $('m-list').children.length) return;
    S.region = r; renderModes();
    $('m-region').textContent = r === 'jp' ? '日本' : '世界';
  }
  function initMode() {
    renderModes();
    $('btn-mode-back').onclick = () => { sfx.tap(); go('title', refreshBest); };
    $('btn-go').onclick = () => { sfx.select(); startGame(); };
  }
  function renderModes() {
    const list = $('m-list');
    list.innerHTML = modes().map((m, i) => `
      <div class="m-row${[...m.name].length > 3 ? ' is-long' : ''}" data-mode="${m.id}" style="--i:${i}">
        <button class="m-pick" role="radio" aria-checked="false">
          <span class="m-no">${m.no}</span>
          <span><span class="m-name"><b>${m.name}</b><span>${m.sub}</span></span></span>
          <svg class="m-glyph" viewBox="0 0 60 60" aria-hidden="true">${m.glyph}</svg>
        </button>
        <div class="m-more"><div class="m-more-in">
          <p class="m-desc">${m.desc}</p>
          ${m.levels ? `<div class="m-levels"><div class="m-lvrow" role="radiogroup" aria-label="座標のレベル">${[1, 2, 3, 4, 5].map(n => `<button class="lv" role="radio" data-lv="${n}" style="--n:${n}" aria-label="レベル${n}"><i></i>${n}</button>`).join('')}</div><p class="m-lvdesc" id="m-lvdesc"></p></div>` : ''}
        </div></div>
      </div>`).join('');
    list.querySelectorAll('.m-pick').forEach(b => b.onclick = () => { sfx.select(); FX.buzz(8); pickMode(b.parentNode.dataset.mode); });
    list.querySelectorAll('.lv').forEach(b => b.onclick = () => { sfx.tap(); FX.buzz(6); pickLevel(+b.dataset.lv); });
    pickMode(S.mode); pickLevel(S.level);
  }
  function pickMode(id) {
    S.mode = id;
    document.querySelectorAll('.m-row').forEach(r => { const on = r.dataset.mode === id; r.classList.toggle('is-on', on); r.querySelector('.m-pick').setAttribute('aria-checked', on); });
    goLabel();
  }
  function pickLevel(n) {
    S.level = n;
    document.querySelectorAll('.lv').forEach(b => { const on = +b.dataset.lv === n; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on); });
    $('m-lvdesc').innerHTML = '<b>Lv' + n + '</b>　' + modeOf('coord').levels[n - 1];
    goLabel();
  }
  function goLabel() { $('btn-go-label').textContent = '「' + modeOf(S.mode).name + (S.mode === 'coord' ? ' Lv' + S.level : '') + '」ではじめる'; }
  function enterMode() {
    document.querySelectorAll('.m-row').forEach(r => FX.replay(r, 'a-rise'));
    FX.replay(document.querySelector('.m-foot'), 'a-rise');
  }

  /* ---------- 写真を見回す ---------- */
  let px = 50, panV = 0, panRaf = 0;
  function panGeom() {
    const w = appW(), h = appH(), ratio = (ROUNDS[S.round] && ROUNDS[S.round].ratio) || 1.5, rw = Math.max(w, h * ratio);
    return { w, rw, over: Math.max(0, rw - w) };
  }
  function updatePan() {
    if (!$('photo-img')) return;
    $('photo').style.setProperty('--px', px + '%');
    const g = panGeom(), tw = Math.max(14, g.w / g.rw * 100), th = $('panthumb');
    th.style.width = tw + '%'; th.style.left = (px / 100 * (100 - tw)) + '%';
    $('panbar').style.visibility = g.over < 4 ? 'hidden' : 'visible';
  }
  /* 写真の拡大：2本指でつまむ・ダブルタップ・＋−ボタン。拡大中は1本指で上下左右に動かす */
  const ZMAX = 4;
  let zz = 1, ztx = 0, zty = 0;
  function zoomApply(anim) {
    const w = appW(), h = appH();
    zz = Math.max(1, Math.min(ZMAX, zz));
    ztx = Math.min(0, Math.max(w - w * zz, ztx)); zty = Math.min(0, Math.max(h - h * zz, zty));
    const zw = $('zoomer'); zw.style.transition = anim ? 'transform 260ms cubic-bezier(.2,.8,.2,1)' : 'none';
    zw.style.transform = 'translate(' + ztx + 'px,' + zty + 'px) scale(' + zz + ')';
    $('photo').classList.toggle('is-zoomed', zz > 1.01);
    $('zoom-out').disabled = zz <= 1.01; $('zoom-in').disabled = zz >= ZMAX - .01;
  }
  function zoomAt(nz, cx, cy, anim) {
    const r = $('photo').getBoundingClientRect(), x = cx - r.left, y = cy - r.top;
    nz = Math.max(1, Math.min(ZMAX, nz));
    ztx = x - (x - ztx) * nz / zz; zty = y - (y - zty) * nz / zz; zz = nz; zoomApply(anim);
  }
  function zoomReset() { zz = 1; ztx = 0; zty = 0; if ($('zoomer')) zoomApply(false); }
  function initPan() {
    const el = $('photo'), img = $('photo-img');
    const zw = document.createElement('div'); zw.id = 'zoomer'; zw.className = 'zoomer'; img.parentNode.insertBefore(zw, img); zw.appendChild(img);
    const zb = document.createElement('div'); zb.className = 'zoombtns';
    zb.innerHTML = '<button class="iconbtn" id="zoom-in" aria-label="写真を拡大"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button><button class="iconbtn" id="zoom-out" aria-label="写真を縮小"><svg viewBox="0 0 24 24"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>';
    play.appendChild(zb);
    const mid = () => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    $('zoom-in').onclick = () => { sfx.tap(); const [x, y] = mid(); zoomAt(zz * 1.6, x, y, true); };
    $('zoom-out').onclick = () => { sfx.tap(); const [x, y] = mid(); zoomAt(zz / 1.6, x, y, true); };
    el.addEventListener('wheel', e => { e.preventDefault(); zoomAt(zz * Math.exp(-e.deltaY / 300), e.clientX, e.clientY, false); }, { passive: false });
    const pts = new Map(); let down = false, lastX = 0, lastY = 0, moved = 0, lastT = 0, pinch = null, lastTap = 0;
    el.addEventListener('pointerdown', e => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId);
      if (pts.size === 2) { const [p, q] = [...pts.values()]; pinch = { d: Math.hypot(p.x - q.x, p.y - q.y), z: zz }; moved = 99; return; }
      down = true; lastX = e.clientX; lastY = e.clientY; moved = 0; panV = 0; lastT = e.timeStamp; cancelAnimationFrame(panRaf);
    });
    el.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size >= 2) {
        const [p, q] = [...pts.values()], d = Math.hypot(p.x - q.x, p.y - q.y);
        zoomAt(pinch.z * d / Math.max(1, pinch.d), (p.x + q.x) / 2, (p.y + q.y) / 2, false); return;
      }
      if (!down) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY; lastX = e.clientX; lastY = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      if (zz > 1.01) { ztx += dx; zty += dy; zoomApply(false); return; }
      const g = panGeom(); if (!g.over) return;
      const d = -dx / g.over * 100; px = Math.max(0, Math.min(100, px + d));
      panV = d / Math.max(1, e.timeStamp - lastT) * 16; lastT = e.timeStamp; updatePan();
      if (moved > 24) $('panhint').classList.add('is-gone');
    });
    const up = e => {
      pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
      if (!down) return; if (pts.size) return; down = false;
      if (moved < 8 && play.classList.contains('is-open') && S.phase === 'guess') { closeMap(); return; }
      if (moved < 8) { /* ダブルタップで拡大・元に戻す */
        if (e.timeStamp - lastTap < 320) { zoomAt(zz > 1.01 ? 1 : 2.5, e.clientX, e.clientY, true); lastTap = 0; } else lastTap = e.timeStamp;
        return;
      }
      if (zz > 1.01) return;
      (function glide() { if (Math.abs(panV) < .05) return; px = Math.max(0, Math.min(100, px + panV)); panV *= .92; updatePan(); panRaf = requestAnimationFrame(glide); })();
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }

  /* ---------- ヒントと時間（減点） ---------- */
  /* 減点は「割合」で引く。ヒント1つ15%、時間は15秒をこえたら1秒0.4%（最大40%）。
     合わせても70%までしか引かないので、当たっていれば0点にはならない */
  const HINT_CUT = .15, TIME_FREE = 15, TIME_RATE = .004, TIME_MAX = .4, KEEP_MIN = .3;
  let tStart = 0, tStop = 0, tTimer = 0, hints = 0;
  const elapsed = () => ((tStop || performance.now()) - tStart) / 1000;
  const timeCut = s => Math.min(TIME_MAX, Math.max(0, s - TIME_FREE) * TIME_RATE);
  const keepRate = (s, h) => Math.max(KEEP_MIN, 1 - timeCut(s) - h * HINT_CUT);
  function startClock() {
    tStart = performance.now(); tStop = 0; clearInterval(tTimer);
    const tick = () => { const s = elapsed(), c = timeCut(s); $('hud-time').textContent = Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') + (c > 0 ? ' −' + Math.round(c * 100) + '%' : ''); $('hud-time').classList.toggle('is-cut', c > 0); };
    tick(); tTimer = setInterval(tick, 250);
  }
  function stopClock() { if (!tStop) tStop = performance.now(); clearInterval(tTimer); }
  function regionOf(lat, lng) {
    if (lat < -10 && lng > 110) return 'オセアニア';
    if (lng > 150 || lng < -130 && lat < 30) return 'オセアニア・太平洋';
    if (lng < -30) return lat >= 15 ? '北アメリカ' : '中南米';
    if (lat > 35 && lng < 40 && lng > -25) return 'ヨーロッパ';
    if (lat > 12 && lat < 42 && lng >= 34 && lng < 63) return '中東';
    if (lat < 37 && lng >= -20 && lng < 52) return 'アフリカ';
    if (lat > 45 && lng >= 40 && lng < 180) return 'ロシア・中央アジア';
    return 'アジア';
  }
  /* Wikipediaの冒頭文から、場所の特徴を1〜2文選ぶ。地名は〇〇で伏せる（keepName=false なら名前も伏せる） */
  function aboutHint(r, keepName) {
    const t = (r.about || '').replace(/（[^）]*）|\([^)]*\)/g, '').replace(/\s+/g, '');
    let ss = t.split('。').map(s => s.trim()).filter(s => s.length >= 15 && !/駅番号|郵便番号|^旧称/.test(s));
    if (!ss.length) return '';
    const loc = /(にある|に位置|に所在|に鎮座|の[市町村区]|の都市|の首都|県の|州の)/;
    const fame = /(有名|知られ|呼ばれ|世界遺産|国宝|日本一|日本最|最も|最大|最古|名所|象徴|総本|ランドマーク|指定)/;
    let pick = ss.filter(s => fame.test(s));
    if (!pick.length) pick = ss.length > 1 && loc.test(ss[0]) ? ss.slice(1) : ss;
    let out = ''; for (const s of pick) { if (out && (out + s).length > 100) break; out += s + '。'; if (out.length > 55) break; }
    const core = s => (s || '').replace(/(神社|神宮|大社|寺|院|城|駅|公園|タワー|橋|山|湖|島|市|町|村|区|県|府|都|州)$/, '');
    const names = [r.city, core(r.city), r.country, core(r.country), r.pref, core(r.pref)];
    if (!keepName) names.push(r.place, core(r.place));
    if (S.region === 'jp') JP.NAMES.slice(1).forEach(n => names.push(n, core(n)));
    let keep = keepName && r.place ? r.place : null;
    if (keep) out = out.split(keep).join('\u0001');
    names.filter(n => n && [...n].length >= 2).sort((x, y) => y.length - x.length).forEach(n => { out = out.split(n).join('〇〇'); });
    if (S.region === 'jp') out = out.replace(/[一-龥々ヶ]{1,5}(?=[市町村郡](?![場民長立営]))/g, '〇〇');
    out = out.replace(/(〇〇)+/g, '〇〇');
    if (keep) out = out.split('\u0001').join(keep);
    if (out.length <= 8) return '';
    return keepName && r.place && !out.includes(r.place) ? '「' + r.place + '」。' + out : out;
  }
  function hintList(r) {
    const first = s => [...(s || '')][0] || '?', len = s => [...(s || '')].length;
    if (S.region === 'jp') {
      const L = ['地方：' + (r.region || 'わからない')];
      /* 2つ目：写っている場所の名前と有名な点、3つ目：都道府県（ユーザー指定の順） */
      const ab = S.mode === 'coord' ? '' : aboutHint(r, S.mode !== 'city');
      if (S.mode === 'country') {
        L.push(ab ? 'この場所：' + ab : '写っているのは「' + r.place + '」');
        L.push('都道府県：' + (r.pref || 'わからない'));
      }
      else if (ab) { L.push('この場所：' + ab); L.push('都道府県：' + (r.pref || 'わからない')); }
      else {
        L.push('都道府県：' + (r.pref || 'わからない'));
        if (S.mode === 'coord') L.push('近くの市町村：' + r.city);
        else if (S.mode === 'city') L.push('市の名前は「' + first(r.place) + '」から始まる' + len(r.place) + '文字');
        else L.push(r.clue ? '説明：' + r.clue : '名前は「' + first(r.place) + '」から始まる');
      }
      return L;
    }
    const L = ['地域：' + regionOf(r.lat, r.lng)];
    const ab = S.mode === 'coord' ? '' : aboutHint(r);
    if (ab) { L.push('この場所：' + ab); L.push(S.mode === 'country' ? '写っているのは「' + r.place + '」' : '国：' + (r.country || 'わからない')); return L; }
    if (S.mode === 'country') {
      L.push('国名は「' + first(r.country) + '」から始まる' + len(r.country) + '文字');
      L.push('写っているのは「' + r.place + '」');
    } else {
      L.push('国：' + (r.country || 'わからない'));
      if (S.mode === 'coord') L.push('近くの都市：' + r.city);
      else if (S.mode === 'city') L.push('都市名は「' + first(r.place) + '」から始まる' + len(r.place) + '文字');
      else L.push(r.clue ? '説明：' + r.clue : '名前は「' + first(r.place) + '」から始まる');
    }
    return L;
  }
  function renderHints() {
    const r = ROUNDS[S.round], L = hintList(r), box = $('hintbox'), b = $('btn-hint');
    box.innerHTML = ''; L.slice(0, hints).forEach((t, i) => { const p = document.createElement('p'); const k = document.createElement('b'); k.textContent = 'ヒント' + (i + 1); p.append(k, document.createTextNode(t)); box.appendChild(p); });
    box.classList.toggle('is-on', hints > 0);
    b.disabled = hints >= L.length;
    $('hint-label').textContent = hints >= L.length ? 'ヒントおわり' : 'ヒント −' + Math.round(HINT_CUT * 100) + '%';
  }
  function useHint() {
    if (S.phase !== 'guess' && S.phase !== 'intro') return;
    const L = hintList(ROUNDS[S.round]); if (hints >= L.length) return;
    hints++; sfx.tap(); FX.buzz(8); renderHints(); FX.replay($('hintbox').lastChild, 'a-rise');
  }

  /* ---------- プレイ ---------- */
  /* 都市・地名・座標では、拡大したときだけ道路や地名入りの地図（OpenStreetMap）を重ねる */
  let tiles = null, tilesOn = false, attr = null;
  function setTiles(on) {
    tilesOn = on;
    if (!tiles) {
      map.createPane('osm'); map.getPane('osm').style.zIndex = 350;
      tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { pane: 'osm', maxZoom: 19, opacity: 0 });
      attr = L.control.attribution({ prefix: false, position: 'topright' });
      map.on('zoom zoomend', fadeTiles);
    }
    map.setMaxZoom(on ? 18 : 7);
    fadeTiles();
  }
  function fadeTiles() {
    const z = map.getZoom(), k = tilesOn ? Math.max(0, Math.min(1, (z - 4.2) / 1.3)) : 0;
    if (k > 0 && !map.hasLayer(tiles)) { tiles.addTo(map); attr.addTo(map); attr.addAttribution('© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'); }
    if (k === 0 && map.hasLayer(tiles)) { map.removeLayer(tiles); attr.remove(); }
    tiles.setOpacity(k);
  }
  function ensureMap() {
    if (map) return;
    map = FX.createMap($('map'));
    map.setMinZoom(baseZoom());
    map.on('click', onMapClick);
  }
  function resetView(animate) {
    if (S.region === 'jp') map.fitBounds(JP.BOUNDS, { animate: !!animate, padding: [8, 8] });
    else map.setView([24, 12], baseZoom(), { animate: !!animate });
  }
  function clearRound() {
    roundLayers.forEach(l => { if (l.remove) l.remove(); else map.removeLayer(l); }); roundLayers = [];
    if (pinM) { map.removeLayer(pinM); pinM = null; }
    if (pickLayer) { map.removeLayer(pickLayer); pickLayer = null; }
  }
  let loading = false;
  function busyBtn(btn, labelEl, on, text) {
    btn.disabled = on; btn.classList.toggle('is-loading', on);
    if (text) labelEl.textContent = text;
  }
  /* 見つかったらバーを右端まで満たしてから次へ進む */
  async function finishLoad(btn) { btn.style.setProperty('--lw', getComputedStyle(btn, '::before').width); btn.classList.add('is-filled'); await wait(20); btn.classList.add('is-full'); await wait(230); btn.classList.remove('is-filled', 'is-full'); }
  async function startGame() {
    if (loading) return; loading = true;
    qGame++; Q = []; ROUNDS.length = 0;
    const btn = $('btn-go'), lbl = $('btn-go-label'), was = lbl.textContent;
    busyBtn(btn, lbl, true, '写真をさがしています…');
    try { ROUNDS[0] = await need(0); await finishLoad(btn); }
    catch (e) { busyBtn(btn, lbl, false, '通信できませんでした。もう一度'); loading = false; return; }
    need(1).catch(() => {});
    busyBtn(btn, lbl, false, was); loading = false;
    S.round = 0; S.total = 0; S.results = [];
    await go('play', async () => { measure(); ensureMap(); setupRound(); });
    runIntro();
  }
  function setupRound() {
    token++;
    const r = ROUNDS[S.round], m = modeOf(S.mode);
    S.phase = 'intro'; S.guess = null; S.picked = null;
    play.classList.remove('is-open', 'has-pin', 'is-result');
    $('rsheet').classList.remove('is-on', 'is-done'); $('peek').classList.remove('is-on');
    $('stamp').classList.remove('a-stamp', 'is-best'); $('rs-barfill').style.width = '0';
    $('rs-dist').textContent = '0'; $('rs-pts').textContent = '0';
    clearRound(); map.invalidateSize({ pan: false }); resetView(false);
    $('photo-img').src = r.img; $('thumb-img').src = r.img; $('peek-img').src = r.img;
    const cr = $('credit'); cr.textContent = ''; const ca = document.createElement('a');
    ca.href = r.page; ca.target = '_blank'; ca.rel = 'noopener'; ca.textContent = '写真: ' + r.credit + '（Wikimedia Commons）'; cr.appendChild(ca);
    setTiles(S.mode !== 'country'); JP.showBorders(map, S.region === 'jp');
    px = 50; updatePan(); zoomReset(); FX.replay($('photo'), 'is-settle');
    hints = 0; renderHints(); stopClock(); $('hud-time').textContent = '0:00'; $('hud-time').classList.remove('is-cut');
    $('panhint').classList.toggle('is-gone', S.round > 0);
    $('hud-mode').textContent = m.name; $('hud-no').textContent = S.round + 1; $('hud-score').textContent = fmt(S.total);
    document.querySelectorAll('#pips i').forEach((p, i) => { p.className = i < S.round ? 'is-done' : i === S.round ? 'is-now' : ''; });
    $('intro-sub').textContent = 'ROUND ' + (S.round + 1) + ' / 5'; $('intro-main').textContent = '第' + (S.round + 1) + '問'; $('intro-q').textContent = m.q;
    $('dock-hint').textContent = S.mode === 'country' ? (S.region === 'jp' ? '地図で都道府県をタップ' : '地図で国をタップ') : '地図をタップしてピンを刺す';
    $('btn-next-label').textContent = S.round === N - 1 ? '合計を見る' : 'つぎの写真へ';
    $('intro').classList.remove('is-out'); $('intro').classList.add('is-on');
  }
  async function runIntro() {
    const my = token, intro = $('intro');
    sfx.band();
    await wait(FX.reduced() ? 700 : 1500); if (my !== token) return;
    intro.classList.add('is-out');
    await wait(330); if (my !== token) return;
    intro.classList.remove('is-on', 'is-out');
    S.phase = 'guess'; startClock();
    if (S.round === 0) FX.replay($('dock'), 'is-nudge');
  }
  function openMap() {
    if (S.phase !== 'guess' || play.classList.contains('is-open')) return;
    sfx.open(); FX.buzz(8);
    $('dock').classList.remove('is-nudge');
    play.classList.add('is-open');
    if (!S.guess) setTimeout(() => { if (play.classList.contains('is-open') && !S.guess) { if (S.region === 'jp') map.flyToBounds(JP.BOUNDS, { duration: .7, padding: [8, 8] }); else map.flyTo([30, 12], baseZoom() + .5, { duration: .7 }); } }, 180);
  }
  function closeMap() {
    if (!play.classList.contains('is-open')) return;
    sfx.close(); play.classList.remove('is-open');
    if (!S.guess) resetView(true);
  }
  function onMapClick(e) {
    if (S.phase !== 'guess' || !play.classList.contains('is-open')) return;
    const jp = S.region === 'jp', slack = S.mode === 'country' ? 14 / Math.pow(2, map.getZoom()) : 0;
    const ll = e.latlng, hit = jp ? (JP.find(ll, slack) || (S.mode === 'country' ? null : FX.findCountry(ll, 0))) : FX.findCountry(ll, slack);
    if (S.mode === 'country' && !hit) {
      sfx.miss(); $('dock-hint').textContent = jp && FX.findCountry(ll, 0) ? '日本の中をタップ' : 'そこは海。陸をタップ';
      if (!play.classList.contains('has-pin')) FX.replay($('dock-hint'), 'a-shake-chip');
      return;
    }
    if (pinM) FX.pullPin(map, pinM);
    if (pickLayer) { map.removeLayer(pickLayer); pickLayer = null; }
    pinM = FX.dropPin(map, ll);
    S.guess = { lat: ll.lat, lng: ll.lng }; S.picked = hit;
    if (S.mode === 'country') pickLayer = FX.paintCountry(map, hit.feature, 'guess');
    const w = ll.wrap();
    $('dock-pick').innerHTML = S.mode === 'country'
      ? '<span>' + hit.name + '</span><small>タップで選びなおし</small>'
      : '<span>' + (hit ? hit.name : '海の上') + '</span><small>' + Math.abs(w.lat).toFixed(2) + '°' + (w.lat >= 0 ? 'N' : 'S') + ' ' + Math.abs(w.lng).toFixed(2) + '°' + (w.lng >= 0 ? 'E' : 'W') + '</small>';
    play.classList.add('has-pin');
  }
  async function confirmGuess() {
    if (S.phase !== 'guess' || !S.guess) return;
    S.phase = 'reveal'; const my = token;
    const r = ROUNDS[S.round], g = S.guess, ans = { lat: r.lat, lng: FX.nearLng(r.lng, g.lng) };
    stopClock();
    const km = FX.distanceKm(g, ans), hit = r.cid ? !!(S.picked && S.picked.id === r.cid) : km < 30, base5 = score(km, hit), base = base5 * 2, v = verdict(base5, hit), d = FX.formatDist(km);
    const secs = elapsed(), keep = keepRate(secs, hints), pts = base > 0 ? Math.max(1, Math.round(base * keep)) : 0;
    const cuts = []; if (timeCut(secs) > 0) cuts.push('時間 −' + Math.round(timeCut(secs) * 100) + '%'); if (hints) cuts.push('ヒント' + hints + '回 −' + Math.round(hints * HINT_CUT * 100) + '%');
    $('rs-cut').textContent = cuts.length && base > 0 ? '元の点 ' + fmt(base) + '　' + cuts.join('・') + (keep === KEEP_MIN ? '（減点は70%まで）' : '') : '';
    $('hintbox').classList.remove('is-on');
    sfx.select(); FX.buzz(12);
    $('rs-place').textContent = r.place; $('rs-where').textContent = [r.country, r.city].filter(Boolean).join('・');
    $('rs-unit').textContent = d.unit; $('stamp-text').textContent = v.t; $('stamp').classList.toggle('is-best', !!v.best);
    const clueText = (S.mode === 'country' && !hit && S.picked ? 'あなたの答えは' + S.picked.name + '。' : '') + (r.clue || '');
    $('rs-clue').innerHTML = ''; if (clueText) { const b = document.createElement('b'), sp = document.createElement('span'); b.textContent = 'メモ'; sp.textContent = clueText; $('rs-clue').append(b, sp); }
    E.stat(r.country, pts >= 2500);
    $('peek-cap').textContent = r.place + '（' + r.country + '）'; const pc = document.createElement('small'); pc.textContent = '写真: ' + r.credit; $('peek-cap').appendChild(pc);

    play.classList.remove('is-open', 'has-pin'); play.classList.add('is-result');
    await wait(30); map.invalidateSize({ pan: false });
    await wait(FX.reduced() ? 30 : 420); if (my !== token) return;

    const sheetH = $('rsheet').offsetHeight, bounds = L.latLngBounds([g.lat, g.lng], [ans.lat, ans.lng]);
    const moved = new Promise(res => { map.once('moveend', res); setTimeout(res, 1600); });
    map.flyToBounds(bounds, { paddingTopLeft: [56, 130], paddingBottomRight: [56, sheetH + 46], maxZoom: S.mode === 'coord' ? 13 : S.region === 'jp' ? (S.mode === 'country' ? 8 : 11) : 5.5, duration: FX.reduced() ? .01 : 1.05, easeLinearity: .2 });
    await moved; if (my !== token) return;

    if (S.mode === 'country' && r.cid) roundLayers.push(FX.paintCountry(map, (S.region === 'jp' ? JP.byId(r.cid) : FX.countryById(r.cid)).feature, 'answer'));
    roundLayers.push(FX.raiseFlag(map, [ans.lat, ans.lng]));
    await wait(360); if (my !== token) return;

    const chip = FX.distChip(map, [g.lat, g.lng]); roundLayers.push(chip.marker);
    const line = FX.drawLine(map, g, ans, { dur: 950, onProgress: (p, head, mid) => { chip.move(mid); if (d.unit === 'm') chip.set(Math.round(d.num * p), 'm'); else chip.set(d.num < 10 ? (Math.round(km * p * 10) / 10).toFixed(1) : Math.round(km * p).toLocaleString('en-US'), 'km'); } });
    roundLayers.push(line);
    await line.promise; if (my !== token) return;
    chip.set(d.num.toLocaleString('en-US'), d.unit);

    $('rsheet').classList.add('is-on'); sfx.open();
    await wait(380); if (my !== token) return;
    FX.replay($('stamp'), 'a-stamp'); setTimeout(() => { sfx.stamp(); FX.buzz(22); FX.replay($('rsheet'), 'a-thud'); }, 230);
    await wait(300); if (my !== token) return;
    FX.countUp($('rs-dist'), d.num, { dur: 800, tick: false, format: x => d.unit === 'km' && d.num < 10 ? (Math.round(x * 10) / 10).toFixed(1) : fmt(x) });
    await FX.countUp($('rs-pts'), pts, { dur: 1300, onUpdate: x => { $('rs-barfill').style.width = (x / MAXP * 100) + '%'; } });
    if (my !== token) return;
    if (pts >= 8000) sfx.fanfare(pts >= 9980 ? 2 : 1);
    S.results.push({ r, g, ans, km, pts, hit, hints, secs }); const from = S.total; S.total += pts;
    $('rsheet').classList.add('is-done');
    document.querySelectorAll('#pips i')[S.round].className = 'is-done';
    FX.countUp($('hud-score'), S.total, { from, dur: 600, tick: false });
    S.phase = 'result';
  }
  async function nextRound() {
    if (S.phase !== 'result') return;
    sfx.select();
    if (S.round < N - 1) {
      if (loading) return; loading = true;
      const btn = $('btn-next'), lbl = $('btn-next-label');
      busyBtn(btn, lbl, true, '写真をさがしています…');
      try { ROUNDS[S.round + 1] = await need(S.round + 1); await finishLoad(btn); }
      catch (e) { busyBtn(btn, lbl, false, '通信できませんでした。もう一度'); loading = false; return; }
      busyBtn(btn, lbl, false); loading = false;
      if (S.round + 2 < N) need(S.round + 2).catch(() => {});
      S.round++;
      await go('play', async () => { setupRound(); });
      runIntro();
    } else {
      await go('final', async () => { setupFinal(); });
      runFinal();
    }
  }
  function initPlay() {
    $('dock-open').onclick = openMap;
    $('dock-tab').onclick = closeMap;
    $('btn-confirm').onclick = confirmGuess;
    $('btn-next').onclick = nextRound;
    $('btn-quit').onclick = () => { sfx.tap(); stopClock(); token++; S.phase = 'idle'; go('title', refreshBest); };
    $('thumb').onclick = () => { sfx.tap(); $('peek').classList.add('is-on'); };
    $('peek-close').onclick = () => { sfx.tap(); $('peek').classList.remove('is-on'); };
    initPan();
    $('btn-hint').onclick = useHint;
  }

  /* ---------- 合計 ---------- */
  function setupFinal() {
    token++;
    const m = modeOf(S.mode);
    $('f-modeline').textContent = (S.region === 'jp' ? '日本・' : '') + m.name + (S.mode === 'coord' ? ' Lv' + S.level : '') + ' ・ 5 ROUNDS';
    $('f-total').textContent = '0'; $('f-best').textContent = '';
    $('f-rank').classList.remove('a-stamp', 'is-best');
    $('f-list').innerHTML = S.results.map((x, i) => { const d = FX.formatDist(x.km); return `<li><span class="n">${i + 1}</span><span class="p">${esc(x.r.place)}</span><span class="d">${d.num.toLocaleString('en-US')} ${d.unit}</span><span class="s">${fmt(x.pts)}</span><span class="b"><i data-w="${x.pts / MAXP * 100}"></i></span></li>`; }).join('');
    if (!fmap) { fmap = FX.createMap($('fmap')); }
    finalLayers.forEach(l => { if (l.remove) l.remove(); else fmap.removeLayer(l); }); finalLayers = [];
    fmap.invalidateSize({ pan: false });
    const z = Math.log2(appW() / 256); fmap.setMinZoom(z - 1);
    const pts = []; S.results.forEach(x => { pts.push([x.g.lat, x.g.lng], [x.ans.lat, x.ans.lng]); });
    fmap.fitBounds(L.latLngBounds(pts), { padding: [34, 34], maxZoom: S.region === 'jp' ? 8 : 4, animate: false });
  }
  async function runFinal() {
    const my = token;
    await wait(250);
    for (const x of S.results) {
      if (my !== token) return;
      finalLayers.push(FX.dropPin(fmap, [x.g.lat, x.g.lng], { small: true, silent: true }));
      sfx.tap();
      const line = FX.drawLine(fmap, x.g, x.ans, { dur: 420, thin: true, silent: true }); finalLayers.push(line);
      await line.promise;
      finalLayers.push(FX.raiseFlag(fmap, [x.ans.lat, x.ans.lng], { small: true, silent: true }));
      await wait(90);
    }
    if (my !== token) return;
    const rows = [...document.querySelectorAll('#f-list li')];
    rows.forEach((li, i) => setTimeout(() => { li.classList.add('is-in'); li.querySelector('.b i').style.width = li.querySelector('.b i').dataset.w + '%'; }, i * 110));
    await FX.countUp($('f-total'), S.total, { dur: 1700 });
    if (my !== token) return;
    const rk = rank(S.total); $('f-rank-text').textContent = rk.t; $('f-rank').classList.toggle('is-best', !!rk.best);
    FX.replay($('f-rank'), 'a-stamp'); setTimeout(() => { sfx.stamp(); FX.buzz(24); FX.replay(document.querySelector('.f-head'), 'a-thud'); }, 230);
    await wait(520); if (my !== token) return;
    sfx.fanfare(rk.lv);
    const prev = getBest();
    if (S.total > prev) { try { localStorage.setItem(bestKey(), S.total); } catch (e) {} $('f-best').textContent = prev ? 'ベスト更新。これまでは ' + fmt(prev) + ' 点' : 'このむずかしさで最初の記録'; }
    else $('f-best').textContent = 'ベストは ' + fmt(prev) + ' 点。あと ' + fmt(prev - S.total) + ' 点';
  }
  function initFinal() {
    $('btn-again').onclick = () => { sfx.select(); token++; startGame(); };
    $('btn-change').onclick = () => { sfx.tap(); token++; go('mode', enterMode); };
  }

  /* ---------- 起動 ---------- */
  measure(); initTitle(); initMode(); initPlay(); initFinal();
  window.DokoDemo = { S, hintsFor: hintList, go, startGame, openMap, confirmGuess, nextRound, click(lat, lng) { onMapClick({ latlng: L.latLng(lat, lng) }); } };
})();
