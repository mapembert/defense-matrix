// Defense Matrix sound engine. Everything is synthesised live with the Web Audio API (no files, no libraries):
// oscillators + filtered noise + pitch/volume envelopes, panned in stereo, glued with a compressor and a
// little reverb. Each voice takes a level (0..2) so upgraded towers sound heavier.
// Themes can replace any sound with a file: "sounds": { "laser": "zap.ogg", "tower:pulse": "x.ogg" } in the
// theme JSON, files in content/themes/<id>/. See docs/CONTENT.md.
'use strict';
window.SFX = (function () {
  let ac = null, dry = null, wet = null, master = null, comp = null, noiseBuf = null, on = localStorage.dmSound !== '0';
  let vol = localStorage.dmVol != null ? +localStorage.dmVol : 0.7;
  const last = {}, buffers = {}, pending = {};
  let custom = null; // a theme skin's own synth voices: { 'tower:pulse': (out, t, o, kit) => wetAmount }
  // Sounds playing now: { id, end }. Each sound of one kind can overlap a few times, and gets quieter and simpler as it does,
  // so a big defence stays a mix of different guns instead of one loud blur. News (cores, waves, bosses) always plays.
  const live = [], SAME = 5, ALL = 48, CROWD = { die: 1, spawn: 1, boom: 1, pop: 1 };
  let ends = 0; // when the sound being built now goes quiet

  function init() {
    if (ac) return;
    // iPhone: count as media playback, so the ring/silent switch doesn't mute the game (iOS 16.4 and later)
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    ac = new (window.AudioContext || window.webkitAudioContext)();
    comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.15;
    master = ac.createGain(); master.gain.value = vol * 0.8;
    master.connect(comp); comp.connect(ac.destination);
    dry = ac.createGain(); dry.connect(master);
    // reverb: a generated stereo impulse response (2 s of decaying noise)
    const n = Math.floor(ac.sampleRate * 2), ir = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); }
    const rev = ac.createConvolver(); rev.buffer = ir; wet = ac.createGain(); wet.gain.value = 1;
    wet.connect(rev); rev.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    for (const [name, url] of Object.entries(pending)) decode(name, url);
  }

  // iPhones only let audio start as a finger lifts, not as it lands, and stop it after a call or an app switch
  // (state 'interrupted'). So every finished tap checks that sound is running and wakes it if not.
  function wake() { if (ac && ac.state !== 'running') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } }
  for (const ev of ['touchend', 'pointerup', 'click', 'keydown']) addEventListener(ev, wake, true);

  // ---------- building blocks ----------
  // out: the voice's input node. t: start time. Volumes are peak gains.
  function env(g, t, vol, att, dur) {
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  function osc(out, type, f0, f1, t, dur, vol, o = {}) {
    const s = ac.createOscillator(), g = ac.createGain();
    s.type = type; s.frequency.setValueAtTime(f0, t); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    if (o.detune) s.detune.value = o.detune;
    env(g, t, vol, o.att || 0.003, dur);
    let node = s;
    if (o.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; f.Q.value = o.q || 0.7; node.connect(f); node = f; }
    node.connect(g); g.connect(out); s.start(t); s.stop(t + dur + 0.05); ends = Math.max(ends, t + dur);
    return s;
  }
  function nz(out, ftype, f0, f1, q, t, dur, vol, att) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = ftype; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    env(g, t, vol, att || 0.002, dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05); ends = Math.max(ends, t + dur);
  }
  function fm(out, type, c0, c1, mf, depth, t, dur, vol, att) { // a growly, buzzy tone
    const m = ac.createOscillator(), mg = ac.createGain();
    m.type = 'square'; m.frequency.value = mf; mg.gain.value = depth; m.connect(mg);
    const s = osc(out, type, c0, c1, t, dur, vol, { att }); mg.connect(s.frequency);
    m.start(t); m.stop(t + dur + 0.05);
  }
  const KITS = { osc: (...a) => osc(...a), nz: (...a) => nz(...a), fm: (...a) => fm(...a) };
  const notes = (out, type, list, step, t, dur, vol) => list.forEach((f, i) => osc(out, type, f, f, t + i * step, dur, vol));

  // ---------- the voices ----------
  // Each returns its reverb amount. o = { L: level 0..2, size, flight }
  const V = {
    // towers
    laser(out, t, o) { const L = o.L, p = 1 - L * 0.12;
      osc(out, 'square', 1700 * p, 520 * p, t, 0.075, 0.10);
      if (L >= 1) osc(out, 'sawtooth', 1700 * p, 480 * p, t, 0.08, 0.06, { detune: 14 });
      nz(out, 'highpass', 4500, 4500, 0.7, t, 0.025, 0.12);
      if (L >= 2) osc(out, 'sine', 240, 90, t, 0.1, 0.22);
      return 0.12; },
    arc(out, t, o) { const L = o.L, dur = 0.16 + L * 0.05;
      fm(out, 'sawtooth', 900, 140, 57 + L * 20, 600, t, dur, 0.09);
      nz(out, 'bandpass', 5000, 1800, 3, t, dur, 0.22);
      for (let i = 0; i < 3 + L * 2; i++) nz(out, 'highpass', 6000, 6000, 1, t + Math.random() * dur, 0.014, 0.25);
      return 0.22; },
    stasis(out, t, o) { const L = o.L;
      osc(out, 'sine', 330, 165, t, 0.45, 0.16, { att: 0.04 });
      osc(out, 'triangle', 495, 247, t, 0.4, 0.06, { att: 0.04 });
      nz(out, 'lowpass', 2400, 300, 1, t, 0.4, 0.05, 0.05);
      if (L >= 1) osc(out, 'sine', 110, 82, t, 0.55, 0.14, { att: 0.05 });
      if (L >= 2) osc(out, 'sine', 1320, 1980, t + 0.03, 0.35, 0.03, { att: 0.05 });
      return 0.35; },
    mortar(out, t, o) { const L = o.L; // the launch: a deep cough that gets heavier per level
      osc(out, 'sine', 170 - L * 25, 46 - L * 8, t, 0.24 + L * 0.06, 0.5);
      nz(out, 'lowpass', 700 - L * 120, 150, 0.8, t, 0.14 + L * 0.04, 0.35 + L * 0.06);
      if (L >= 1) osc(out, 'triangle', 90, 34, t, 0.3 + L * 0.05, 0.22);
      if (L >= 2) nz(out, 'lowpass', 260, 60, 1.2, t + 0.02, 0.35, 0.3);
      if (o.flight) osc(out, 'sine', 1900 - L * 250, 600 - L * 80, t + 0.12, Math.max(0.2, o.flight - 0.1), 0.018, { att: 0.08 }); // the whistle
      return 0.2 + L * 0.06; },
    // the shell landing: crack, deep body, sub drop and a rolling rumble. Each level adds weight and a longer tail.
    boom(out, t, o) { const L = o.L || 0, sz = Math.min(2.4, o.size || 1.2), d = 0.55 + 0.12 * sz + L * 0.25;
      nz(out, 'bandpass', 2600, 900, 0.9, t, 0.05, 0.22 - L * 0.04);              // crack
      nz(out, 'lowpass', 1100 - L * 250, 55, 0.8, t, d, 0.62 + L * 0.06);       // body
      osc(out, 'sine', 78 - L * 10, 26 - L * 3, t, d * 1.1, 0.62 + L * 0.08);    // sub thump
      osc(out, 'triangle', 52 - L * 6, 22, t + 0.01, d * 0.8, 0.22 + L * 0.06);  // chest punch
      if (L >= 1) nz(out, 'lowpass', 320, 40, 1.4, t + 0.07, d + 0.5, 0.42, 0.06); // debris rumble
      if (L >= 1) nz(out, 'highpass', 2400, 1500, 0.6, t + 0.09, 0.3 + L * 0.1, 0.05, 0.03); // falling grit
      if (L >= 2) { osc(out, 'sine', 44, 19, t + 0.02, 1.7, 0.45, { att: 0.02 });            // ground shake
        nz(out, 'lowpass', 480, 70, 0.8, t + 0.2, 0.9, 0.22, 0.05); }                         // distant echo
      return 0.28 + L * 0.12; },
    rail(out, t, o) { const L = o.L, h = 0.08;
      osc(out, 'sine', 300, 2600, t, h + 0.02, 0.05, { att: h });
      nz(out, 'highpass', 1800, 1800, 0.7, t + h, 0.1, 0.35);
      osc(out, 'sawtooth', 3200, 90, t + h, 0.38, 0.12);
      osc(out, 'sine', 110, 38, t + h, 0.35, 0.4);
      if (L >= 1) osc(out, 'square', 1600, 60, t + h, 0.3, 0.04);
      if (L >= 2) nz(out, 'bandpass', 900, 200, 2, t + h, 0.5, 0.18);
      return 0.45; },
    flak(out, t, o) { const n = 2 + o.L;
      for (let i = 0; i < n; i++) { const tt = t + i * 0.05; nz(out, 'bandpass', 1600, 600, 1.2, tt, 0.07, 0.35); osc(out, 'sine', 260, 90, tt, 0.06, 0.15); }
      return 0.2; },

    flame(out, t, o) { const L = o.L; // a roaring whoosh of burning fuel
      nz(out, 'bandpass', 900 + L * 150, 500, 0.8, t, 0.22, 0.3, 0.02);
      nz(out, 'lowpass', 400, 160, 1, t, 0.25, 0.25, 0.03);
      if (L >= 1) nz(out, 'highpass', 3500, 2500, 0.5, t + 0.02, 0.12, 0.06);
      return 0.12; },
    scatter(out, t, o) { const n = 3 + o.L; // a quick run of hollow thumps as the charges leave the drum
      for (let i = 0; i < n; i++) osc(out, 'sine', 330 + i * 35, 120, t + i * 0.022, 0.08, 0.2);
      nz(out, 'lowpass', 900, 250, 0.8, t, 0.12, 0.2);
      return 0.12; },
    pop(out, t) { const p = 0.85 + Math.random() * 0.3; nz(out, 'lowpass', 1500 * p, 200, 0.8, t, 0.16, 0.3); osc(out, 'sine', 150 * p, 48, t, 0.15, 0.3); return 0.15; },
    hiss(out, t) { nz(out, 'highpass', 5000, 2200, 0.7, t, 0.6, 0.18, 0.02); osc(out, 'sine', 900, 300, t, 0.3, 0.03); return 0.2; }, // a tower overheating
    exec(out, t) { osc(out, 'square', 1500, 3000, t, 0.06, 0.06); nz(out, 'highpass', 6000, 6000, 1, t, 0.04, 0.2); osc(out, 'sine', 120, 40, t, 0.25, 0.3); return 0.2; },
    rank(out, t) { notes(out, 'triangle', [660, 880, 1320], 0.07, t, 0.25, 0.08); return 0.3; },
    // enemies
    die(out, t, o) { const sz = o.size || 0.3;
      if (sz < 0.32) { osc(out, 'triangle', 1000, 180, t, 0.12, 0.14); nz(out, 'highpass', 2500, 2500, 0.7, t, 0.06, 0.1); }
      else { nz(out, 'lowpass', 900, 150, 0.8, t, 0.25 + sz * 0.2, 0.3); osc(out, 'square', 300, 60, t, 0.2, 0.06, { lp: 1200 }); }
      return 0.15; },
    bossdie(out, t) {
      V.boom(out, t, { L: 2, size: 2 }); V.boom(out, t + 0.25, { L: 2, size: 2 });
      osc(out, 'sawtooth', 220, 30, t, 1.6, 0.12, { lp: 900 });
      notes(out, 'triangle', [784, 988, 1175, 1568], 0.09, t + 0.5, 0.35, 0.07);
      return 0.45; },
    hit(out, t) { osc(out, 'square', 2200, 1600, t, 0.035, 0.04); nz(out, 'highpass', 3000, 3000, 1, t, 0.02, 0.08); return 0.05; },
    shield(out, t) { osc(out, 'sine', 2600, 2350, t, 0.16, 0.07); osc(out, 'sine', 3900, 3600, t, 0.12, 0.03); return 0.3; },
    spawn(out, t, o) { const sz = o.size || 0.3;
      if (sz < 0.32) osc(out, 'sine', 380, 820, t, 0.12, 0.05);
      else fm(out, 'sawtooth', 90 - sz * 40, 60 - sz * 20, 23, 30, t, 0.35, 0.07, 0.05);
      return 0.2; },
    roar(out, t) {
      fm(out, 'sawtooth', 58, 40, 31, 40, t, 1.5, 0.2, 0.25);
      osc(out, 'sawtooth', 116, 80, t, 1.3, 0.06, { att: 0.2, lp: 700 });
      nz(out, 'lowpass', 600, 200, 0.8, t, 1.3, 0.15, 0.3);
      return 0.4; },
    fly(out, t) { osc(out, 'sawtooth', 160, 170, t, 0.5, 0.03, { att: 0.15, lp: 900 }); return 0.1; },

    // cores
    steal(out, t) { osc(out, 'square', 660, 330, t, 0.18, 0.07, { lp: 2500 }); osc(out, 'square', 495, 247, t + 0.09, 0.2, 0.05, { lp: 2500 }); return 0.2; },
    escape(out, t) { for (let i = 0; i < 4; i++) osc(out, 'sawtooth', i % 2 ? 349 : 466, i % 2 ? 349 : 466, t + i * 0.2, 0.18, 0.09, { lp: 2000 }); return 0.25; },
    ret(out, t) { osc(out, 'sine', 1318, 1318, t, 0.6, 0.1); osc(out, 'sine', 1976, 1976, t, 0.4, 0.05); osc(out, 'sine', 2637, 2637, t, 0.25, 0.03); return 0.5; },

    // interface
    build(out, t) { osc(out, 'sine', 523, 523, t, 0.12, 0.14); osc(out, 'sine', 784, 784, t + 0.07, 0.18, 0.14); nz(out, 'highpass', 5000, 5000, 1, t, 0.02, 0.1); return 0.2; },
    up(out, t) { notes(out, 'triangle', [523, 659, 784, 1046], 0.05, t, 0.15, 0.12); return 0.3; },
    sell(out, t) { osc(out, 'square', 988, 988, t, 0.06, 0.06, { lp: 4000 }); osc(out, 'square', 1319, 1319, t + 0.06, 0.2, 0.06, { lp: 4000 }); return 0.15; },
    bonus(out, t) { notes(out, 'square', [988, 1319, 1760], 0.05, t, 0.1, 0.04); return 0.2; },
    err(out, t) { osc(out, 'square', 160, 120, t, 0.14, 0.08, { lp: 1200 }); osc(out, 'square', 170, 125, t, 0.14, 0.06, { lp: 1200 }); return 0.05; },
    click(out, t) { osc(out, 'sine', 1200, 1100, t, 0.03, 0.05); return 0.05; },
    wave(out, t) {
      for (const f of [110, 165, 220]) osc(out, 'sawtooth', f, f * 1.01, t, 1.0, 0.07, { att: 0.12, lp: 900 });
      osc(out, 'sine', 90, 40, t, 0.3, 0.4); osc(out, 'sine', 90, 40, t + 0.25, 0.3, 0.35);
      return 0.35; },
    card(out, t) { notes(out, 'triangle', [392, 523, 784], 0.06, t, 0.3, 0.1); return 0.4; },
    cards(out, t) { notes(out, 'sine', [523, 587, 784, 880], 0.09, t, 0.5, 0.08); return 0.5; },
    warn(out, t) { for (let i = 0; i < 3; i++) osc(out, 'sawtooth', 220, 165, t + i * 0.36, 0.3, 0.09, { lp: 1400 }); osc(out, 'sine', 55, 41, t, 1.5, 0.25, { att: 0.05 }); return 0.4; },
    streak(out, t, o) { const f = 440 * Math.pow(2, Math.min(9, o.L || 0) * 2 / 12); notes(out, 'triangle', [f, f * 1.26, f * 1.5], 0.05, t, 0.25, 0.1); return 0.3; },
    rescue(out, t) { notes(out, 'triangle', [523, 784, 1046, 1568], 0.06, t, 0.35, 0.13); osc(out, 'sine', 196, 392, t, 0.35, 0.14); return 0.45; },
    bossdown(out, t) { osc(out, 'sine', 130, 28, t, 1.8, 0.5, { att: 0.01 }); osc(out, 'sawtooth', 90, 30, t, 1.1, 0.14, { lp: 500 }); notes(out, 'triangle', [392, 523, 659, 784, 1046], 0.11, t + 0.45, 0.5, 0.12); return 0.6; },
    win(out, t) { notes(out, 'triangle', [523, 659, 784, 1046, 1318], 0.13, t, 0.4, 0.15); osc(out, 'sine', 131, 131, t, 1.2, 0.15, { att: 0.1 }); return 0.45; },
    lose(out, t) { notes(out, 'sawtooth', [392, 330, 262, 196], 0.2, t, 0.45, 0.07); osc(out, 'sine', 65, 45, t, 1.4, 0.2, { att: 0.1 }); return 0.4; },
  };

  // ---------- theme files ----------
  function decode(name, url) {
    fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((b) => ac.decodeAudioData(b)).then((buf) => { buffers[name] = buf; })
      .catch((e) => console.warn('sound', name, url, e.message));
  }
  function load(base, map) {
    for (const k of Object.keys(buffers)) delete buffers[k];
    for (const k of Object.keys(pending)) delete pending[k];
    for (const [name, file] of Object.entries(map || {})) { pending[name] = base + file; if (ac) decode(name, base + file); }
  }

  // play(name, gapSeconds) or play(name, { lvl, pan, size, flight, gap, key, vol })
  function play(name, opt) {
    if (!on || !ac) return;
    if (typeof opt === 'number') opt = { gap: opt }; opt = opt || {};
    const id = opt.key || name, t = ac.currentTime, gap = opt.gap == null ? 0.03 : opt.gap;
    if (last[id] && t - last[id] < gap) return;
    for (let i = live.length - 1; i >= 0; i--) if (live[i].end <= t) live.splice(i, 1);
    const crowd = id.startsWith('tower:') || CROWD[name], same = live.filter((v) => v.id === id).length, busy = live.filter((v) => v.crowd).length;
    if (crowd && (same >= SAME || busy >= ALL)) return;
    last[id] = t; ends = t + 0.1;
    let vol0 = opt.vol == null ? 1 : opt.vol, L = opt.lvl || 0;
    if (crowd) { vol0 *= 1 / Math.sqrt(1 + same * 0.8) / Math.sqrt(1 + Math.max(0, busy - 4) * 0.08); if (same >= 2) L = Math.min(L, 1); if (busy > 16) L = Math.min(L, same ? 0 : 1); }
    const out = ac.createGain(); out.gain.value = vol0;
    const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (pan) { pan.pan.value = Math.max(-1, Math.min(1, opt.pan || 0)); out.connect(pan); }
    const tail = pan || out, send = ac.createGain();
    tail.connect(dry); tail.connect(send); send.connect(wet);
    let w = 0.2;
    const buf = buffers[opt.key] || buffers[name];
    if (buf) {
      const s = ac.createBufferSource(); s.buffer = buf; s.playbackRate.value = (1 - (opt.lvl || 0) * 0.06) * (0.97 + Math.random() * 0.06);
      s.connect(out); s.start(t); ends = t + buf.duration / s.playbackRate.value;
    } else if (custom && (custom[opt.key] || custom[name])) w = (custom[opt.key] || custom[name])(out, t + 0.005, { L, size: opt.size, flight: opt.flight }, KITS) || 0.2;
    else if (V[name]) w = V[name](out, t + 0.005, { L, size: opt.size, flight: opt.flight }) || 0.2;
    else return;
    send.gain.value = crowd && busy > 8 ? w * 0.5 : w; // less echo in a crowd
    live.push({ id, crowd, end: t + (ends - t) * 0.6 }); // the last 40% of a fade is too quiet to need a slot
    setTimeout(() => { out.disconnect(); send.disconnect(); }, (ends - t) * 1000 + 300);
  }

  return {
    get on() { return on; },
    get volume() { return vol; },
    set volume(v) { vol = Math.max(0, Math.min(1, v)); localStorage.dmVol = vol; if (master) master.gain.value = vol * 0.8; },
    toggle() { on = !on; localStorage.dmSound = on ? '1' : '0'; return on; },
    unlock() { init(); wake(); },
    get state() { return ac ? ac.state : 'none'; },
    play, load, busy: () => live.length, names: () => Object.keys(V),
    voices(map) { custom = map; },
    graph() { init(); return { ac, out: comp, noise: noiseBuf, master, wet }; }, // for music.js: same context and limiter, its own volume
  };
})();
