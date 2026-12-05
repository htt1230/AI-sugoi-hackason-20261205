// 発表用の見本の部屋 DEMO を作り直す（POST /api/demo/reset）。曲は手入力（mbid なし）でも動く。
// 保存は呼び出し側（server/api.mjs）が行う

const MEMBERS = ['はると', 'みお', 'そうた', 'りん'];
const GENRES = { 'あいみょん': ['j-pop', 'folk'], '高橋洋子': ['anime', 'j-pop'], 'YOASOBI': ['j-pop', 'electropop'], 'Official髭男dism': ['j-pop', 'pop rock'], 'LiSA': ['anime', 'j-rock'], "B'z": ['j-rock', 'hard rock'], 'King Gnu': ['j-pop', 'pop rock'], 'BUMP OF CHICKEN': ['j-rock', 'alternative rock'] };
const SONGS = [
  [0, 'マリーゴールド', 'あいみょん', 'f74d119b-6fb6-47aa-a1ee-34392fa047d3', '056b5510-8a14-4e35-b688-ceec5f3b2539'],
  [0, '残酷な天使のテーゼ', '高橋洋子'],
  [1, '夜に駆ける', 'YOASOBI'],
  [1, 'Pretender', 'Official髭男dism'],
  [2, '紅蓮華', 'LiSA'],
  [2, 'ultra soul', "B'z"],
  [3, '白日', 'King Gnu'],
  [3, '天体観測', 'BUMP OF CHICKEN'],
  [2, '群青', 'YOASOBI'],
  [0, '夜に駆ける', 'YOASOBI'],
  [3, 'マリーゴールド', 'あいみょん'],
];

export function resetDemo() {
  const now = Date.now();
  const members = {};
  const ids = MEMBERS.map((name, i) => {
    const id = `demo${i + 1}`;
    members[id] = { id, name, channel: i + 1, joinedAt: now - 3600e3 };
    return id;
  });
  const song = ([, title, artist, mbid = null, releaseId = null]) => ({ mbid, title, artist, artistMbid: null, releaseId, lengthMs: null, year: null, tags: GENRES[artist] || [] });
  const juhachiban = SONGS.map((s, i) => ({ id: `dj${i}`, memberId: ids[s[0]], ...song(s), level: [5, 4, 5, 3, 4, 5, 4, 2, 3, 3, 5][i] ?? 4, createdAt: now - 3000e3 + i }));
  const done = (i, singer, s, scores, mins) => ({
    id: `dp${i}`, memberId: ids[singer], song: song(s), state: 'done',
    createdAt: now - mins * 60e3, startedAt: now - mins * 60e3, endedAt: now - (mins - 4) * 60e3,
    ratings: Object.fromEntries(scores.map(([who, score, tags]) => [ids[who], { score, tags, comment: '', at: now - (mins - 4) * 60e3 }])),
  });
  const performances = [
    done(1, 1, SONGS[2], [[0, 82, ['声量']], [2, 88, ['エモい']], [3, 76, []]], 40),
    done(2, 2, SONGS[5], [[0, 95, ['盛り上げ', '笑った']], [1, 91, ['盛り上げ']], [3, 97, ['鳥肌']]], 34),
    done(3, 3, SONGS[6], [[0, 72, ['音程']], [1, 84, ['エモい']], [2, 69, []]], 28),
    { id: 'dp4', memberId: ids[0], song: song(SONGS[0]), state: 'queued', createdAt: now - 5e3, startedAt: null, endedAt: null, ratings: {} },
    { id: 'dp5', memberId: ids[1], song: song(SONGS[3]), state: 'queued', createdAt: now - 4e3, startedAt: null, endedAt: null, ratings: {} },
  ];
  const room = { code: 'DEMO', name: '金曜の二次会', createdAt: now - 3600e3, members, juhachiban, performances };


  return room;
}
