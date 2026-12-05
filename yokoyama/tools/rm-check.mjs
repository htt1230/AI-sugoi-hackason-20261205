// 最初の画面・プロフィール・招待・最近の部屋の通し確認：node tools/rm-check.mjs
import { chromium } from 'playwright-core';
const base = 'http://localhost:5180';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [], log = (...a) => console.log(...a);
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
const shot = (n) => page.screenshot({ path: `shots/r3-rm-${n}.png` });
const toast = async () => (await page.waitForSelector('#toast.is-on', { timeout: 3000 }).then(() => page.textContent('#toast')).catch(() => '(no toast)'));
const nav = async () => ({ title: await page.textContent('.nav__title'), me: (await page.textContent('.nav__me')).trim() });

await page.goto(base + '/'); await page.evaluate(() => localStorage.clear()); await page.reload();
// 名前が空
await page.click('#rm-go'); log('empty name toast:', await toast()); await page.waitForTimeout(2600);
// 存在しない部屋
await page.click('[data-mode=join]'); await page.fill('#rm-name', 'テスト'); await page.fill('#rm-code', 'zzzz');
await page.click('#rm-go'); log('404 toast:', await toast());
await page.waitForTimeout(2600);
await shot('room-join');
// 部屋をつくる
await page.click('[data-mode=create]'); await page.fill('#rm-room', '二次会B'); await page.click('#rm-go');
await page.waitForSelector('.tab'); log('created:', JSON.stringify(await nav()));
// プロフィール → 名前変更
await page.click('.nav__me'); await page.waitForSelector('.pf');
await page.click('#pf-r-rename'); await page.waitForTimeout(250); await shot('profile-edit');
await page.fill('.pf-input', 'ゆう2'); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
log('renamed:', JSON.stringify(await nav()), 'head:', await page.textContent('#pf-name'));
await page.click('.sheet__close'); await page.waitForTimeout(500);
// 部屋を出る → 最近の部屋が出る
await page.click('.nav__me'); await page.click('#pf-leave'); await page.waitForSelector('#rm-form');
await page.waitForTimeout(400); log('recent shown:', !(await page.$eval('#rm-recent', (e) => e.hidden)));
// 見本の部屋
await page.click('#rm-demo'); await page.waitForSelector('.tab'); log('demo:', JSON.stringify(await nav()));
// 最近の部屋に二次会Bがあるはず → 切り替え
await page.click('.nav__me'); await page.waitForSelector('.pf'); await page.waitForTimeout(300); await shot('profile-recent');
await page.click('#pf-recent [data-code]'); await page.waitForTimeout(900);
log('switched:', JSON.stringify(await nav()));
// 別の名前で入り直す
await page.click('.nav__me'); await page.click('#pf-r-switch'); await page.fill('.pf-input', 'べつ'); await page.keyboard.press('Enter'); await page.waitForTimeout(900);
log('rejoin as:', JSON.stringify(await nav()));
// 同名衝突（DEMO の「そうた」にしようとする）→ 409
await page.click('.nav__me'); await page.click('#pf-leave'); await page.waitForSelector('#rm-form');
await page.fill('#rm-name', 'はると'); await page.click('#rm-demo'); await page.waitForSelector('.tab');
await page.click('.nav__me'); await page.click('#pf-r-rename'); await page.fill('.pf-input', 'そうた'); await page.keyboard.press('Enter');
log('409 toast:', await toast()); await page.waitForTimeout(2600);
// 招待リンクで開く
await page.click('.sheet__close'); await page.waitForTimeout(500);
await page.click('.nav__me'); await page.click('#pf-leave'); await page.waitForSelector('#rm-form');
await page.goto(base + '/?room=DEMO'); await page.waitForSelector('#rm-form'); await page.waitForTimeout(700);
await shot('room-invite');
log('invite mode button:', await page.textContent('#rm-go'));
// 無くなった部屋を最近の部屋から
await page.evaluate(() => { const h = JSON.parse(localStorage.getItem('juhachi.history')); h.push({ code: 'QQQQ', name: '消えた部屋', memberName: 'x', at: 1 }); localStorage.setItem('juhachi.history', JSON.stringify(h)); });
await page.goto(base + '/'); await page.waitForSelector('#rm-recent-list [data-code]'); await shot('room-recent');
await page.click('[data-code=QQQQ]'); log('gone toast:', await toast());
log('QQQQ removed:', !(await page.$('[data-code=QQQQ]')));
// ダークモード
await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(300); await shot('room-dark');
await page.click('#rm-demo'); await page.waitForSelector('.tab'); await page.click('.tab[data-id=records]'); await page.waitForTimeout(400); await shot('records-dark');
await page.click('.topbar__code'); await page.waitForTimeout(1500); await shot('invite-dark');
log(errors.length ? 'CONSOLE ERRORS:\n' + errors.join('\n') : 'console errors: 0');
await browser.close();
