# ここドコ？ 写真で世界あてクイズ

1枚の写真から世界のどこかを当てるブラウザゲーム（スマホ向け・一人プレイ）。

- `js/config.js` ゲームの名前（ここ1か所で変える）
- `js/engine.js` 出題・写真取得（画面に依存しない）
- `js/app.js` 画面の流れと採点
- `js/fx.js` 動きの部品（ピン、旗、線、数え上げ、効果音）
- `css/tokens.css` 色・書体・動きの変数／`css/motion.css` 動き／`css/app.css` 画面
- `data/` 国の形（Natural Earth 1:50m、world-atlas 由来）と日本語の国名
- `vendor/` Leaflet 1.9.4

## 写真・データの出所
- 写真：Wikimedia Commons（各写真に撮影者とライセンスを表示し、元ページへリンク）
- 名所・都市データ：Wikidata（CC0）
- 地図：© OpenStreetMap contributors（tile.openstreetmap.org、タイル利用規約に従い通常の閲覧のみ）

## むずかしさ
| モード | 出題 | 答え方 |
|---|---|---|
| 国 | 厳選した有名名所（約140件）の写真 | 地図で国をタップ。国が合えば5000点 |
| 都市 | 世界の大都市（Wikidataで言語版150以上）の写真 | ピン。近いほど高得点 |
| 地名 | 世界遺産・観光名所の写真 | ピン |
| 座標 Lv1〜5 | 位置情報つき写真（大都市→中都市→地方の町→郊外20km→40km以上） | ピン。拡大するとOpenStreetMapの道路地図が重なる |
