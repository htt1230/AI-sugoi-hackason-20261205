# AGENT_MAP — JUHACHI（十八番ミキサー）

カラオケのグループ用モック。十八番（自分の得意曲）を MusicBrainz で検索して登録し、グループ内で被らないようにする。
歌った曲をほかのメンバーが「フェーダー」で採点する。動かし方：`node server/index.mjs` → http://localhost:5180

## コンセプト（見た目の芯）
- 部屋 = ミキシング卓。メンバー = チャンネル（CH01, CH02…）。十八番 = チャンネルに貼るマスキングテープのラベル。
- 採点 = 縦フェーダーを上げて離す（0–100）。集計 = VU メーター。被り = 「混線」。
- 地は寒色近黒、文字は骨白、**色は ON AIR の赤（--live）1色だけ**＝「いま歌っている／自分／確定」。被りや警告は色を増やさず、斜線・取り消し線・点滅で示す。
- ラベルは等幅（JetBrains Mono）、本文は IBM Plex Sans JP。ベージュ・紫グラデ・ガラス風の乱用・意味のない粒子は禁止。
- スマホ縦持ちが主（幅 360〜430px）。PC でも中央 560px に収める。

## モジュール（features/<名前>/ = index.js + style.css。担当はそのフォルダだけ触る）
| 名前 | 役割 | タブ |
|---|---|---|
| room | 部屋を作る／入る（最初の画面）、DEMO 部屋 | なし |
| stage | 今歌っている曲・次の順番・フェーダー採点 | ① STAGE |
| juhachiban | 自分の十八番の検索・登録・被り判定 | ② MY 18 |
| board | みんなの十八番をミキシング卓として一覧、被り・同じ歌手の可視化 | ③ CONSOLE |
| records | 採点の履歴とランキング | ④ RANK |
| bg | 背景の常駐演出（等幅グリフで動く音の世界。歌唱中・採点で反応） | — |
| invite | 招待シート（QR・リンク・ホーム画面に追加の案内）。上の帯の部屋コードで `store.emit('invite:open', {code, link})` | — (overlay) |
| showtime | 全員の画面に出る演出（曲が終わったときの結果発表など） | — (overlay) |

機能の形（契約）：`export default { tab, order, label, key, css, ambient, overlay, mount(el, ctx) → { update(state), unmount() } }`（ambient=常駐。overlay: true なら body 直下の専用の箱 `.overlay--<名前>` に mount される）
- `ctx = { api, store, toast(msg), navigate(id), badge(id, on) }`
- `state = { room, me, meta }`（`store.state`）。room は SSE で自動更新され、そのたびに `update(state)` が呼ばれる。
- 一瞬の出来事は `store.emit('pulse', {kind, strength})` / `store.on('pulse', fn)`（背景が聞く）。kind: rated / start / claimed / taken / fader

## 共有ファイル（読むだけ。持ち主＝メイン。変えたいときは止まって依頼）
- `public/js/util.js`（esc・debounce・gsap()）、`public/js/api.js`（通信）、`public/js/store.js`（状態）、`public/js/selectors.js`（読み取り関数）、`public/js/app.js`（外枠）
- `public/css/tokens.css`（値）、`public/css/base.css`（部品：.btn .btn--live .field .chip .panel .label .label-ja .ch .ch--me .onair .num .tape .tape--v .tape--x .is-crossed .hair）
  - **`.label` は英字・数字だけ**（STAGE、AVG、CH）。和文の小見出しは `.label-ja`。名前や曲のラベルは `.tape`。
- `server/*`、`docs/CONTRACT.md`（API の形）、`features/registry.js`

## 大きさ
1ファイル 400行で注意。超えそうなら同じフォルダ内で分ける（例 `stage/fader.js`）。

## 公開
- 本番：https://juhachi.vercel.app （`vercel deploy --prod --yes` を yokoyama で）。API は `api/index.mjs` → `server/api.mjs`。保存先は Redis（環境変数 KV_REST_API_URL があれば）かファイル。
- 画面の更新は 1.5秒ごとのポーリング＋自分の操作の返事（api.js が room を store に渡す）。SSE は使わない。

## 確かめ方
`node server/index.mjs` を起動 → ブラウザで「見本の部屋 DEMO で試す」。2つ目のタブ（シークレット窓）で別の名前で同じ部屋に入ると、2人の操作を試せる。
