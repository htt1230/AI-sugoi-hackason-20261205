// スクショ確認：node tools/shot.mjs <出力.png> [--tab=stage] [--as=名前] [--wait=1500] [--w=390 --h=844] [--full] [--eval="JS"]
// --singing で dp4（はるとのマリーゴールド）を歌唱中にしてから撮る。
// DEMO 部屋を作り直して、その名前で入り、タブを開いて撮る。コンソールのエラーも表示する。--tab=room なら入らずに最初の画面を撮る。
import { chromium } from 'playwright-core';

const args = Object.fromEntries(process.argv.slice(3).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const out = process.argv[2] || 'shot.png';
const base = args.url || 'http://localhost:5180';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const page = await browser.newPage({ viewport: { width: Number(args.w || 390), height: Number(args.h || 844) }, deviceScaleFactor: 2 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(base + '/');
await page.evaluate(() => localStorage.clear());
if (args.tab !== 'room') {
  await page.evaluate(async (name) => {
    await fetch('/api/demo/reset', { method: 'POST' });
    const r = await fetch('/api/rooms/DEMO/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ memberName: name }) }).then((x) => x.json());
    localStorage.setItem('juhachi.session', JSON.stringify({ code: 'DEMO', memberId: r.me.id, name }));
  }, args.as || 'はると');
  if (args.singing) await page.evaluate(() => fetch('/api/rooms/DEMO/performances/dp4/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ memberId: 'demo2', state: 'singing' }) }));
  await page.goto(base + '/?room=DEMO');
  await page.waitForTimeout(600);
  if (args.tab) await page.click(`.tab[data-id="${args.tab}"]`).catch(() => errors.push(`tab ${args.tab} not found`));
} else {
  await page.reload();
}
if (args.eval) await page.evaluate(args.eval);
await page.waitForTimeout(Number(args.wait || 1500));
await page.screenshot({ path: out, fullPage: !!args.full });
console.log(`saved ${out}`);
if (errors.length) console.log('CONSOLE ERRORS:\n' + errors.join('\n'));
await browser.close();
