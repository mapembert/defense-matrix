// Defense Matrix music engine. Pattern-based music, synthesised live with the Web Audio API (no files, no libraries).
// Each theme carries a song in its JSON ("music"): tracks written in a small pattern language, and moods
// (calm / wave / danger / boss) that say which tracks play. The game picks the mood; changes land on the next bar.
//
// Pattern language (close to the "mini-notation" of live-coding tools):
//   "a b c"     steps share the bar equally        "[a b]"   squeeze several steps into one
//   "<a b c>"   one per bar, in turn               "a, b"    play together (a chord or a layer)
//   "a*4"       repeat 4 times in its step          "a/2"     stretch over 2 bars
//   "a!3"       copy the step 3 times               "a@3"     the step is 3 times as long
//   "~"         rest                                "a?"      plays half the time
// Melodic tracks ("n") use scale degrees (0 = the root, 7 = an octave up in a 7-note scale) or note names (c4, eb3).
// Drum tracks ("s") use instrument names (kick, snare, hat...). See docs/MUSIC.md.
'use strict';
window.MUSIC = (function () {
  const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], harmonic: [0, 2, 3, 5, 7, 8, 11], minpent: [0, 3, 5, 7, 10], majpent: [0, 2, 4, 7, 9] };
  const MOODS = ['calm', 'wave', 'danger', 'boss'], ENERGY = { calm: 0, wave: 1, danger: 2, boss: 3 };
  const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  const rnd = (a, b) => { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); };
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function noteMidi(name) {
    const m = /^([a-g])(#|s|b)?(-?\d)?$/i.exec(String(name)); if (!m) return null;
    return 12 * ((m[3] != null ? +m[3] : 3) + 1) + NOTE[m[1].toLowerCase()] + (m[2] === '#' || m[2] === 's' ? 1 : m[2] === 'b' ? -1 : 0);
  }

  // ---------- pattern parser ----------
  function parse(src) {
    const s = String(src); let i = 0;
    const err = (m) => { throw new Error(`${m} (at character ${i + 1})`); };
    const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
    const num = () => { const m = /^-?\d*\.?\d+/.exec(s.slice(i)); if (!m) err('number expected'); i += m[0].length; return +m[0]; };
    function atom() {
      const c = s[i];
      if (c === '[') { i++; const n = stack(']'); if (s[i] !== ']') err('missing ]'); i++; return n; }
      if (c === '<') {
        i++; const n = stack('>'); if (s[i] !== '>') err('missing >'); i++;
        const alt = (x) => (x.t === 'seq' ? { t: 'alt', items: x.items } : x);
        return n.t === 'stack' ? { t: 'stack', items: n.items.map(alt) } : alt(n);
      }
      if (c === '~') { i++; return { t: 'rest' }; }
      const m = /^[A-Za-z0-9#.:\-]+/.exec(s.slice(i)); if (!m) err(`unexpected "${c}"`); i += m[0].length;
      if (m[0] === '-') return { t: 'rest' };
      return { t: 'val', v: /^-?\d*\.?\d+$/.test(m[0]) ? +m[0] : m[0] };
    }
    function seq(close) {
      const items = [];
      for (;;) {
        ws(); const c = s[i];
        if (i >= s.length || c === ',' || c === close) break;
        if (c === ']' || c === '>') err(`unexpected ${c}`);
        if (c === '@') { i++; if (!items.length) err('nothing to stretch'); items[items.length - 1].w = num(); continue; }
        if (c === '!') { i++; if (!items.length) err('nothing to copy'); items.push({ ...items[items.length - 1] }); continue; }
        let n = atom(), w = 1, copies = 1;
        for (;;) {
          const d = s[i];
          if (d === '*') { i++; n = { t: 'fast', n, k: num() }; }
          else if (d === '/') { i++; n = { t: 'slow', n, k: num() }; }
          else if (d === '@') { i++; w = num(); }
          else if (d === '!') { i++; copies = /\d/.test(s[i] || '') ? num() : copies + 1; }
          else if (d === '?') { i++; n = { t: 'deg', n, p: /[\d.]/.test(s[i] || '') ? num() : 0.5, seed: i }; }
          else break;
        }
        for (let j = 0; j < copies; j++) items.push({ n, w });
      }
      return { t: 'seq', items };
    }
    function stack(close) {
      const list = [seq(close)];
      while (s[i] === ',') { i++; list.push(seq(close)); }
      return list.length === 1 ? list[0] : { t: 'stack', items: list };
    }
    const root = stack(null); ws(); if (i < s.length) err(`unexpected "${s[i]}"`);
    return root;
  }
  // events of node n for iteration c over the span [s0, s0 + d): { s, d, v }
  function q(n, c, s0, d, out) {
    switch (n.t) {
      case 'val': out.push({ s: s0, d, v: n.v }); break;
      case 'seq': { let tot = 0; for (const it of n.items) tot += it.w; let x = s0; for (const it of n.items) { const dd = d * it.w / tot; q(it.n, c, x, dd, out); x += dd; } break; }
      case 'stack': for (const it of n.items) q(it, c, s0, d, out); break;
      case 'alt': {
        let tot = 0; for (const it of n.items) tot += it.w; if (!tot) break;
        const k = ((c % tot) + tot) % tot; let acc = 0;
        for (const it of n.items) { if (k < acc + it.w) { q(it.n, Math.floor(c / tot), s0, d, out); break; } acc += it.w; }
        break;
      }
      case 'fast': { const k = Math.max(1, Math.round(n.k)), dd = d / k; for (let j = 0; j < k; j++) q(n.n, c * k + j, s0 + j * dd, dd, out); break; }
      case 'slow': {
        const k = Math.max(1, Math.round(n.k)), part = ((c % k) + k) % k, tmp = [];
        q(n.n, Math.floor(c / k), s0 - part * d, d * k, tmp);
        for (const e of tmp) if (e.s >= s0 - 1e-9 && e.s < s0 + d - 1e-9) out.push(e);
        break;
      }
      case 'deg': { const tmp = []; q(n.n, c, s0, d, tmp); for (const e of tmp) if (rnd(c * 7.31 + n.seed, e.s * 97.1) >= n.p) out.push(e); break; }
    }
  }
  const valuesAt = (pat, c, pos) => { const ev = []; q(pat, c, 0, 1, ev); return ev.filter((e) => e.s <= pos + 1e-9 && pos < e.s + e.d - 1e-9).map((e) => e.v); };
  // a number, or a slow sweep [low, high, bars]
  const param = (x, at) => (Array.isArray(x) ? x[0] + (x[1] - x[0]) * (0.5 - 0.5 * Math.cos(2 * Math.PI * at / (x[2] || 8))) : x);
  const cutoff = (x) => (x == null ? null : x <= 1.5 ? Math.max(40, Math.min(20000, Math.pow(x * 12, 4))) : x);

  // ---------- audio graph ----------
  let ac = null, noise = null, outG, fadeG, tone, pump, dIn, dl, rIn, fxBus, an;
  let vol = localStorage.dmMusicVol != null ? +localStorage.dmMusicVol : 0.55, on = localStorage.dmMusic !== '0';
  function graph() {
    if (ac) return true;
    if (!window.SFX || !SFX.graph) return false;
    const g = SFX.graph(); ac = g.ac; noise = g.noise;
    outG = ac.createGain(); outG.gain.value = on ? vol * 0.8 : 0; outG.connect(g.out);
    an = ac.createAnalyser(); an.fftSize = 2048; outG.connect(an);
    fadeG = ac.createGain(); fadeG.connect(outG);
    tone = ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 20000; tone.Q.value = 0.9; tone.connect(fadeG);
    pump = ac.createGain(); pump.connect(tone);                                   // sidechain "pump": dips on every kick
    dIn = ac.createGain(); dl = ac.createDelay(2); const fb = ac.createGain(), dlp = ac.createBiquadFilter();
    dlp.type = 'lowpass'; dlp.frequency.value = 3200; fb.gain.value = 0.42;
    dIn.connect(dl); dl.connect(dlp); dlp.connect(fb); fb.connect(dl); dlp.connect(pump);
    const n = Math.floor(ac.sampleRate * 3), ir = ac.createBuffer(2, n, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let k = 0; k < n; k++) d[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / n, 4); }
    const cv = ac.createConvolver(); cv.buffer = ir; rIn = ac.createGain(); rIn.connect(cv); cv.connect(pump);
    fxBus = ac.createGain(); fxBus.gain.value = 0.7; fxBus.connect(tone); const fxr = ac.createGain(); fxr.gain.value = 0.6; fxBus.connect(fxr); fxr.connect(rIn);
    return true;
  }

  // ---------- instruments ----------
  // o: { t, dur, f, g, out, lpf, env, q, att, dec, sus, rel, fm, fmh, detune }
  function adsr(gn, t, dur, peak, att, dec, sus, rel) {
    const p = gn.gain; p.setValueAtTime(0, t); p.linearRampToValueAtTime(peak, t + att);
    p.setTargetAtTime(peak * sus, t + att, Math.max(0.001, dec / 3));
    const e = t + Math.max(dur, att + 0.01); p.setTargetAtTime(0, e, Math.max(0.001, rel / 4));
    return e + rel + 0.05;
  }
  function lowpass(o, src, base, envDef, qDef, fdec) {
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = o.q != null ? o.q : qDef || 0.8;
    const b = o.lpf || base, env = o.env != null ? o.env : envDef || 0;
    if (env) { f.frequency.setValueAtTime(Math.min(18000, b * Math.pow(2, env * 1.5)), o.t); f.frequency.setTargetAtTime(b, o.t + 0.004, fdec || 0.07); }
    else f.frequency.value = b;
    src.connect(f); return f;
  }
  function synth(o, waves, P) { // waves: [type, ratio, detune cents, gain]
    const g = ac.createGain(), mix = ac.createGain(); mix.gain.value = 1 / Math.sqrt(waves.length);
    const end = adsr(g, o.t, o.dur, o.g * P.vol, o.att != null ? o.att : P.att, o.dec != null ? o.dec : P.dec, o.sus != null ? o.sus : P.sus, o.rel != null ? o.rel : P.rel);
    const spread = o.detune != null ? o.detune : 1;
    for (const [type, r, det, gg] of waves) {
      const s = ac.createOscillator(); s.type = type; s.frequency.value = o.f * r; s.detune.value = det * spread;
      if (P.vib) { const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = P.vib; lg.gain.value = o.f * r * 0.006; lfo.connect(lg); lg.connect(s.frequency); lfo.start(o.t + 0.15); lfo.stop(end); }
      if (gg != null && gg !== 1) { const k = ac.createGain(); k.gain.value = gg; s.connect(k); k.connect(mix); } else s.connect(mix);
      s.start(o.t); s.stop(end);
    }
    (P.lp ? lowpass(o, mix, P.lp, P.env, P.q, P.fdec) : mix).connect(g); g.connect(o.out);
  }
  function fmv(o, ratio, index, idec, P) { // two-operator FM: bells, mallets, metallic pulses
    const c = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain();
    c.type = P.wave || 'sine'; c.frequency.value = o.f; m.frequency.value = o.f * ratio;
    mg.gain.setValueAtTime(o.f * ratio * index, o.t); mg.gain.setTargetAtTime(o.f * ratio * index * 0.05, o.t, idec);
    m.connect(mg); mg.connect(c.frequency);
    const end = adsr(g, o.t, o.dur, o.g * P.vol, o.att != null ? o.att : P.att, o.dec != null ? o.dec : P.dec, o.sus != null ? o.sus : P.sus, o.rel != null ? o.rel : P.rel);
    (P.lp ? lowpass(o, c, P.lp, 0) : c).connect(g); g.connect(o.out);
    c.start(o.t); m.start(o.t); c.stop(end); m.stop(end);
  }
  function nb(out, type, f0, f1, q, t, dur, v, att) { // a burst of filtered noise
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + (att || 0.001)); g.gain.setTargetAtTime(0, t + (att || 0.001), dur / 4);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.1);
  }
  function tonal(out, type, f0, f1, t, sweep, dec, v) {
    const s = ac.createOscillator(), g = ac.createGain(); s.type = type;
    s.frequency.setValueAtTime(f0, t); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(f1, t + sweep);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.002); g.gain.setTargetAtTime(0, t + 0.01, dec / 3);
    s.connect(g); g.connect(out); s.start(t); s.stop(t + dec * 1.6 + 0.05);
  }
  const SAW7 = [-26, -15, -6, 0, 6, 15, 26].map((d) => ['sawtooth', 1, d]);
  const I = {
    // melodic
    supersaw: (o) => synth(o, SAW7, { vol: 0.2, att: 0.004, dec: 0.25, sus: 0.6, rel: 0.12, lp: 1800, env: 0 }),
    saw: (o) => synth(o, [['sawtooth', 1, -5], ['sawtooth', 1, 5]], { vol: 0.24, att: 0.004, dec: 0.2, sus: 0.7, rel: 0.1, lp: 2400 }),
    square: (o) => synth(o, [['square', 1, 0]], { vol: 0.16, att: 0.004, dec: 0.2, sus: 0.6, rel: 0.08, lp: 3000 }),
    tri: (o) => synth(o, [['triangle', 1, 0]], { vol: 0.34, att: 0.004, dec: 0.2, sus: 0.7, rel: 0.1 }),
    sine: (o) => synth(o, [['sine', 1, 0]], { vol: 0.38, att: 0.005, dec: 0.2, sus: 0.8, rel: 0.1 }),
    sub: (o) => synth(o, [['sine', 1, 0], ['triangle', 1, 0, 0.35]], { vol: 0.5, att: 0.004, dec: 0.3, sus: 0.8, rel: 0.08 }),
    bass: (o) => synth(o, [['sawtooth', 1, 0], ['square', 0.5, 0, 0.5]], { vol: 0.3, att: 0.004, dec: 0.18, sus: 0.6, rel: 0.06, lp: 380, env: 1.6, q: 4 }),
    acid: (o) => synth(o, [['sawtooth', 1, 0]], { vol: 0.26, att: 0.003, dec: 0.15, sus: 0.45, rel: 0.05, lp: 420, env: 3, q: 13, fdec: 0.11 }),
    pluck: (o) => synth(o, [['sawtooth', 1, 0], ['square', 1, 7, 0.5]], { vol: 0.22, att: 0.002, dec: 0.2, sus: 0, rel: 0.12, lp: 1100, env: 2 }),
    pad: (o) => synth(o, [['sawtooth', 1, -10], ['sawtooth', 1, 10], ['triangle', 0.5, 0]], { vol: 0.13, att: 0.45, dec: 1, sus: 0.8, rel: 1.3, lp: 1300 }),
    organ: (o) => synth(o, [['sine', 1, 0], ['sine', 2, 0, 0.5], ['sine', 3, 0, 0.3], ['sine', 4, 0, 0.18]], { vol: 0.22, att: 0.01, dec: 0.2, sus: 0.9, rel: 0.1 }),
    flute: (o) => { synth(o, [['sine', 1, 0], ['triangle', 1, 0, 0.3]], { vol: 0.3, att: 0.06, dec: 0.3, sus: 0.75, rel: 0.15, vib: 5.2 }); nb(o.out, 'bandpass', o.f * 2, o.f * 2, 2, o.t, 0.12, o.g * 0.05, 0.03); },
    bell: (o) => fmv(o, 3.5, 2.6, 0.5, { vol: 0.22, att: 0.002, dec: 1.4, sus: 0, rel: 0.6 }),
    kalimba: (o) => fmv(o, 5.4, 1.6, 0.04, { vol: 0.3, att: 0.002, dec: 0.6, sus: 0, rel: 0.3 }),
    marimba: (o) => fmv(o, 4, 1.4, 0.03, { vol: 0.36, att: 0.002, dec: 0.35, sus: 0, rel: 0.2 }),
    pulse: (o) => fmv(o, o.fmh || 1, o.fm || 0, 0.2, { vol: 0.16, wave: 'square', att: 0.002, dec: 0.1, sus: 0, rel: 0.05, lp: 5000 }),
    // drums (o.f, when set, tunes them)
    kick: (o) => { const f = o.f || 50, d = o.dec || 0.4; tonal(o.out, 'sine', f * 3.4, f, o.t, 0.07, d, o.g * 0.95); nb(o.out, 'highpass', 3500, 3500, 0.7, o.t, 0.012, o.g * 0.22); },
    snare: (o) => { tonal(o.out, 'triangle', 200, 160, o.t, 0.05, 0.09, o.g * 0.4); nb(o.out, 'bandpass', 2000, 1500, 0.8, o.t, o.dec || 0.17, o.g * 0.55); },
    clap: (o) => { for (let k = 0; k < 3; k++) nb(o.out, 'bandpass', 1300, 1300, 1.6, o.t + k * 0.011, 0.012, o.g * 0.5); nb(o.out, 'bandpass', 1250, 1100, 1.4, o.t + 0.033, o.dec || 0.16, o.g * 0.5); },
    hat: (o) => nb(o.out, 'highpass', 7800, 7800, 0.8, o.t, o.dec || 0.035, o.g * 0.3),
    ohat: (o) => nb(o.out, 'highpass', 6800, 6000, 0.8, o.t, o.dec || 0.22, o.g * 0.24),
    shaker: (o) => nb(o.out, 'bandpass', 6200, 5600, 1.2, o.t, o.dec || 0.055, o.g * 0.26, 0.014),
    rim: (o) => { tonal(o.out, 'square', 1700, 1700, o.t, 0.01, 0.025, o.g * 0.12); nb(o.out, 'bandpass', 2500, 2500, 3, o.t, 0.02, o.g * 0.2); },
    tom: (o) => tonal(o.out, 'sine', (o.f || 110) * 1.6, o.f || 110, o.t, 0.18, o.dec || 0.4, o.g * 0.6),
    wood: (o) => { tonal(o.out, 'sine', (o.f || 950) * 1.08, o.f || 950, o.t, 0.02, 0.07, o.g * 0.35); tonal(o.out, 'triangle', (o.f || 950) * 1.75, (o.f || 950) * 1.75, o.t, 0.01, 0.03, o.g * 0.12); },
    crash: (o) => { nb(o.out, 'highpass', 5000, 3500, 0.6, o.t, o.dec || 1.5, o.g * 0.24); nb(o.out, 'bandpass', 900, 600, 0.8, o.t, 0.3, o.g * 0.1); },
    riser: (o) => {
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), d = Math.max(0.3, o.dur);
      s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(300, o.t); f.frequency.exponentialRampToValueAtTime(7500, o.t + d);
      g.gain.setValueAtTime(0.0001, o.t); g.gain.exponentialRampToValueAtTime(o.g * 0.3, o.t + d); g.gain.linearRampToValueAtTime(0, o.t + d + 0.03);
      s.connect(f); f.connect(g); g.connect(o.out); s.start(o.t); s.stop(o.t + d + 0.05);
    },
  };
  const DRUMS = ['kick', 'snare', 'clap', 'hat', 'ohat', 'shaker', 'rim', 'tom', 'wood', 'crash', 'riser', 'pulse'];

  // ---------- song state ----------
  let song = null, songKey = '', tracks = [], mood = 'calm', want = null, playing = false, stopping = 0;
  let t0 = 0, pos = 0, cyc = 2, lastC = -1, timer = 0, ticks = 0;
  const listeners = [];
  const CACHED = ['n', 's', 'add', 'vel', 'seg', 'gate', 'clip'];

  function compile(tr) {
    const d = tr.def, adds = Array.isArray(d.add) ? d.add : d.add != null ? [d.add] : [];
    return { pat: parse(d.n != null ? d.n : d.s || '~'), add: adds.map((a) => parse(String(a))), vel: d.vel != null ? parse(String(d.vel)) : null };
  }
  function makeTrack(name, def, idx) {
    const tr = { name, def, idx, ver: 0, cache: null, cacheC: -1, cacheV: -1, mute: false, solo: false, err: null, hit: 0 };
    try { tr.comp = compile(tr); } catch (e) { tr.err = e.message; tr.comp = { pat: { t: 'rest' }, add: [], vel: null }; }
    if (ac) wire(tr);
    return tr;
  }
  function wire(tr) {
    const d = tr.def;
    tr.bus = ac.createGain(); tr.bus.gain.value = d.gain != null ? d.gain : 0.8;
    tr.bus.connect(d.duck ? pump : tone);
    tr.dS = ac.createGain(); tr.dS.gain.value = d.delay || 0; tr.bus.connect(tr.dS); tr.dS.connect(dIn);
    tr.rS = ac.createGain(); tr.rS.gain.value = d.rev != null ? d.rev : 0.15; tr.bus.connect(tr.rS); tr.rS.connect(rIn);
  }
  function unwire(tr) { if (tr.bus) { try { tr.bus.disconnect(); tr.dS.disconnect(); tr.rS.disconnect(); } catch (e) {} } }

  function use(s, key) {
    const k = key + '|' + JSON.stringify(s || null);
    if (k === songKey) return;
    songKey = k; const was = playing;
    if (playing) hardStop();
    for (const tr of tracks) unwire(tr);
    song = s ? JSON.parse(JSON.stringify(s)) : null; tracks = [];
    if (!song) return;
    song.moods = song.moods || {}; for (const m of MOODS) song.moods[m] = song.moods[m] || [];
    tracks = Object.entries(song.tracks || {}).map(([n, d], i) => makeTrack(n, d, i));
    cyc = 240 / (song.bpm || 120) * (song.beats || 4) / 4;
    if (was) start();
  }
  const inMood = (tr, m) => (song.moods[m] || []).includes(tr.name);
  const live = (tr) => { if (tr.mute || tr.err) return false; return tracks.some((t) => t.solo) ? tr.solo : inMood(tr, mood); };

  function eventsOf(tr, c) {
    if (tr.cacheC === c && tr.cacheV === tr.ver) return tr.cache;
    const d = tr.def; let ev = [];
    q(tr.comp.pat, c, 0, 1, ev);
    const seg = d.seg || (d.gate ? 16 : 0);
    if (seg) {
      const out = [];
      for (const e of ev) for (let k = Math.ceil(e.s * seg - 1e-9); k / seg < e.s + e.d - 1e-9; k++) out.push({ s: k / seg, d: 1 / seg, v: e.v });
      ev = out;
    }
    if (d.gate) { // trance gate: a seeded on/off rhythm over the 16ths, repeating every `len` bars
      const [dens, seed, len] = d.gate;
      ev = ev.filter((e) => Math.round(rnd(seed + (c % (len || 1)) * 1.618, Math.round(e.s * seg)) * dens) >= 1);
    }
    tr.cache = ev; tr.cacheC = c; tr.cacheV = tr.ver; return ev;
  }
  function toMidi(x, d) {
    const sh = (d.oct || 0) * 12;
    if (typeof x === 'number') {
      const [root, sc] = String(d.scale || song.scale || 'c:major').split(':'), steps = SCALES[sc] || SCALES.major;
      const r = noteMidi(root) != null ? noteMidi(root) : 48, xi = Math.round(x), o = Math.floor(xi / steps.length);
      return r + o * 12 + steps[xi - o * steps.length] + sh;
    }
    const m = noteMidi(x); return m == null ? null : m + sh;
  }
  function pumpAt(T, depth) {
    const p = pump.gain; p.setValueAtTime(1 - depth, T); p.linearRampToValueAtTime(1, T + Math.min(0.3, cyc / 4 * 0.85));
  }
  function playEvent(tr, c, e) {
    const d = tr.def, T = t0 + (c + e.s) * cyc;
    if (T < ac.currentTime - 0.005) return;
    let vel = d.amp != null ? d.amp : 1;
    if (tr.comp.vel) { const v = valuesAt(tr.comp.vel, c, e.s); if (v.length) vel *= +v[0] || 0; }
    if (!vel) return;
    const drum = d.n == null, inst = drum ? String(e.v).split(':')[0] : d.inst || 'tri';
    const fn = I[inst]; if (!fn) return;
    let midis;
    if (drum) midis = [d.note != null ? toMidi(d.note, { oct: 0 }) : null];
    else {
      let xs = [e.v];
      for (const ap of tr.comp.add) { const vs = valuesAt(ap, c, e.s).filter((x) => typeof x === 'number'); if (vs.length) xs = xs.flatMap((x) => (typeof x === 'number' ? vs.map((y) => x + y) : [x])); }
      midis = xs.map((x) => toMidi(x, d)).filter((m) => m != null);
    }
    const at = c + e.s;
    let pan = 0;
    if (d.pan === 'rand') pan = (rnd(c + tr.idx * 3.1, e.s * 31.7) * 2 - 1) * 0.75;
    else if (d.pan === 'sine') pan = Math.sin(at * Math.PI) * 0.6;
    else if (typeof d.pan === 'number') pan = d.pan;
    let out = tr.bus;
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; p.connect(tr.bus); out = p; }
    const o = { t: T, dur: e.d * cyc * (d.clip != null ? d.clip : d.gate ? 0.8 : 1), out, g: vel / Math.sqrt(midis.length),
      lpf: cutoff(param(d.lpf, at)), env: d.env, q: d.q, att: d.att, dec: d.dec, sus: d.sus, rel: d.rel,
      fm: param(d.fm, at), fmh: param(d.fmh, at), detune: d.detune };
    for (const m of midis) {
      o.f = m == null ? 0 : mtof(m); fn(o);
      for (const L of listeners) L({ t: T, dur: o.dur, midi: m, track: tr });
    }
    if (d.pump) pumpAt(T, typeof d.pump === 'number' ? d.pump : 0.4);
    tr.hit = T;
  }
  function boundary(c) {
    if (!want || want === mood) { want = null; return; }
    const B = t0 + c * cyc, up = ENERGY[want] > ENERGY[mood];
    mood = want; want = null;
    if (up && c > 0) { // a rising change: the new layers open up through a filter sweep, with a crash on the downbeat
      tone.frequency.cancelScheduledValues(B); tone.frequency.setValueAtTime(600, B); tone.frequency.exponentialRampToValueAtTime(20000, B + cyc);
      I.crash({ t: B, dur: 1, g: 0.9, out: fxBus });
    }
    for (const L of listeners) L({ mood, t: B });
  }
  function tick() {
    if (!playing) return;
    const end = (ac.currentTime + 0.16 - t0) / cyc;
    while (pos < end - 1e-9) {
      const c = Math.floor(pos + 1e-9), stop = Math.min(end, c + 1);
      if (c !== lastC) { lastC = c; boundary(c); }
      for (const tr of tracks) if (live(tr)) for (const e of eventsOf(tr, c)) if (e.s >= pos - c - 1e-9 && e.s < stop - c - 1e-9) playEvent(tr, c, e);
      pos = stop;
    }
    ticks++;
  }
  function start() {
    if (!song || !graph()) return;
    if (ac.state !== 'running') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); }
    if (playing && !stopping) return;
    clearTimeout(stopping); stopping = 0;
    for (const tr of tracks) if (!tr.bus) wire(tr);
    if (want) { mood = want; want = null; }
    fadeG.gain.cancelScheduledValues(ac.currentTime); fadeG.gain.setValueAtTime(1, ac.currentTime);
    tone.frequency.cancelScheduledValues(ac.currentTime); tone.frequency.setValueAtTime(20000, ac.currentTime);
    t0 = ac.currentTime + 0.08; pos = 0; lastC = -1; playing = true;
    clearInterval(timer); timer = setInterval(tick, 25); tick();
  }
  function hardStop() { playing = false; clearInterval(timer); clearTimeout(stopping); stopping = 0; if (pump) { pump.gain.cancelScheduledValues(0); pump.gain.value = 1; } }
  function stop(fade) {
    if (!playing || !ac) return;
    const f = fade == null ? 1.5 : fade, t = ac.currentTime;
    fadeG.gain.cancelScheduledValues(t); fadeG.gain.setValueAtTime(fadeG.gain.value, t); fadeG.gain.linearRampToValueAtTime(0, t + f);
    clearTimeout(stopping); stopping = setTimeout(hardStop, f * 1000 + 50);
  }
  function setMood(m) {
    if (!ENERGY.hasOwnProperty(m)) return;
    if (!playing || stopping) { mood = m; want = null; return; }
    want = m === mood ? null : m;
  }
  function setBpm(bpm) {
    if (!song) return; song.bpm = bpm; const nc = 240 / bpm * (song.beats || 4) / 4;
    if (playing) t0 = (t0 + pos * cyc) - pos * nc;
    cyc = nc;
  }
  // live edits from the music lab. Returns an error message, or null.
  function edit(i, key, value) {
    const tr = tracks[i]; if (!tr) return 'no such track';
    const old = tr.def[key];
    if (value === undefined || value === '') delete tr.def[key]; else tr.def[key] = value;
    if (['n', 's', 'add', 'vel'].includes(key)) {
      try { tr.comp = compile(tr); tr.err = null; } catch (e) { if (old === undefined) delete tr.def[key]; else tr.def[key] = old; return e.message; }
    }
    if (CACHED.includes(key)) tr.ver++;
    if (tr.bus) {
      if (key === 'gain') tr.bus.gain.setTargetAtTime(value, ac.currentTime, 0.03);
      if (key === 'delay') tr.dS.gain.setTargetAtTime(value || 0, ac.currentTime, 0.03);
      if (key === 'rev') tr.rS.gain.setTargetAtTime(value || 0, ac.currentTime, 0.03);
    }
    return null;
  }
  function toggleMood(i, m) {
    const tr = tracks[i], list = song.moods[m], k = list.indexOf(tr.name);
    if (k >= 0) list.splice(k, 1); else list.push(tr.name);
  }
  function exportSong() { // the song as edited, ready to paste into a theme's "music"
    const s = JSON.parse(JSON.stringify(song)); s.tracks = {};
    for (const tr of tracks) s.tracks[tr.name] = tr.def;
    return s;
  }
  function setVol() { if (outG) outG.gain.setTargetAtTime(on ? vol * 0.8 : 0, ac.currentTime, 0.05); }

  return {
    MOODS, use, start, stop, setMood, setBpm, edit, toggleMood, exportSong, parse,
    query(p, c) { const ev = []; q(typeof p === 'string' ? parse(p) : p, c, 0, 1, ev); return ev; },
    get mood() { return mood; }, get pending() { return want; }, get playing() { return playing && !stopping; }, get song() { return song; },
    get tracks() { return tracks; }, get cycle() { return cyc; }, get on() { return on; },
    get volume() { return vol; },
    set volume(v) { vol = Math.max(0, Math.min(1, v)); localStorage.dmMusicVol = vol; setVol(); },
    toggle() { on = !on; localStorage.dmMusic = on ? '1' : '0'; setVol(); return on; },
    position() { return playing && ac ? (ac.currentTime - t0) / cyc : 0; },
    now() { return ac ? ac.currentTime : 0; },
    analyser() { return an; },
    onNote(fn) { listeners.push(fn); },
    inMood: (i, m) => inMood(tracks[i], m),
    instruments: () => Object.keys(I), drums: () => DRUMS.slice(),
  };
})();
