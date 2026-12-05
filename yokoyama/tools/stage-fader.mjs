// stage のフェーダー確認：node tools/stage-fader.mjs [出力フォルダ]
// DEMO を作り直し、dp4（はると）を歌唱中にして、みおの視点でフェーダーを掴んで上げ→離す。はるとの視点（みんなのフェーダー）も撮る。
import { chromium } from 'playwright-core';
const dir = process.argv[2] || 'shots';
const base = 'http://localhost:5180';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const errors = [];
async function open(name) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: false });
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${name}: ${e}`));
  await page.goto(base + '/');
  await page.evaluate(async (name) => {
    localStorage.clear();
    const r = await fetch('/api/rooms/DEMO/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ memberName: name }) }).then((x) => x.json());
    localStorage.setItem('juhachi.session', JSON.stringify({ code: 'DEMO', memberId: r.me.id, name }));
  }, name);
  await page.goto(base + '/?room=DEMO');
  await page.waitForTimeout(700);
  return page;
}
const post = (page, path, body) => page.evaluate(([p, b]) => fetch(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.status), [path, body]);

const boot = await browser.newPage();
await boot.goto(base + '/');
await boot.evaluate(() => fetch('/api/demo/reset', { method: 'POST' }));
await post(boot, '/api/rooms/DEMO/performances/dp4/state', { memberId: 'demo2', state: 'singing' });

const singer = await open('はると');
const mio = await open('みお');
await mio.waitForTimeout(900);
await mio.screenshot({ path: `${dir}/stage-listen-0.png` });

// フェーダーを掴んで上げる
const box = await mio.locator('.fd').boundingBox();
const yOf = (v) => box.y + ((300 - v * 2.8) / 320) * box.height;
const x = box.x + (56 / 132) * box.width;
await mio.mouse.move(x, yOf(0));
await mio.mouse.down();
for (let v = 0; v <= 93; v += 3) { await mio.mouse.move(x, yOf(v)); await mio.waitForTimeout(16); }
await mio.waitForTimeout(500);
await mio.screenshot({ path: `${dir}/stage-listen-drag.png` });
const during = await mio.evaluate(() => ({ val: document.querySelector('.dk-val').textContent, now: document.querySelector('.fd').getAttribute('aria-valuenow'), scrollY }));
await mio.mouse.up();
await mio.click('.dk-tags .chip[data-tag="鳥肌"]');
await mio.waitForTimeout(900);
// 拍手を5連打
for (let i = 0; i < 5; i++) { await mio.click('.dk-cheer__btn'); await mio.waitForTimeout(60); }
await mio.waitForTimeout(1200);
await mio.screenshot({ path: `${dir}/stage-listen-after.png` });
const room = await mio.evaluate(() => fetch('/api/rooms/DEMO').then((r) => r.json()));
const p = room.room.performances.find((x) => x.id === 'dp4');
// ほかの人の採点が届く
await post(boot, '/api/rooms/DEMO/performances/dp4/ratings', { memberId: 'demo3', score: 78, tags: ['声量'] });
await singer.waitForTimeout(400);
await singer.screenshot({ path: `${dir}/stage-singer-mid.png` });
await post(boot, '/api/rooms/DEMO/performances/dp4/ratings', { memberId: 'demo4', score: 97, tags: ['エモい'] });
await singer.waitForTimeout(2000);
await singer.screenshot({ path: `${dir}/stage-singer.png` });
await mio.waitForTimeout(500);
await mio.screenshot({ path: `${dir}/stage-listen-ghosts.png` });
console.log(JSON.stringify({ during, rating: p.ratings.demo2, cheers: p.cheers }));
if (errors.length) console.log('CONSOLE ERRORS:\n' + errors.join('\n'));
await browser.close();
