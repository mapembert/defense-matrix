// Music lab: play the current theme's song, switch moods the way the game does, and edit every track live.
'use strict';
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => LAB.esc(s);
  const notes = []; // recent notes for the piano roll
  const col = (i) => `hsl(${(i * 47 + 190) % 360} 85% 62%)`;
  const MOOD_TXT = { calm: 'Calm: building between waves', wave: 'Wave: enemies on the move', danger: 'Danger: a core is being carried off', boss: 'Boss on the field' };

  MUSIC.onNote((n) => { if (n.track) { notes.push({ t: n.t, d: n.dur, m: n.midi, i: n.track.idx }); if (notes.length > 600) notes.splice(0, 100); } });

  function build() {
    MUSIC.use(LAB.T.music || null, LAB.themeId);
    const S = MUSIC.song;
    $('songName').textContent = S ? `${S.name || 'Untitled'} · ${S.scale || ''}` : 'This theme has no music yet';
    $('tempo').value = S ? S.bpm : 120; $('tempoV').textContent = S ? S.bpm : '';
    $('moods').innerHTML = MUSIC.MOODS.map((m) => `<button data-m="${m}" title="${esc(MOOD_TXT[m])}">${m}</button>`).join('');
    renderTracks(); refresh();
  }

  function renderTracks() {
    const box = $('tracks'); box.innerHTML = '';
    MUSIC.tracks.forEach((tr, i) => {
      const d = tr.def, key = d.n != null ? 'n' : 's', row = document.createElement('div'); row.className = 'mrow';
      const lp = Array.isArray(d.lpf) ? null : d.lpf;
      row.innerHTML = `<span class="dot" style="background:${col(i)}"></span>
        <div class="mname"><b>${esc(tr.name)}</b><small>${esc(key === 'n' ? d.inst || 'tri' : 'drums')}</small></div>
        <button class="ms" data-a="mute" title="Mute">M</button><button class="ms" data-a="solo" title="Solo: hear only the soloed tracks">S</button>
        <span class="chips">${MUSIC.MOODS.map((m) => `<button class="chip" data-mood="${m}" title="Plays in ${m}">${m[0].toUpperCase()}</button>`).join('')}</span>
        <div class="pats"><input class="pat" data-k="${key}" spellcheck="false" value="${esc(d[key] || '')}" title="${key === 'n' ? 'Notes: scale degrees or note names' : 'Drum hits'} (Enter to apply)">
          <input class="pat add" data-k="add" spellcheck="false" placeholder="add (transpose), e.g. <0 5 2 6> | -7" value="${esc((Array.isArray(d.add) ? d.add : d.add != null ? [d.add] : []).join(' | '))}" ${key === 's' ? 'hidden' : ''}>
          <div class="err"></div></div>
        <label>vol<input type="range" data-k="gain" min="0" max="1.5" step="0.05" value="${d.gain != null ? d.gain : 0.8}"></label>
        <label>${Array.isArray(d.lpf) ? 'filter: sweep' : 'filter'}<input type="range" data-k="lpf" min="0.15" max="1" step="0.01" value="${lp != null ? lp : 1}" ${Array.isArray(d.lpf) || key === 's' ? 'disabled' : ''}></label>
        <label>echo<input type="range" data-k="delay" min="0" max="0.8" step="0.05" value="${d.delay || 0}"></label>
        <label>space<input type="range" data-k="rev" min="0" max="1" step="0.05" value="${d.rev != null ? d.rev : 0.15}"></label>`;
      if (tr.err) row.querySelector('.err').textContent = tr.err;
      row.onclick = (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.a) { tr[b.dataset.a] = !tr[b.dataset.a]; }
        if (b.dataset.mood) MUSIC.toggleMood(i, b.dataset.mood);
        refresh();
      };
      for (const inp of row.querySelectorAll('input.pat')) {
        const apply = () => {
          const k = inp.dataset.k, v = inp.value.trim();
          const val = k === 'add' ? (v ? v.split('|').map((x) => x.trim()).filter(Boolean) : undefined) : v;
          const err = MUSIC.edit(i, k, val);
          row.querySelector('.err').textContent = err || ''; inp.classList.toggle('bad', !!err);
        };
        inp.onkeydown = (e) => { if (e.key === 'Enter') { apply(); inp.blur(); } };
        inp.onchange = apply;
      }
      for (const r of row.querySelectorAll('input[type=range]')) r.oninput = () => MUSIC.edit(i, r.dataset.k, +r.value);
      box.append(row); tr.row = row;
    });
  }

  function refresh() {
    $('play').textContent = MUSIC.playing ? '■ Stop' : '▶ Play';
    $('play').classList.toggle('on', MUSIC.playing);
    for (const b of $('moods').children) {
      b.classList.toggle('on', b.dataset.m === MUSIC.mood);
      b.classList.toggle('next', b.dataset.m === MUSIC.pending);
    }
    $('moodTxt').textContent = MUSIC.pending ? `Switching to ${MUSIC.pending} on the next bar…` : MOOD_TXT[MUSIC.mood];
    MUSIC.tracks.forEach((tr, i) => {
      if (!tr.row) return;
      const [m, s] = tr.row.querySelectorAll('.ms'); m.classList.toggle('on', tr.mute); s.classList.toggle('on', tr.solo);
      for (const c of tr.row.querySelectorAll('.chip')) { c.classList.toggle('on', MUSIC.inMood(i, c.dataset.mood)); c.classList.toggle('cur', c.dataset.mood === MUSIC.mood); }
    });
  }

  // ---------- scope + piano roll ----------
  const scope = $('scope'), roll = $('roll'), sx = scope.getContext('2d'), rx = roll.getContext('2d');
  let buf = null;
  function fit(cv) { const w = cv.clientWidth; if (cv.width !== w) cv.width = w; }
  function draw() {
    requestAnimationFrame(draw);
    fit(scope); fit(roll);
    const P = LAB.T ? LAB.T.palette : { floor: '#000', line: '#222', accent: '#0ff' };
    // oscilloscope
    sx.fillStyle = P.floor; sx.fillRect(0, 0, scope.width, scope.height);
    const an = MUSIC.analyser();
    if (an && MUSIC.playing) {
      if (!buf || buf.length !== an.fftSize) buf = new Uint8Array(an.fftSize);
      an.getByteTimeDomainData(buf);
      let k = 0; while (k < buf.length / 2 && !(buf[k] < 128 && buf[k + 1] >= 128)) k++; // steady trace: start on a rising zero crossing
      sx.strokeStyle = P.accent; sx.lineWidth = 2; sx.shadowColor = P.accent; sx.shadowBlur = 8; sx.beginPath();
      const n = Math.min(1024, buf.length - k);
      for (let j = 0; j < n; j++) { const x = j / n * scope.width, y = (buf[k + j] / 255) * scope.height; j ? sx.lineTo(x, y) : sx.moveTo(x, y); }
      sx.stroke(); sx.shadowBlur = 0;
    } else { sx.strokeStyle = P.line; sx.beginPath(); sx.moveTo(0, scope.height / 2); sx.lineTo(scope.width, scope.height / 2); sx.stroke(); }
    // piano roll: the last two bars scroll left; drums sit in a strip at the bottom
    const W = roll.width, H = roll.height, now = MUSIC.now(), span = MUSIC.cycle * 2, X = (t) => W * 0.92 + (t - now) / span * W * 0.92;
    rx.fillStyle = P.floor; rx.fillRect(0, 0, W, H);
    const pos = MUSIC.position();
    rx.strokeStyle = P.line; rx.lineWidth = 1;
    for (let b = Math.floor(pos * 4) - 9; b <= Math.floor(pos * 4) + 1; b++) {
      const x = X(now + (b / 4 - pos) * MUSIC.cycle); rx.globalAlpha = b % 4 === 0 ? 1 : 0.4;
      rx.beginPath(); rx.moveTo(x, 0); rx.lineTo(x, H); rx.stroke();
    }
    rx.globalAlpha = 1;
    const drumY = H - 22, Y = (m) => (drumY - 6) - (m - 24) / 72 * (drumY - 12);
    for (const n of notes) {
      const x0 = X(n.t), x1 = Math.max(x0 + 2, X(n.t + n.d)); if (x1 < 0 || x0 > W) continue;
      const lit = now >= n.t && now <= n.t + n.d;
      rx.fillStyle = col(n.i); rx.globalAlpha = lit ? 1 : now < n.t ? 0.35 : 0.6;
      if (n.m == null) rx.fillRect(x0, drumY + (n.i % 4) * 5, 3, 4); else rx.fillRect(x0, Y(n.m) - 2, x1 - x0, 4);
    }
    rx.globalAlpha = 1; rx.fillStyle = P.accent; rx.fillRect(W * 0.92, 0, 2, H);
    // flash a track's dot when it plays
    for (const tr of MUSIC.tracks) if (tr.row) { const on = now - tr.hit < 0.09 && now >= tr.hit; tr.row.querySelector('.dot').classList.toggle('hit', on); }
    if (MUSIC.playing) { const bar = Math.floor(pos), beat = Math.floor((pos - bar) * 4) + 1; $('beat').textContent = `bar ${bar + 1} · beat ${beat}`; }
  }

  // ---------- controls ----------
  $('play').onclick = () => { SFX.unlock(); if (MUSIC.playing) MUSIC.stop(0.6); else MUSIC.start(); setTimeout(refresh, 700); refresh(); };
  $('moods').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; SFX.unlock(); MUSIC.setMood(b.dataset.m); if (!MUSIC.playing) MUSIC.start(); refresh(); };
  $('tempo').oninput = () => { MUSIC.setBpm(+$('tempo').value); $('tempoV').textContent = $('tempo').value; };
  $('mvol').value = MUSIC.volume; $('mvol').oninput = () => { MUSIC.volume = +$('mvol').value; };
  $('copy').onclick = async () => {
    const txt = '"music": ' + JSON.stringify(MUSIC.exportSong(), null, 2);
    try { await navigator.clipboard.writeText(txt); $('copyMsg').textContent = `Copied. Paste it over "music" in content/themes/${LAB.themeId}.json.`; }
    catch (e) { $('dump').value = txt; $('dump').hidden = false; $('dump').select(); $('copyMsg').textContent = 'Copy the text below (Ctrl+C).'; }
  };
  $('reset').onclick = () => { const p = MUSIC.playing; MUSIC.use(null, ''); build(); if (p) MUSIC.start(); };
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
    if (e.key === ' ') { e.preventDefault(); $('play').click(); }
    const k = '1234'.indexOf(e.key); if (k >= 0) $('moods').children[k].click();
  });
  setInterval(refresh, 250);
  LAB.start('Music lab', build).then(() => requestAnimationFrame(draw));
  window.LABDBG = { music: () => MUSIC, notes: () => notes };
})();
