'use strict';
/* pause.js: preferences, the Esc menu, and the guide that shows where to go.
   Preferences live apart from the save, so they hold for a new game and for the title screen. */

const PREF = { easy: false, falling: false, sens: 1, inv: false, invx: false, togs: false, vol: .7, music: .6, sfx: 1, wind: 1, camd: 1, fov: 62, shake: 1, bright: 1, blur: true, dof: true, shadow: true, grass: 1, fps: false, hud: 1, sub: true, subs: 1, mark: true, trail: true, beam: true, compass: true, ret: true, hints: true, away: true };
Object.assign(G.opt, Object.fromEntries(Object.entries(PREF).filter(([k]) => G.opt[k] === undefined)));
const KEYS0 = { ...KEYS };
const BIND = [['up', 'Forward'], ['back', 'Back'], ['left', 'Left'], ['right', 'Right'], ['jump', 'Jump, glide, fly up'], ['sprint', 'Run, fly fast'], ['walk', 'Walk slowly'], ['dodge', 'Roll'], ['sink', 'Fly down'], ['attack', 'Sword (also left click)'], ['bow', 'Bow (also right click)'], ['hook', 'Grapple (also middle click)'], ['use', 'Use, talk'], ['skiff', 'Call or leave the skiff'], ['strike', 'Guardian: strike'], ['guard', 'Guardian: guard'], ['speak', 'Guardian: power'], ['joint', 'Joint attack'], ['ride', 'Ride your Guardian'], ['pet', 'Calm your Guardian'], ['menu', 'Pack and Guardian'], ['map', 'Map'], ['journal', 'Journal'], ['ledger', 'The sky']];
const keyName = c => !c ? 'None' : ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', Escape: 'Esc', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: '’', Comma: ',', Period: '.', Slash: '/', Backslash: '\\', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }[c] || c.replace(/^Key|^Digit/, '').replace('Numpad', 'Num '));
const keyOf = a => (G.opt.keys && G.opt.keys[a]) || (a === 'sink' ? 'KeyX' : Object.keys(KEYS0).find(c => KEYS0[c] === a));
const KN = a => keyName(keyOf(a));

const Prefs = {
  load() { try { const s = JSON.parse(localStorage.getItem(KEY + '-opt') || 'null'); if (s) { const gfx = G.opt.gfx; Object.assign(G.opt, s); if (gfx) G.opt.gfx = gfx; } } catch (e) { } },
  save() { try { const o = { ...G.opt }; delete o.gfx; localStorage.setItem(KEY + '-opt', JSON.stringify(o)); } catch (e) { } },
  /* Put every preference to work. Safe to call at any time, also before the world exists. */
  apply(k) {
    const o = G.opt, b = document.body; In.sens = o.sens; In.invert = o.inv; In.invx = o.invx; In.tog = o.togs; if (!o.togs) In.on.sprint = false; Snd.setVol(o.vol, o.music); Snd.setFx(o.sfx, o.wind);
    for (const c in KEYS) delete KEYS[c]; Object.assign(KEYS, KEYS0); const C = o.keys || {}; for (const a in C) for (const c in KEYS) if (KEYS[c] === a) delete KEYS[c]; for (const a in C) if (C[a]) KEYS[C[a]] = a; KEYS.Escape = 'esc';
    for (const [c, q] of [['no-compass', 'compass'], ['no-ret', 'ret'], ['no-hints', 'hints'], ['no-mark', 'mark']]) b.classList.toggle(c, !o[q]); b.style.setProperty('--hs', o.hud); b.style.setProperty('--ss', o.subs); $('#use kbd').textContent = KN('use'); $('#accord span').textContent = `${KN('joint')}  Joint attack`; show('#fps', !!o.fps);
    if (Rend.sun) Rend.sun.castShadow = o.shadow; if (window.READY && (!k || k === 'grass')) Flora.quality();
  }
};

