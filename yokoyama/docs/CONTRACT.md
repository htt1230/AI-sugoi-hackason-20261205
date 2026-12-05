# API の契約（変えるのはメインだけ）

## データの形
```
Song   = { mbid|null, title, artist, artistMbid|null, releaseId|null, releaseTitle|null, lengthMs|null, year|null, tags[] }
Member = { id, name, channel(1..), joinedAt }
Room   = { code, name, createdAt, updatedAt,
           members: { [id]: Member },
           juhachiban: [ { id, memberId, ...Song, createdAt } ],
           performances: [ { id, memberId, song: Song, state: 'queued'|'singing'|'done'|'skipped',
                             createdAt, startedAt, endedAt,
                             ratings: { [raterMemberId]: { score 0-100, tags[], comment, at } },
                             cheers?: { [memberId]: 回数 } } ] }
```

## エンドポイント（public/js/api.js にすべて関数がある）
| 関数 | 中身 | 失敗 |
|---|---|---|
| `api.search(q, artist)` | MusicBrainz の曲検索 → `{items: Song+{releaseTitle, score}[]}`（1秒1回に絞っているので連打しない。入力は 500ms 程度待ってから） | 502 upstream |
| `api.createRoom(roomName, memberName)` / `api.joinRoom(code, memberName)` | → `{room, me}`。同じ名前で入り直すと同じ人 | 404 room_not_found |
| `api.resetDemo()` | 見本の部屋 DEMO を作り直す | |
| `api.claim(code, memberId, song)` | 十八番に登録 → `{entry}` | 409 `taken`（`body.by`=持ち主の Member, `body.entry`）、409 `already_mine`、409 `limit`（`body.max`=5） |
| `api.unclaim(code, memberId, entryId)` | 自分の十八番を外す | 404 |
| `api.enqueue(code, memberId, song)` | 歌う順番に入れる（十八番以外の曲でも可） → `{performance}` | |
| `api.setState(code, memberId, perfId, state)` | queued→singing/skipped、singing→done/skipped。singing にすると前の曲は done になる | 409 bad_transition |
| `api.rate(code, memberId, perfId, {score, tags, comment})` | 採点（0–100、tags は `state.meta.ratingTags` から最大3つ）。同じ人は上書き | 409 `self_rating`、409 `not_rateable`（queued の曲） |
| `api.cheer(code, memberId, perfId, n)` | 歌っている曲に拍手（何回でも、n 回分まとめて可）。届くと store が `pulse {kind:'cheer'}` を出す | 409 not_singing |
| `api.events(code)` | SSE。store.js が使う（機能からは使わない） | |
| `coverUrl(releaseId, size)` | ジャケット画像の URL。無い曲もあるので `onerror` で隠す | |

採点できるのは singing と done の曲。だれが操作しても（本人以外でも）歌う状態は進められる（カラオケのリモコンを回す感覚）。

十八番の `tags` は、登録時に artistMbid があればサーバーが MusicBrainz から歌手のジャンル（最大3つ）を後から足す（数秒後に SSE で届く）。
