/* 日本版で使う都道府県の形（data/japan.js、日本版を選んだときだけ読み込む）と、地点→都道府県の判定 */
(function () {
  const NAMES = ['', '北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県', '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県', '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県', '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県', '鳥取県', '島根県', '岡山県', '広島県', '山口県', '徳島県', '香川県', '愛媛県', '高知県', '福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県'];
  const REGION = n => n === 1 ? '北海道' : n <= 7 ? '東北地方' : n <= 14 ? '関東地方' : n <= 23 ? '中部地方' : n <= 30 ? '近畿地方' : n <= 35 ? '中国地方' : n <= 39 ? '四国地方' : '九州・沖縄地方';
  const BOUNDS = [[30.6, 128.8], [45.6, 146.2]];
  let ready = null, idx = null, borders = null;
  function load() {
    if (window.DOKO_JAPAN) return Promise.resolve();
    return ready || (ready = new Promise((ok, ng) => { const s = document.createElement('script'); s.src = 'data/japan.js?v=2'; s.onload = ok; s.onerror = () => { ready = null; ng(new Error('japan data')); }; document.head.appendChild(s); }));
  }
  function index() {
    if (idx) return idx;
    idx = window.DOKO_JAPAN.features.map(f => {
      let x0 = 999, x1 = -999, y0 = 99, y1 = -99;
      for (const p of f.geometry.coordinates) for (const c of (p[0] || [])) { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); }
      return { f, x0, x1, y0, y1 };
    });
    return idx;
  }
  function inRing(x, y, r) { let o = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) o = !o; } return o; }
  function hit(x, y) {
    for (const w of index()) {
      if (x < w.x0 || x > w.x1 || y < w.y0 || y > w.y1) continue;
      for (const p of w.f.geometry.coordinates) if (p[0] && inRing(x, y, p[0])) return w.f;
    }
    return null;
  }
  const as = f => f && { id: f.id, name: NAMES[+f.id], region: REGION(+f.id), feature: f };
  /* その地点の都道府県。slack（度）で海岸のすぐ外も拾う */
  function find(ll, slack) {
    if (!window.DOKO_JAPAN) return null;
    let f = hit(ll.lng, ll.lat);
    if (!f && slack) for (const k of [.5, 1]) { for (let a = 0; a < 8 && !f; a++) f = hit(ll.lng + Math.cos(a * Math.PI / 4) * slack * k, ll.lat + Math.sin(a * Math.PI / 4) * slack * k); if (f) break; }
    return as(f);
  }
  /* となりの都道府県（境目の点を共有しているもの） */
  let nb = null;
  function neighbors(id) {
    if (!nb) {
      const at = new Map(); nb = {};
      for (const f of window.DOKO_JAPAN.features) for (const p of f.geometry.coordinates) for (const c of (p[0] || [])) { const k = c[0] + ',' + c[1]; if (!at.has(k)) at.set(k, new Set()); at.get(k).add(f.id); }
      for (const s of at.values()) if (s.size > 1) for (const x of s) for (const y of s) if (x !== y) (nb[x] = nb[x] || new Set()).add(y);
    }
    return [...(nb[id] || [])].sort().map(x => NAMES[+x]);
  }
  const byId = id => { const w = index().find(w => w.f.id === id); return as(w && w.f); };
  /* 都道府県の境目を地図に描く（on=false で消す） */
  function showBorders(map, on) {
    if (on && !borders && window.DOKO_JAPAN) {
      const cs = getComputedStyle(document.documentElement);
      borders = L.geoJSON(window.DOKO_JAPAN, { renderer: map.options.renderer, interactive: false, style: { fill: false, color: cs.getPropertyValue('--paper-3').trim() || '#c9bfa9', weight: 1.4, opacity: 1 } });
    }
    if (!borders) return;
    if (on && !map.hasLayer(borders)) borders.addTo(map);
    if (!on && map.hasLayer(borders)) map.removeLayer(borders);
  }
  window.DokoJP = { load, find, byId, neighbors, showBorders, BOUNDS, NAMES, REGION };
})();