/* ---------- The Esc menu ---------- */
const Pause = {
  on: false, tab: 'game', view: 'main', from: 'play', cap: null, t0: 0,
  TABS: { game: 'Gameplay', ctrl: 'Controls', gfx: 'Graphics', snd: 'Sound', ui: 'Display', save: 'Save' },
  open(view = 'main', from) {
    if (this.on) { this.view = view; this.draw(); return; } if (!from && (G.mode !== 'play' || G.busy)) return; this.from = from || 'play'; this.view = view; this.on = true; this.t0 = performance.now(); this.lock = In.locked || this.lock; if (this.from === 'play') { G.mode = 'menu'; busy(true); G.save(); } In.reset(); if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock(); show('#pause', true); this.draw(); Snd.play('ui');
  },
  close() {
    if (!this.on) return; this.on = false; this.cap = null; show('#pause', false); Prefs.save(); In.reset(); if (this.from === 'play') { G.mode = 'play'; busy(false); if (!In.touch && this.lock && cv.requestPointerLock) try { const p = cv.requestPointerLock(); p && p.catch && p.catch(() => { }); } catch (e) { } this.lock = false; } cv.focus();
  },
  back() { if (this.view === 'set' && this.from === 'play') { this.view = 'main'; this.draw(); } else this.close(); },
  /* rows */
  tog(k, n, t) { return `<label class="pr"><span>${n}${t ? `<small>${t}</small>` : ''}</span><input type="checkbox" role="switch" data-k="${k}" ${G.opt[k] ? 'checked' : ''}></label>`; },
  num(k, n, a, b, s, f, t) { return `<label class="pr"><span>${n}${t ? `<small>${t}</small>` : ''}</span><span class="rg"><input type="range" data-k="${k}" data-f="${f || 'pc'}" min="${a}" max="${b}" step="${s}" value="${G.opt[k]}"><output>${this.fmt(f || 'pc', G.opt[k])}</output></span></label>`; },
  fmt: (f, v) => f === 'deg' ? `${Math.round(v)}°` : f === 'x' ? `${(+v).toFixed(1)}×` : `${Math.round(v * 100)}%`,
  PAGES: {
    game() { return this.tog('easy', 'Gentle combat', 'Enemies are weaker and hit softer') + this.tog('falling', 'Falling Sky', 'The sky also drops every 25 minutes') + this.tog('away', 'Pause when I leave the page') + '<h3>Where to go</h3>' + this.tog('mark', 'Marker over the next goal') + this.tog('trail', 'Gold path on the ground') + this.tog('beam', 'Light on the goal when it is close') + '<h3>Camera</h3>' + this.num('camd', 'Camera distance', .7, 1.7, .05, 'x') + this.num('fov', 'Field of view', 50, 90, 1, 'deg') + this.num('shake', 'Camera shake', 0, 1, .05); },
    ctrl() { return this.num('sens', 'Look speed', .3, 2.5, .1, 'x') + this.tog('inv', 'Invert up and down') + this.tog('invx', 'Invert left and right') + this.tog('togs', 'Press once to keep running', 'Instead of holding the key') + (In.touch ? '' : '<h3>Keys</h3><p class="pn">Click a key, then press the new one. A gamepad works too.</p>' + BIND.map(([a, n]) => `<div class="pr"><span>${n}</span><button class="key${this.cap === a ? ' cap' : ''}" data-bind="${a}">${this.cap === a ? 'Press a key' : KN(a)}</button></div>`).join('')); },
    gfx() { const cur = G.auto ? 'auto' : G.gfx, L = [['auto', 'Automatic', `Now ${PRESETS[G.gfx].n}`], ['ultra', 'Ultra', 'Everything on'], ['high', 'High', 'Gaming graphics card'], ['balanced', 'Balanced', 'Most laptops'], ['performance', 'Performance', 'Phones, old machines']]; return `<div class="pg" role="group" aria-label="Quality">${L.map(([k, n, t]) => `<button data-g="${k}" aria-pressed="${cur === k}">${n}<small>${t}</small></button>`).join('')}</div>` + this.num('bright', 'Brightness', .6, 1.6, .05) + this.num('grass', 'Grass', 0, 1, .1) + this.tog('shadow', 'Shadows') + this.tog('blur', 'Motion blur') + this.tog('dof', 'Soft background in conversations') + this.tog('fps', 'Show frames per second') + (document.fullscreenEnabled ? `<div class="pr"><span>Full screen</span><button class="key" data-do="full">${document.fullscreenElement ? 'Leave' : 'Enter'}</button></div>` : ''); },
    snd() { return this.num('vol', 'Everything', 0, 1, .05) + this.num('music', 'Music', 0, 1, .05) + this.num('sfx', 'Effects', 0, 1, .05) + this.num('wind', 'Wind', 0, 1, .05); },
    ui() { return this.num('hud', 'Size of the display', .8, 1.4, .05) + this.tog('compass', 'Compass') + this.tog('ret', 'Aiming dot') + this.tog('hints', 'Key hints') + this.tog('sub', 'Subtitles while you play') + this.num('subs', 'Subtitle size', .8, 1.6, .1); },
    save() { return `<p class="pn">The game saves by itself in this browser${G.flags.skiff ? '' : ', starting from the moment you have the skiff'}. To move it to another device, copy this code and paste it there.</p><textarea id="pcode" rows="4" spellcheck="false" aria-label="Save code"></textarea><div class="pb"><button data-do="copy">Copy my save</button><button data-do="load">Load pasted code</button><button data-do="new">Delete my save</button></div><h3>Credits</h3><p class="pn">Surfaces scanned by ambientCG (CC0). Bodies, skins, clothes and hair from MakeHuman and its community (CC0). Trees grown with ez-tree by Daniel Greenheck (MIT). Drawn with three.js (MIT). The motion data used in this project was obtained from mocap.cs.cmu.edu; the database was created with funding from NSF EIA-0196217.</p>`; }
  },
  draw(keep) {
    const L = $('#pause .pl'), P = $('#pause .pp'), at = keep ? P.scrollTop : 0, set = this.view === 'set', big = $('#pause'); big.classList.toggle('set', set);
    if (!set) {
      const f = G.flags.skiff && !G.boss, g = G.goal(), gp = g.p && g.p(); L.innerHTML = `<h2>Paused</h2><button data-do="resume">Resume</button><button data-do="set">Settings</button><button data-do="map" ${f ? '' : 'disabled'}>Map</button><button data-do="journal" ${f ? '' : 'disabled'}>Journal</button><button data-do="pack" ${f ? '' : 'disabled'}>${G.hal ? 'Guardian and pack' : 'Pack'}</button><button data-do="quit">Main menu</button>`;
      P.innerHTML = `<h3>Objective</h3><p class="po">${esc(g.t)}${g.n ? ` (${g.n})` : ''}</p><p>${esc(g.s)}</p>${gp ? `<p class="pw">${Guide.words(gp)}</p>` : ''}${G.flags.skiff ? '' : '<p class="pn">The map and the save start once you have the skiff.</p>'}`;
    } else {
      L.innerHTML = `<h2>Settings</h2>${Object.entries(this.TABS).map(([k, v]) => `<button data-tab="${k}" aria-current="${this.tab === k}">${v}</button>`).join('')}<button data-do="back" class="bk">${this.from === 'title' ? 'Close' : 'Back'}</button>`;
      P.innerHTML = this.PAGES[this.tab].call(this) + (this.tab === 'save' ? '' : '<div class="pb"><button data-do="reset">Restore defaults on this page</button></div>');
    }
    P.scrollTop = at; if (!In.touch && !keep) { const b = L.querySelector(set ? '[aria-current=true]' : 'button'); b && b.focus({ preventScroll: true }); }
  },
  KEYSON: { game: ['easy', 'falling', 'away', 'mark', 'trail', 'beam', 'camd', 'fov', 'shake'], ctrl: ['sens', 'inv', 'invx', 'togs', 'keys'], gfx: ['bright', 'grass', 'shadow', 'blur', 'dof', 'fps'], snd: ['vol', 'music', 'sfx', 'wind'], ui: ['hud', 'compass', 'ret', 'hints', 'sub', 'subs'] },
  gfx(k) { try { localStorage.setItem(KEY + '-gfx', k); } catch (x) { } G.opt.gfx = k; G.res = 1; pfTop = 1; setGfx(k === 'auto' ? firstPreset(R, In.touch) : k, k === 'auto'); Prefs.apply(); },
  bind(a, code) { const o = G.opt, C = o.keys = { ...(o.keys || {}) }, was = keyOf(a), other = KEYS[code]; if (other && other !== a) C[other] = was; C[a] = code; this.cap = null; Prefs.apply(); Prefs.save(); this.draw(true); const b = $(`#pause [data-bind=${a}]`); b && b.focus({ preventScroll: true }); },
  act(d, b) {
    if (d === 'resume') return this.close(); if (d === 'back') return this.back(); if (d === 'set') { this.view = 'set'; return this.draw(); }
    if (d === 'map' || d === 'journal' || d === 'pack') { this.on = false; show('#pause', false); G.menuAt = performance.now(); return menu(d === 'pack' && G.hal ? 'halcyr' : d); }
    if (d === 'quit') { const w = G.flags.skiff ? G.boss ? 'Leave? This fight starts over' : 'Leave? Your game is saved' : 'Leave? Nothing is saved yet'; if (b.textContent !== w) { b.textContent = w; return; } G.mode = 'menu'; if (!G.boss) G.save(); G.mode = 'title'; location.reload(); return; }
    if (d === 'reset') { for (const k of this.KEYSON[this.tab]) if (k === 'keys') delete G.opt.keys; else G.opt[k] = PREF[k]; if (this.tab === 'gfx') this.gfx('auto'); Prefs.apply(); Prefs.save(); return this.draw(true); }
    if (d === 'full') { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); p && p.then && p.then(() => this.on && this.draw(true), () => { b.textContent = 'Not allowed here'; }); return; }
    const t = $('#pcode'); if (d === 'copy') { t.value = this.from === 'title' ? (() => { const s = readSave(); return s ? btoa(unescape(encodeURIComponent(JSON.stringify(s)))) : ''; })() : btoa(unescape(encodeURIComponent(JSON.stringify(G.pack())))); t.select(); try { navigator.clipboard.writeText(t.value).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Selected. Press Ctrl C'; }); } catch (x) { } }
    if (d === 'load') { try { const o = JSON.parse(decodeURIComponent(escape(atob(t.value.trim())))); if (!o.flags || !o.p) throw 0; localStorage.setItem(KEY, JSON.stringify(o)); G.mode = 'title'; location.reload(); } catch (x) { t.value = ''; t.placeholder = 'That code did not work.'; } }
    if (d === 'new') { const w = 'Really? Everything goes'; if (b.textContent !== w) { b.textContent = w; return; } G.mode = 'title'; try { localStorage.removeItem(KEY); } catch (x) { } location.reload(); }
  },
  move(n) { const L = [...document.querySelectorAll('#pause button:not(:disabled),#pause input,#pause textarea')].filter(e => e.offsetParent), i = L.indexOf(document.activeElement); const e = L[(i + n + L.length) % L.length]; if (e) { e.focus(); e.scrollIntoView({ block: 'nearest' }); } },
  slide(n) { const e = document.activeElement; if (e && e.type === 'range') { n > 0 ? e.stepUp() : e.stepDown(); e.dispatchEvent(new Event('input', { bubbles: true })); } else if (e && e.closest('.pl')) { const q = $('#pause .pp button,#pause .pp input'); n > 0 && q && q.focus(); } else { const q = $('#pause .pl [aria-current=true],#pause .pl button'); q && q.focus(); } },
  /* gamepad: the d-pad moves, A picks, B goes back */
  tick() { if (In.take('joint')) this.move(-1); if (In.take('pet')) this.move(1); if (In.take('skiff')) this.slide(-1); if (In.take('ride')) this.slide(1); if (In.take('jump')) { const e = document.activeElement; e && e.click && e.click(); } if (In.take('dodge')) this.back(); if (In.take('esc') && performance.now() - this.t0 > 250) this.close(); },
  init() {
    const p = $('#pause');
    p.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; Snd.play('ui'); if (d.tab) { this.tab = d.tab; this.cap = null; this.draw(); } else if (d.g) { this.gfx(d.g); this.draw(true); const n = $(`#pause [data-g=${d.g}]`); n && n.focus({ preventScroll: true }); } else if (d.bind) { this.cap = this.cap === d.bind ? null : d.bind; this.draw(true); const n = $(`#pause [data-bind=${d.bind}]`); n && n.focus({ preventScroll: true }); } else if (d.do) this.act(d.do, b); });
    p.addEventListener('input', e => { const t = e.target, k = t.dataset.k; if (!k) return; G.opt[k] = t.type === 'checkbox' ? t.checked : +t.value; if (t.type === 'range') t.nextElementSibling.textContent = this.fmt(t.dataset.f, t.value); Prefs.apply(k); Prefs.save(); });
    addEventListener('keydown', e => {
      if (!this.on) return; e.stopImmediatePropagation(); if (this.cap) { e.preventDefault(); if (e.repeat) return; const a = this.cap; if (e.code === 'Escape' || !e.code) { this.cap = null; this.draw(true); } else this.bind(a, e.code); return; }
      const ty = e.target.type, text = e.target.tagName === 'TEXTAREA'; if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat && performance.now() - this.t0 > 150) this.back(); } else if (!text && (e.code === 'ArrowDown' || e.code === 'ArrowUp')) { e.preventDefault(); this.move(e.code === 'ArrowDown' ? 1 : -1); } else if (!text && ty !== 'range' && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')) { e.preventDefault(); this.slide(e.code === 'ArrowRight' ? 1 : -1); } else if (e.code === 'Enter' && ty === 'checkbox') e.target.click();
    }, true); addEventListener('keyup', e => { if (this.on) e.stopImmediatePropagation(); }, true);
    /* With the mouse held by the game, the browser keeps the first Esc for itself and only lets the mouse go. That is the sign to pause. */
    In.unlocked = () => { if (window.READY && G.mode === 'play' && !G.busy && !this.on) { this.lock = true; this.open(); } };
    document.addEventListener('visibilitychange', () => { if (document.hidden && G.opt.away && window.READY && G.mode === 'play' && !G.busy) this.open(); });
  }
};

