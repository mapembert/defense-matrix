// Enemy lab: one row per enemy. A big portrait, its stats, and a lane where (on hover) it walks at its
// real speed to a vault, grabs a core and runs back out. Click the lane to shoot it.
'use strict';
(function () {
  const LANE = 16, LH = 3, VX = LANE - 1.5;
  let rows = [], s = 36, nextId = 1;
  const $ = (id) => document.getElementById(id);

  function build() {
    const { C, esc } = LAB;
    s = Math.max(22, Math.min(48, Math.floor((Math.min(innerWidth - 40, 1700) - 220 - 140 - 60) / LANE)));
    const list = $('rows'); list.innerHTML = ''; rows = [];
    for (const k of Object.keys(C.enemies)) {
      const d = C.enemies[k], row = document.createElement('div'); row.className = 'trow erow';
      const t = (LANE - 2.5) / d.speed;
      row.innerHTML = `<div class="tinfo"><h3 style="color:${ART.mix(ART.eColor(k), '#fff', 0.45)}">${esc(ART.eName(k))}${d.boss ? ' · boss' : ''}</h3>
        <table class="stats">
          <tr><td>Health</td><td><b>${d.hp}</b></td></tr>
          ${d.armor ? `<tr><td>Armour</td><td><b>${d.armor}</b> off every hit</td></tr>` : ''}
          ${d.shield ? `<tr><td>Shield</td><td><b>${d.shield}</b>, refills after 2.5 s</td></tr>` : ''}
          <tr><td>Speed</td><td><b>${d.speed}</b> tiles/s</td></tr>
          <tr><td>Moves</td><td>${d.fly ? '<b>flies</b> its own route over the maze' : 'walks the maze'}</td></tr>
          <tr><td>Steals</td><td><b>${d.carry || 1}</b> core${(d.carry || 1) > 1 ? 's' : ''} at a time</td></tr>
          <tr><td>Bounty</td><td><b>${d.bounty}</b> ${esc((LAB.T.words || {}).credits || 'credits')}</td></tr>
          <tr><td>First seen</td><td>${d.boss ? 'boss waves' : 'auto wave ' + ((d.from || 0) + 1)}</td></tr>
        </table><div class="dim">${esc(k)} · crosses this lane in ${t.toFixed(1)} s</div>
        <div class="btns"><button data-s="spawn">Arrive</button><button data-s="die">Death</button></div></div>`;
      const big = document.createElement('canvas'); big.className = 'big'; big.width = 120; big.height = 120;
      const lane = document.createElement('canvas'); lane.className = 'lane'; lane.width = LANE * s; lane.height = LH * s;
      const wrap = document.createElement('div'); wrap.className = 'tcell';
      const cap = document.createElement('div'); cap.className = 'cap'; cap.innerHTML = '<div class="live">Hover the lane to send it in · click to shoot it</div>';
      wrap.append(lane, cap); row.append(big, wrap); list.append(row);
      const r = { k, d, big, lane, cap, x: lane.getContext('2d'), bx: big.getContext('2d'), hot: false, e: null, cores: [], vault: 3, F: ART.makeFx(), wait: 0, lostN: 0, killedN: 0 };
      row.querySelector('.btns').onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; SFX.unlock(); play(r, b.dataset.s, 0); };
      lane.onmouseenter = () => { r.hot = true; if (!r.e) r.wait = 0.2; };
      lane.onmouseleave = () => { r.hot = false; };
      lane.onmousedown = (ev) => { const b = lane.getBoundingClientRect(); shoot(r, (ev.clientX - b.left) / s, (ev.clientY - b.top) / s); };
      rows.push(r);
    }
  }

  function pan(r, x) { const b = r.lane.getBoundingClientRect(); return LAB.panAt(b.left + x * s); }
  function play(r, what, x) {
    const d = r.d;
    if (what === 'spawn') SFX.play(d.boss ? 'roar' : d.fly ? 'fly' : 'spawn', { size: d.size, pan: pan(r, x), gap: 0.2 });
    else SFX.play(d.boss ? 'bossdie' : 'die', { size: d.size, pan: pan(r, x), gap: 0 });
  }
  function send(r) {
    const d = r.d;
    r.e = { id: nextId++, x: 1, y: LH / 2, hp: d.hp, sh: d.shield || 0, shT: 0, carry: 0, mode: 'in' };
    play(r, 'spawn', 1);
  }
  function shoot(r, x, y) {
    SFX.unlock();
    const e = r.e, d = r.d;
    r.F.push({ k: 'flash', x, y, r: 0.18, c: LAB.T.palette.accent, d: 90 });
    if (!e || Math.hypot(e.x - x, e.y - y) > (d.size || 0.3) + 0.35) { SFX.play('click', { pan: pan(r, x), gap: 0 }); return; }
    let dmg = (d.hp + (d.shield || 0)) / 3 + 1;
    if (e.sh > 0) { const a = Math.min(e.sh, dmg); e.sh -= a; dmg -= a; SFX.play('shield', { pan: pan(r, x), gap: 0 }); }
    if (d.shield) e.shT = 2.5;
    if (dmg > 0) { e.hp -= Math.max(dmg * 0.25, dmg - (d.armor || 0)); SFX.play('hit', { pan: pan(r, x), gap: 0 }); }
    r.F.burst(e.x, e.y, ART.eColor(r.k), 4, 0.6);
    if (e.hp <= 0) {
      ART.die(r.F, r.k, e.x, e.y, pan(r, e.x)); r.killedN++;
      for (let i = 0; i < e.carry; i++) r.cores.push({ x: e.x + i * 0.2, y: e.y });
      r.e = null; r.wait = 1.2;
    }
  }

  function step(r, dt) {
    for (const c of r.cores) { // dropped cores float home
      const dx = VX - c.x, dy = LH / 2 - c.y, dd = Math.hypot(dx, dy), m = 1.2 * dt;
      if (dd <= m) { c.home = true; r.vault++; SFX.play('ret', { pan: pan(r, VX), gap: 0.1 }); } else { c.x += dx / dd * m; c.y += dy / dd * m; }
    }
    r.cores = r.cores.filter((c) => !c.home);
    if (!r.e) { if (r.hot && (r.wait -= dt) <= 0) send(r); return; }
    const e = r.e, d = r.d;
    if (d.shield) { if (e.shT > 0) e.shT -= dt; else if (e.sh < d.shield) e.sh = Math.min(d.shield, e.sh + d.shield * 0.25 * dt); }
    const goal = e.mode === 'in' ? VX : 1, dir = Math.sign(goal - e.x), m = d.speed * dt;
    if (Math.abs(goal - e.x) <= m) {
      e.x = goal;
      if (e.mode === 'in') {
        e.carry = Math.min(d.carry || 1, r.vault); r.vault -= e.carry; e.mode = 'out';
        if (e.carry) { SFX.play('steal', { pan: pan(r, VX), gap: 0 }); r.F.push({ k: 'ring', x: VX, y: LH / 2, r: 0.9, c: LAB.T.palette.bad, d: 400 }); }
      } else {
        if (e.carry) { SFX.play('escape', { pan: pan(r, 1), gap: 0 }); r.lostN += e.carry; r.F.shake = 6; }
        r.vault = Math.max(r.vault, 3); // the lab vault refills
        r.e = null; r.wait = 0.8;
      }
    } else { e.x += dir * m; e.dir = dir; }
    e.y = LH / 2 + (d.fly ? Math.sin(e.x * 1.3) * 0.35 : 0);
  }

  function draw(r, now) {
    const x = r.x, p = LAB.T.palette, W = LANE * s, H = LH * s;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = p.floor; x.fillRect(0, 0, W, H);
    x.fillStyle = p.path; x.fillRect(0, s, W, s);
    x.strokeStyle = p.line; x.lineWidth = 1;
    for (let i = 0; i <= LANE; i++) { x.beginPath(); x.moveTo(i * s + 0.5, 0); x.lineTo(i * s + 0.5, H); x.stroke(); }
    const [ox, oy] = r.F.offset(); x.translate(ox, oy);
    // spawn and vault
    const sr = s * (0.35 + 0.05 * Math.sin(now / 200));
    ART.glow(x, s, H / 2, sr * 1.6, p.spawn); ART.ring(x, s, H / 2, sr, p.spawn, 3);
    ART.ring(x, VX * s, H / 2, s * 0.6, p.vault, 2);
    for (let i = 0; i < r.vault; i++) { const a = i / Math.max(1, r.vault) * 6.283 + now / 1800; ART.orb(x, VX * s + Math.cos(a) * s * 0.35, H / 2 + Math.sin(a) * s * 0.35, s * 0.09, p.core); }
    for (const c of r.cores) { ART.glow(x, c.x * s, c.y * s, s * 0.35, p.core); ART.orb(x, c.x * s, c.y * s, s * 0.13, p.core); }
    const e = r.e;
    if (e) ART.drawEnemy(x, r.k, e.x * s, e.y * s, s, { now, id: e.id, ang: e.dir < 0 ? Math.PI : 0, sh: r.d.shield ? e.sh / r.d.shield * 100 : -1, carry: e.carry, hp: e.hp / r.d.hp * 100 });
    r.F.draw(x, s, now);
    // portrait
    const b = r.bx; b.setTransform(1, 0, 0, 1, 0, 0); b.fillStyle = p.floor; b.fillRect(0, 0, 120, 120);
    ART.glow(b, 60, 60, 55, ART.eColor(r.k));
    ART.drawEnemy(b, r.k, 60, 58, 80 / Math.max(0.6, (r.d.size || 0.3) * 2.2), { now, id: 0, sh: r.d.shield ? 100 : -1 });
    if (r.hot || r.e) r.cap.querySelector('.live').textContent = `Hover keeps sending it · click to shoot · killed ${r.killedN} · cores lost ${r.lostN}`;
  }

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    for (const r of rows) { step(r, dt); draw(r, now); }
  }
  let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(build, 200); });
  LAB.start('Enemy lab', build).then(() => requestAnimationFrame(frame));
  window.LABDBG = { rows: () => rows };
})();
