// Drives the real client in headless Edge against a TEST server, takes screenshots, counts JS errors.
// Runs everything, or one part so parts can run side by side: node tools/sims/browser.js [game|labs|ends|touch]
// 1) PORT=3201 DM_DATA=<scratch> node server.js      2) node tools/sims/browser.js      3) stop port 3201
'use strict';
const { spawn } = require('child_process');
const WS = require('../../node_modules/ws');
const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const BASE = 'http://127.0.0.1:' + (process.env.PORT || 3201);
const PARTS = ['game', 'labs', 'ends', 'touch'], ONLY = process.argv[2], part = (n) => !ONLY || ONLY === n;
if (ONLY && !PARTS.includes(ONLY)) { console.error('parts: ' + PARTS.join(', ')); process.exit(1); }
const CDP = 9334 + (ONLY ? PARTS.indexOf(ONLY) + 1 : 0); // one browser per part
const br = spawn(EDGE, ['--headless=new', '--disable-gpu', '--remote-debugging-port=' + CDP, '--user-data-dir=' + process.env.TEMP + '/dm-cdp-' + CDP + '-' + Date.now(), '--window-size=1500,900', 'about:blank']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = (n) => require('path').join(__dirname, n);

(async () => {
  let tabs; for (let i = 0; i < 40; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${CDP}/json`)).json(); if (tabs.find((t) => t.type === 'page')) break; } catch (e) {} await sleep(250); }
  const ws = new WS(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl); await new Promise((r) => ws.on('open', r));
  let id = 0; const pend = {}, errs = [];
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pend[m.id]) { pend[m.id](m.result); delete pend[m.id]; } if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails).slice(0, 500)); });
  const cmd = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => { const r = await cmd('Runtime.evaluate', { expression: x, returnByValue: true }); if (r.exceptionDetails) { errs.push('eval: ' + x.slice(0, 60) + ' ' + (r.exceptionDetails.exception || {}).description); return null; } return r.result.value; };
  const shot = async (n) => { const r = await cmd('Page.captureScreenshot', { format: 'png' }); require('fs').writeFileSync(out(n), Buffer.from(r.data, 'base64')); };
  const go = async (u) => { await cmd('Page.navigate', { url: BASE + u }); await sleep(1800); };
  const click = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await cmd('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
  await cmd('Runtime.enable'); await cmd('Page.enable');
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1500, height: 900, deviceScaleFactor: 1, mobile: false });
  const tile = async (x, y) => { const p = await ev(`JSON.stringify([view.ox + (${x} + 0.5) * view.s, view.oy + (${y} + 0.5) * view.s])`); await click(...JSON.parse(p)); await sleep(150); };

  if (part('game')) {
  await go('/');
  console.log('menu', await ev(`JSON.stringify({cards: document.querySelectorAll('.card').length, themes: $('mTheme').options.length, status: $('mStatus').textContent})`));
  await shot('dm-menu.png');

  await ev(`document.querySelector('.card').click()`); await sleep(1200);
  console.log('game', await ev(`JSON.stringify({mode, map: mapId, bar: document.querySelectorAll('.tb').length, cr: snap && snap.cr})`));
  // build a few towers by clicking tiles, then a blocked attempt
  await ev(`pick('pulse')`); await tile(8, 6); await tile(8, 7);
  await ev(`pick('arc')`); await tile(12, 6);
  await ev(`pick('mortar')`); await tile(10, 2);
  await sleep(400);
  console.log('built', await ev(`towers.length`), 'credits', await ev(`snap.cr`));
  await ev(`pick('pulse')`); const p = await ev(`JSON.stringify([view.ox + 3.5 * view.s, view.oy + 6.5 * view.s])`);
  await cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: JSON.parse(p)[0], y: JSON.parse(p)[1] }); await sleep(300);
  await shot('dm-ghost.png');
  await ev(`pick(null)`);
  await ev(`$('bNext').click()`); await ev(`$('bSpeed').click()`); await sleep(6000);
  await tile(8, 6); await sleep(300);
  console.log('panel', await ev(`JSON.stringify({shown: !$('panel').classList.contains('hidden'), name: $('pName').textContent})`));
  await shot('dm-wave.png');
  console.log('game music', await ev(`JSON.stringify({on: MUSIC.on, playing: MUSIC.playing, mood: MUSIC.mood, pending: MUSIC.pending, song: MUSIC.song && MUSIC.song.name})`));
  console.log('wave', await ev(`JSON.stringify({st: snap.st, wave: snap.wave, enemies: snap.en.length, v: snap.v})`));

  // save and quit, then resume
  await ev(`$('bMenu').click()`); await sleep(800);
  console.log('resume button', await ev(`$('bResume').textContent`));
  await ev(`$('bResume').click()`); await sleep(1200);
  console.log('resumed', await ev(`JSON.stringify({mode, towers: towers.length, wave: snap && snap.wave, st: snap && snap.st})`));

  // the other theme on another map
  await ev(`$('bMenu').click()`); await sleep(500);
  await ev(`$('mTheme').value='hive-garden'; $('mTheme').onchange()`); await sleep(300);
  await ev(`document.querySelectorAll('.card')[1].click()`); await sleep(300); await ev(`document.querySelectorAll('.card')[1].click()`); await sleep(1200);
  await ev(`pick('pulse')`); for (const [x, y] of [[5, 5], [6, 5], [13, 4], [16, 9]]) await tile(x, y);
  await ev(`pick(null); $('bNext').click(); $('bSpeed').click(); $('bSpeed').click()`); await sleep(5000);
  await shot('dm-garden.png');

  }
  if (part('labs')) {
  // test page
  await go('/test'); console.log('test cards', await ev(`[...document.querySelectorAll('#list .card')].map(a => a.dataset.k).join(',')`));
  await shot('dm-tests.png');
  // labs: hover a cell so the tower fires / the enemy walks, then check for errors
  const hover = async (sel, i) => { const r = await ev(`(() => { const b = document.querySelectorAll('${sel}')[${i}].getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`); if (r) await cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r[0], y: r[1] }); return r; };
  await go('/towers'); console.log('tower lab cells', await ev(`LABDBG.cells().length`));
  await hover('.tcell canvas', 2); await sleep(4000);
  console.log('tower lab hot', await ev(`JSON.stringify(LABDBG.cells().filter(c => c.hot).map(c => ({ k: c.k, lvl: c.lvl, kills: c.kills, dmg: Math.round(c.dmg), en: c.en.length })))`));
  await shot('dm-towers.png');
  await go('/enemies'); console.log('enemy lab rows', await ev(`LABDBG.rows().length`));
  const lr = await hover('.lane', 0); await sleep(2500);
  console.log('enemy lab', await ev(`JSON.stringify(LABDBG.rows().map(r => r.e && { k: r.k, x: +r.e.x.toFixed(1), mode: r.e.mode }).filter(Boolean))`));
  await shot('dm-enemies.png');
  await go('/music'); console.log('music lab tracks', await ev(`MUSIC.tracks.length`));
  const pb = await hover('#play', 0); await click(...pb); await sleep(2500);
  await ev(`document.querySelector('#moods [data-m=boss]').click()`); await sleep(3500);
  console.log('music lab', await ev(`JSON.stringify({ playing: MUSIC.playing, mood: MUSIC.mood, notes: LABDBG.notes().length, heard: MUSIC.tracks.filter(t => t.hit > 0).map(t => t.name).join(','), errs: MUSIC.tracks.filter(t => t.err).length })`));
  await shot('dm-music.png'); await ev(`MUSIC.stop(0.1)`);
  await go('/themes'); console.log('theme ideas', await ev(`document.querySelectorAll('.thcard').length`));
  for (let i = 0; i < 10; i += 2) {
    await ev(`document.querySelectorAll('.thcard')[${i}].scrollIntoView()`); await hover('.thcard canvas', i); await sleep(3000);
    console.log('theme cards', await ev(`JSON.stringify(LABDBG.cards.slice(${i}, ${i + 2}).map(c => ({ id: c.T.id, hot: c.hot, e: +c.e.x.toFixed(1), hp: c.e.hp, respawns: c.e.id })))`));
    await shot(`dm-themes-${i / 2 + 1}.png`);
  }
  await ev(`document.querySelectorAll('.thcard')[0].scrollIntoView()`); const lb = await hover('.thcard .listen', 0); await click(...lb); await sleep(1500);
  console.log('theme music', await ev(`JSON.stringify({ playing: MUSIC.playing, song: MUSIC.song && MUSIC.song.name, bpm: MUSIC.song && MUSIC.song.bpm })`)); await ev(`MUSIC.stop(0.1)`);
  }
  if (part('ends')) { // a quick loss, a quick win, endless
  await go('/?test=theft'); await ev(`$('bNext').click(); $('bSpeed').click(); $('bSpeed').click()`);
  for (let i = 0; i < 60 && !(await ev(`!!lastEnd`)); i++) await sleep(500);
  console.log('theft end', await ev(`JSON.stringify(lastEnd && lastEnd.r)`)); await shot('dm-lose.png');
  await go('/?test=quickwin'); await ev(`pick('pulse')`); await tile(20, 6); await tile(20, 7); await ev(`pick(null); $('bNext').click(); $('bSpeed').click(); $('bSpeed').click()`);
  for (let i = 0; i < 60 && !(await ev(`!!lastEnd`)); i++) await sleep(500);
  console.log('quickwin end', await ev(`JSON.stringify(lastEnd && lastEnd.r)`)); await shot('dm-win.png');
  // keep playing: endless waves after the win
  await ev(`$('eKeep').click()`); await sleep(800);
  console.log('endless', await ev(`JSON.stringify({ endHidden: $('end').classList.contains('hidden'), st: snap.st, waves: $('hWave').textContent, next: $('bNext').textContent, off: $('bNext').disabled })`));
  await ev(`$('bNext').click()`); await sleep(2500);
  console.log('endless wave', await ev(`JSON.stringify({ st: snap.st, waves: $('hWave').textContent, enemies: snap.en.length, next: snap.next })`)); await shot('dm-endless.png');

  }
  if (part('touch')) {
  await go('/?test=quickwin');
  // pinch-zoom is blocked in a game, plain scrolling is not
  const pinch = await ev(`JSON.stringify([true, false].map((ctrlKey) => !cv.dispatchEvent(new WheelEvent('wheel', { ctrlKey, deltaY: -10, bubbles: true, cancelable: true }))))`);
  console.log('pinch blocked, scroll blocked', pinch); if (pinch !== '[true,false]') errs.push('pinch-zoom');
  // touch: first tap previews, a tap elsewhere moves the preview, a second tap builds, Cancel clears
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1024, height: 700, deviceScaleFactor: 1, mobile: true }); await cmd('Emulation.setTouchEmulationEnabled', { enabled: true });
  await go('/?test=quickwin');
  const tap = async (js) => { const [x, y] = JSON.parse(await ev(`JSON.stringify(${js})`)); await cmd('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await cmd('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(500); };
  const mid = (q) => `(() => { const b = document.querySelector('${q}').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`;
  const at = (x, y) => `[view.ox + ${x + 0.5} * view.s, view.oy + ${y + 0.5} * view.s]`;
  const state = () => ev(`JSON.stringify([sel, armed && [armed.x, armed.y], towers.length, $('bCancel').disabled])`);
  const want = async (n, w) => { const s = await state(); console.log('touch', n, s); if (s !== JSON.stringify(w)) errs.push('touch ' + n + ': ' + s); };
  await tap(mid('.tb[data-k=pulse]')); await want('pick', ['pulse', null, 0, false]);
  await tap(at(20, 6)); await want('preview', ['pulse', [20, 6], 0, false]);
  await tap(at(20, 7)); await want('move preview', ['pulse', [20, 7], 0, false]); await shot('dm-touch.png');
  await tap(at(20, 7)); console.log('touch built', await ev('towers.length')); if (await ev('towers.length') !== 1) errs.push('touch build');
  await ev(`if (!sel) pick('pulse')`); await tap(at(20, 6)); await tap(mid('#bCancel')); await want('cancel', [null, null, 1, true]);
  // iPhone sound: resume() only works as the finger lifts, so a stand-in ignores it at any other time
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `{ let lift = false; for (const e of ['touchend', 'click']) addEventListener(e, () => { lift = true; setTimeout(() => (lift = false)); }, true);
    const real = AudioContext.prototype.resume, st = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'state').get; const ok = new WeakSet();
    AudioContext.prototype.resume = function () { if (!lift) return new Promise(() => {}); ok.add(this); return real.call(this); };
    Object.defineProperty(BaseAudioContext.prototype, 'state', { get() { return ok.has(this) ? st.call(this) : 'interrupted'; } }); }` });
  await go('/'); await tap('[5, 5]'); const snd = await ev('SFX.state'); console.log('iPhone sound after one tap', snd); if (snd !== 'running') errs.push('iPhone sound');
  // full screen: starting a map asks for it, the Full button leaves it, and a deliberate exit isn't overridden by the next start
  const full = async (n, w) => { await sleep(700); const f = await ev('isFull()'); console.log('full screen', n, f); if (f !== w) errs.push('full screen ' + n); };
  // headless Edge refuses every full screen request ("not granted"), so a stand-in for the browser's part answers here
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `{ let el = null; const set = (v) => { el = v; document.dispatchEvent(new Event('fullscreenchange')); };
    Object.defineProperty(document, 'fullscreenElement', { get: () => el });
    Element.prototype.requestFullscreen = function () { if (!navigator.userActivation.isActive) return Promise.reject(new TypeError('no tap')); set(this); return Promise.resolve(); };
    document.exitFullscreen = () => { set(null); return Promise.resolve(); }; }` });
  await go('/'); console.log('full screen offered', await ev(`!$('mFull').classList.contains('hidden')`)); await shot('dm-mobile-menu.png');
  await ev(`document.querySelector('#mMaps .card').scrollIntoView()`); await tap(mid('#mMaps .card')); await full('on start', true); await shot('dm-tablet.png');
  await tap(mid('#bFull')); await full('after Full button', false);
  await ev(`autoFull()`); await full('stays off', false);
  await tap(mid('#bFull')); await full('back on', true);
  await cmd('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true }); await sleep(500); await shot('dm-phone.png');
  await cmd('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await sleep(500); await shot('dm-phone-tall.png');
  }

  console.log('errors', errs.length, errs.slice(0, 4));
  br.kill(); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error(e); br.kill(); process.exit(1); });
