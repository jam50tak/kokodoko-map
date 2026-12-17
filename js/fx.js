/* DokoFX：動きと手触りの部品。画面の流れ（app.js）とは切り離してあり、
   本番の仕組み側からそのまま呼べる。依存は Leaflet と tokens.css / motion.css だけ。 */
(function () {
  'use strict';
  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const easeOutExpo = t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
  const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
  const easeInOut = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  /* ---------- 音（合成。ファイルなし） ---------- */
  const sfx = (() => {
    let ctx = null, on = true;
    try { on = localStorage.getItem('dokopin.sound') !== 'off'; } catch (e) {}
    function ac() {
      if (!on) return null;
      try {
        if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === 'suspended') ctx.resume();
      } catch (e) { return null; }
      return ctx;
    }
    function tone(f0, f1, dur, type, gain, delay) {
      const c = ac(); if (!c) return;
      const t = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + .008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + .03);
    }
    function noise(dur, gain, f0, f1, delay) {
      const c = ac(); if (!c) return;
      const t = c.currentTime + (delay || 0), n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = buf; f.type = 'bandpass'; f.Q.value = .8; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(c.destination); s.start(t);
    }
    return {
      get on() { return on; },
      toggle() { on = !on; try { localStorage.setItem('dokopin.sound', on ? 'on' : 'off'); } catch (e) {} if (on) this.tap(); return on; },
      tap() { tone(660, 520, .06, 'triangle', .06); },
      select() { tone(420, 640, .09, 'triangle', .07); },
      open() { noise(.16, .05, 500, 2400); tone(300, 520, .12, 'sine', .05); },
      close() { noise(.14, .04, 2200, 500); },
      drop() { tone(190, 70, .2, 'sine', .32); noise(.05, .1, 1800, 600); },
      pull() { tone(300, 520, .07, 'sine', .05); },
      flag() { tone(784, 784, .09, 'triangle', .08); tone(1175, 1175, .16, 'triangle', .08, .08); },
      line() { tone(240, 880, .85, 'sine', .035); },
      tick() { tone(1500, 1300, .018, 'square', .012); },
      stamp() { tone(120, 50, .22, 'sine', .4); noise(.06, .16, 900, 300); },
      swoosh() { noise(.32, .06, 300, 3200); },
      band() { noise(.2, .05, 2400, 600); tone(330, 330, .1, 'triangle', .05, .05); },
      miss() { tone(220, 160, .16, 'sawtooth', .04); },
      fanfare(level) {
        const notes = level >= 3 ? [523, 659, 784, 1047, 1319] : level === 2 ? [523, 659, 784, 1047] : level === 1 ? [523, 659, 784] : [392, 349];
        notes.forEach((f, i) => tone(f, f, i === notes.length - 1 ? .5 : .14, 'triangle', .09, i * .11));
      },
    };
  })();

  function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }

  /* ---------- 数え上げ ---------- */
  function countUp(el, to, opt) {
    opt = opt || {};
    const from = opt.from || 0, dur = reduced() ? 1 : (opt.dur || 1300), fmt = opt.format || (v => Math.round(v).toLocaleString('en-US'));
    const ease = opt.ease || easeOutExpo;
    return new Promise(resolve => {
      const t0 = performance.now(); let lastTick = 0;
      (function frame(now) {
        const p = Math.max(0, Math.min(1, (now - t0) / dur)), v = from + (to - from) * ease(p);
        el.textContent = fmt(v);
        if (opt.onUpdate) opt.onUpdate(v, p);
        if (opt.tick !== false && now - lastTick > 55 && p < 1) { sfx.tick(); lastTick = now; }
        if (p < 1) requestAnimationFrame(frame);
        else {
          el.textContent = fmt(to);
          if (opt.pop !== false) { el.classList.remove('a-pop'); void el.offsetWidth; el.classList.add('a-pop'); }
          resolve();
        }
      })(t0);
    });
  }

  /* ---------- 画面の切りかえ幕 ---------- */
  async function wipe(el, swap) {
    el.classList.add('is-cover'); sfx.swoosh();
    await wait(reduced() ? 20 : 390);
    await swap();
    el.classList.remove('is-cover'); el.classList.add('is-reveal');
    await wait(reduced() ? 20 : 400);
    el.classList.remove('is-reveal');
  }

  /* ---------- 距離と線 ---------- */
  const R = 6371.0088, rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
  function distanceKm(a, b) {
    const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function formatDist(km) {
    if (km < 1) return { num: Math.round(km * 1000), unit: 'm' };
    if (km < 10) return { num: Math.round(km * 10) / 10, unit: 'km' };
    return { num: Math.round(km), unit: 'km' };
  }
  /* 経度を a に近い側の世界へ寄せる（太平洋をまたぐ線を最短で引くため） */
  function nearLng(lng, refLng) { return lng + 360 * Math.round((refLng - lng) / 360); }
  /* 大圏コース（地球上の最短の道すじ）を n 分割した点列。経度は連続にしてある */
  function arcPoints(a, b, n) {
    n = n || 72;
    const f1 = rad(a.lat), l1 = rad(a.lng), f2 = rad(b.lat), l2 = rad(b.lng);
    const d = 2 * Math.asin(Math.sqrt(Math.sin((f2 - f1) / 2) ** 2 + Math.cos(f1) * Math.cos(f2) * Math.sin((l2 - l1) / 2) ** 2));
    if (d < 1e-6) return [[a.lat, a.lng], [b.lat, b.lng]];
    const pts = []; let prev = a.lng;
    for (let i = 0; i <= n; i++) {
      const f = i / n, A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
      const x = A * Math.cos(f1) * Math.cos(l1) + B * Math.cos(f2) * Math.cos(l2);
      const y = A * Math.cos(f1) * Math.sin(l1) + B * Math.cos(f2) * Math.sin(l2);
      const z = A * Math.sin(f1) + B * Math.sin(f2);
      const lat = deg(Math.atan2(z, Math.sqrt(x * x + y * y)));
      const lng = nearLng(deg(Math.atan2(y, x)), prev); prev = lng;
      pts.push([lat, lng]);
    }
    return pts;
  }

  /* ---------- 地図（テーマつきの素の Leaflet） ---------- */
  let worldIndex = null;
  function indexWorld() {
    if (worldIndex) return worldIndex;
    worldIndex = window.DOKO_WORLD.features.map(f => {
      let x0 = 180, x1 = -180, y0 = 90, y1 = -90;
      for (const poly of f.geometry.coordinates) for (const c of poly[0]) { if (c[0] < x0) x0 = c[0]; if (c[0] > x1) x1 = c[0]; if (c[1] < y0) y0 = c[1]; if (c[1] > y1) y1 = c[1]; }
      return { f, x0, x1, y0, y1 };
    });
    return worldIndex;
  }
  function inRing(x, y, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function hitTest(x, y) {
    for (const w of indexWorld()) {
      if (y < w.y0 || y > w.y1) continue;
      for (const xx of [x, x + 360, x - 360]) {
        if (xx < w.x0 || xx > w.x1) continue;
        for (const poly of w.f.geometry.coordinates) {
          if (!inRing(xx, y, poly[0])) continue;
          let hole = false;
          for (let k = 1; k < poly.length; k++) if (inRing(xx, y, poly[k])) { hole = true; break; }
          if (!hole) return w.f;
        }
      }
    }
    return null;
  }
  const asCountry = f => f && { id: f.id, name: (window.DOKO_NAMES || {})[f.id] || f.properties.name, feature: f };
  /* その地点の国。海なら null。返り値 { id, name, feature }。
     slack（度）を渡すと、海岸や小さな島のすぐ外をタップしても近くの国を拾う */
  function findCountry(latlng, slack) {
    const x = ((latlng.lng + 540) % 360 + 360) % 360 - 180, y = latlng.lat;
    let f = hitTest(x, y);
    if (!f && slack) {
      for (const k of [.5, 1]) {
        for (let a = 0; a < 8 && !f; a++) f = hitTest(x + Math.cos(a * Math.PI / 4) * slack * k / Math.max(.2, Math.cos(y * Math.PI / 180)), y + Math.sin(a * Math.PI / 4) * slack * k);
        if (f) break;
      }
    }
    return asCountry(f);
  }
  function countryById(id) { const w = indexWorld().find(w => w.f.id === id); return asCountry(w && w.f); }
  function shifted(feature, dx) {
    if (!dx) return feature;
    return { type: 'Feature', id: feature.id, properties: feature.properties, geometry: { type: 'MultiPolygon', coordinates: feature.geometry.coordinates.map(p => p.map(r => r.map(c => [c[0] + dx, c[1]]))) } };
  }
  function createMap(el, opt) {
    opt = opt || {};
    const map = L.map(el, {
      zoomControl: false, attributionControl: false, zoomSnap: 0, zoomDelta: .75, wheelPxPerZoomLevel: 90,
      minZoom: 0, maxZoom: 7, maxBounds: [[-64, -420], [85, 420]], maxBoundsViscosity: .9, worldCopyJump: false,
      inertiaDeceleration: 2400, bounceAtZoomLimits: false, fadeAnimation: false,
    });
    /* 陸と海は一番下の層。上に道路地図（タイル）を重ねられるようにしてある */
    map.createPane('land').style.zIndex = 300;
    const base = L.canvas({ padding: .5, pane: 'land' });
    map.options.renderer = base;
    const paper = css('--paper'), border = css('--paper-3');
    const grat = [];
    for (let lng = -540; lng <= 540; lng += 30) grat.push([[-64, lng], [85, lng]]);
    for (let lat = -60; lat <= 60; lat += 30) grat.push([[lat, -540], [lat, 540]]);
    L.polyline(grat, { renderer: base, color: paper, opacity: .14, weight: 1, interactive: false }).addTo(map);
    const style = { renderer: base, interactive: false, fillColor: paper, fillOpacity: 1, color: border, weight: 1, smoothFactor: 1.2 };
    for (const dx of [0, -360, 360]) {
      L.geoJSON({ type: 'FeatureCollection', features: window.DOKO_WORLD.features.map(f => shifted(f, dx)) }, { style: () => style }).addTo(map);
    }
    map._dokoOverlay = L.svg({ padding: .5 }).addTo(map);
    return map;
  }
  /* 国をぬる。dx は世界の複製ぶんのずらし（経度 ±360） */
  function paintCountry(map, feature, kind, aroundLng) {
    const c = kind === 'answer' ? css('--sun') : css('--pin');
    const g = L.layerGroup().addTo(map);
    for (const dx of [0, -360, 360]) {
      L.geoJSON(shifted(feature, dx), { renderer: map._dokoOverlay, interactive: false, style: { fillColor: c, fillOpacity: kind === 'answer' ? .5 : .45, color: css('--ink'), weight: 2 } }).addTo(g);
    }
    return g;
  }

  /* ---------- ピン・旗 ---------- */
  const PIN_SVG = '<svg class="pin-body" viewBox="0 0 34 46"><path d="M17 1.500C8.400 1.500 1.500 8.300 1.500 16.800 1.500 27.700 17 44 17 44s15.500-16.300 15.500-27.200C32.500 8.300 25.600 1.500 17 1.500z" fill="#f2431d" stroke="#15120f" stroke-width="2.500"/><circle cx="17" cy="16.500" r="5.500" fill="#f4efe4" stroke="#15120f" stroke-width="2.500"/></svg>';
  const FLAG_SVG = '<svg class="flag-body" viewBox="0 0 44 52"><path class="flag-cloth" d="M6 4l34 10L6 26z" fill="#ffd131" stroke="#15120f" stroke-width="3" stroke-linejoin="round"/><path d="M6 3v45" stroke="#15120f" stroke-width="4" stroke-linecap="round"/><circle cx="6" cy="48" r="4" fill="#ffd131" stroke="#15120f" stroke-width="2.500"/></svg>';
  function pinHTML(cls) { return '<div class="pin ' + (cls || '') + '"><i class="pin-shadow"></i><i class="pin-ring"></i>' + PIN_SVG + '</div>'; }
  function flagHTML(cls) { return '<div class="flag ' + (cls || '') + '"><i class="flag-ring"></i>' + FLAG_SVG + '</div>'; }
  const icon = html => L.divIcon({ className: '', html, iconSize: [0, 0] });

  /* ピンを落とす。着地の瞬間に音と振動 */
  function dropPin(map, latlng, opt) {
    opt = opt || {};
    const m = L.marker(latlng, { icon: icon(pinHTML('is-drop' + (opt.small ? ' is-small' : ''))), interactive: false, keyboard: false }).addTo(map);
    if (!opt.silent) setTimeout(() => { sfx.drop(); buzz(14); }, reduced() ? 0 : 270);
    return m;
  }
  /* ピンを抜く（刺しなおし用） */
  function pullPin(map, marker) {
    const el = marker.getElement() && marker.getElement().querySelector('.pin');
    if (el) { el.classList.remove('is-drop'); el.classList.add('is-pull'); }
    setTimeout(() => map.removeLayer(marker), 200);
  }
  function raiseFlag(map, latlng, opt) {
    opt = opt || {};
    const m = L.marker(latlng, { icon: icon(flagHTML('is-rise' + (opt.small ? ' is-small' : ''))), interactive: false, keyboard: false, zIndexOffset: 500 }).addTo(map);
    if (!opt.silent) { sfx.flag(); buzz(10); }
    return m;
  }

  /* 線を a から b へ伸ばす。onProgress(0..1, 先端の座標, 引き終えた部分の中点) */
  function drawLine(map, a, b, opt) {
    opt = opt || {};
    const pts = arcPoints(a, b, 72), dur = reduced() ? 1 : (opt.dur || 900);
    const casing = L.polyline([], { renderer: map._dokoOverlay, color: css('--ink'), weight: opt.thin ? 5 : 7, lineCap: 'round', interactive: false }).addTo(map);
    const inner = L.polyline([], { renderer: map._dokoOverlay, color: css('--sun'), weight: opt.thin ? 2 : 3, lineCap: 'round', interactive: false }).addTo(map);
    const group = L.layerGroup([casing, inner]);
    const at = p => {
      const x = p * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(x)), f = x - i;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
    };
    const promise = new Promise(resolve => {
      const t0 = performance.now();
      if (!opt.silent) sfx.line();
      (function frame(now) {
        const p = Math.max(0, Math.min(1, (now - t0) / dur)), e = easeInOut(p);
        const x = e * (pts.length - 1), i = Math.floor(x), part = pts.slice(0, i + 1); part.push(at(e));
        casing.setLatLngs(part); inner.setLatLngs(part);
        if (opt.onProgress) opt.onProgress(e, at(e), at(e / 2));
        if (p < 1) requestAnimationFrame(frame); else resolve();
      })(t0);
    });
    return { promise, layers: [casing, inner], points: pts, remove() { map.removeLayer(casing); map.removeLayer(inner); } };
  }
  function distChip(map, latlng) {
    const m = L.marker(latlng, { icon: icon('<div class="distchip"><b>0</b><i>km</i></div>'), interactive: false, keyboard: false, zIndexOffset: 800 }).addTo(map);
    const el = () => m.getElement();
    return { marker: m, set(num, unit) { const e = el(); if (e) { e.querySelector('b').textContent = num; e.querySelector('i').textContent = unit; } }, move(ll) { m.setLatLng(ll); } };
  }

  function replay(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

  window.DokoFX = { sfx, buzz, wait, reduced, countUp, wipe, distanceKm, formatDist, nearLng, arcPoints, findCountry, countryById, createMap, paintCountry, pinHTML, flagHTML, dropPin, pullPin, raiseFlag, drawLine, distChip, replay, easeOutCubic, easeOutExpo };
})();
