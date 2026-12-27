// Tower lab: one row per tower, one cell per level (weakest to strongest). Hover a cell and test dummies
// walk through its range; the tower fires with the real game's stats, visuals and sounds.
'use strict';
(function () {
  const SHIELD_WAIT = 2.5, SLOW_TIME = 1.2;
  let cells = [], s = 20, target = 'auto', nextId = 1;
  const $ = (id) => document.getElementById(id);

  function build() {
    const { C, T, esc } = LAB;
    const keys = Object.keys(C.towers), levels = (d) => (d.levels ? d.levels.length : 1);
    const stats = (k, l) => SH.towerStats(C.towers[k], l);
    let maxR = 0; for (const k of keys) for (let l = 0; l < levels(C.towers[k]); l++) maxR = Math.max(maxR, stats(k, l).range);
    const cols = Math.max(...keys.map((k) => levels(C.towers[k])));
    const odd = (r) => Math.ceil(r * 2 + 1.5) | 1; // odd, so the tower sits on the centre tile
    const avail = Math.min(innerWidth - 40, 1800) - 240 - cols * 18;
    s = Math.max(10, Math.min(28, Math.floor(avail / cols / odd(maxR))));

    $('targets').innerHTML = '<option value="auto">Auto (what each tower can hit)</option>' +
      Object.keys(C.enemies).map((k) => `<option value="${k}">${esc(ART.eName(k))}${C.enemies[k].fly ? ' (air)' : ''}</option>`).join('');
    $('targets').value = target;

    const rows = $('rows'); rows.innerHTML = ''; cells = [];
    for (const k of keys) {
      const d = C.towers[k], n = levels(d);
      let rowR = 0; for (let l = 0; l < n; l++) rowR = Math.max(rowR, stats(k, l).range);
      const hT = odd(rowR), wT = Math.max(odd(rowR), Math.ceil(250 / s) | 1); // same tile scale in every row
      const row = document.createElement('div'); row.className = 'trow';
      const hits = [d.ground && 'ground', d.air && 'air'].filter(Boolean).join(' + ');
      row.innerHTML = `<div class="tinfo"><h3 style="color:${ART.mix(ART.tColor(k), '#fff', 0.3)}">${esc(ART.tName(k))}</h3>
        <div class="kind">${esc(KIND_TEXT[d.kind] || d.kind)}</div><div>Hits: <b>${hits}</b></div>
        <div>Cost <b>${d.cost}</b>${d.min ? ` · can't hit closer than <b>${d.min}</b> tiles` : ''}</div><div class="dim">${esc(k)} · ${esc(d.kind)}</div></div>`;
      for (let l = 0; l < n; l++) {
        const st = stats(k, l), box = document.createElement('div'); box.className = 'tcell';
        const cv = document.createElement('canvas'); cv.width = wT * s; cv.height = hT * s;
        const cap = document.createElement('div'); cap.className = 'cap';
        box.append(cv, cap); row.append(box);
        const c = { k, d, lvl: l, st, cv, x: cv.getContext('2d'), cap, w: wT, h: hT, cx: wT / 2, cy: hT / 2, hot: false,
          en: [], shells: [], F: ART.makeFx(), cd: 0, ang: -Math.PI / 4, spawnT: 0, kills: 0, dmg: 0, hotT: 0, kinds: 0 };
        cap.innerHTML = capText(c);
        cv.onmouseenter = () => { c.hot = true; c.en = []; c.shells = []; c.kills = 0; c.dmg = 0; c.hotT = 0; c.spawnT = 0; c.cd = 0.15; };
        cv.onmouseleave = () => { c.hot = false; c.en = []; c.shells = []; c.cap.querySelector('.live').textContent = 'Hover to fire'; };
        cells.push(c);
      }
      rows.append(row);
    }
  }
  const KIND_TEXT = { shot: 'Fast single-target shots', chain: 'Lightning that jumps between enemies', pulse: 'Slowing pulse that hits everything around it',
    shell: 'Lobbed shells that burst on the ground', rail: 'Piercing beam through everything in a line', flak: 'Bursting shells for flyers' };

  function capText(c) {
    const { st, d, lvl } = c, spent = SH.towerSpent(d, lvl), dps = st.dmg * st.rate;
    const extra = [];
    if (d.kind === 'chain') extra.push(`jumps to ${st.chain} more (75% each)`);
    if (d.kind === 'pulse') extra.push(`slows ${Math.round(st.slow * 100)}%`, 'hits all in range');
    if (st.splash) extra.push(`splash ${st.splash.toFixed(2)} tiles`);
    if (d.kind === 'rail') extra.push('pierces every enemy in line');
    return `<div><b>Level ${lvl + 1}</b> · ${lvl ? `upgrade ${d.levels[lvl].cost}, ` : ''}total ${spent}</div>
      <div>Damage <b>${fmt(st.dmg)}</b> · ${fmt(st.rate)}/s · range <b>${st.range.toFixed(1)}</b> · DPS <b>${fmt(dps)}</b></div>
      ${extra.length ? `<div class="dim">${extra.join(' · ')}</div>` : ''}<div class="live">Hover to fire</div>`;
  }
  const fmt = (v) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1));

  // ---------- simulation (mirrors sim.js combat) ----------
  function pool(c) {
    const C = LAB.C;
    if (target !== 'auto') return [target];
    const list = Object.keys(C.enemies).filter((k) => !C.enemies[k].boss && (C.enemies[k].fly ? c.d.air : c.d.ground));
    return list.length ? list : Object.keys(C.enemies);
  }
  function spawn(c) {
    const list = pool(c), k = list[c.kinds++ % list.length], d = LAB.C.enemies[k];
    const spread = Math.min(c.st.range * 0.85, c.cy - 0.6);
    c.en.push({ id: nextId++, k, d, x: -0.5, y: c.cy + (Math.random() * 2 - 1) * spread, hp: d.hp, maxhp: d.hp, sh: d.shield || 0, maxsh: d.shield || 0, shT: 0, slowT: 0, slowF: 0, fly: !!d.fly });
    c.spawnT = (d.boss ? 4 : 0.7 + Math.random() * 0.6) * Math.max(1, 1.5 / d.speed);
  }
  function pan(c, x) { const r = c.cv.getBoundingClientRect(); return LAB.panAt(r.left + x * s); }
  function hurt(c, e, dmg) {
    if (e.dead) return;
    const before = e.hp + e.sh;
    if (e.sh > 0) { const a = Math.min(e.sh, dmg); e.sh -= a; dmg -= a; if (a > 0) SFX.play('shield', { pan: pan(c, e.x), gap: 0.15 }); }
    if (e.maxsh) e.shT = SHIELD_WAIT;
    if (dmg > 0) e.hp -= Math.max(dmg * 0.25, dmg - (e.d.armor || 0));
    c.dmg += before - Math.max(0, e.hp + e.sh);
    if (e.hp <= 0) { e.dead = true; c.kills++; ART.die(c.F, e.k, e.x, e.y, pan(c, e.x)); }
  }
  function step(c, dt) {
    c.hotT += dt;
    if ((c.spawnT -= dt) <= 0 && c.en.length < 8) spawn(c);
    for (const e of c.en) {
      if (e.slowT > 0) e.slowT -= dt;
      if (e.maxsh) { if (e.shT > 0) e.shT -= dt; else if (e.sh < e.maxsh) e.sh = Math.min(e.maxsh, e.sh + e.maxsh * 0.25 * dt); }
      e.x += e.d.speed * (e.slowT > 0 ? 1 - e.slowF : 1) * dt;
    }
    c.en = c.en.filter((e) => !e.dead && e.x < c.w + 0.6);
    for (const sh of c.shells) if ((sh.t -= dt) <= 0) {
      ART.boom(c.F, sh.x, sh.y, sh.r, pan(c, sh.x), c.lvl);
      for (const e of c.en) if (!e.fly && Math.hypot(e.x - sh.x, e.y - sh.y) <= sh.r) hurt(c, e, sh.dmg);
    }
    c.shells = c.shells.filter((sh) => sh.t > 0);

    const d = c.d, st = c.st, tx = c.cx, ty = c.cy;
    if (c.cd > 0) c.cd -= dt;
    const can = (e) => !e.dead && (e.fly ? d.air : d.ground);
    const inRange = (e) => { const r = Math.hypot(e.x - tx, e.y - ty); return r <= st.range && r >= (d.min || 0); };
    const P = { pan: pan(c, tx) };
    if (d.kind === 'pulse') {
      if (c.cd > 0) return;
      const hit = c.en.filter((e) => can(e) && inRange(e)); if (!hit.length) return;
      c.cd = 1 / st.rate;
      for (const e of hit) { e.slowF = e.slowT > 0 ? Math.max(e.slowF, st.slow) : st.slow; e.slowT = SLOW_TIME; hurt(c, e, st.dmg); }
      ART.fire(c.F, c.k, c.lvl, tx, ty, Object.assign(P, { r: st.range }));
      return;
    }
    let t = null; for (const e of c.en) if (can(e) && inRange(e) && (!t || e.x > t.x)) t = e; // "first": furthest along
    if (!t) return;
    c.ang = Math.atan2(t.y - ty, t.x - tx);
    if (c.cd > 0) return;
    c.cd = 1 / st.rate; P.ang = c.ang; P.tx = t.x; P.ty = t.y;
    if (d.kind === 'shot') { hurt(c, t, st.dmg); ART.fire(c.F, c.k, c.lvl, tx, ty, P); }
    else if (d.kind === 'flak') { P.r = st.splash; ART.fire(c.F, c.k, c.lvl, tx, ty, P); for (const e of c.en) if (e.fly && Math.hypot(e.x - t.x, e.y - t.y) <= st.splash) hurt(c, e, st.dmg); }
    else if (d.kind === 'shell') { const f = d.flight || 1; c.shells.push({ x: t.x, y: t.y, t: f, r: st.splash, dmg: st.dmg }); P.flight = f; ART.fire(c.F, c.k, c.lvl, tx, ty, P); }
    else if (d.kind === 'rail') {
      const ux = Math.cos(c.ang), uy = Math.sin(c.ang);
      for (const e of c.en) if (can(e)) { const p = (e.x - tx) * ux + (e.y - ty) * uy; if (p > 0 && p < st.range && Math.abs((e.y - ty) * ux - (e.x - tx) * uy) < 0.4) hurt(c, e, st.dmg); }
      P.tx = tx + ux * st.range; P.ty = ty + uy * st.range; ART.fire(c.F, c.k, c.lvl, tx, ty, P);
    } else if (d.kind === 'chain') {
      const pts = [tx, ty], hit = new Set(); let cur = t, dmg = st.dmg;
      for (let j = 0; j <= st.chain && cur; j++) {
        hit.add(cur); pts.push(cur.x, cur.y); hurt(c, cur, dmg); dmg *= 0.75;
        let nb = null, nd = 1.8; for (const e of c.en) if (can(e) && !hit.has(e)) { const r = Math.hypot(e.x - cur.x, e.y - cur.y); if (r < nd) { nd = r; nb = e; } }
        cur = nb;
      }
      P.pts = pts; ART.fire(c.F, c.k, c.lvl, tx, ty, P);
    }
  }

  // ---------- drawing ----------
  function draw(c, now) {
    const x = c.x, p = LAB.T.palette;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = p.floor; x.fillRect(0, 0, c.cv.width, c.cv.height);
    x.strokeStyle = p.line; x.lineWidth = 1;
    for (let i = 0; i <= c.w; i++) { x.beginPath(); x.moveTo(i * s + 0.5, 0); x.lineTo(i * s + 0.5, c.h * s); x.stroke(); }
    for (let j = 0; j <= c.h; j++) { x.beginPath(); x.moveTo(0, j * s + 0.5); x.lineTo(c.w * s, j * s + 0.5); x.stroke(); }
    const [ox, oy] = c.F.offset(); x.translate(ox, oy);
    const col = ART.tColor(c.k);
    ART.rangeCircle(x, s, c.cx, c.cy, c.st.range, c.d.min, col, c.hot ? 1.4 : 0.7);
    x.fillStyle = ART.hexA(col, 0.6); x.font = `${Math.max(10, s * 0.5)}px Segoe UI, sans-serif`; x.textAlign = 'center';
    x.fillText(c.st.range.toFixed(1) + ' tiles', c.cx * s, (c.cy - c.st.range) * s + Math.max(12, s * 0.6));
    for (const e of c.en) ART.drawEnemy(x, e.k, e.x * s, e.y * s, s, { now, id: e.id, slowed: e.slowT > 0, sh: e.maxsh ? e.sh / e.maxsh * 100 : -1, hp: e.hp / e.maxhp * 100 });
    x.save(); x.translate(c.cx * s, c.cy * s); ART.drawTower(x, c.k, c.lvl, s, c.ang, now); x.restore();
    c.F.draw(x, s, now);
    // close-up of the tower in the corner, so the detail of each level is easy to see
    x.setTransform(1, 0, 0, 1, 0, 0);
    const Z = 64; x.fillStyle = ART.hexA(p.floor, 0.85); x.fillRect(4, 4, Z, Z); x.strokeStyle = ART.hexA(col, 0.4); x.strokeRect(4.5, 4.5, Z, Z);
    x.save(); x.translate(4 + Z / 2, 4 + Z / 2); ART.drawTower(x, c.k, c.lvl, Z * 0.62, c.ang, now); x.restore();
    if (c.hot) c.cap.querySelector('.live').textContent = `Kills ${c.kills} · damage dealt ${Math.round(c.dmg / Math.max(1, c.hotT))}/s`;
  }

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    for (const c of cells) { if (c.hot) step(c, dt); draw(c, now); }
  }

  $('targets').onchange = () => { target = $('targets').value; for (const c of cells) { c.en = []; c.kinds = 0; } };
  let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(build, 200); });
  LAB.start('Tower lab', build).then(() => requestAnimationFrame(frame));
  window.LABDBG = { cells: () => cells }; // for tools/sims/browser.js
})();
