# ドコピン（仮称）見た目と動きの見本：組み込みメモ

仕組み側（出題・採点・写真取得）にこのデザインを着せるためのメモ。

## ファイル
- `css/tokens.css` 色・書体・角丸・動きの長さと加減速（CSS変数）。ここだけ変えれば全体が変わる。
- `css/motion.css` キーフレームと、付けるだけで動くクラス（`.a-rise` `.a-stamp` `.a-pop` など）。
- `css/app.css` 画面の作り。クラス名は画面ごとの接頭辞（`t-` タイトル、`m-` むずかしさ、`hud` `dock` `rsheet` プレイ、`f-` 合計）。
- `js/fx.js` 動きの部品 `window.DokoFX`。画面の流れに依存しないので、そのまま持っていける。
- `js/app.js` 見本用の画面の流れ。`ROUNDS`（仮の5問）と `score()` を本物に差し替える場所。
- `data/world.js` `data/names-ja.js` 国の形（Natural Earth 1:50m、world-atlas 由来）と日本語の国名。

- `vendor/leaflet.*` Leaflet 1.9.4。

## DokoFX の主な部品
- `createMap(el)` 青い海と生成りの陸の地図（タイルなし、Leaflet）。世界を左右に3枚並べてあり、太平洋をまたいで動かせる。
- `dropPin(map, latlng)` / `pullPin(map, marker)` ピンを落とす・抜く（音と振動つき）。
- `raiseFlag(map, latlng)` 正解の旗。
- `drawLine(map, a, b, {dur, onProgress})` 最短の道すじで線が伸びる。`.promise` で完了を待てる。
- `distChip(map, latlng)` 線の上の距離札。
- `countUp(el, to, {dur, onUpdate})` 数え上げ。
- `wipe(el, swapFn)` 画面の切りかえ幕。
- `findCountry(latlng, slack)` / `countryById(id)` / `paintCountry(map, feature, 'guess'|'answer')` 国あて用。
- `sfx.*` 合成の効果音（音声ファイルなし）。`sfx.toggle()` で入切。
- `distanceKm` `formatDist` `nearLng` `arcPoints` 距離と線の計算。

## 1問の流れ（app.js の confirmGuess が手本）
1. `.s-play` に `is-open`（地図をひらく）→ `has-pin`（決定ボタンが出る）→ `is-result`（地図が全面になる）とクラスを付け替えるだけで動く。
2. 決定後は 地図の移動 → 旗 → 線と距離 → シート → はんこ → 数え上げ の順。

## 本番に入れるときの注意
- この見本の地図は国の形だけ。座標モードで1km単位まで詰めるには、拡大時だけ OpenStreetMap 系のタイルを重ねる必要がある（ズーム6以上で切り替えるのが手軽）。
- 写真は横長が多いので、縦持ちでは全面表示にして左右になぞって見回す方式にした（`.photo` の `--px`）。写真の縦横比は `ROUNDS[].ratio` に入れる。
- 写真の出典表示の置き場所は `.credit`（左下）。
- 書体 Dela Gothic One は画数の多い漢字がつぶれる。ロゴ、かなの見出し、はんこだけに使い、地名は `--font-head`（Zen Kaku Gothic New 900）。
- 「ドコピン」は仮称。商標は未確認。
