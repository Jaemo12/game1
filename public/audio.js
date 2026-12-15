// Neon Arena sound: everything is synthesized (no sound files), but not live from oscillators.
// When audio starts, each sound is rendered sample by sample into a few short buffers (4 random
// variations each), the way a sound designer layers a gunshot: an instant crack, a blast of
// filtered noise that darkens as it fades, a low boom, and the metal of the action ringing.
// Playing a sound is then one buffer through a small "bus" (volume, distance muffle, pan) into
// the room: each map sets its own echo (setSpace), so a shot in the steel hall rings and a shot
// in the desert slaps back off the buildings. Footsteps follow the map's floor.

export function createAudio(getVolume) {
  let ctx, master, comp, dry, reverbIn, conv, sr = 48000;
  let space = { indoor: false, size: 1, floor: 'hard', metal: 0 };
  let reloadBus, early, enclosed = false;
  // Short reflections follow the listener through covered areas. Reuse the
  // same delay line rather than rebuilding a convolution every doorway.
  function shelter(inside) {
    if (!ctx || enclosed === inside) return;
    enclosed = inside;
    early.gain.setTargetAtTime(inside ? .135 : 0, ctx.currentTime, .11);
  }
  const lib = {}; // name -> [AudioBuffer variants]

  function init() {
    if (ctx) { ensure(); return ctx; }
    ctx = new AudioContext({ latencyHint: 'interactive' });
    sr = ctx.sampleRate;
    // Browsers suspend audio when the tab loses focus or the device changes; wake it back up.
    ctx.onstatechange = () => { if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {}); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) ensure(); });
    addEventListener('pointerdown', ensure); addEventListener('keydown', ensure);
    comp = ctx.createDynamicsCompressor(); // limiter: keeps loud moments from clipping
    comp.threshold.value = -8; comp.knee.value = 8; comp.ratio.value = 12; comp.attack.value = 0.002; comp.release.value = 0.13;
    master = ctx.createGain();
    master.gain.value = 0.8 * getVolume();
    // The compressor has a finite attack. Catch simultaneous peaks without
    // changing the gain of quiet cues or affecting the volume slider.
    const ceiling = ctx.createWaveShaper();
    const headroom = ctx.createGain();
    headroom.gain.value = 0.25;
    ceiling.curve = Float32Array.from({ length: 4097 }, (_, i) => {
      const x = (i - 2048) / 512;
      const excess = Math.max(0, Math.abs(x) - 0.75);
      return excess ? Math.sign(x) * (0.75 + 0.22 * Math.tanh(excess / 0.22)) : x;
    });
    comp.connect(headroom).connect(ceiling).connect(master).connect(ctx.destination);
    dry = ctx.createGain();
    // Roll off sub-bass before compression so low rumbles don't duck the entire mix.
    const rumble = ctx.createBiquadFilter();
    rumble.type = 'highpass'; rumble.frequency.value = 42; rumble.Q.value = 0.7;
    dry.connect(rumble).connect(comp);
    conv = ctx.createConvolver();
    reverbIn = ctx.createGain();
    reverbIn.connect(conv).connect(rumble);
    early = ctx.createGain();
    early.gain.value = 0;
    const bounce = ctx.createDelay(.08), damp = ctx.createBiquadFilter();
    bounce.delayTime.value = .037;
    damp.frequency.value = 2900;
    dry.connect(bounce).connect(damp).connect(early).connect(rumble);
    buildRoom();
    render();
    // One original plucked timbre, transposed on the audio clock.
    make('bell', 1.1, 1, d => {
      for (const [ratio, gain, tau] of [[1,.75,.19],[2,.24,.11],[3,.1,.08],[4.01,.05,.04]]) {
        tone(d,0,{f:330*ratio,gain,tau});
      }
    }, .62);
    return ctx;
  }

  function ensure() { if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {}); }
  // Too many sounds at once (a bot firefight) overloads the audio thread and makes crackles.
  let recent = [];
  function allow(maxPer100 = 14) {
    const now = performance.now();
    recent = recent.filter((t) => now - t < 100);
    if (recent.length >= maxPer100) return false;
    recent.push(now);
    return true;
  }
  const num = (v, d = 0) => (Number.isFinite(v) ? v : d);

  // ------------------------------------------------------------ the room
  // Indoor: a dense tail whose length grows with the room (the steel hall rings longer). Outdoor: a few
  // distinct slap-back echoes off buildings, then a long, quiet, dark tail rolling away.
  function buildRoom() {
    const indoor = space.indoor, len = Math.floor(sr * (indoor ? 0.45 + 0.45 * space.size : 1.05));
    const ir = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      const k = indoor ? 0.35 + 0.25 * space.metal : 0.12; // brighter tail in hard metal rooms
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        lp += ((Math.random() * 2 - 1) - lp) * k;
        const decay = indoor ? Math.exp(-t * (9 / (0.6 + space.size))) : Math.exp(-t * 5.5) * 0.35;
        d[i] = lp * decay * Math.min(1, t / 0.012);
      }
      if (!indoor) { // slap-back echoes: each a short dull copy of the shot, later and softer
        for (const [at, g] of [[0.048, 0.38], [0.11, 0.23], [0.19, 0.12]]) {
          const s0 = Math.floor((at + (ch ? 0.013 : 0) + Math.random() * 0.01) * sr);
          let l = 0;
          for (let i = 0; i < sr * 0.05 && s0 + i < len; i++) { l += ((Math.random() * 2 - 1) - l) * 0.2; d[s0 + i] += l * g * Math.exp(-i / (sr * 0.012)); }
        }
      }
    }
    conv.buffer = ir;
    reverbIn.gain.value = indoor ? 0.21 + 0.09 * space.size : 0.16;
  }

  // ------------------------------------------------------------ tiny DSP kit (runs once, into buffers)
  function biquad() { // RBJ filter; set() may be called every few samples for sweeps
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
    return {
      set(type, f, q = 0.707) {
        const w = 2 * Math.PI * Math.min(f, sr * 0.45) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
        if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
        else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
        else { b0 = al; b1 = 0; b2 = -al; } // band-pass
        b0 /= a0; b1 /= a0; b2 /= a0; a1 = (-2 * c) / a0; a2 = (1 - al) / a0;
        return this;
      },
      run(x) { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; },
    };
  }
  const rnd = () => Math.random() * 2 - 1;
  const jit = (v, k = 0.08) => v * (1 + rnd() * k);
  function finish(d, peak = 0.9, drive = 0) { // soft-clip for loudness, then normalise
    let m = 0;
    if (drive) { const n = Math.tanh(drive); for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * drive) / n; }
    for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
    if (m > 0) for (let i = 0; i < d.length; i++) d[i] *= peak / m;
    const fade = Math.min(d.length, Math.floor(sr * 0.01)); // no click at the end
    for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade;
    return d;
  }
  // Metal ringing: a short tick of noise into a few sharp resonances (inharmonic = sounds like a part, not a note).
  function ring(d, at, freqs, gain, decay = 0.04, q = 30) {
    const fs = freqs.map((f) => biquad().set('bp', jit(f, 0.05), q)), s0 = Math.floor(at * sr), n = Math.floor((decay * 5 + 0.01) * sr);
    for (let i = 0; i < n && s0 + i < d.length; i++) {
      const x = i < sr * 0.0015 ? rnd() : 0;
      let y = 0;
      for (const f of fs) y += f.run(x);
      d[s0 + i] += y * gain * 14 * Math.exp(-i / (decay * sr));
    }
  }
  // A burst of filtered noise. sweep: cutoff glides from f to f2 over `tau * 3`.
  function burst(d, at, { type = 'lp', f = 1000, f2 = f, q = 0.7, gain = 1, tau = 0.05, attack = 0.0003, dur = tau * 6 }) {
    const flt = biquad().set(type, f, q), s0 = Math.floor(at * sr), n = Math.floor(dur * sr);
    for (let i = 0; i < n && s0 + i < d.length; i++) {
      const t = i / sr;
      if ((i & 15) === 0 && f2 !== f) flt.set(type, f * Math.pow(f2 / f, Math.min(1, t / (tau * 3))), q);
      d[s0 + i] += flt.run(rnd()) * gain * Math.exp(-t / tau) * Math.min(1, t / attack);
    }
  }
  function tone(d, at, { f = 60, f2 = f, gain = 0.5, tau = 0.03 }) { // a short low push, not a note
    const s0 = Math.floor(at * sr), n = Math.floor(tau * 6 * sr);
    let ph = 0;
    for (let i = 0; i < n && s0 + i < d.length; i++) {
      const t = i / sr;
      ph += (2 * Math.PI * (f2 + (f - f2) * Math.exp(-t / tau))) / sr;
      d[s0 + i] += Math.sin(ph) * gain * Math.exp(-t / tau) * Math.min(1, t / 0.001);
    }
  }
  function make(name, len, count, fill, peak = 0.9, drive = 0) {
    lib[name] = [];
    for (let v = 0; v < count; v++) {
      const b = ctx.createBuffer(1, Math.floor(len * sr), sr), d = b.getChannelData(0);
      fill(d, v);
      finish(d, peak, drive);
      lib[name].push(b);
    }
  }

  // ------------------------------------------------------------ the sounds
  // Spectral envelopes for the game effects. Separate transient, body and
  // diffuse air layers keep the first few milliseconds clear on small speakers.
  const GUNS = {
    rifle:   { edge: 2900, body: 840, low: 170, decay: .043, tail: .118, snap: 1.00 },
    burst:   { edge: 2350, body: 680, low: 155, decay: .037, tail: .097, snap: .93 },
    smg:     { edge: 3400, body: 1190, low: 230, decay: .025, tail: .073, snap: .76 },
    pistol:  { edge: 3700, body: 990, low: 205, decay: .032, tail: .103, snap: 1.09 },
    sniper:  { edge: 2650, body: 610, low: 115, decay: .078, tail: .253, snap: 1.15 },
    shotgun: { edge: 1820, body: 470, low: 122, decay: .069, tail: .182, snap: .67 },
    cannon:  { edge: 2210, body: 550, low: 134, decay: .063, tail: .21, snap: .93 },
  };
  function render() {
    const t0 = performance.now();
    for (const [id, r] of Object.entries(GUNS)) make('gun_' + id, r.tail * 4.6, 5, (d) => {
      const body = jit(r.body, .04), decay = jit(r.decay, .05);
      burst(d, 0, { type: 'bp', f: jit(r.edge), f2: 1450, gain: r.snap * 1.55, tau: .008, attack: .00015 });
      burst(d, .0008, {type:'lp', f: 9400, f2: 1400, gain: .69, tau: decay*.72});
      burst(d, .001, {type:'bp', f: body*1.45, f2: body*.66, q: .83, gain: 2.25, tau: decay});
      burst(d, .002, {type:'lp', f: r.low*1.8, f2: r.low, q: .76, gain: 3.7, tau: decay*1.1, attack: .0015});
      tone(d, .001, {f: r.low*1.22, f2: r.low*.58, gain: .32, tau: decay*.48});
      // A dark, short reflection instead of a sustained metallic note.
      burst(d, jit(.021), {type:'bp', f: body*1.9, f2: 450, gain: .38, tau: r.tail, attack: .009});
      burst(d, jit(.038), {type:'lp', f: 3200, f2: 620, gain: .21, tau: r.tail, attack: .012});
      if (id === 'shotgun') burst(d, .012, {type:'bp', f:1350, gain:1.1, tau:.038});
      if (id === 'sniper') burst(d, .068, {type:'bp', f:1050, gain:.55, tau:.105, attack:.006});
    }, .96, 1.32);
    make('gun_bow', 0.5, 4, (d) => { // string release: a dull twang and the arrow's whip
      const f = jit(105);
      for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] += (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(4 * Math.PI * f * t + 1) + 0.25 * Math.sin(6.1 * Math.PI * f * t)) * 0.5 * Math.exp(-t / 0.07) * Math.min(1, t / 0.001); }
      burst(d, 0, { type: 'bp', f: 900, f2: 3500, q: 1.4, gain: 0.8, tau: 0.04, attack: 0.01 });
      burst(d, 0, { type: 'lp', f: 300, q: 1, gain: 3, tau: 0.03 });
    });
    // Mechanical parts for reloads, pumps and bolts.
    make('click', 0.15, 4, (d) => { ring(d, 0, [3200, 5400, 7800], 0.6, 0.02); burst(d, 0, { type: 'hp', f: 4000, gain: 0.4, tau: 0.002, dur: 0.01 }); });
    make('clack', 0.25, 4, (d) => { ring(d, 0, [1400, 2600, 4100], 0.7, 0.035); burst(d, 0, { type: 'lp', f: 500, gain: 2.5, tau: 0.015 }); burst(d, 0, { type: 'hp', f: 2500, gain: 0.5, tau: 0.003, dur: 0.01 }); });
    make('slide', 0.25, 4, (d) => { burst(d, 0, { type: 'bp', f: 1400, f2: 3200, q: 2.2, gain: 0.9, tau: 0.05, attack: 0.025 }); ring(d, 0.06 + Math.random() * 0.03, [2700, 4400], 0.25, 0.02); });
    make('thunk', 0.25, 4, (d) => { burst(d, 0, { type: 'lp', f: 380, gain: 3, tau: 0.03 }); ring(d, 0.002, [850, 1700, 3100], 0.45, 0.03); });
    make('cloth', 0.35, 4, (d) => { burst(d, 0, { type: 'bp', f: 700, f2: 1300, q: 0.8, gain: 0.5, tau: 0.06, attack: 0.04 }); }, 0.5);
    make('tink', 0.35, 4, (d) => { ring(d, 0, [5300, 7700, 9900], 0.5, 0.06, 60); ring(d, 0.09 + Math.random() * 0.05, [5300, 7700], 0.2, 0.04, 60); }, 0.6);
    // Hits: a meaty thwack on the body, a bright metallic tick on the head; the kill confirm is a low double knock.
    make('hit', 0.18, 3, (d) => { burst(d, 0, { type: 'lp', f: 900, f2: 250, gain: 1.4, tau: 0.03 }); burst(d, 0, { type: 'bp', f: 2200, q: 1.5, gain: 0.6, tau: 0.006 }); });
    make('head', 0.3, 3, (d) => { ring(d, 0, [2900, 4600, 6800], 0.8, 0.05, 40); burst(d, 0, { type: 'lp', f: 900, gain: 1, tau: 0.02 }); });
    make('kill', 0.45, 2, (d) => { for (const at of [0, 0.085]) { burst(d, at, { type: 'lp', f: 600, gain: 2.5, tau: 0.03 }); ring(d, at, [1250, 2500, 3750], 0.5, 0.06, 50); } });
    make('stab', 0.3, 3, (d) => { burst(d, 0, { type: 'lp', f: 700, f2: 200, gain: 2, tau: 0.04 }); burst(d, 0.01, { type: 'bp', f: 3000, q: 1, gain: 0.5, tau: 0.02 }); });
    // Explosions and grenades: a crack, a long rolling blast and a deep boom.
    make('boom', 2.6, 2, (d) => {
      burst(d, 0, { type: 'hp', f: 1500, gain: 0.8, tau: 0.01 });
      burst(d, 0, { type: 'lp', f: 4000, f2: 120, gain: 1.4, tau: 0.25, attack: 0.002 });
      burst(d, 0, { type: 'lp', f: 70, q: 1.2, gain: 14, tau: 0.6, attack: 0.01 });
      tone(d, 0, { f: 70, f2: 32, gain: 0.8, tau: 0.25 });
      for (let i = 0; i < 6; i++) burst(d, 0.15 + Math.random() * 0.9, { type: 'bp', f: 600 + Math.random() * 2000, q: 2, gain: 0.08, tau: 0.03 }); // debris
    }, 0.95, 2.5);
    make('pop', 0.6, 2, (d) => { burst(d, 0, { type: 'hp', f: 2500, gain: 1, tau: 0.006 }); burst(d, 0, { type: 'lp', f: 3000, f2: 300, gain: 1, tau: 0.06 }); }, 0.9, 2);
    make('hiss', 1.4, 2, (d) => { burst(d, 0, { type: 'hp', f: 2500, gain: 0.6, tau: 0.5, attack: 0.05 }); burst(d, 0, { type: 'lp', f: 300, gain: 2, tau: 0.05 }); }, 0.7);
    make('whoosh', 0.35, 3, (d) => { burst(d, 0, { type: 'bp', f: 500, f2: 2600, q: 1.6, gain: 1, tau: 0.06, attack: 0.08 }); }, 0.7);
    renderSteps();
    console.info(`audio: rendered in ${Math.round(performance.now() - t0)} ms`);
  }
  // Footsteps for the map's floor: hard (concrete, asphalt, tile), metal (steel decks) or sand.
  function renderSteps() {
    for (const fl of ['hard', 'tile', 'metal', 'sand', 'soft', 'snow', 'wood']) renderSurface(fl);
  }
  function renderSurface(fl) {
    make('step_' + fl, 0.25, 6, (d) => {
      if (fl === 'snow') {
        burst(d,0,{f:315,gain:1.9,tau:.037,attack:.008});
        for (let i=0;i<12;i++) burst(d,.004+Math.random()*.09,
          {type:'bp',f:jit(1630,.46),q:1.1,gain:.28,tau:.008,attack:.003});
        burst(d,.043,{type:'bp',f:3100,f2:880,gain:.16,tau:.045,attack:.016});
        return;
      }
      if (fl === 'wood') {
        burst(d,0,{f:630,gain:1.75,tau:.019,attack:.002});
        ring(d,.005,[132,248,470],.37,.049,9);
        burst(d,.036,{type:'bp',f:1150,gain:.24,tau:.026});
        return;
      }
      if (fl === 'soft') {
        burst(d, 0, { type: 'lp', f: 210, gain: 2, tau: 0.025, attack: 0.004 });
        burst(d, 0.023, { type: 'bp', f: jit(850), gain: 0.16, tau: 0.035, attack: 0.014 });
        return;
      }
      burst(d, 0, { type: 'lp', f: fl === 'sand' ? 180 : 260, gain: fl === 'sand' ? 1.6 : 3, tau: 0.022, attack: 0.002 }); // heel
      if (fl === 'sand') for (let i = 0; i < 14; i++) burst(d, 0.005 + Math.random() * 0.07, { type: 'bp', f: 2500 + Math.random() * 4000, q: 3, gain: 0.25, tau: 0.003, dur: 0.01 }); // grit
      else burst(d, 0.012 + Math.random() * 0.02, { type: 'bp', f: jit(fl === 'tile' ? 3200 : 2000, 0.2), q: 1.2, gain: 0.35, tau: 0.018 }); // toe scuff
      if (fl === 'tile') burst(d, 0, { type: 'hp', f: 3500, gain: 0.4, tau: 0.002, dur: 0.01 });
      if (fl === 'metal') ring(d, 0, [420, 1150, 2350], 0.115, 0.025, 18);
    }, 0.8);
  }

  // A sound "bus": volume, distance muffle and pan, then dry out and into the room.
  function bus({ vol = 1, pan = 0, far = 0, wet = 0.25, ttl = 3000 } = {}) {
    vol = num(vol, 1); pan = num(pan); far = Math.max(0, Math.min(1, num(far)));
    ensure();
    const g = ctx.createGain();
    g.gain.value = vol;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = -3;
    lp.frequency.value = 18000 * Math.pow(0.06, far); // far away = muffled
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan)) * 0.85;
    g.connect(lp).connect(p);
    const dg = ctx.createGain();
    dg.gain.value = 1 - far * 0.55; // far sounds are mostly room
    p.connect(dg).connect(dry);
    const send = ctx.createGain();
    send.gain.value = Math.min(0.9, wet + far * 0.5);
    p.connect(send).connect(reverbIn);
    setTimeout(() => { try { g.disconnect(); lp.disconnect(); p.disconnect(); dg.disconnect(); send.disconnect(); } catch {} }, ttl);
    return g;
  }
  const lastVariant = new Map();
  // Play one variation of a rendered sound.
  function play(name, out, at = 0, rate = 1, gain = 1) {
    const list = lib[name];
    if (!list) return;
    const s = ctx.createBufferSource();
    let index = Math.floor(Math.random() * list.length);
    if (lastVariant.get(name) === index) index = (index + 1) % list.length;
    lastVariant.set(name, index);
    s.buffer = list[index];
    s.playbackRate.value = name === 'bell' ? rate : rate * (0.985 + Math.random() * 0.03);
    let node = s;
    if (gain !== 1) { const g = ctx.createGain(); g.gain.value = gain; s.connect(g); node = g; }
    node.connect(out);
    s.start(ctx.currentTime + at);
  }

  function gun(id, opts = {}) {
    if (!ctx) return;
    const vol = opts.vol ?? 1, far = opts.far || 0;
    if (vol < 0.02 || (opts.remote && !allow(far > 0.3 ? 8 : 14))) return;
    const out = bus({ vol: vol * 0.9, pan: opts.pan || 0, far, wet: id === 'bow' ? 0.06 : space.indoor ? 0.3 : 0.22, ttl: 3500 });
    play('gun_' + (GUNS[id] || id === 'bow' ? id : 'rifle'), out);
    if (!opts.remote) mechanics(id, out);
  }
  // Local mechanical accents. Shell impacts are already timed by the game.
  function mechanics(id, out) {
    if (id === 'shotgun') { play('slide', out, 0.25, 0.8, 0.39); play('clack', out, 0.39, 0.9, 0.44); }
    else if (id === 'sniper') { play('clack', out, 0.45, 1, 0.32); play('slide', out, 0.55, 1.1, 0.28); play('slide', out, 0.72, 0.95, 0.28); play('clack', out, 0.85, 1.1, 0.33); }
  }

  function step(opts = {}) {
    if (!ctx) return;
    const vol = opts.vol ?? 1;
    if (vol < 0.02 || (opts.remote && !allow(10))) return;
    const k = opts.kind || 'walk';
    const out = bus({ vol: vol * (k === 'sprint' ? 1.25 : k === 'land' ? 1.6 : 1), pan: opts.pan || 0, far: opts.far || 0, wet: 0.08, ttl: 800 });
    const surface = opts.surface || space.floor;
    play('step_' + surface, out, 0, k === 'land' ? 0.8 : opts.left ? 0.96 : 1.03, surface === 'soft' ? 0.66 : 1);
    if (k === 'land') play('cloth', out, 0, 1, 0.5);
  }

  // Reloads: magazine out, magazine in, charging handle / slide.
  function reload(id, ms) {
    if (!ctx) return;
    cancelReload();
    const s = ms / 1000;
    const out = reloadBus = bus({ vol: 0.6, wet: 0.06, ttl: ms + 1000 });
    if (id === 'shotgun') {
      const n = 4;
      for (let i = 0; i < n; i++) { const at = 0.2 + (i * (s - 0.55)) / n; play('thunk', out, at, 1.1, 0.6); play('click', out, at + 0.03, 0.8, 0.4); }
      play('slide', out, s - 0.28, 0.8, 0.7); play('clack', out, s - 0.14, 0.9, 0.8);
    } else if (id === 'sniper') {
      play('clack', out, 0.12, 1, 0.6); play('slide', out, 0.22); play('click', out, s * 0.45, 0.9);
      play('thunk', out, s * 0.58, 1, 0.8); play('slide', out, s * 0.78, 1.05); play('clack', out, s * 0.9, 1.1, 0.7);
    } else if (id === 'bow') {
      play('cloth', out, 0.1); play('slide', out, s * 0.6, 0.7, 0.4);
    } else {
      const small = id === 'pistol';
      play('click', out, 0.08, small ? 1.2 : 1); play('slide', out, 0.12, small ? 1.3 : 1, 0.5); // mag release, mag out
      play('cloth', out, 0.25, 1, 0.6);
      play('thunk', out, s * 0.58, small ? 1.3 : 1); play('click', out, s * 0.6, 1.1, 0.7); // mag in
      play('slide', out, s * 0.8, small ? 1.4 : 1); play('clack', out, s * 0.9, small ? 1.3 : 1); // charging handle / slide forward
    }
  }

  function cancelReload() {
    if (!reloadBus) return;
    reloadBus.gain.setTargetAtTime(0, ctx.currentTime, .005);
    reloadBus = null;
  }

  function equip() {
    if (!ctx) return;
    const out = bus({ vol: 0.6, wet: 0.04 });
    play('cloth', out); play('click', out, 0.12, 0.9, 0.6);
  }

  // UI and alert tones.
  function blip(freq, dur = 0.06, vol = 0.2, type = 'square') {
    if (!ctx) return;
    ensure();
    const t = ctx.currentTime;
    if (type === 'square' || type === 'sawtooth') type = 'triangle'; // harsh waves sounded eerie
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = Math.max(20, num(freq, 440));
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol * 0.8, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lpf = ctx.createBiquadFilter(); lpf.type = 'lowpass'; lpf.frequency.value = 3200;
    o.connect(g).connect(lpf).connect(dry);
    o.start(t);
    o.stop(t + dur + 0.02);
    o.onended = () => { try { lpf.disconnect(); g.disconnect(); } catch {} };
  }

  // Generic noisy bang (older calls): picked by pitch and length.
  function shot(vol = 1, pitch = 1, len = 0.14, spatial = {}) {
    if (!ctx || vol < 0.02) return;
    const out = bus({ vol: vol * 0.8, pan: spatial.pan, far: spatial.far, wet: 0.3, ttl: 3500 });
    if (len >= 0.4 && pitch < 1.5) play('boom', out, 0, pitch < 0.5 ? 0.85 : 1);
    else if (pitch >= 3.5) play('hiss', out);
    else play('pop', out, 0, Math.min(1.4, 0.6 + pitch * 0.25));
  }
  function boom(vol = 1, far = 0, pan = 0) { if (!ctx || vol < 0.02) return; play('boom', bus({ vol, far, pan, wet: 0.35, ttl: 4000 })); }
  function hit(head) { if (!ctx) return; play(head ? 'head' : 'hit', bus({ vol: head ? 0.5 : 0.55, wet: 0.02, ttl: 600 })); }
  function cue(kind) {
    if (!ctx) return;
    const notes = {
      start: [[0,165],[.12,330],[.24,495],[.42,660]],
      win: [[0,165],[0,330],[.14,415],[.28,495],[.55,660],[.55,247],[.85,830],[1.17,990],[1.17,330]],
      loss: [[0,330],[.19,294],[.43,247],[.8,165],[.81,330]],
      draw: [[0,247],[.17,330],[.46,247]],
      point: [[0,440],[.12,660]], miss: [[0,294],[.15,220]],
    }[kind];
    if (!notes) return;
    const out=bus({vol:.24, wet:.16, ttl:4200});
    for (const [at,hz] of notes) play('bell',out,at,hz/330,hz < 300 ? .67 : 1);
  }
  function kill(head) {
    if (!ctx) return;
    const out=bus({vol:.48,wet:.05,ttl:1300});
    play('kill',out,0,1,.75);
    play('bell',out,.035,1.5,.36);
    play('bell',out,.105,head ? 2.52 : 2,.42);
  }
  function stab() { if (!ctx) return; play('stab', bus({ vol: 0.8, wet: 0.05, ttl: 600 })); }
  function tink(vol = 0.1) { if (!ctx || vol < 0.01) return; play('tink', bus({ vol, wet: 0.05, ttl: 700 })); }
  function whoosh(heavy) { if (!ctx) return; play('whoosh', bus({ vol: heavy ? 0.7 : 0.5, wet: 0.04, ttl: 700 }), 0, heavy ? 0.75 : 1); }

  // The map's acoustics. indoor: roofed. size: 0 (tight offices) to 1 (a big hall). floor: hard | tile | metal | sand.
  function setSpace(s) {
    space = { ...space, ...s };
    if (ctx) buildRoom();
  }

  // One bad call must never break the game or the sound system.
  function safe(fns) {
    const out = {};
    for (const k in fns) out[k] = (...a) => { try { return fns[k](...a); } catch (e) { console.warn('audio', k, e); } };
    return out;
  }

  return {
    init,
    setVolume(v) { if (master) master.gain.setTargetAtTime(0.8 * v, ctx.currentTime, 0.012); },
    ...safe({ cue, shelter, gun, step, reload, cancelReload, equip, blip, shot, boom, hit, kill, stab, tink, whoosh, setSpace }),
    // Compatibility with older calls: weapon(w, vol) plays that gun's sound.
    weapon(w, vol = 1, pan = 0, far = 0) { safe({ gun }).gun(w.id, { vol, pan, far }); },
  };
}
