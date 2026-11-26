// Two-player smoke test against the real Firebase DB. Needs `npm run dev` on :5173 and local Chrome.
import { chromium } from 'playwright-core';
import { initializeApp } from 'firebase/app';
import { getDatabase, ref, get, goOffline } from 'firebase/database';
const db = getDatabase(initializeApp({ projectId: "pong-tournament-godin-8be68", databaseURL: "https://pong-tournament-godin-8be68-default-rtdb.europe-west1.firebasedatabase.app", apiKey: "AIzaSyCX1CKzBPxhDxw0MEtQ32ajR3V5dmcwd88" }));
const shots = process.env.SHOTS || '/tmp';
const t0 = Date.now(); const log = (...a) => console.log(`${String(((Date.now() - t0) / 1000).toFixed(1)).padStart(5)}s`, ...a);
const fail = (m) => { console.log('FAIL:', m); process.exitCode = 1; };
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const open = async (name) => { const p = await (await browser.newContext()).newPage(); await p.goto('http://localhost:5173/'); await p.getByRole('button', { name: 'Online Multiplayer' }).click(); await p.getByPlaceholder('Enter your name').fill(name); return p; };

const host = await open('Godin');
await host.getByRole('button', { name: 'Create New Game' }).click();
const code = await host.locator('h2 span').textContent();
log('lobby', code);
const guest = await open('Anna');
await guest.getByPlaceholder('Lobby Code').fill(code);
await guest.getByRole('button', { name: 'Join Game' }).click();
await host.waitForTimeout(2500);
const hostList = await host.locator('li').allTextContents(), guestList = await guest.locator('li').allTextContents();
log('lobby lists host/guest:', hostList, guestList);
if (hostList.join() !== 'Godin,Anna' || guestList.join() !== 'Godin,Anna') fail('lobby lists wrong');

// duplicate name rejected
const dup = await open('Anna'); dup.once('dialog', d => { log('dup join dialog:', d.message()); d.accept(); });
await dup.getByPlaceholder('Lobby Code').fill(code); await dup.getByRole('button', { name: 'Join Game' }).click();
await dup.waitForTimeout(2000);
const dupBack = await dup.getByRole('button', { name: 'Local Tournament' }).isVisible().catch(() => false);
log('duplicate sent back to lobby screen:', dupBack); if (!dupBack) fail('duplicate name not rejected');
if ((await host.locator('li').allTextContents()).length !== 2) fail('duplicate leaked into player list');
await dup.context().close();

await host.getByRole('button', { name: 'Start Tournament' }).click();
await host.waitForTimeout(1500);
log('overlays host/guest:', await host.locator('canvas ~ div').allTextContents(), await guest.locator('canvas ~ div').allTextContents());
await host.waitForTimeout(5000);
const gsRef = ref(db, `lobbies/${code}/matches/r0_m0/gamestate`);
const gs1 = (await get(gsRef)).val();
await host.keyboard.down('ArrowDown'); await guest.keyboard.down('ArrowUp');
await host.waitForTimeout(700);
await host.keyboard.up('ArrowDown'); await guest.keyboard.up('ArrowUp');
await host.waitForTimeout(300);
const gs2 = (await get(gsRef)).val();
log('ball moved:', gs1?.ball?.x !== gs2?.ball?.x, '| host paddle', gs1?.paddleLeft, '->', gs2?.paddleLeft, '| guest paddle', gs1?.paddleRight, '->', gs2?.paddleRight);
if (!(gs2?.paddleLeft > gs1?.paddleLeft)) fail('host paddle did not move down');
if (!(gs2?.paddleRight < gs1?.paddleRight)) fail('guest paddle did not move up');
const hdr = async (pg) => (await pg.locator('canvas').locator('xpath=preceding-sibling::div[1]').locator('span').allTextContents()).filter(t => isNaN(Number(t)));
log('score headers host/guest:', await hdr(host), await hdr(guest));
if ((await hdr(guest)).join() !== 'Godin,Anna') fail('guest score header not in side order');
await host.screenshot({ path: `${shots}/e2e-host-play.png` }); await guest.screenshot({ path: `${shots}/e2e-guest-play.png` });

// play out: nobody moves, ball scores on its own
let winText = null;
for (let i = 0; i < 120 && !winText; i++) {
  await host.waitForTimeout(1000);
  const h = await host.getByText(/Wins!/).textContent().catch(() => null);
  if (h) winText = h;
}
const g = await guest.getByText(/Wins!/).textContent().catch(() => null);
log('win screen host:', winText, '| guest:', g);
if (!winText || winText !== g) fail('win screens differ or missing');
const finalGs = (await get(gsRef)).val();
log('final score in DB:', JSON.stringify(finalGs?.score));
await host.waitForTimeout(7000);
const resH = await host.getByText(/Champion|Tournament Complete/).first().textContent().catch(() => null);
const resG = await guest.getByText(/Champion|Tournament Complete/).first().textContent().catch(() => null);
const winnerNode = (await get(ref(db, `lobbies/${code}/winner`))).val();
log('results screen host/guest:', resH, '/', resG, '| winner node:', winnerNode);
if (!resH || !resG || !winnerNode) fail('results/winner missing');
await host.screenshot({ path: `${shots}/e2e-host-results.png` });
await host.context().close(); await guest.context().close();

// --- forfeit: guest vanishes mid-match, host wins after the 10s grace
const h2 = await open('Godin'); await h2.getByRole('button', { name: 'Create New Game' }).click();
const code2 = await h2.locator('h2 span').textContent();
const g2 = await open('Anna'); await g2.getByPlaceholder('Lobby Code').fill(code2); await g2.getByRole('button', { name: 'Join Game' }).click();
await h2.waitForTimeout(2000); await h2.getByRole('button', { name: 'Start Tournament' }).click();
await h2.waitForTimeout(7000);
log('forfeit test: closing guest mid-match in lobby', code2);
await g2.context().close();
let forfeitWin = null;
for (let i = 0; i < 25 && !forfeitWin; i++) { await h2.waitForTimeout(1000); forfeitWin = await h2.getByText(/Wins!/).textContent().catch(() => null); }
log('host after guest left:', forfeitWin);
if (forfeitWin !== '🏆 Godin Wins! 🏆') fail('forfeit did not award the match to the host');
await h2.context().close();
await browser.close(); goOffline(db); log(process.exitCode ? 'DONE WITH FAILURES' : 'ALL OK'); process.exit();