/* ---------- Where to go ----------
   Three signs, each with its own switch: a marker on the screen, a light on the spot, and a gold path that walks round the houses. */
const Guide = {
  p: null, isl: null, name: '', pth: null, job: null, t: 0, n: 40,
  dist: d => d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`,
  words(q) { const p = G.pl.p, d = q.distanceTo(p), up = (q.y - p.y) * 10, I = W.isleNear(q), here = I && W.isleNear(p) === I, a = ((-Math.atan2(q.x - p.x, q.z - p.z) + TAU * 2) % TAU) / TAU * 8, w = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(a) % 8]; return `${I && !here ? `<b>${esc(I.name)}</b>, ` : ''}${this.dist(d)} ${w}${Math.abs(up) > 200 ? `, ${Math.abs(Math.round(up)).toLocaleString()} m ${up > 0 ? 'higher' : 'lower'}` : ''}.${!here && G.flags.skiff && !G.pl.flying ? ` Call the skiff${In.touch ? '' : ` with ${KN('skiff')}`} and follow the gold marker.` : ' Follow the gold marker.'}`; },
  init() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.42, 0, -.30, 0, 0, .12, 0, 0, .40, -.42, 0, -.02, .42, 0, -.30, .42, 0, -.02], 3)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 2, 1, 4, 5, 2]); const ig = new THREE.InstancedBufferGeometry(); ig.setAttribute('position', g.attributes.position); ig.setIndex(g.index); const at = this.at = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 4), 4), dr = this.dr = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 3), 3); at.setUsage(THREE.DynamicDrawUsage); dr.setUsage(THREE.DynamicDrawUsage); ig.setAttribute('at', at); ig.setAttribute('dr', dr); ig.instanceCount = 0;
    const U = this.u = { uA: { value: 0 } }; this.path = new THREE.Mesh(ig, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: Object.assign({ ...U }, GU), vertexShader: GDECL + 'attribute vec4 at;attribute vec3 dr;varying float a;void main(){vec3 f=normalize(dr),s=normalize(cross(vec3(0.,1.,0.),f)),u=cross(f,s);float w=fract(at.w*.09-uT*.75),k=smoothstep(.0,.12,w)*smoothstep(.55,.12,w);a=.42+.58*k;vec3 p=at.xyz+s*position.x+f*position.z+u*(.10+.05*k);float d=distance(uCam,p);a*=smoothstep(46.,24.,d);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);gl_Position.z-=.0006*gl_Position.w;}', fragmentShader: GDECL + 'uniform float uA;varying float a;void main(){gl_FragColor=vec4(vec3(1.,.50,.07)*(.75+a*1.25),a*uA);}' })); this.path.frustumCulled = false; this.path.renderOrder = 6; FX.scene.add(this.path);
    const q = new THREE.PlaneGeometry(1, 1); q.translate(0, .5, 0); this.beam = new THREE.Mesh(q, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: Object.assign({ uB: { value: 0 } }, GU), vertexShader: GDECL + 'varying vec2 q;void main(){vec3 b=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;vec2 d=normalize(uCam.xz-b.xz);q=vec2(position.x*2.,position.y);float w=1.1+.012*distance(uCam,b);vec3 p=b+vec3(d.y,0.,-d.x)*position.x*2.4*w+vec3(0.,position.y*34.,0.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}', fragmentShader: GDECL + 'uniform float uB;varying vec2 q;void main(){float x=abs(q.x),y=q.y,c=exp(-x*x*22.)*.9+exp(-x*x*4.)*.28,r=.8+.2*sin(y*26.-uT*4.);gl_FragColor=vec4(vec3(1.,.70,.26)*c*r*pow(1.-y,1.7)*smoothstep(0.,.02,y)*smoothstep(1.,.8,x)*uB,1.);}' })); this.beam.frustumCulled = false; this.beam.visible = false; this.beam.renderOrder = 6; FX.scene.add(this.beam);
  },
  /* A* over the ground, one metre to a square, a little each frame. Walks round walls, up steps, and jumps a low ledge if it must. */
  *find(I, a, b) {
    const O = I.p, K = (i, j) => (i + 512) * 1024 + j + 512, open = [], N = new Map(), put = n => { let i = open.push(n) - 1; while (i) { const p = (i - 1) >> 1; if (open[p].f <= n.f) break; open[i] = open[p]; i = p; } open[i] = n; }, pop = () => { const r = open[0], n = open.pop(), L = open.length; if (L) { let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= L) break; if (c + 1 < L && open[c + 1].f < open[c].f) c++; if (open[c].f >= n.f) break; open[i] = open[c]; i = c; } open[i] = n; } return r; };
    const bx = b.x - O.x, bz = b.z - O.z, H = (i, j) => Math.hypot(i - bx, j - bz) * 1.7, s0 = { i: Math.round(a.x - O.x), j: Math.round(a.z - O.z), y: a.y - O.y, g: 0, p: null }; s0.f = H(s0.i, s0.j); N.set(K(s0.i, s0.j), s0); put(s0); let best = s0, bh = s0.f, c = 0;
    while (open.length && c < 60000) {
      const n = pop(); if (n.done) continue; n.done = 1; c++; const h = H(n.i, n.j); if (h < bh) { bh = h; best = n; } if (h < 2.4) break;
      for (let k = 0; k < 8; k++) { const di = [1, -1, 0, 0, 1, 1, -1, -1][k], dj = [0, 0, 1, -1, 1, -1, 1, -1][k], i = n.i + di, j = n.j + dj, id = K(i, j), m = N.get(id); if (m && m.done) continue; const l = k < 4 ? 1 : 1.414; if (m && m.g <= n.g + l) continue; const x = O.x + i, z = O.z + j; if (!I.inside(x, z)) continue; const y0 = O.y + n.y; let g = W.ground(x, z, y0, .5), pen = 0; if (!Phys.free(x, g.y + .02, z, .42)) { g = W.ground(x, z, y0, 2.2); if (g.y < y0 + .5 || !Phys.free(x, g.y + .02, z, .42)) continue; pen = 7; } const dy = g.y - y0; if (dy < -5 || dy > (pen ? 2.25 : 1.95 * l) || g.ny < .5) continue; if (!pen && !Phys.free(x - di / 2, Math.max(g.y, y0) + .02, z - dj / 2, .36)) continue; if (dy < -1) pen += 2; const q = { i, j, y: g.y - O.y, g: n.g + l + pen + Math.abs(dy) * .3, p: n }; q.f = q.g + H(i, j); N.set(id, q); put(q); }
      if (c % 12 === 0) yield null;
    }
    if (bh > 8) return []; const P = []; for (let n = best; n; n = n.p) P.unshift(V(n.i, n.y, n.j)); yield null;
    /* pull the string tight, then lay it out in even steps on the ground */
    const see = (p, q) => { const d = Math.hypot(q.x - p.x, q.z - p.z), n = Math.ceil(d / .7); let y = O.y + p.y; for (let k = 1; k <= n; k++) { const x = O.x + lerp(p.x, q.x, k / n), z = O.z + lerp(p.z, q.z, k / n), g = W.ground(x, z, y, .5); if (Math.abs(g.y - y) > 1.35 || !I.inside(x, z) || !Phys.free(x, g.y + .02, z, .42)) return false; y = g.y; } return Math.abs(y - O.y - q.y) < .8; };
    const S = [P[0]]; let i = 0; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 14); while (j > i + 1 && !see(P[i], P[j])) j = i + ((j - i) >> 1); S.push(P[j]); i = j; yield null; }
    const R = []; let left = 0, y = O.y + S[0].y; for (let k = 1; k < S.length; k++) { const p = S[k - 1], q = S[k], d = Math.hypot(q.x - p.x, q.z - p.z); for (let t = left; t < d; t += 1.35) { const x = lerp(p.x, q.x, t / d), z = lerp(p.z, q.z, t / d), g = W.ground(O.x + x, O.z + z, y, 1.2); if (g.y > y - 7) y = g.y; R.push(V(x, y - O.y, z)); left = t + 1.35 - d; } if (left < 0) left = 0; } return R;
  },
  update(dt) {
    const o = G.opt, pl = G.pl, g = G.goalNow, way = G.way && by(G.way) && !by(G.way).fallen ? by(G.way) : null, play = G.mode === 'play' && !G.boss, q = this.p = !play ? null : way && W.isleNear(pl.p) !== way ? V(way.p.x, way.p.y + 4, way.p.z) : g && g.p ? g.p() : null, m = $('#mark');
    if (!q) { m.hidden = true; this.u.uA.value = damp(this.u.uA.value, 0, 8, dt); this.beam.visible = false; this.path.visible = this.u.uA.value > .02; return; }
    const here = W.isleNear(pl.p), I = W.isleNear(q), same = I && here === I, d = q.distanceTo(pl.p), fl = flat(q, pl.p);
    /* the marker, or an arrow at the edge of the screen when the goal is out of sight */
    if (o.mark && d > 3.2) {
      const c = G.cam, v = _gv.set(q.x, q.y + (same ? 1.2 : 0), q.z).applyMatrix4(c.matrixWorldInverse), back = v.z > -.1; v.applyMatrix4(c.projectionMatrix); const w = innerWidth, h = innerHeight; let x = v.x * w / 2, y = -v.y * h / 2; if (back) { const k = 4 * w / Math.max(1, Math.hypot(x, y)); x = -x * k; y = Math.max(Math.abs(y) * k, h); if (Math.abs(x) < 1) x = w; } const bx = w / 2 - 54, up = Math.max(24, h / 2 - (w < h ? 200 : 118)), dn = Math.max(24, h / 2 - (w < h && In.touch ? 330 : In.touch ? 215 : 96)), k = Math.max(Math.abs(x) / bx, y < 0 ? -y / up : y / dn), off = k > 1; if (off) { x /= k; y /= k; }
      m.hidden = false; m.classList.toggle('off', off); m.style.transform = `translate(${(w / 2 + x).toFixed(1)}px,${(h / 2 + y).toFixed(1)}px)`; m.style.opacity = !off && Math.hypot(x, y) < 56 && d < 60 ? .5 : 1; if (off) m.children[0].style.transform = `rotate(${Math.atan2(y, x).toFixed(3)}rad)`; else m.children[0].style.transform = '';
      this.t -= dt; if (this.t <= 0) { this.t = .2; const rise = (q.y - pl.p.y) * 10, l = way && I === way ? way.name : same || !I ? g.t : I.name; m.children[1].textContent = l; m.children[2].textContent = this.dist(d) + (Math.abs(rise) > 80 ? rise > 0 ? ' ▲' : ' ▼' : ''); const tip = !same && !pl.flying && G.flags.skiff && pl.grounded ? `${In.touch ? 'Skiff' : KN('skiff')}: take the skiff` : ''; m.children[3].textContent = tip; }
    } else m.hidden = true;
    /* the light */
    const b = this.beam, B = b.material.uniforms.uB; B.value = damp(B.value, o.beam && same && fl > 3 && d < 260 ? smooth(3, 9, fl) * 1.6 : 0, 5, dt); b.visible = B.value > .02; b.position.set(q.x, q.y - 2.2, q.z);
    /* the path */
    const foot = o.trail && same && !pl.flying && fl > 3.5 && pl.state !== 'glide', key = foot ? I.id + Math.round((q.x - I.p.x) / 1.5) + ',' + Math.round((q.z - I.p.z) / 1.5) : ''; if (!foot) { this.job = null; if (pl.flying || !same) this.pth = null; }
    if (foot && pl.grounded && !this.job && (this.key !== key || !this.pth || this.lost) && !(this.rest > W.time)) { this.key = key; this.isl = I; this.job = this.find(I, pl.p.clone(), q.clone()); this.lost = false; }
    if (this.job) { const t0 = performance.now(); while (performance.now() - t0 < (this.pth ? 2 : 3.5)) { const r = this.job.next(); if (r.done) { this.job = null; this.pth = r.value.length > 1 ? r.value : null; this.rest = W.time + (this.pth ? .8 : 4); break; } } }
    let n = 0; if (foot && this.pth && this.isl === I) { const P = this.pth, O = I.p, A = this.at.array, D = this.dr.array; let bi = 0, bd = 1e9; for (let i = 0; i < P.length; i++) { const e = Math.hypot(P[i].x + O.x - pl.p.x, P[i].z + O.z - pl.p.z) + Math.abs(P[i].y + O.y - pl.p.y) * .5; if (e < bd) { bd = e; bi = i; } } if (bd > 5) this.lost = true; for (let i = bi + 1; i < P.length - 1 && n < this.n; i++, n++) { const p = P[i], e = P[i + 1]; A.set([p.x + O.x, p.y + O.y, p.z + O.z, i], n * 4); D.set([e.x - p.x, clamp(e.y - p.y, -1.3, 1.3), e.z - p.z], n * 3); } this.at.needsUpdate = this.dr.needsUpdate = true; this.path.geometry.instanceCount = n; }
    this.u.uA.value = damp(this.u.uA.value, n ? 1 : 0, 6, dt); this.path.visible = this.u.uA.value > .02 && !!this.path.geometry.instanceCount && foot;
  }
};
const _gv = V();
