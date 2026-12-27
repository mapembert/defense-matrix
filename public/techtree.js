// /techtree.html: a one-page visual of the tech tree proposal in docs/TECHTREE.md (design only; nothing here changes the game).
// Tower and enemy pictures are drawn live by ART in the theme picked in the top bar, and names come from that theme.
'use strict';
(function () {
  const esc = (s) => LAB.esc(s);
  const A = '#ff9a3a', B = '#38c8ff', TIER = { common: '#9aa4b0', rare: '#4aa8ff', prototype: '#ffc633' };
  const TYPE = { pulse: 'kinetic', lance: 'kinetic', arc: 'energy', stasis: 'energy', mortar: 'explosive', flak: 'explosive' };
  const ORDER = ['pulse', 'arc', 'stasis', 'mortar', 'lance', 'flak'];

  const FORK = {
    pulse: { cost: 260, a: ['Overdrive', ['Fire rate ×2', 'Damage ×1.2'], 'Overheats after 4 s of firing (1.5 s cooldown)'],
                         b: ['Penetrator', ['Shots pierce 2 enemies', 'Ignores 6 armour', 'Exposes the target: +15% damage taken for 2 s'], ''],
             m: ['Overheat time 4 s → 6 s', 'Pierce 2 → 3'] },
    arc: { cost: 320, a: ['Storm Grid', ['+3 chain jumps', 'No fall-off per jump', 'Every 3rd hit stuns 0.3 s'], ''],
                      b: ['Shieldbreaker', ['×3 damage against shields', 'Shields cannot regenerate for 6 s'], 'No extra chain jumps'],
           m: ['Stun on every 2nd hit', 'Shield lock 6 s → 10 s'] },
    stasis: { cost: 240, a: ['Deep Freeze', ['Slow 75%', 'Slowed 3 s straight = frozen 1 s'], 'Bosses are only slowed'],
                         b: ['Amplifier', ['Enemies in the field take +20% damage', 'Towers in range +10% fire rate'], 'No extra slow'],
              m: ['Freeze 1 s → 1.5 s', 'Amplify +20% → +30%'] },
    mortar: { cost: 400, a: ['Siege Battery', ['Damage ×1.8', 'Splash ×1.3', 'Burning ground: 10 per second for 2 s'], ''],
                         b: ['Cluster', ['Each shell splits into 4 bomblets (35% each)', 'Fire rate ×1.3'], 'Weak against a single armoured target'],
              m: ['Burn 10 → 18 per second', 'Bomblets 4 → 6'] },
    lance: { cost: 480, a: ['Executioner', ['Kills any non-boss under 15% health', '+50% damage to bosses'], ''],
                        b: ['Wide Beam', ['The beam is 2.5× wider', 'Damage ×1.25'], ''],
             m: ['Execute under 20%', 'Fall-off −20% → −12%'] },
    flak: { cost: 300, a: ['Skyscreen', ['Range ×1.3', 'Fliers it hits are grounded 1.5 s, so ground towers can hit them'], ''],
                       b: ['Dual-purpose', ['Can hit ground targets at 60% damage'], ''],
            m: ['Grounded 1.5 s → 2.5 s', 'Ground damage 60% → 80%'] },
  };

  const CARDS = [
    ['Hollow Point', 'common', 'Kinetic: +25% damage against targets with no armour.', 'bullet'],
    ['Supply Drop', 'common', '+150 credits right now.', 'crate'],
    ['Salvage Crews', 'common', 'Selling refunds 90% for the rest of the game.', 'wrench'],
    ['Forward Observer', 'common', 'Mortar range +1 tile, minimum range −0.5.', 'scope'],
    ['Capacitor Banks', 'rare', 'Arc and Stasis: the first shot after 3 s idle deals ×3.', 'bolt'],
    ['Conductive Rounds', 'rare', 'Slowed enemies take +30% Energy damage.', 'snow'],
    ['Ricochet', 'rare', 'Pulse shots bounce once to a second target at 50%.', 'bounce'],
    ['Thermite', 'rare', 'Explosive hits leave 1.5 s of burning ground.', 'fire'],
    ['Interest', 'rare', 'After each wave, gain 5% of unspent credits (max 100).', 'coin'],
    ['Overclock Protocol', 'rare', 'All towers +15% fire rate; towers cost 10% more.', 'gauge'],
    ['Black Budget', 'prototype', 'Level 4 forks cost 40% less.', 'coin'],
    ['Twin Fork', 'prototype', 'One tower may take BOTH Level 4 forks.', 'fork'],
    ['Last Stand', 'prototype', 'Each core lost gives every tower +8% damage.', 'skull'],
  ];

  // research tree: command trunk + one branch per tower. req = the node that must be owned first.
  const CMD = [
    { id: 'log1', n: 'Logistics I', c: 1, d: 'Start every game with +50 credits.' },
    { id: 'log2', n: 'Logistics II', c: 2, d: 'Start with +100 credits (replaces Logistics I).', req: 'log1' },
    { gap: 1 },
    { id: 'early', n: 'Early-call bonus', c: 1, d: 'The bonus for calling a wave early is ×1.25.' },
    { id: 'drones', n: 'Recovery drones', c: 2, d: 'Dropped cores float home 30% faster.' },
    { id: 'reroll', n: 'Doctrine reroll', c: 2, d: 'Reroll one doctrine card offer per game.' },
    { id: 'vet', n: 'Veteran crews', c: 2, d: 'Towers rank up at 25 / 75 / 200 kills, +5% damage per rank.' },
    { id: 'target', n: 'Target control', c: 1, d: 'Set each tower to target first, last, strongest, fastest or air first.' },
  ];
  const branch = (k) => [
    { id: k + '1', n: 'Field kit', c: 1, d: 'Level 1 of this tower costs 10% less.' },
    { id: k + '2', n: 'Drill', c: 1, d: 'Doctrine offers that affect this tower show 4 cards instead of 3.', req: k + '1' },
    { id: k + '3', n: 'Unlock Level 4', c: 2, key: true, d: 'Level 4 forks become buyable for this tower.', req: k + '2' },
    { id: k + '4', n: 'Mastery', c: 3, d: () => `Boosts whichever fork you pick. A: ${FORK[k].m[0]}. B: ${FORK[k].m[1]}.`, req: k + '3' },
  ];
  const NODES = {}; for (const n of CMD) if (n.id) NODES[n.id] = n; for (const k of ORDER) for (const n of branch(k)) NODES[n.id] = n;
  const TOTAL = Object.values(NODES).reduce((a, n) => a + n.c, 0), BUDGET = 21;
  const own = new Set(JSON.parse(localStorage.dmTechDemo || '[]'));
  const spent = () => [...own].reduce((a, id) => a + (NODES[id] ? NODES[id].c : 0), 0);

  // ---------- live pictures ----------
  const pics = []; // { cv, kind: 't'|'e', k, lvl, s, spin }
  function pic(kind, k, lvl, w, h, spin) { return `<canvas data-pic="${kind}" data-k="${k}" data-l="${lvl}" data-spin="${spin || 0}" width="${w}" height="${h}" style="width:${w}px;height:${h}px"></canvas>`; }
  function collect() {
    pics.length = 0; const dpr = devicePixelRatio || 1;
    document.querySelectorAll('canvas[data-pic]').forEach((cv) => {
      const w = parseInt(cv.style.width), h = parseInt(cv.style.height); cv.width = w * dpr; cv.height = h * dpr;
      pics.push({ cv, x: cv.getContext('2d'), w, h, dpr, kind: cv.dataset.pic, k: cv.dataset.k, lvl: +cv.dataset.l, spin: +cv.dataset.spin });
    });
  }
  function frame(now) {
    for (const p of pics) {
      const r = p.cv.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) continue;
      const x = p.x; x.setTransform(p.dpr, 0, 0, p.dpr, 0, 0); x.clearRect(0, 0, p.w, p.h);
      if (p.kind === 't') {
        const s = Math.min(p.w, p.h) * 0.6, ang = -0.6 + Math.sin(now / 1400 + p.spin) * 0.5;
        if (p.lvl === 3) { const g = x.createRadialGradient(p.w / 2, p.h / 2, 0, p.w / 2, p.h / 2, p.w / 2); const c = p.k.endsWith('a') ? A : B; g.addColorStop(0, c + '55'); g.addColorStop(1, c + '00'); x.fillStyle = g; x.fillRect(0, 0, p.w, p.h); }
        const k = p.k.replace(/[ab]$/, '');
        x.save(); x.translate(p.w / 2, p.h / 2); ART.drawTower(x, k, Math.min(2, p.lvl), s, ang, now); x.restore();
      } else if (p.kind === 'e') {
        const d = LAB.C.enemies[p.k], s = Math.min(p.w, p.h) / Math.max(0.6, (d.size || 0.3) * 2.4);
        ART.drawEnemy(x, p.k, p.w / 2, p.h / 2, s, { now, id: p.spin, sh: d.shield ? 100 : -1 });
      } else if (p.kind === 'g') glyph(x, p.k, p.w, p.h, now, p.spin);
    }
    requestAnimationFrame(frame);
  }
  // little animated symbols for the doctrine cards
  function glyph(x, k, w, h, now, i) {
    const cx = w / 2, cy = h / 2, u = h * 0.32, t = now / 1000 + i, col = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#fff';
    x.strokeStyle = x.fillStyle = col; x.lineWidth = 2.2; x.lineCap = x.lineJoin = 'round';
    const L = (a, b, c, d) => { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); };
    const C = (a, b, r, f) => { x.beginPath(); x.arc(a, b, r, 0, 6.283); f ? x.fill() : x.stroke(); };
    switch (k) {
      case 'bullet': { const bx = cx - u * 2 + ((t * 1.2) % 1) * u * 4; x.beginPath(); x.moveTo(bx - u * 0.7, cy - u * 0.25); x.lineTo(bx + u * 0.3, cy - u * 0.25); x.quadraticCurveTo(bx + u * 0.8, cy, bx + u * 0.3, cy + u * 0.25); x.lineTo(bx - u * 0.7, cy + u * 0.25); x.closePath(); x.fill(); break; }
      case 'crate': { const y = cy - u * 0.4 + Math.abs(Math.sin(t * 2)) * -u * 0.3; x.strokeRect(cx - u * 0.7, y, u * 1.4, u * 1.1); L(cx - u * 0.7, y, cx + u * 0.7, y + u * 1.1); L(cx + u * 0.7, y, cx - u * 0.7, y + u * 1.1); L(cx, y, cx, y - u * 0.6); x.beginPath(); x.arc(cx, y - u * 0.6, u * 0.8, Math.PI, 0); x.stroke(); break; }
      case 'wrench': x.save(); x.translate(cx, cy); x.rotate(Math.sin(t * 2) * 0.4); L(-u, u * 0.6, u * 0.4, -u * 0.4); x.beginPath(); x.arc(u * 0.6, -u * 0.6, u * 0.35, 0.8, 5.6); x.stroke(); x.restore(); break;
      case 'scope': C(cx, cy, u * 0.9); L(cx - u * 1.2, cy, cx + u * 1.2, cy); L(cx, cy - u * 1.2, cx, cy + u * 1.2); C(cx + Math.sin(t) * u * 0.4, cy + Math.cos(t * 1.3) * u * 0.3, u * 0.12, 1); break;
      case 'bolt': x.globalAlpha = 0.6 + 0.4 * Math.sin(t * 8); x.beginPath(); x.moveTo(cx + u * 0.2, cy - u * 1.1); x.lineTo(cx - u * 0.5, cy + u * 0.1); x.lineTo(cx + u * 0.1, cy + u * 0.1); x.lineTo(cx - u * 0.2, cy + u * 1.1); x.lineTo(cx + u * 0.6, cy - u * 0.2); x.lineTo(cx, cy - u * 0.2); x.closePath(); x.fill(); x.globalAlpha = 1; break;
      case 'snow': x.save(); x.translate(cx, cy); x.rotate(t * 0.4); for (let a = 0; a < 6; a++) { x.rotate(1.047); L(0, 0, 0, -u); L(0, -u * 0.6, -u * 0.25, -u * 0.85); L(0, -u * 0.6, u * 0.25, -u * 0.85); } x.restore(); break;
      case 'bounce': { const p = (t * 0.8) % 1, bx = cx - u * 1.6 + p * u * 3.2, by = cy + u * 0.8 - Math.abs(Math.sin(p * Math.PI * 2)) * u * 1.4; L(cx - u * 1.8, cy + u, cx + u * 1.8, cy + u); C(bx, by, u * 0.2, 1); break; }
      case 'fire': for (let k2 = 0; k2 < 3; k2++) { const fx = cx + (k2 - 1) * u * 0.6, hh = u * (0.8 + 0.3 * Math.sin(t * 7 + k2 * 2)); x.beginPath(); x.moveTo(fx - u * 0.3, cy + u * 0.8); x.quadraticCurveTo(fx - u * 0.35, cy, fx, cy + u * 0.8 - hh * 1.6); x.quadraticCurveTo(fx + u * 0.35, cy, fx + u * 0.3, cy + u * 0.8); x.closePath(); x.fill(); } break;
      case 'coin': x.save(); x.translate(cx, cy); x.scale(Math.cos(t * 2), 1); C(0, 0, u * 0.8); C(0, 0, u * 0.55); x.restore(); break;
      case 'gauge': x.beginPath(); x.arc(cx, cy + u * 0.5, u * 1.1, Math.PI, 0); x.stroke(); { const a = Math.PI + 0.3 + (0.5 + 0.5 * Math.sin(t * 2)) * 2.5; L(cx, cy + u * 0.5, cx + Math.cos(a) * u, cy + u * 0.5 + Math.sin(a) * u); } break;
      case 'fork': { L(cx - u * 1.4, cy, cx - u * 0.2, cy); x.beginPath(); x.moveTo(cx - u * 0.2, cy); x.quadraticCurveTo(cx + u * 0.3, cy, cx + u * 1.2, cy - u * 0.8); x.stroke(); x.beginPath(); x.moveTo(cx - u * 0.2, cy); x.quadraticCurveTo(cx + u * 0.3, cy, cx + u * 1.2, cy + u * 0.8); x.stroke(); const g = 0.5 + 0.5 * Math.sin(t * 3); x.fillStyle = A; x.globalAlpha = g; C(cx + u * 1.2, cy - u * 0.8, u * 0.22, 1); x.fillStyle = B; x.globalAlpha = 1 - g; C(cx + u * 1.2, cy + u * 0.8, u * 0.22, 1); x.globalAlpha = 1; break; }
      case 'skull': C(cx, cy - u * 0.2, u * 0.75); x.strokeRect(cx - u * 0.4, cy + u * 0.4, u * 0.8, u * 0.45); C(cx - u * 0.3, cy - u * 0.25, u * 0.16, 1); C(cx + u * 0.3, cy - u * 0.25, u * 0.16, 1); break;
    }
  }

  // ---------- page ----------
  function build() {
    const tn = (k) => esc(ART.tName(k)), en = (k) => esc(ART.eName(k)), th = LAB.T;
    const typeRow = (ty, label, ks, note) => `<div class="rw">${ks.map((k) => pic('t', k, 1, 44, 44, ks.indexOf(k))).join('')}<div><b>${label}</b><small>${ks.map(tn).join(' · ')}</small><br><small>${note}</small></div></div>`;
    const cell = (cls, big, txt) => `<div class="c ${cls}"><big>${big}</big>${txt}</div>`;
    const forkCard = (k) => { const f = FORK[k], o = (side, d) => `<div class="opt ${side}"><span class="k">4${side.toUpperCase()}</span><span class="t">${esc(d[0])}</span><ul>${d[1].map((t) => `<li>${esc(t)}</li>`).join('')}${d[2] ? `<li class="con">${esc(d[2])}</li>` : ''}</ul></div>`;
      return `<div class="fk panelBox"><h3>${tn(k)} <span class="badge b-${TYPE[k]}">${TYPE[k]}</span></h3>
        <div class="lv">${[0, 1, 2].map((l) => `<div class="st">${pic('t', k, l, 62, 62, l)}<div>Lv ${l + 1}</div></div>`).join('<span class="ar">›</span>')}
          <span class="ar">›</span><div class="st">${pic('t', k + 'a', 3, 62, 62, 4)}<div style="color:${A}">4A</div></div><div class="st">${pic('t', k + 'b', 3, 62, 62, 5)}<div style="color:${B}">4B</div></div></div>
        <svg class="split" viewBox="0 0 100 34" preserveAspectRatio="none"><path d="M50 0 V12 Q50 18 40 18 H27 Q25 18 25 26 V34" stroke="${A}" stroke-width="2" fill="none" vector-effect="non-scaling-stroke"/><path d="M50 0 V12 Q50 18 60 18 H73 Q75 18 75 26 V34" stroke="${B}" stroke-width="2" fill="none" vector-effect="non-scaling-stroke"/></svg><div class="pick1">pick one</div>
        <div class="ab">${o('a', f.a)}${o('b', f.b)}</div><div class="cost">Level 4 costs ${f.cost} credits · unlocked by research</div></div>`; };
    const waves = 12, picks = [3, 6, 9];
    document.getElementById('tt').innerHTML = `
      <div class="hero"><h1>TECH TREE</h1>
        <p>The upgrade plan: real choices with trade-offs, both during a game and between games. <b>Now in the game:</b> 1 damage types, 2 Level 4 forks and 4 research (spend it at <a href="/research">/research</a>), plus the Flame and Boost towers. 3 doctrine cards is not built yet; exact numbers may differ from this picture.
        Pictures and names follow the theme in the top bar, so try <b>${esc(th.name)}</b> and the others.</p>
        <div class="flow">
          <a href="#s1"><span class="tag">foundation</span><b>1 · Damage types</b><small>Every tower is strong against something</small></a>
          <a href="#s2"><span class="tag">in game · credits</span><b>2 · Level 4 forks</b><small>One of two specialisations per tower</small></a>
          <a href="#s3"><span class="tag">in game · free</span><b>3 · Doctrine cards</b><small>Pick 1 of 3 every few waves</small></a>
          <a href="#s4"><span class="tag">between games</span><b>4 · Research tree</b><small>Earned with medals, reset for free</small></a>
        </div></div>

      <h2 id="s1"><span class="n">1</span>Damage types <span class="when">foundation</span></h2>
      <p class="lead">Each tower gets a damage type, and each enemy defence resists some types. Mixed waves become a puzzle: you build to counter what is coming.</p>
      <div class="dmg"><div class="panelBox"><div class="mx">
          <div></div>
          <div class="hd">${pic('e', 'brute', 0, 56, 50)}<b>Armour</b><br><small>${en('brute')}, ${en('colossus')}</small></div>
          <div class="hd">${pic('e', 'warden', 0, 56, 50)}<b>Shield</b><br><small>${en('warden')}</small></div>
          <div class="hd">${pic('e', 'glider', 0, 56, 50)}<b>Flying</b><br><small>${en('glider')}</small></div>
          ${typeRow('kinetic', 'Kinetic', ['pulse', 'lance'], 'the reliable all-rounder')}${cell('normal', 'Full', 'armour applies')}${cell('normal', '×1.0', 'against shields')}${cell('strong', 'Yes', 'both hit air')}
          ${typeRow('energy', 'Energy', ['arc', 'stasis'], 'the shield breakers')}${cell('weak', '×2 armour', 'armour counts twice')}${cell('strong', '×1.75', 'against shields')}${cell('normal', 'Some', `${tn('stasis')} only`)}
          ${typeRow('explosive', 'Explosive', ['mortar', 'flak'], 'the armour crackers')}${cell('strong', '½ armour', 'armour halved')}${cell('weak', '×0.6', 'against shields')}${cell('normal', 'Some', `${tn('flak')} only`)}
        </div></div>
        <div class="counter">
          ${[['brute', 'mortar', 'Explosive halves armour, so the slow tanks melt under shells.'], ['warden', 'arc', 'Energy strips shields at ×1.75; Shieldbreaker stops them coming back.'],
             ['glider', 'flak', 'Fliers skip your maze. Skyscreen can ground them so everything else joins in.'], ['colossus', 'lance', 'The boss needs single big hits: Executioner adds +50% against bosses.']]
            .map(([e, t, p]) => `<div class="vs panelBox">${pic('e', e, 0, 60, 54, 1)}<span class="arrow">◀</span>${pic('t', t, 2, 60, 60, 2)}<p><b>${en(e)}</b> is countered by <b>${tn(t)}</b>. ${esc(p)}</p></div>`).join('')}
        </div></div>

      <h2 id="s2"><span class="n">2</span>Level 4 forks <span class="when">in game · credits</span></h2>
      <p class="lead">Levels 1 to 3 stay as they are. After Level 3 a tower can take <b>one</b> of two Level 4 upgrades, and the other is locked for that tower.
      They change <i>how</i> a tower plays, not just its numbers. A Level 4 tower is worth about 1.6 to 1.8 Level 3 towers, so it is a choice, not automatic.</p>
      <div class="forks">${ORDER.map(forkCard).join('')}</div>

      <h2 id="s3"><span class="n">3</span>Doctrine cards <span class="when">in game · free</span></h2>
      <p class="lead">Every few waves the game pauses and deals <b>3 random cards: pick 1</b>. A game ends with 3 to 5 doctrines, so no two games play the same.
      The cards change rules ("shots bounce", "one tower takes both forks"), and the fun is finding combinations.</p>
      <div class="panelBox"><div class="tl"><div class="line"></div>
        ${Array.from({ length: waves }, (_, i) => { const w = i + 1, pos = (i / (waves - 1)) * 100, pk = picks.includes(w), boss = w === waves;
          return `<div class="w${pk ? ' pick' : ''}${boss ? ' boss pick' : ''}" style="left:${pos}%">${w}</div>${pk || boss ? `<div class="lab" style="left:${pos}%;${boss ? 'transform:translateX(-85%)' : ''}">${boss ? 'boss · pick 1 of 3' : 'pick 1 of 3'}</div>` : ''}`; }).join('')}
      </div>
      <div class="legend">${Object.entries(TIER).map(([t, c]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')}<span style="opacity:.7">· 13 of the planned 24 to 30 cards</span></div>
      <div class="deck">${CARDS.map(([n, t, d, g], i) => `<div class="card2" style="--tc:${TIER[t]}"><span class="tier">${t}</span><span class="nm">${esc(n)}</span>${pic('g', g, 0, 130, 65, i)}<span>${esc(d)}</span></div>`).join('')}</div></div>

      <h2 id="s4"><span class="n">4</span>Research tree <span class="when">between games</span></h2>
      <p class="lead">Medals and challenges on each map earn <b>Research</b>, once each, so there is no grinding. Spend it on a Command trunk and one branch per tower.
      There are ${TOTAL} points of research but only ${BUDGET} to earn today, so you specialise. <b>Try it: click nodes to buy them, click again to refund.</b> Reset is always free.</p>
      <div class="rs"><div class="tree">
          <div class="col cmd"><div class="top"><div style="font-size:30px;line-height:44px">★</div><b>Command</b></div>${CMD.map((n) => n.gap ? '<div class="gap"></div>' : nodeHtml(n)).join('')}</div>
          ${ORDER.map((k) => `<div class="col"><div class="top">${pic('t', k, 2, 48, 48, 3)}<b>${tn(k)}</b></div>${branch(k).map(nodeHtml).join('')}</div>`).join('')}
        </div>
        <div class="side">
          <div class="panelBox budget"><small>Research left</small><br><big id="left"></big> <small>of ${BUDGET}</small><div class="meter"><i id="rbar"></i></div>
            <small id="spentTxt"></small><div style="margin-top:8px;display:flex;gap:8px"><button id="reset">Reset (free)</button></div></div>
          <div class="panelBox" id="info"><b>Hover a node</b>Its effect shows here. A double border marks the node that unlocks a tower's Level 4 forks.</div>
          <div class="panelBox earn"><b style="color:var(--accent)">How you earn Research</b><table>
            <tr><td><span class="medal" style="background:#c8824a"></span>Bronze medal</td><td>+1</td></tr>
            <tr><td><span class="medal" style="background:#c8d0d8"></span>Silver medal</td><td>+1</td></tr>
            <tr><td><span class="medal" style="background:#ffd23b"></span>Gold medal</td><td>+1</td></tr>
            <tr><td>2 challenges per map<br><small style="opacity:.7">e.g. win without ${tn('mortar')}; lose no cores after wave 10</small></td><td>+2 each</td></tr>
            <tr><td><b>Per map</b></td><td><b>7</b></td></tr><tr><td><b>7 maps today</b></td><td><b>49</b></td></tr></table></div>
        </div></div>

      <h2 id="s5"><span class="n">5</span>Fair play and the plan</h2>
      <div class="foot4">
        <div class="panelBox"><h4>Leaderboards stay fair</h4><ul>
          <li>Every score records the Research and cards used, shown as a tag like <span class="chip">R12</span>.</li>
          <li>The <b>daily challenge</b> and a new <b>Classic</b> board use no research: everyone starts equal.</li>
          <li>Medals keep their rules (cores kept), so research makes them easier, not free.</li></ul></div>
        <div class="panelBox"><h4>Balance targets for the sims</h4><ul>
          <li>Average play on First Light with no research: <b>silver</b>. With 15 Research: <b>gold</b>.</li>
          <li>No single card raises the win rate by more than 10 points.</li>
          <li>Each fork is the better pick on at least one map or wave mix.</li>
          <li>Level 4 ≈ 1.6 to 1.8 Level 3 towers for its cost.</li></ul></div>
        <div class="panelBox"><h4>Build order</h4><ol>
          <li><b>Damage types</b> and targeting modes: the smallest step, and it changes play the most.</li>
          <li><b>Level 4 forks</b>: stats, behaviours, panel buttons, lab cells, and skin art for each fork.</li>
          <li><b>Doctrine cards</b>: card file, pick screen, saved in resumes.</li>
          <li><b>Research tree</b>: profile data, a research page, leaderboard tags.</li></ol></div>
      </div>
      <p class="foot" style="margin-top:22px">Full write-up: <code>docs/TECHTREE.md</code>. This page is a picture of the proposal; your clicks on the research tree are only saved in this browser.</p>`;
    wire(); collect(); paint();
  }
  function nodeHtml(n) { return `${n.req ? `<div class="link" data-for="${n.id}"></div>` : '<div class="gap"></div>'}<div class="nd${n.key ? ' key' : ''}" data-id="${n.id}">${esc(n.n)}<span class="c">${n.c} research</span></div>`; }
  const canBuy = (n) => !own.has(n.id) && (!n.req || own.has(n.req)) && spent() + n.c <= BUDGET;
  function refund(id) { own.delete(id); for (const n of Object.values(NODES)) if (n.req === id && own.has(n.id)) refund(n.id); }
  function paint() {
    document.querySelectorAll('.nd').forEach((el) => { const n = NODES[el.dataset.id]; el.classList.toggle('own', own.has(n.id)); el.classList.toggle('ready', canBuy(n)); });
    document.querySelectorAll('.link').forEach((el) => el.classList.toggle('on', own.has(el.dataset.for)));
    const s = spent(); document.getElementById('left').textContent = BUDGET - s; document.getElementById('rbar').style.width = (100 - s / BUDGET * 100) + '%';
    const unl = ORDER.filter((k) => own.has(k + '3')).map((k) => ART.tName(k));
    document.getElementById('spentTxt').textContent = unl.length ? 'Level 4 unlocked: ' + unl.join(', ') : 'No Level 4 forks unlocked yet';
    localStorage.dmTechDemo = JSON.stringify([...own]);
  }
  function wire() {
    const info = document.getElementById('info');
    document.querySelectorAll('.nd').forEach((el) => {
      const n = NODES[el.dataset.id];
      el.onmouseenter = () => { const d = typeof n.d === 'function' ? n.d() : n.d; info.innerHTML = `<b>${esc(n.n)}</b>${esc(d)}<br><span style="color:var(--credits)">${n.c} research</span>${n.req ? `<br><small style="opacity:.7">Needs ${esc(NODES[n.req].n)} first</small>` : ''}`; };
      el.onclick = () => { if (own.has(n.id)) { refund(n.id); SFX.play('sell'); } else if (canBuy(n)) { own.add(n.id); SFX.play(n.key ? 'up' : 'build'); } else SFX.play('err'); paint(); };
    });
    document.getElementById('reset').onclick = () => { own.clear(); SFX.play('sell'); paint(); };
  }
  LAB.start('Tech tree', build).then(() => requestAnimationFrame(frame));
})();
