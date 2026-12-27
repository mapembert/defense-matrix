// The Research page: spend research points between games. Talks to the server over the game socket
// (hello with the saved profile token, then 'tech' with the full list of owned nodes; the server checks it).
'use strict';
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let ws = null, C = null, T = null, R = null, nodes = [], byId = new Map();
  const themeId = localStorage.dmTheme || 'neon';

  function connect() {
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', token: localStorage.dmToken || '', name: localStorage.dmName || '', theme: themeId }));
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.t === 'welcome') {
        localStorage.dmToken = m.token; C = m.content; T = C.themes[themeId] || C.themes[C.theme];
        const r = document.documentElement.style; for (const k of ['bg', 'text', 'accent', 'bad', 'good', 'credits']) r.setProperty('--' + k, T.palette[k]);
        ART.use(C, T, T.id || themeId);
        nodes = SH.techNodes(C.research, Object.keys(C.towers)); byId = new Map(nodes.map((n) => [n.id, n]));
        R = m.research; $('status').textContent = 'Signed in as ' + m.prof.name + '. Changes save instantly.'; render();
      } else if (m.t === 'research') { R = m.research; render(); }
    };
    ws.onclose = () => { $('status').textContent = 'Disconnected, retrying…'; setTimeout(connect, 1500); };
  }
  const send = (list) => ws && ws.readyState === 1 && ws.send(JSON.stringify({ t: 'tech', list }));
  const tName = (k) => (T.towers[k] && T.towers[k].name) || k;

  // owning a node keeps its prerequisite; dropping one drops everything after it
  function toggle(id) {
    const own = new Set(R.tech), n = byId.get(id);
    if (own.has(id)) { const drop = (x) => { own.delete(x); for (const m of nodes) if (m.req === x && own.has(m.id)) drop(m.id); }; drop(id); }
    else { if (n.req && !own.has(n.req)) return; if (R.earned - R.spent < n.cost) return; own.add(id); }
    if (window.SFX) { SFX.unlock(); SFX.play(own.has(id) ? 'up' : 'sell'); }
    send([...own]);
  }
  function nodeHTML(n) {
    const own = R.tech.includes(n.id), free = R.earned - R.spent, can = !own && (!n.req || R.tech.includes(n.req)) && free >= n.cost;
    return `<button class="node ${own ? 'own' : can ? 'can' : 'no'} ${n.key ? 'key' : ''}" data-id="${n.id}" title="${own ? 'Click to refund' : can ? 'Click to research' : n.req && !R.tech.includes(n.req) ? 'Needs the node before it' : 'Not enough research'}">`
      + `<span class="cost">${n.cost}</span><b>${esc(n.name)}</b><small>${esc(n.desc)}</small></button>`;
  }
  function render() {
    if (!R || !C) return;
    const free = R.earned - R.spent;
    $('pts').textContent = free; $('ofpts').textContent = `${R.spent} spent of ${R.earned} earned · whole tree costs ${nodes.reduce((a, n) => a + n.cost, 0)}`;
    $('rbar').style.width = (R.earned ? R.spent / R.earned * 100 : 0) + '%';
    $('cmd').innerHTML = nodes.filter((n) => n.branch === 'command').map(nodeHTML).join('');
    const br = $('branches'); br.innerHTML = '';
    for (const k of Object.keys(C.towers)) {
      const d = C.towers[k], list = nodes.filter((n) => n.tower === k), lv4 = R.tech.includes(k + '.3'), mast = R.tech.includes(k + '.4');
      const row = document.createElement('div'); row.className = 'br';
      const tw = document.createElement('div'); tw.className = 'tw';
      const ic = document.createElement('canvas'); ic.width = ic.height = 44; const x = ic.getContext('2d'); x.translate(22, 22);
      ART.drawTower(x, k, lv4 ? 3 : 2, 38, -Math.PI / 4, performance.now(), 'a');
      tw.append(ic); tw.insertAdjacentHTML('beforeend', `<div><b>${esc(tName(k))}</b><small>${(SH.TYPES[d.type] || SH.TYPES.kinetic).name} · ${d.cost}</small></div>`);
      row.append(tw); row.insertAdjacentHTML('beforeend', list.map(nodeHTML).join(''));
      if (d.fork) row.insertAdjacentHTML('beforeend', `<div class="forks">${['a', 'b'].map((w) => { const f = d.fork[w];
        return `<div class="${w} ${lv4 ? 'on' : ''}"><b>${w.toUpperCase()} · ${esc(f.name)}</b>${f.up.map(esc).join('<br>')}${f.down ? `<br><i>${esc(f.down)}</i>` : ''}`
          + `<br><span class="m">${mast ? '✔ ' : ''}Mastery: ${esc(f.mtext)}</span></div>`; }).join('')}</div>`);
      br.append(row);
    }
    for (const b of document.querySelectorAll('.node')) b.onclick = () => toggle(b.dataset.id);
    const medal = ['—', 'Bronze', 'Silver', 'Gold'];
    $('maps').innerHTML = '<tr><th>Map</th><th>Best medal</th><th>Challenges</th><th class="r">Research</th></tr>' + C.maps.map((m) => {
      const r = R.maps[m.id] || { medal: 0, ch: [], pts: 0 };
      const chs = (m.challenges || []).map((c) => `<div class="chk ${r.ch.includes(c.id) ? 'done' : ''}">${r.ch.includes(c.id) ? '✔' : '○'} ${esc(c.name.replace(/\{(\w+)\}/g, (_, t) => tName(t)))} (+2)</div>`).join('');
      return `<tr><td><b>${esc(m.name)}</b></td><td>${medal[r.medal]}</td><td>${chs}</td><td class="r"><b>${r.pts}</b> / ${3 + (m.challenges || []).length * 2}</td></tr>`;
    }).join('');
  }
  $('reset').onclick = () => { if (R && R.tech.length) send([]); };
  addEventListener('dm-skin', render);
  connect();
})();
