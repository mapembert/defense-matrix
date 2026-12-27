// Shared bits of the lab pages (/towers, /enemies): loads content over HTTP, the theme picker, volume,
// "click to enable sound", and a sound board with every sound in the game.
'use strict';
window.LAB = (function () {
  const L = { C: null, T: null, themeId: localStorage.dmTheme || 'neon', onTheme: null };
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  L.esc = esc;

  function applyTheme() {
    if (!L.C.themes[L.themeId]) L.themeId = L.C.theme;
    L.T = L.C.themes[L.themeId];
    const r = document.documentElement.style;
    for (const k of ['bg', 'text', 'accent', 'bad', 'good', 'credits']) r.setProperty('--' + k, L.T.palette[k]);
    ART.use(L.C, L.T, L.themeId);
  }

  function bar(title) {
    const b = document.createElement('div'); b.id = 'labBar';
    b.innerHTML = `<a href="/test">&larr; Tests</a><b>${esc(title)}</b>
      <label>Theme <select id="labTheme"></select></label>
      <label>Volume <input id="labVol" type="range" min="0" max="1" step="0.05"></label>
      <button id="labMute"></button><button id="labBoardBtn">Sound board</button><span class="grow"></span>
      <span id="labHint">Click anywhere once to turn on sound</span>`;
    document.body.prepend(b);
    const sb = document.createElement('div'); sb.id = 'labBoard'; sb.className = 'hidden'; b.after(sb);
    $('labTheme').innerHTML = Object.entries(L.C.themes).map(([k, t]) => `<option value="${k}">${esc(t.name || k)}</option>`).join('');
    $('labTheme').value = L.themeId;
    $('labTheme').onchange = () => { L.themeId = $('labTheme').value; localStorage.dmTheme = L.themeId; applyTheme(); if (L.onTheme) L.onTheme(); };
    $('labVol').value = SFX.volume; $('labVol').oninput = () => { SFX.volume = +$('labVol').value; };
    const muteLbl = () => { $('labMute').textContent = SFX.on ? 'Sound on' : 'Sound off'; $('labMute').classList.toggle('on', SFX.on); };
    muteLbl(); $('labMute').onclick = () => { SFX.toggle(); muteLbl(); };
    $('labBoardBtn').onclick = () => { sb.classList.toggle('hidden'); };
    const groups = { 'Towers': ['laser', 'arc', 'stasis', 'mortar', 'boom', 'rail', 'flak', 'flame', 'scatter', 'pop', 'hiss', 'exec', 'rank'], 'Enemies': ['spawn', 'roar', 'fly', 'hit', 'shield', 'die', 'bossdie'],
      'Cores': ['steal', 'escape', 'ret'], 'Interface': ['build', 'up', 'sell', 'bonus', 'err', 'click', 'wave', 'win', 'lose'] };
    sb.innerHTML = Object.entries(groups).map(([g, list]) => `<div><i>${g}</i>${list.map((n) =>
      ['laser', 'arc', 'stasis', 'mortar', 'boom', 'rail', 'flak', 'flame', 'scatter'].includes(n)
        ? [0, 1, 2].map((l) => `<button data-s="${n}" data-l="${l}">${n} ${l + 1}</button>`).join('')
        : `<button data-s="${n}" data-l="0">${n}</button>`).join('')}</div>`).join('');
    sb.onclick = (e) => { const t = e.target.closest('button'); if (!t) return; SFX.unlock(); const tk = { laser: 'pulse', arc: 'arc', stasis: 'stasis', mortar: 'mortar', rail: 'lance', flak: 'flak', flame: 'flame', scatter: 'scatter' }[t.dataset.s];
      SFX.play(t.dataset.s, { key: tk && 'tower:' + tk, lvl: +t.dataset.l, gap: 0, flight: 1, size: t.dataset.s === 'die' ? 0.25 + Math.random() * 0.3 : 1.2 }); };
    const unlock = () => { SFX.unlock(); $('labHint').textContent = 'Sound ready'; $('labHint').classList.add('ok'); };
    addEventListener('pointerdown', unlock, { once: true }); addEventListener('keydown', unlock, { once: true });
  }

  L.start = (title, build) => fetch('/content.json').then((r) => r.json()).then((C) => {
    L.C = C; applyTheme(); bar(title); L.onTheme = build; build();
  });
  // stereo position of a screen x
  L.panAt = (px) => Math.max(-0.85, Math.min(0.85, (px / innerWidth) * 2 - 1));
  return L;
})();
