# AGENT_MAP — オレウタ（旧 JUHACHI）

カラオケのグループ用モック。十八番（自分の得意曲）を MusicBrainz で検索して登録し、グループ内で被らないようにする。
歌った曲をほかのメンバーが「フェーダー」で採点する。動かし方：`node server/index.mjs` → http://localhost:5180

## コンセプト（2026-12-05 15:00 以降の版）
- アプリ名「オレウタ」。推し曲（旧「十八番」）をグループで共有する。同じ曲を複数人が登録してよく、「どれくらい歌える？」(level 1..5) がいちばん高い人がその曲の「オレウタ」（同率は全員）。歌ったらみんなで採点（0–100）。
- 見た目は iOS の標準の部品（参考：相方と合意した TempUploader、iOS 27 の Liquid Glass は参考程度）。灰の地・白いカード（角丸 10）・緑の主ボタン（画面に1つ）・青の文字ボタン・セグメント・シート・浮いたすりガラスのタブ。
- ORINETO の UI の決まり：アイコンは lucide に統一（util.js の icon / iconTile、名前は js/icons.js、線 1.75、16/20/24）、余白は 4 の倍数、押せる所は 44 以上、動きは 200〜300ms ease-out、見出しは短い名詞、説明は です・ます で短く・感嘆符なし、絵文字アイコン禁止、同じ形のカードの羅列にしない。
- 色は tokens.css の --sys-* だけ（ダークモードで切り替わる）。前の版の暗い卓・等幅グリフ・テープは使わない。

## モジュール（features/<名前>/ = index.js + style.css。担当はそのフォルダだけ触る）
| 名前 | 役割 | タブ |
|---|---|---|
| room | 部屋を作る／入る（最初の画面）、DEMO 部屋 | なし |
| stage | 今歌っている曲・採点のスライダー・拍手・順番・ルーレット | ① ステージ |
| juhachiban | 自分の推し曲の検索・登録・オレウタの表示 | ② 推し曲 |
| board | メンバーの一覧と詳細、オレウタ争い・同じ歌手・ジャンル | ③ みんな |
| records | ランキング・オレウタ王・履歴 | ④ 記録 |
| profile | 自分のシート（名前の変更・最近の部屋・部屋を出る）。上の帯の自分のアイコンで `store.emit('profile:open')` | — (overlay) |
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
- 本番：https://oreuta.vercel.app （旧 juhachi.vercel.app も同じ版。デプロイ後に `vercel alias set <URL> oreuta.vercel.app` で向け直す。`vercel deploy --prod --yes` を yokoyama で）。API は `api/index.mjs` → `server/api.mjs`。保存先は Redis（環境変数 KV_REST_API_URL があれば）かファイル。
- 画面の更新は 1.5秒ごとのポーリング＋自分の操作の返事（api.js が room を store に渡す）。SSE は使わない。

## 確かめ方
`node server/index.mjs` を起動 → ブラウザで「見本の部屋 DEMO で試す」。2つ目のタブ（シークレット窓）で別の名前で同じ部屋に入ると、2人の操作を試せる。
