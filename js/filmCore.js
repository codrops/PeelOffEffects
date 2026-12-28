// What a protective film is made of (js/filmGrid.js puts one on each of the
// grid's pictures): the shader that draws a film, its sound, fingerprints,
// and the geometry of its outline.
//
// The shader draws one film analytically, no mesh, over a full-screen
// triangle: one of the film's corners is the point being pulled; the film
// folds over a cylinder of radius R whose axis is perpendicular to the pull,
// and the peeled part lies flipped over the film that's still stuck, so the
// corner lands under the pointer (a page curl). Per pixel it stacks, bottom
// to top: the film still stuck, the shadow of the lifted part, the lower
// half of the curl (the film's front), the upper half (its back) and the
// flipped flap (the back).
//
// A stamp is drawn the same way: the picture itself is the sheet, on paper.
// Where it's still stuck, the page's own picture shows (js/filmGrid.js
// clips it to that outline); here, only where it's lifted, the picture on
// its front and the paper on its back, and what it leaves on the page:
// marks (glue, paper torn off its back, pieces of the picture).
//
// Torn, the picture is two sheets, drawn one after the other: each half
// folds back from the tear (uTear), its torn edge jagged. The tear's line
// starts at uTearO, on the picture's edge, and runs along uTearG, any way.
//
// A cut-out (a sticker, a postage stamp, a plaster) is a stamp with its own
// outline, from its picture (js/shape.js, uShape).
//
// A security seal is a cut-out in holographic foil (uFoil), drawn here where
// it's stuck too, as the foil changes with where it's seen from. Its foil
// stays on the page in letters, missing from the sheet (leftBehind()).
//
// A polarising film (uPolar) is drawn like a stamp too, but what's seen
// through it, stuck or curling up, is the panel under it, crossed with it:
// black, but for the stress in the clear plastic on it (stressed()).
//
// A sheet of dry transfer lettering (uDry) is frosted film, its letters on
// its underside: those rubbed down are on the page instead (moved()). Paint
// squashed under a clear sheet (uPaint) is flat where it's stuck; where it's
// pulled apart, it's in ridges, on the page and on the sheet (wet()).

// The corner option, for every sheet: data-corner on its element (or
// ?corner= in the page's address, over it), one of CORNER_NAMES or none.
// With a corner, the sheet rests lifted there, lifts more under the pointer
// and is taken there; with none, nothing's lifted: it's taken anywhere on it
// and peels the way it's pulled, from the point of its outline furthest back
// that way (backPoint()). cornerOption() gives the corner's index (in
// CORNER_NAMES), or null for none; sides() its [x, y] signs across the sheet
const CORNER_NAMES = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
export function cornerOption(el, fallback) {
	for (const name of [new URLSearchParams(window.location.search).get('corner'), el?.dataset.corner, fallback]) {
		if (name === 'none') return null;
		if (CORNER_NAMES.includes(name)) return CORNER_NAMES.indexOf(name);
	}
	return null;
}
export const sides = (corner) => [corner % 2 ? -1 : 1, corner >= 2 ? -1 : 1];
// the point of an outline (or a sheet's corners) furthest back along d
export const backPoint = (points, d) => points.reduce((a, p) => (p[0] * d[0] + p[1] * d[1] < a[0] * d[0] + a[1] * d[1] ? p : a));

// A pull (x, y, from the point of the sheet it's held by) as the sheet can
// follow it: only over itself, never away. Each gives how far it's pulled
// (pull, 0 lying flat) and the way (dir, null where it's too short to have
// one).
//
// From a corner, with its signs across the sheet (sides()), how far the sheet
// reaches from it ([across, down], reachOf()) and its curl: between the two
// edges that meet there, straight to the pointer. Past one of them the fold
// leans past it, lifting the far side more, only as far as what's peeled
// allows (most()), the held point staying level with the pointer. Past the
// corner it lies flat
const LEAN = 1.5; // the far side lifted at most this much more, × what's peeled
export function fromCorner([sx, sy], [w, h], x, y, curl) {
	const u = x * sx, v = y * sy;
	if (u >= 0 && v >= 0) {
		const pull = Math.hypot(u, v);
		return { pull, dir: pull > 0.5 ? [x / pull, y / pull] : null };
	}
	const past = u < 0; // (past the edge up or down from the corner, or the one across)
	const along = past ? v : u, out = past ? -u : -v;
	if (along <= 0) return { pull: 0, dir: null };
	const s = past ? most(along, w, h, curl) : most(along, h, w, curl);
	// (eased up to it)
	const t = s > 1e-4 ? out / Math.hypot(out, along) / s : 0;
	const sin = (s * t) / Math.cbrt(1 + t ** 3), cos = Math.sqrt(1 - sin * sin);
	const pull = along / cos;
	return { pull, dir: pull > 0.5 ? (past ? [-sin * sx, cos * sy] : [cos * sx, -sin * sy]) : null };
}
// The furthest a fold can lean past an edge (its sine), pulled this far along
// it: by what's peeled there, and so that the sheet's opposite corner stays
// stuck
function most(along, across, down, curl) {
	const { f } = fold(along, curl);
	if (f <= 0 || f >= down) return 0;
	let lo = 0, hi = Math.asin(Math.min(0.87, (LEAN * f) / across));
	const holds = (a) => fold(along / Math.cos(a), curl).f + across * Math.sin(a) <= down * Math.cos(a);
	if (holds(hi)) return Math.sin(hi);
	for (let i = 0; i < 20; i++) {
		const mid = (lo + hi) / 2;
		if (holds(mid)) lo = mid;
		else hi = mid;
	}
	return Math.sin(lo);
}
// A way that leans past an edge, no further than it can, pulled this far
// (springing back)
export function leanOf([sx, sy], [w, h], [x, y], pull, curl) {
	const u = x * sx, v = y * sy;
	if (u >= 0 && v >= 0) return [x, y];
	if (u <= 0 && v <= 0) return null;
	const past = u < 0;
	const sin = past ? Math.min(-u, most(pull * v, w, h, curl)) : Math.min(-v, most(pull * u, h, w, curl));
	const cos = Math.sqrt(1 - sin * sin);
	return past ? [-sin * sx, cos * sy] : [cos * sx, -sin * sy];
}
// The way without its lean: straight along the edge
export function straight([sx, sy], [x, y]) {
	if (x * sx < 0) return [0, sy];
	if (y * sy < 0) return [sx, 0];
	return [x, y];
}
// How far a sheet's points reach from the one it's held by, across and down
export const reachOf = (points, tip, signs) => [0, 1].map((i) => Math.max(1, ...points.map((p) => (p[i] - tip[i]) * signs[i])));
// Taken anywhere: the signs from the point it's held by, the way it's pulled
// (straight across or down it, by the side of its middle that point is on)
export const signsFrom = (dir, tip, middle) => dir.map((d, i) => (Math.abs(d) > 1e-6 ? Math.sign(d) : tip[i] <= middle[i] ? 1 : -1));
// An outline's start and length the way it's pulled (without its lean), from
// the point it's held by: a curved one has some of itself behind that point
// (start, ≤ 0). The fold is measured from there, less and less as it's pulled
// (foldFrom()), so none of it lifts before the fold gets to it
export function outlineFrom(points, tip, dir, signs) {
	const d = signs ? straight(signs, dir) : dir;
	const at = points.map((p) => (p[0] - tip[0]) * d[0] + (p[1] - tip[1]) * d[1]);
	const start = Math.min(...at);
	return { start, span: Math.max(...at) - start };
}
export const foldFrom = (f, pull, { start, span }) => (f > -1e4 ? f + start * Math.max(0, 1 - pull / span) : f);
// How much of the way the fold f has gone, from the outline's start to where
// it's all off (far): 0 to 1
export const wayOff = (f, start, far) => (f > start ? Math.min(1, (f - start) / Math.max(1, far - start)) : 0);

// From the side it was taken from, pulled the way `inward` goes: turned at
// most TURN from it
const TURN = 1.2; // rad
export function fromSide([ix, iy], x, y) {
	const a = Math.max(-TURN, Math.min(TURN, Math.atan2(ix * y - iy * x, ix * x + iy * y)));
	const dir = [ix * Math.cos(a) - iy * Math.sin(a), ix * Math.sin(a) + iy * Math.cos(a)];
	const pull = Math.max(0, x * dir[0] + y * dir[1]);
	return { pull, dir: pull > 0.5 ? dir : null };
}
// Taken anywhere, a sheet's held by the point it peels from once it's pulled
// this far (px), until it's let go
export const SIDE = 12;

// The fold for a pull (how far the corner has been pulled): the curl's
// radius r, growing with the pull up to curl, and the fold line f, where the
// lifted part, laid flipped over the rest, puts the corner under the pointer
export function fold(pull, curl) {
	const r = Math.min(curl, 0.2 + pull * 0.18);
	if (pull <= 0.01) return { r, f: -1e5 };
	return { r, f: (pull + Math.PI * r) / 2 };
}

// The fold for a pull with the curl kept at its size from the first pixel
// (fold() tightens it for small pulls, which rolls a sliver up into a tube
// too thin to see): pulled a little, what's lifted tilts up round the curl
// (its edge at f − r·sin(f/r)); pulled past πr, it lies flipped over
// (2f − πr), as with fold()
export function roll(pull, r) {
	if (pull <= 1e-6) return { r, f: -1e5 };
	if (pull >= Math.PI * r) return { r, f: (pull + Math.PI * r) / 2 };
	let lo = 0, hi = Math.PI * r;
	for (let i = 0; i < 30; i++) {
		const mid = (lo + hi) / 2;
		if (mid - r * Math.sin(mid / r) < pull) lo = mid;
		else hi = mid;
	}
	return { r, f: (lo + hi) / 2 };
}

// The pull that puts roll()'s fold at f
export function unroll(f, r) {
	if (f <= 0) return 0;
	return f >= Math.PI * r ? 2 * f - Math.PI * r : f - r * Math.sin(f / r);
}

// Sound: a hiss and crackle as a sheet comes away, and a sound as it comes
// free, each its material's (MATERIALS). WebAudio, made on the first press
// (browsers only allow sound after one); settings.sound turns it on and off.
//
// Each material: its hiss (a band of noise round `band` Hz, `q`, as loud as
// `hiss` at full speed, `rough`: torn into grains as it goes), its crackle
// (`rate` a second at full speed, each a burst of noise between the pitches
// in `freq`, as sharp as `qs`, as long as `len` s, as loud as `peak`), how
// hard it holds (`hold`: full speed reached that much sooner, so it sounds
// louder slower) and what it makes as it comes free (`free`: bursts, a
// pitch sliding to `to` if given).
const MATERIALS = {
	// a clear or coloured plastic film: light, a fine high static crackle,
	// a crisp snap
	film: { band: 4200, q: 0.9, hiss: 0.03, rate: 80, freq: [3500, 9500], qs: [3, 8], len: [0.0015, 0.006], peak: [0.04, 0.15], hold: 1, free: [{ length: 0.018, freq: 3200, q: 2.5, peak: 0.24 }, { at: 0.008, length: 0.03, freq: 1600, q: 1.5, peak: 0.08 }] },
	// a picture on paper: lower and fuller, a soft flap
	paper: { band: 1800, q: 0.8, hiss: 0.045, rate: 55, freq: [900, 3600], qs: [1.5, 4], len: [0.006, 0.02], peak: [0.08, 0.24], hold: 1.2, free: [{ length: 0.07, freq: 650, q: 0.8, peak: 0.3 }, { at: 0.02, length: 0.09, freq: 300, q: 0.9, peak: 0.2 }] },
	// paper that tears off its back and leaves its glue: heavy, a slow
	// uneven rasp, grains of paper and glue giving way
	marked: { band: 1100, q: 0.7, hiss: 0.07, rough: 1, rate: 150, freq: [400, 2800], qs: [1.2, 3.5], len: [0.008, 0.04], peak: [0.1, 0.32], hold: 2, free: [{ length: 0.1, freq: 520, q: 0.7, peak: 0.32 }, { at: 0.03, length: 0.12, freq: 240, q: 0.8, peak: 0.24 }] },
	// paper torn in two: a dense rip
	tear: { band: 2400, q: 0.6, hiss: 0.06, rough: 0.6, rate: 220, freq: [1200, 5500], qs: [1, 3], len: [0.003, 0.016], peak: [0.08, 0.3], hold: 1.6, free: [{ length: 0.06, freq: 900, q: 0.9, peak: 0.24 }] },
	// a fabric plaster: its glue letting go of the page in a dense, fibrous
	// crackle, a soft rip as it comes free
	plaster: { band: 1600, q: 0.7, hiss: 0.055, rough: 0.8, rate: 170, freq: [700, 3800], qs: [1.2, 3.5], len: [0.004, 0.02], peak: [0.08, 0.28], hold: 1.7, free: [{ length: 0.05, freq: 600, to: 1300, q: 1.6, peak: 0.24 }, { at: 0.006, length: 0.03, freq: 2200, q: 1.5, peak: 0.1 }] },
	// a vinyl sticker: tacky, lower, a rubbery thwip
	sticker: { band: 1000, q: 1.2, hiss: 0.03, rate: 40, freq: [600, 2200], qs: [2, 5], len: [0.012, 0.035], peak: [0.1, 0.28], hold: 1.4, free: [{ length: 0.08, freq: 420, to: 1700, q: 3, peak: 0.26 }, { at: 0.004, length: 0.02, freq: 2400, q: 2, peak: 0.1 }] },
	// a security seal's foil: thin and metallic, bright brittle ticks
	foil: { band: 5200, q: 1.4, hiss: 0.03, rough: 0.5, rate: 120, freq: [2800, 8800], qs: [4, 11], len: [0.002, 0.01], peak: [0.06, 0.2], hold: 1.5, free: [{ length: 0.05, freq: 2600, to: 5200, q: 4, peak: 0.24 }, { at: 0.012, length: 0.05, freq: 1100, q: 1.5, peak: 0.1 }] },
	// an instant picture's negative: a sticky paste letting go, slow and damp
	negative: { band: 950, q: 0.8, hiss: 0.06, rough: 0.7, rate: 70, freq: [320, 1900], qs: [1.5, 4], len: [0.01, 0.035], peak: [0.08, 0.24], hold: 1.8, free: [{ length: 0.09, freq: 420, to: 900, q: 1.6, peak: 0.3 }, { at: 0.03, length: 0.06, freq: 1500, q: 1.1, peak: 0.12 }] },
	// lettering rubbed down: a fingernail's scratch on stiff film
	rub: { band: 2900, q: 1.6, hiss: 0.075, rough: 0.5, rate: 30, freq: [1800, 5200], qs: [2, 6], len: [0.004, 0.014], peak: [0.03, 0.1], hold: 1.6, free: [] },
	// wet paint pulled apart: small bubbles and strings, low
	paint: { band: 520, q: 1.1, hiss: 0.05, rough: 0.9, rate: 120, freq: [220, 1300], qs: [4, 12], len: [0.008, 0.03], peak: [0.12, 0.4], hold: 2, free: [{ length: 0.12, freq: 240, to: 820, q: 2.4, peak: 0.36 }, { at: 0.05, length: 0.05, freq: 700, to: 1200, q: 4, peak: 0.2 }] },
	// a postage stamp: small and dry, a tick
	stamp: { band: 2600, q: 1, hiss: 0.025, rate: 45, freq: [1600, 5200], qs: [2, 5], len: [0.003, 0.01], peak: [0.05, 0.15], hold: 1.1, free: [{ length: 0.025, freq: 1500, q: 1.5, peak: 0.22 }, { at: 0.01, length: 0.04, freq: 700, q: 1, peak: 0.1 }] },
};

// One switch for every sheet's sound on the page (its Sound button,
// js/sound.js): each sound made here listens to it. The first press or key
// anywhere on the page starts them all.
const voices = new Set();
let soundOn = true;
export function switchSound(on) {
	soundOn = on;
	for (const v of voices) v(on);
}
const wake = () => voices.forEach((v) => v(soundOn));
window.addEventListener('pointerdown', wake, { once: true, capture: true });
window.addEventListener('keydown', wake, { once: true, capture: true });

// The sound for a page's sheets, of one material unless the calls name one
export function createSound(settings, material = 'film') {
	const sound = { ctx: null, buf: null, hiss: null, band: null, now: null, rough: 1 };
	function audio() {
		if (settings.sound < 0.5 || !soundOn) return;
		if (!sound.ctx) {
			const ctx = new (window.AudioContext || window.webkitAudioContext)();
			const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
			const data = buf.getChannelData(0);
			for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
			const hiss = ctx.createBufferSource();
			hiss.buffer = buf;
			hiss.loop = true;
			const band = ctx.createBiquadFilter();
			band.type = 'bandpass';
			const gain = ctx.createGain();
			gain.gain.value = 0;
			hiss.connect(band).connect(gain).connect(ctx.destination);
			hiss.start();
			Object.assign(sound, { ctx, buf, hiss: gain, band });
			tune(material);
		}
		if (sound.ctx.state === 'suspended') sound.ctx.resume();
	}
	// the hiss's band, for a material
	function tune(name) {
		if (name === sound.now) return;
		sound.now = name;
		const m = MATERIALS[name];
		sound.band.frequency.setTargetAtTime(m.band, sound.ctx.currentTime, 0.03);
		sound.band.Q.setTargetAtTime(m.q, sound.ctx.currentTime, 0.03);
	}
	const between = ([a, b]) => a + Math.random() * (b - a);
	function burst({ at = 0, length, freq, to, q, peak }) {
		const ctx = sound.ctx;
		const t = ctx.currentTime + at;
		const src = ctx.createBufferSource();
		src.buffer = sound.buf;
		const filter = ctx.createBiquadFilter();
		filter.type = 'bandpass';
		filter.frequency.setValueAtTime(freq, t);
		if (to) filter.frequency.exponentialRampToValueAtTime(to, t + length);
		filter.Q.value = q;
		const g = ctx.createGain();
		g.gain.setValueAtTime(0, t);
		g.gain.linearRampToValueAtTime(peak, t + 0.0008);
		g.gain.exponentialRampToValueAtTime(0.0001, t + length);
		src.connect(filter).connect(g).connect(ctx.destination);
		src.start(t, Math.random() * 0.9, length + 0.02);
	}
	const heard = () => sound.ctx && settings.sound >= 0.5 && soundOn;
	// speed: how fast it's coming away, px/s
	function crackle(speed, dt, name = material) {
		if (!sound.ctx) return;
		const m = MATERIALS[name];
		tune(name);
		const k = heard() ? Math.min(1, (speed * m.hold) / 1800) : 0;
		// (rough: the hiss comes in grains, each a little louder or softer)
		if (m.rough && Math.random() < 0.5) sound.rough = 1 - m.rough * 0.75 * Math.random();
		sound.hiss.gain.setTargetAtTime(m.hiss * k * (m.rough ? sound.rough : 1), sound.ctx.currentTime, m.rough ? 0.012 : 0.04);
		if (!k) return;
		const expected = m.rate * k * dt;
		const count = Math.floor(expected) + (Math.random() < expected % 1 ? 1 : 0);
		for (let i = 0; i < count; i++) {
			burst({ at: Math.random() * dt, length: between(m.len), freq: between(m.freq), q: between(m.qs), peak: between(m.peak) * (0.3 + 0.7 * k) });
		}
	}
	// it comes free
	function click(name = material) {
		if (!heard()) return;
		for (const b of MATERIALS[name].free) burst(b);
	}
	// the hiss fades out (it's gone)
	function silence() {
		if (sound.hiss) sound.hiss.gain.setTargetAtTime(0, sound.ctx.currentTime, 0.05);
	}
	voices.add((on) => (on ? audio() : silence()));
	return { audio, crackle, click, silence };
}

export function normalize(v) {
	const l = Math.hypot(v[0], v[1]);
	return [v[0] / l, v[1] / l];
}

// Let go, as the grid's films are (js/filmGrid.js): the sheet carries on
// with the drag's momentum, springing back, or thrown off (flyOff()).
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// How fast the pointer was pulling (px/s) and turning the pull (rad/s) as it
// let go, from the drag's samples ({ t, pull, angle }) of its last 100 ms;
// held still before letting go, none
export function letGo(samples, now = performance.now()) {
	const b = samples[samples.length - 1];
	if (!b || now - b.t > 80) return { v: 0, w: 0 };
	const a = samples.find((s) => s.t >= b.t - 100);
	if (b.t <= a.t) return { v: 0, w: 0 };
	const dt = (b.t - a.t) / 1000;
	return { v: (b.pull - a.pull) / dt, w: a.angle === undefined ? 0 : wrap(b.angle - a.angle) / dt };
}

// Springing back from that speed: the pull (x, to `to`, never under `floor`)
// and its angle (a, to `toAngle`), each a damped spring stepped in short
// steps, as the grid's (stiffness 300, bounce 0.35). Reaching the floor, it
// stops there, or bounces back up with `rebound` of its speed. update(x, a)
// each frame; done() once it's still. Returns a function that stops it.
export function springBack({ x, v = 0, to, floor = 0, rebound = 0, a = 0, w = 0, toAngle = a, stiffness = 300, bounce = 0.35, update, done }) {
	const gsap = window.gsap;
	const c = 2 * (1 - bounce) * Math.sqrt(stiffness);
	const tick = (time, deltaMs) => {
		const dt = Math.min(0.05, deltaMs / 1000);
		for (let t = 0; t < dt; t += 1 / 240) {
			const h = Math.min(1 / 240, dt - t);
			v += (-stiffness * (x - to) - c * v) * h;
			x += v * h;
			// (pressed flat, it stays flat, or bounces)
			if (x < floor) {
				x = floor;
				v = v < 0 ? -v * rebound : v;
			}
			w += (-stiffness * wrap(a - toAngle) - c * w) * h;
			a += w * h;
		}
		const still = Math.abs(x - to) < 0.05 && Math.abs(v) < 1 && Math.abs(wrap(a - toAngle)) < 0.001 && Math.abs(w) < 0.01;
		if (still) {
			x = to;
			a = toAngle;
		}
		update(x, a);
		if (still) {
			stop();
			done?.();
		}
	};
	const stop = () => gsap.ticker.remove(tick);
	gsap.ticker.add(tick);
	return stop;
}

// Thrown off: let go past where it comes off, its corner flies on with the
// throw's momentum, the way it was going (less what of it went back into
// the peel), until the sheet is out of the window. The air slows a fast
// throw to CRUISE, never slower: let go slower, or still, it picks up to
// that, the way it's pulled.
const CRUISE = 1300; // px/s
const AIR = 0.45; // s: a fast throw slowed towards CRUISE, by e^(−t/AIR)
const FASTEST = 5000; // px/s

// The pointer's velocity as it let go, [x, y] px/s, from the drag's samples
// ({ t, x, y }) of its last 100 ms; held still before letting go, none
export function throwVelocity(samples, now = performance.now()) {
	const b = samples[samples.length - 1];
	if (!b || now - b.t > 80) return [0, 0];
	const a = samples.find((s) => s.t >= b.t - 100);
	if (b.t <= a.t) return [0, 0];
	const dt = (b.t - a.t) / 1000;
	return [(b.x - a.x) / dt, (b.y - a.y) / dt];
}

// The flight, from v (px/s) and the pull's way dir: move(dx, dy) each frame
// by how far the corner has gone (before the frame is drawn), until out()
// says it's gone (or after `longest` s), then done()
export function flyOff({ v = [0, 0], dir, move, out, done, longest = 5 }) {
	const gsap = window.gsap;
	const back = Math.min(0, v[0] * dir[0] + v[1] * dir[1]);
	const ahead = [v[0] - back * dir[0], v[1] - back * dir[1]];
	const way = normalize([ahead[0] + dir[0] * 0.5 * CRUISE, ahead[1] + dir[1] * 0.5 * CRUISE]);
	const s0 = Math.min(FASTEST, Math.hypot(ahead[0], ahead[1]));
	let t = 0;
	const tick = (time, deltaMs) => {
		const dt = Math.min(0.05, deltaMs / 1000);
		t += dt;
		const s = CRUISE + (s0 - CRUISE) * Math.exp(-t / (s0 > CRUISE ? AIR : 0.18));
		move(way[0] * s * dt, way[1] * s * dt);
		if (out() || t > longest) {
			gsap.ticker.remove(tick);
			done();
		}
	};
	gsap.ticker.add(tick, false, true);
}

// Whether a sheet (its points), folded at f with a curl of radius r from
// tip along dir, is all off and lying flipped over (as the shader draws it)
// clear of a rectangle (the window, x0, y0, x1, y1) by m
export function flippedOff(points, tip, dir, f, r, [x0, y0, x1, y1], m) {
	const base = tip[0] * dir[0] + tip[1] * dir[1];
	let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
	for (const p of points) {
		const along = p[0] * dir[0] + p[1] * dir[1] - base;
		if (along > f - Math.PI * r) return false;
		const k = 2 * f - Math.PI * r - 2 * along;
		const q = [p[0] + dir[0] * k, p[1] + dir[1] * k];
		a = Math.min(a, q[0]);
		b = Math.min(b, q[1]);
		c = Math.max(c, q[0]);
		d = Math.max(d, q[1]);
	}
	return c + m < x0 || a - m > x1 || d + m < y0 || b - m > y1;
}

// Keeps the part of a polygon where dot(p, n) >= c
export function clip(poly, n, c) {
	const out = [];
	for (let i = 0; i < poly.length; i++) {
		const a = poly[i], b = poly[(i + 1) % poly.length];
		const da = a[0] * n[0] + a[1] * n[1] - c;
		const db = b[0] * n[0] + b[1] * n[1] - c;
		if (da >= 0) out.push(a);
		if (da >= 0 !== db >= 0) {
			const t = da / (da - db);
			out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
		}
	}
	return out;
}

// The haze layers' outlines for a film folded at f with a curl of radius
// r, from the corner tip along dir: the film still stuck, the curl (the
// film from the fold to a quarter turn up, wrapped round it as the shader
// draws it) and the flap, reflected over the fold onto the rest
export function hazeOutlines(sheet, tip, dir, f, r) {
	const base = tip[0] * dir[0] + tip[1] * dir[1];
	const along = (p) => p[0] * dir[0] + p[1] * dir[1] - base;
	const move = (p, s) => [p[0] + dir[0] * s, p[1] + dir[1] * s];
	const stuck = clip(sheet, dir, base + f);
	const peeled = clip(sheet, [-dir[0], -dir[1]], -(base + f));
	let curl = [];
	if (r > 0.01) {
		const front = clip(peeled, dir, base + f - (Math.PI * r) / 2);
		for (let i = 0; i < front.length; i++) {
			const a = front[i], b = front[(i + 1) % front.length];
			for (let k = 0; k < 8; k++) {
				const p = [a[0] + (b[0] - a[0]) * (k / 8), a[1] + (b[1] - a[1]) * (k / 8)];
				const u = along(p);
				curl.push(move(p, f - r * Math.sin(Math.min(Math.PI / 2, Math.max(0, (f - u) / r))) - u));
			}
		}
	}
	const m = f - (Math.PI * r) / 2;
	const flap = clip(peeled.map((p) => move(p, 2 * (m - along(p)))), dir, base + f);
	return { stuck, curl, flap };
}

// A polygon as a clip-path, moved by (dx, dy)
export function polygon(points, dx = 0, dy = 0) {
	if (points.length < 3) return 'polygon(0 0, 0 0, 0 0)';
	return `polygon(${points.map((p) => `${(p[0] - dx).toFixed(1)}px ${(p[1] - dy).toFixed(1)}px`).join(', ')})`;
}

// A fingerprint: ridges in loose rings, greasy in the middle, fading out
// towards the edge of the fingertip
export function drawFingerprint(ctx, f) {
	const size = 64;
	const stamp = document.createElement('canvas');
	stamp.width = stamp.height = size;
	const c = stamp.getContext('2d');
	c.translate(size / 2, size / 2);
	const grease = c.createRadialGradient(0, 0, 0, 0, 0, 22);
	grease.addColorStop(0, 'rgba(255,255,255,0.35)');
	grease.addColorStop(1, 'rgba(255,255,255,0)');
	c.fillStyle = grease;
	c.beginPath();
	c.ellipse(0, 0, 17, 22, 0, 0, Math.PI * 2);
	c.fill();
	c.lineWidth = 0.9;
	for (let k = 1; k <= 12; k++) {
		const t = k / 12;
		c.strokeStyle = `rgba(255,255,255,${0.6 * (1 - t * 0.5)})`;
		c.setLineDash([5 + Math.random() * 12, 1 + Math.random() * 3]);
		c.beginPath();
		for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.1) {
			const wobble = 1 + 0.05 * Math.sin(a * 3 + k + f.seed) + 0.02 * Math.sin(a * 7 + f.seed);
			const x = Math.cos(a) * 17 * t * wobble;
			const y = Math.sin(a) * 22 * t * wobble - (1 - t) * 4;
			if (a === 0) c.moveTo(x, y);
			else c.lineTo(x, y);
		}
		c.stroke();
	}
	c.setTransform(1, 0, 0, 1, 0, 0);
	c.globalCompositeOperation = 'destination-in';
	const fade = c.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, 26);
	fade.addColorStop(0, 'rgba(0,0,0,1)');
	fade.addColorStop(1, 'rgba(0,0,0,0)');
	c.fillStyle = fade;
	c.fillRect(0, 0, size, size);

	ctx.save();
	ctx.globalAlpha = f.alpha;
	ctx.translate(f.x, f.y);
	ctx.rotate(f.angle);
	ctx.scale(f.scale, f.scale);
	ctx.drawImage(stamp, -size / 2, -size / 2);
	ctx.restore();
}

// A canvas whose WebGL context the browser takes away (a phone does, in the
// background) is hidden, or it'd cover the page in white; once the context
// is back, the page is loaded again, with everything that was in it
export function guardContext(canvas) {
	canvas.addEventListener('webglcontextlost', (e) => {
		e.preventDefault();
		canvas.style.display = 'none';
	});
	canvas.addEventListener('webglcontextrestored', () => window.location.reload());
}

export function createProgram(gl, vs, fs) {
	const program = gl.createProgram();
	for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
		const shader = gl.createShader(type);
		gl.shaderSource(shader, src);
		gl.compileShader(shader);
		if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
		gl.attachShader(program, shader);
	}
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
	return program;
}

export const VERTEX = /* glsl */ `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

// (the whole of it, for a page's sheets of every kind; fragment(), below, for
// one kind)
export const FRAGMENT = /* glsl */ `
precision highp float;

uniform vec2 uSize;    // the canvas, CSS px
uniform float uDist;   // how far off the viewer is
uniform float uDpr;
uniform vec2 uT;       // the film's corner being pulled
uniform vec2 uD;       // pull direction
uniform float uF;      // fold line: film with u < uF is lifted
uniform float uR;      // curl radius
uniform float uLift;   // 0..1 as the loose film flies off
uniform vec2 uEye;     // viewer above the screen, follows the pointer a little
uniform float uGloss;  // the film's look: reflections,
uniform float uShine;  // the curl's line of light,
uniform float uHaze;   // the film's milkiness,
uniform float uBack;   // its peeled side's,
uniform float uEdge;   // the light on its cut edge
uniform vec4 uRect;    // the film: x0, y0, x1, y1, px
uniform sampler2D uPrints; // fingerprints, over the film's rectangle
uniform float uPrintsOn;
// What's under the film
uniform float uFringe;     // rainbow bands in the air at the peel line
uniform sampler2D uPic;    // the picture, over the film's rectangle
// The film's finish
uniform float uMatte;      // matte: soft reflections and anti-glare sparkle
// A film of a solid colour
uniform float uCover;      // its opacity, 0 for a clear film
uniform vec3 uCoverFront;
uniform vec3 uCoverBack;   // its peeled side's colour
// A stamp instead: the picture on paper
uniform float uStamp;
uniform vec3 uPaper;       // its back
uniform float uUnder;      // what it leaves on the page: 0 nothing, 1 marks
uniform vec4 uFull;        // the whole picture, x0, y0, x1, y1 (uRect is a torn half's)
uniform float uTear;       // torn: this half, -1 the left (the top), 1 the right (the bottom) (0: whole)
uniform vec2 uTearO;       // the tear's line: where it starts, on the picture's edge,
uniform vec2 uTearG;       // and the way it runs (a unit vector)
uniform float uSeed;       // the noise's own on each picture
uniform float uEase;       // how much weaker its glue held (0: as the marked page's)
// A cut-out's outline (js/shape.js): a signed distance over uFull, in px of
// the picture's size, times uShapeK on screen
uniform float uCut;
uniform sampler2D uShape;
uniform float uShapeK;
uniform float uVinyl;      // its front glossy, as a sticker's vinyl is
uniform sampler2D uBackArt; // its own back, over uFull (a plaster's: its pad on its sticky side),
uniform float uBackOn;      // instead of plain paper
// A security seal's holographic foil: over uFull, in uBackArt, the way its
// lines run (red, half a turn), their spacing (green) and the letters of it
// that stay on the page (blue)
uniform float uFoil;
uniform vec2 uTilt;         // how the seal's held to the light (the pointer, the scroll)
// A polarising film: over uFull, in uBackArt, the stress in what's under it
// (red, how much; green and blue, which way: cos and sin of twice its angle,
// 0 where there's nothing on the panel);
// uPic, how that looks without the film
uniform float uPolar;
// Dry transfer lettering: over uFull, in uBackArt, its letters (red) and
// what's printed on the sheet itself (green); in uMap, where it's been rubbed;
// uPaper, the letters' colour
uniform float uDry;
// Paint under a clear sheet: uPic, the paint; in uMap, its ridges' height
uniform float uPaint;
uniform sampler2D uMap;

const float PI = 3.14159265;
const vec3 LIGHT = vec3(-0.38, -0.62, 0.68);

float sdBox(vec2 p, vec2 b) {
	vec2 q = abs(p) - b;
	return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
}

float hash(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }

float vnoise(vec2 q) {
	vec2 i = floor(q), f = fract(q);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
}

float fbm(vec2 q) {
	float s = 0.0, a = 0.5;
	for (int i = 0; i < 4; i++) {
		s += a * vnoise(q);
		q = q * 2.03 + 17.1;
		a *= 0.5;
	}
	return s;
}

// The tear's line, jagged at every scale: how far a point is past it, across
// it (towards the second half, uTear 1), at t along it from where it starts
float jag(float t) {
	return 6.0 * (vnoise(vec2(t / 46.0, uSeed)) - 0.5) + 2.6 * (vnoise(vec2(t / 9.0, uSeed + 3.0)) - 0.5) + 1.1 * (vnoise(vec2(t / 2.4, uSeed + 7.0)) - 0.5);
}
float pastTear(vec2 x) {
	vec2 d = x - uTearO;
	return dot(d, vec2(uTearG.y, -uTearG.x)) - jag(dot(d, uTearG));
}

// (past the picture, at least as far as its rectangle is)
float sdCut(vec2 x) {
	vec2 size = uFull.zw - uFull.xy;
	vec2 t = texture2D(uShape, clamp((x - uFull.xy) / size, 0.0, 1.0)).rg * 255.0 - 128.0;
	float d = (abs(t.g) < 14.0 ? t.r / 16.0 : t.g / 2.0) * uShapeK;
	return max(d, sdBox(x - (uFull.xy + uFull.zw) * 0.5, size * 0.5));
}

// (a torn half's edge is the tear; a sticker's, its own)
float sdFilm(vec2 x) {
	if (uCut > 0.5) return sdCut(x);
	// (a torn half: the picture, on its side of the tear)
	if (abs(uTear) > 0.5) return max(sdBox(x - (uFull.xy + uFull.zw) * 0.5, (uFull.zw - uFull.xy) * 0.5), -uTear * pastTear(x));
	vec4 r = uRect;
	return sdBox(x - (r.xy + r.zw) * 0.5, (r.zw - r.xy) * 0.5);
}

// The marked page. How hard the glue held at each point of the stamp
// (hold(), at q, px from the picture's top left): past SPLIT its paper split
// there, its under layer staying on the page; past DEEP it tore right
// through, a piece of the picture staying with it (and a hole in the
// sheet). It held hardest along the picture's edges, and it tore in
// patches drawn out along the peel's diagonal (from the top right corner).
const float SPLIT = 0.57;
const float DEEP = 0.82;
float hold(vec2 q) {
	vec2 size = uFull.zw - uFull.xy;
	float e = min(min(q.x, q.y), min(size.x - q.x, size.y - q.y));
	vec2 along = vec2(dot(q, vec2(-0.7071, 0.7071)), dot(q, vec2(0.7071, 0.7071)));
	return fbm(along * vec2(0.6, 1.0) / 34.0 + uSeed) + 0.22 * (vnoise(q / 7.0 + uSeed + 4.0) - 0.5) + 0.06 * (vnoise(q / 2.2 + uSeed + 6.0) - 0.5) + 0.1 * (1.0 - smoothstep(0.0, 26.0, e)) - uEase;
}

// Paper's fibres: fine streaks a few px long, every way (0..1, 1 on one)
float streak(vec2 q) { return pow(1.0 - abs(2.0 * vnoise(q) - 1.0), 6.0); }
float fibres(vec2 q) {
	q += uSeed * 13.0;
	float a = streak(vec2(q.x * 0.94 + q.y * 0.34, q.y * 0.94 - q.x * 0.34) * vec2(0.12, 0.7));
	float b = streak(vec2(q.x * 0.5 - q.y * 0.87, q.y * 0.5 + q.x * 0.87) * vec2(0.14, 0.8) + 9.0);
	float c = streak(vec2(q.y, -q.x) * vec2(0.11, 0.65) + 21.0);
	return max(max(a, b), c);
}

// What's past threshold t of the hold H, with its torn edge's fibres (fib)
// reaching a few px past it
float torn(float H, float fib, float t) {
	float core = smoothstep(t - 0.004, t + 0.004, H);
	float fringe = 0.85 * smoothstep(t - 0.1, t, H) * smoothstep(0.55, 0.95, fib);
	return max(core, fringe);
}

// The glue's film where the paper came away clean (most of it stays on the
// page, the rest on the stamp's back): how much is on the page (0..1), and
// its surface, pulled into a web of ridges as it let go
float glueOnPage(vec2 q) { return smoothstep(0.3, 0.56, fbm(q / 16.0 + uSeed + 5.0)); }
float ridges(vec2 q) {
	q += uSeed * 7.0;
	return 0.65 * pow(1.0 - abs(2.0 * vnoise(q / 5.0) - 1.0), 3.0) + 0.35 * pow(1.0 - abs(2.0 * vnoise(q / 2.2 + 3.0) - 1.0), 3.0);
}
// its surface's slope at q, for its gloss
vec2 glueSlope(vec2 q) {
	float g = ridges(q);
	return vec2(ridges(q + vec2(0.6, 0.0)) - g, ridges(q + vec2(0.0, 0.6)) - g) / 0.6;
}

float gauss(float x, float w) { return exp(-x * x / (w * w)); }

// A gaussian of width w softened by s: wider and lower, the same light
float soft(float x, float w, float s) {
	float ws = sqrt(w * w + s * s);
	return w / ws * gauss(x, ws);
}

// The room the film reflects: soft diagonal window light and a key light;
// s blurs it, as a matte surface does
float env(vec3 r, float s) {
	float k = dot(r.xy, vec2(0.7071, 0.7071));
	float e = 0.0;
	e += 0.55 * soft(k + 0.10, 0.06, s);
	e += 0.95 * soft(k + 0.015, 0.011, s);
	e += 0.35 * soft(k - 0.15, 0.10, s);
	e += 0.30 * soft(k - 0.06, 0.006, s);
	float spread = 1.0 + s * 60.0;
	e += 1.4 * pow(max(dot(r, normalize(LIGHT)), 0.0), 60.0 / spread) / spread;
	e += 0.6 * pow(max(dot(r, normalize(vec3(0.5, -0.4, 0.5))), 0.0), 18.0 / spread) / spread;
	return e;
}

vec4 over(vec4 dst, vec4 src) { return src + dst * (1.0 - src.a); }

// One layer of film at sheet point x, seen at screen point p.
// back: 0 = the front faces the viewer, 1 = the back.
vec4 shade(vec2 x, vec2 p, vec3 n, float back, float h) {
	float sd = sdFilm(x);
	float cov = clamp(0.5 - sd * uDpr, 0.0, 1.0);
	if (cov <= 0.0) return vec4(0.0);

	vec3 V = normalize(vec3(uEye - p, uDist - h));
	float cv = clamp(abs(dot(n, V)), 0.0, 1.0);
	float F = 0.04 + 0.96 * pow(1.0 - cv, 5.0);
	vec3 r = reflect(-V, n);
	// a matte front: its reflections blurred, its sharp lights gone
	float matte = uMatte > 0.5 && back < 0.5 ? 1.0 : 0.0;
	float e = env(r, matte * 0.06);
	float diffuse = 0.86 + 0.14 * max(dot(n, normalize(LIGHT)), 0.0);
	// the light's sharp highlight, where the curl turns towards it
	float spec = pow(max(dot(n, normalize(normalize(LIGHT) + V)), 0.0), 90.0);
	// and a line of light along the curl, whichever way it's pulled
	vec3 catchLight = normalize(vec3(uD * 0.8, 0.6));
	spec += 0.8 * pow(max(dot(n, normalize(catchLight + V)), 0.0), 140.0);

	// Thin-film colour at grazing angles
	vec3 irid = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + (1.0 - cv) * 1.4));
	vec3 reflCol = mix(vec3(1.0), irid, 0.22 * F);

	// Fingerprints: grease scatters the light and dulls the gloss
	float grease = uPrintsOn > 0.5 ? texture2D(uPrints, clamp((x - uRect.xy) / (uRect.zw - uRect.xy), 0.0, 1.0)).a : 0.0;

	vec4 film;
	// Both sides are smooth: the same reflections. Only the light along the
	// curl is sharp; at a slant the film turns only a little milkier.
	float refl = clamp((e * mix(0.14, 1.0, F) + F * 0.15) * uGloss * (1.0 - 0.4 * grease) + spec * uShine, 0.0, 1.0);
	if (back < 0.5) {
		float haze = clamp(uHaze / max(cv, 0.35), 0.0, 0.4) * (1.0 - uCover);
		// seen at a slant, the plastic dims what's under it a little
		vec4 dim = vec4(0.0, 0.0, 0.0, 0.05 * (1.0 - cv));
		film = over(dim, vec4(vec3(0.97, 0.98, 1.0) * haze, haze));
	} else {
		float milk = clamp(uBack * mix(1.0, 1.8, 1.0 - cv), 0.0, 0.95);
		vec3 base = vec3(0.952, 0.958, 0.966) * diffuse;
		film = vec4(base * milk, milk);
	}

	// A solid colour, darker as it turns from the light. On the part still
	// stuck (h: 0) it's a layer on the page, .grid-film__cover.
	if (uCover > 0.0 && h > 0.0) {
		vec3 L = normalize(LIGHT);
		float lit = 1.0 + 0.5 * (dot(n, L) - L.z);
		vec3 c = min((back < 0.5 ? uCoverFront : uCoverBack) * lit, 1.0);
		film = over(film, vec4(c, 1.0) * uCover);
	}

	film = over(film, vec4(vec3(0.92), 1.0) * grease * 0.12);
	if (matte > 0.5) {
		refl *= 0.75;
		film = over(film, vec4(vec3(0.97, 0.98, 1.0) * 0.06, 0.06));
	}
	film = over(film, vec4(reflCol * refl, refl));

	// Anti-glare sparkle: the matte surface's tiny facets, each catching the
	// light at its own angle, twinkling as the viewer moves
	if (matte > 0.5) {
		// a facet glints when it's turned halfway between the viewer and a
		// light overhead
		// (on the film, from its corner, so they move with it)
		vec2 cell = floor((x - uRect.xy) / 1.5);
		float h3 = hash(cell + 41.7);
		vec2 facet = (vec2(hash(cell), hash(cell + 17.3)) - 0.5) * 0.3;
		vec2 half_ = (V.xy + vec2(-0.05, -0.1)) * 0.5 - n.xy;
		vec2 dd = facet - half_;
		float sp = exp(-dot(dd, dd) / 0.0012) * step(0.3, h3);
		vec3 hue = mix(vec3(1.0), 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + h3 * 3.0)), 0.45);
		float a = clamp(sp * 0.55, 0.0, 0.55);
		film = over(film, vec4(hue * a, a));
	}

	// The cut edge catches the light (a coloured film's, in its own colour,
	// lighter, not white), once it's off the picture: lying on it, the film
	// covers it to its edge, with nothing round it
	float up = back > 0.5 ? 1.0 : smoothstep(0.0, 3.0, h);
	float edge = exp(-max(-sd, 0.0) / 0.9) * up;
	vec3 edgeCol = mix(vec3(1.0), min((back < 0.5 ? uCoverFront : uCoverBack) * 1.1 + 0.03, 1.0), uCover);
	film = over(film, vec4(edgeCol, 1.0) * edge * uEdge * (1.0 - 0.4 * uCover));
	float rim = exp(-pow((-sd - 2.0) / 1.2, 2.0)) * up;
	film = over(film, vec4(0.0, 0.0, 0.0, 0.04 * rim * (1.0 - back)));

	return film * cov;
}

// A stamp's paper at sheet point x, seen at screen point p: the picture on
// its front, plain paper on its back, darker as it turns from the light,
// and a soft sheen where it bends (none where it lies flat, as the picture
// on the page has none)
vec4 paper(vec2 x, vec2 p, vec3 n, float back, float h) {
	float sd = sdFilm(x);
	float cov = clamp(0.5 - sd * uDpr, 0.0, 1.0);
	if (cov <= 0.0) return vec4(0.0);
	vec3 L = normalize(LIGHT);
	vec3 V = normalize(vec3(uEye - p, uDist - h));
	vec2 q = x - uFull.xy;
	vec2 size = uFull.zw - uFull.xy;
	// The marked page's: holes where it tore right through
	float H = 0.0, fib = 0.0;
	if (uUnder > 0.5) {
		H = hold(q);
		fib = fibres(q);
		cov *= 1.0 - smoothstep(DEEP - 0.004, DEEP + 0.004, H);
		if (cov <= 0.0) return vec4(0.0);
	}
	vec3 c;
	if (back < 0.5) {
		vec4 t = texture2D(uPic, clamp(q / size, 0.0, 1.0));
		// (a sticker's picture is cut out: its colour, not darkened at its edge)
		c = uCut > 0.5 ? t.rgb / max(t.a, 0.001) : t.rgb;
		// round a hole, the print torn back from its edge: the paper's
		// white core, in fibres
		if (uUnder > 0.5) {
			float rim = smoothstep(DEEP - 0.05 - 0.04 * fib, DEEP - 0.004, H);
			c = mix(c, vec3(0.95, 0.945, 0.93) * (0.92 + 0.08 * fib), rim * (0.55 + 0.45 * fib));
		}
	} else {
		// its grain, and its cut edge a little lighter, where the paper's
		// core shows (or a back of its own, a plaster's)
		if (uBackOn > 0.5) {
			vec4 b = texture2D(uBackArt, clamp(q / size, 0.0, 1.0));
			c = b.rgb / max(b.a, 0.001);
		} else {
			c = uPaper * (1.0 + 0.04 * (hash(floor(q)) - 0.5));
			c = mix(c, min(uPaper * 1.04, 1.0), 0.6 * exp(-max(-sd, 0.0) / 0.7));
		}
		if (uUnder > 0.5) {
			// Where it came away clean, what glue it kept: a faint amber
			// film, its web of ridges catching the light
			float glue = 1.0 - glueOnPage(q);
			c = mix(c, c * vec3(0.97, 0.93, 0.84), 0.2 * glue);
			vec3 ng = normalize(n + vec3(-glueSlope(q) * 0.5, 0.0) * glue);
			c += 0.04 * glue * env(reflect(-V, ng), 0.03);
			// Where its paper split, the rest of it on the page: its torn
			// inside, rough and fibrous, thinner the deeper it split, so the
			// print shows through, faintly, from behind
			float split = torn(H, fib, SPLIT);
			float thin = smoothstep(SPLIT, SPLIT + 0.16, H);
			vec3 pic = vec3(0.0);
			for (int i = 0; i < 4; i++) {
				float a = float(i) * 1.5708 + 0.4;
				pic += texture2D(uPic, clamp((q + vec2(cos(a), sin(a)) * 3.0) / size, 0.0, 1.0)).rgb;
			}
			pic /= 4.0;
			vec3 inside = vec3(0.94, 0.93, 0.91) * (0.86 + 0.08 * vnoise(q / 1.2 + uSeed) + 0.12 * fib);
			inside = mix(inside, inside * (0.55 + 0.45 * pic), 0.2 * thin);
			c = mix(c, inside, split);
			// its torn edge: the paper's full thickness standing round it,
			// lighter, and in its shadow at its foot
			float edge = smoothstep(SPLIT - 0.03, SPLIT - 0.002, H) * (1.0 - smoothstep(SPLIT - 0.002, SPLIT + 0.004, H));
			float foot = smoothstep(SPLIT, SPLIT + 0.01, H) * (1.0 - smoothstep(SPLIT + 0.01, SPLIT + 0.05, H));
			c *= 1.0 + 0.07 * edge - 0.12 * foot;
		}
	}
	// Torn: along the tear, the paper's white core, in fibres
	if (abs(uTear) > 0.5) {
		// (in from the tear, and along it)
		float dT = pastTear(x) * uTear;
		float w = 0.7 + 2.4 * vnoise(vec2(dot(x - uTearO, uTearG) / 3.0, uSeed + 11.0));
		float torn = (1.0 - smoothstep(w - 0.6, w + 0.6, dT)) * (0.7 + 0.3 * hash(floor(q * 1.5)));
		c = mix(c, vec3(0.97, 0.965, 0.95), torn);
	}
	float lit = 1.0 + 0.55 * (dot(n, L) - L.z);
	vec3 catchLight = normalize(vec3(uD * 0.8, 0.6));
	// (a sticker's vinyl is glossier)
	float sheen = (1.0 + uVinyl * (1.0 - back)) * 0.14 * pow(max(dot(n, normalize(catchLight + V)), 0.0), 50.0) + 0.1 * pow(max(dot(n, normalize(L + V)), 0.0), 40.0);
	c = min(c * lit + sheen * (back < 0.5 ? 1.0 : 0.6), 1.0);
	return vec4(c, 1.0) * cov;
}

// What a stamp leaves on the page at p, where it has come away (hold()):
// the glue, glossy, with dust caught in it; the under layer of its paper
// where it split, white and fibrous, thinner and fainter near its torn edge;
// and pieces of the picture where it tore right through, the print torn
// back from their edges. Each layer stands a little off the page: its edge
// facing the light lit, its shadow on the page beyond
vec4 marks(vec2 p) {
	vec2 size = uFull.zw - uFull.xy;
	float sd = sdBox(p - (uFull.xy + uFull.zw) * 0.5, size * 0.5);
	float inside = clamp(0.5 - sd * uDpr, 0.0, 1.0);
	if (inside <= 0.0) return vec4(0.0);
	vec2 q = p - uFull.xy;
	vec3 L = normalize(LIGHT);
	vec3 V = normalize(vec3(uEye - p, uDist));
	float H = hold(q), fib = fibres(q);
	// (a px towards the light: what stands there shades this point)
	float Hl = hold(q + normalize(L.xy) * 1.2);
	vec4 col = vec4(0.0);

	// 1. The glue: a thin amber film, its ridges glossy
	float glue = glueOnPage(q) * (1.0 - smoothstep(SPLIT - 0.01, SPLIT, H));
	vec2 slope = glueSlope(q);
	vec3 ng = normalize(vec3(-slope * 0.6, 1.0));
	float shine = env(reflect(-V, ng), 0.02);
	float gl = glue * (0.5 + 0.5 * ridges(q));
	col = over(col, vec4(vec3(0.85, 0.74, 0.5) * 0.02 * gl, 0.02 * gl));
	col = over(col, vec4(vec3(1.0, 0.97, 0.9) * 0.07 * shine * glue, 0.0));
	// dust and lint it caught
	vec2 cell = floor(q / 7.0);
	float pick = hash(cell + uSeed);
	if (pick > 0.975) {
		vec2 at = (cell + 0.2 + 0.6 * vec2(hash(cell + 1.7), hash(cell + 3.1))) * 7.0;
		vec2 dd = q - at;
		float ang = hash(cell + 5.3) * 6.2832;
		vec2 ax = vec2(cos(ang), sin(ang));
		// a speck, or now and then a hair of lint
		float len = pick > 0.994 ? 3.5 : 0.2;
		float d = length(vec2(dot(dd, ax) / (1.0 + len), dot(dd, vec2(-ax.y, ax.x))));
		float speck = (1.0 - smoothstep(0.25, 0.75, d)) * glue;
		col = over(col, vec4(vec3(0.62, 0.6, 0.56) * 0.35 * speck, 0.35 * speck));
	}

	// 2. The paper's under layer, where it split
	float layer = torn(H, fib, SPLIT);
	float layerL = torn(Hl, fib, SPLIT);
	float layerF = torn(hold(q - normalize(L.xy) * 1.2), fib, SPLIT);
	col = over(col, vec4(0.0, 0.0, 0.0, 0.4 * clamp(layerL - layer, 0.0, 1.0)));
	float thick = smoothstep(SPLIT, SPLIT + 0.12, H) * (0.75 + 0.25 * vnoise(q / 9.0 + uSeed + 2.0));
	vec3 core = vec3(0.95, 0.945, 0.93) * (0.9 + 0.06 * vnoise(q / 1.3 + uSeed) + 0.08 * fib + 0.06 * (fbm(q / 5.0 + uSeed + 8.0) - 0.5));
	// (its edge facing the light lit, the far one in shade)
	core *= 1.0 + 0.16 * clamp(layer - layerL, 0.0, 1.0) - 0.2 * clamp(layer - layerF, 0.0, 1.0);
	float a = layer * mix(0.82, 1.0, thick);
	col = over(col, vec4(core * a, a));

	// 3. Pieces of the picture, standing higher
	float piece = smoothstep(DEEP - 0.004, DEEP + 0.004, H);
	col = over(col, vec4(0.0, 0.0, 0.0, 0.45 * clamp(smoothstep(DEEP - 0.004, DEEP + 0.004, Hl) - piece, 0.0, 1.0)));
	if (piece > 0.0) {
		vec3 pc = texture2D(uPic, clamp(q / size, 0.0, 1.0)).rgb;
		float rim = 1.0 - smoothstep(DEEP + 0.006, DEEP + 0.03 + 0.03 * fib, H);
		pc = mix(pc, vec3(0.95, 0.945, 0.93) * (0.9 + 0.1 * fib), rim * (0.55 + 0.45 * fib));
		pc *= 1.0 + 0.14 * clamp(piece - smoothstep(DEEP - 0.004, DEEP + 0.004, Hl), 0.0, 1.0);
		col = over(col, vec4(pc, 1.0) * piece);
	}
	return col * inside;
}

// The light a grating sends back, by how far along its spectrum
vec3 spectrum(float t) {
	vec3 c = 0.5 + 0.5 * cos(6.2832 * (fract(t) - vec3(0.12, 0.42, 0.74)));
	return c * c * (3.0 - 2.0 * c);
}

// Holographic foil at q (px from the picture's top left): a mirror, dulled,
// ruled with fine lines that split the light into colours, each patch of
// them its own way, so each lights up from somewhere else
vec3 foil(vec2 q, vec2 p, vec3 n, float h, float k) {
	vec4 m = texture2D(uBackArt, clamp(q / (uFull.zw - uFull.xy), 0.0, 1.0));
	vec3 V = normalize(vec3(uEye - p, uDist - h));
	vec3 L = normalize(LIGHT);
	vec3 H = V + L;
	H -= n * dot(H, n);
	vec2 across = H.xy + uTilt * 0.5 + (p - uFull.xy) / 900.0;
	float a = m.r * PI;
	vec2 g = vec2(cos(a), sin(a));
	float s = dot(across, g) * mix(2.2, 5.0, m.g) + m.g * 2.0;
	// how squarely the patch faces the light: only some of them blaze
	float turn = dot(across, vec2(-g.y, g.x)) * 1.5 + m.r * 3.0 + m.g;
	float blaze = pow(0.5 + 0.5 * cos(6.2832 * turn), 5.0);
	vec3 r = reflect(-V, normalize(n + vec3(uTilt * 0.06 + g * 0.02, 0.0)));
	// (each patch a little brighter or darker than the next, as it's ruled)
	float metal = 0.50 + 0.22 * dot(r.xy, vec2(-0.6, -0.8)) + 0.20 * cos(6.2832 * (turn + 0.35)) + 0.35 * env(r, 0.05);
	vec3 c = vec3(0.94, 0.96, 1.0) * metal;
	vec3 hue = spectrum(s);
	hue = mix(vec3(dot(hue, vec3(0.333))), hue, 0.82);
	c = mix(c, c * 0.35 + hue * 0.95, k * (0.10 + 0.85 * blaze));
	// (its grain, and lines too fine to see but for a shimmer)
	return c * (0.96 + 0.08 * hash(floor(q * 2.0)));
}

// Where a seal's foil stays on the page, in letters, their edges a little
// broken, some of it missing in flecks
float leftBehind(vec2 q) {
	float m = texture2D(uBackArt, clamp(q / (uFull.zw - uFull.xy), 0.0, 1.0)).b;
	float rough = 0.5 * (vnoise(q / 1.6 + uSeed) - 0.5) + 0.4 * (vnoise(q / 5.0 + uSeed) - 0.5);
	float flecks = smoothstep(0.80, 0.84, vnoise(q / 2.4 + uSeed + 9.0));
	return smoothstep(0.42, 0.58, m + rough * 0.55) * (1.0 - flecks);
}

// A seal's sheet at x: on its front, ink over the foil; where the foil
// stayed on the page, only the clear plastic it was on, and the ink
vec4 seal(vec2 x, vec2 p, vec3 n, float back, float h, float stuck) {
	float sd = sdFilm(x);
	float cov = clamp(0.5 - sd * uDpr, 0.0, 1.0);
	if (cov <= 0.0) return vec4(0.0);
	vec2 q = x - uFull.xy;
	vec4 t = texture2D(uPic, clamp(q / (uFull.zw - uFull.xy), 0.0, 1.0));
	vec3 pic = t.rgb / max(t.a, 0.001);
	// (its picture is the ink on plain grey: how far from that grey)
	float light = pic.r - 0.765;
	float ink = clamp(light > 0.0 ? light / 0.14 : -light / 0.68, 0.0, 1.0);
	vec3 V = normalize(vec3(uEye - p, uDist - h));
	float e = env(reflect(-V, n), 0.0);
	float gone = (1.0 - stuck) * leftBehind(q);
	vec3 c = foil(q, p, n, h, back > 0.5 ? 0.3 : 1.0);
	if (back > 0.5) c = mix(c, vec3(0.70, 0.72, 0.75), 0.55);
	vec4 col = vec4(c, 1.0) * (1.0 - gone);
	col = over(col, vec4(vec3(0.9, 0.95, 1.0) * 0.13, 0.13) * gone);
	vec3 paint = light > 0.0 ? vec3(0.94, 0.95, 0.97) : vec3(0.05, 0.055, 0.075);
	if (back < 0.5) col = over(col, vec4(paint, 1.0) * ink);
	else col = over(col, vec4(paint, 1.0) * ink * gone * 0.8);
	// its plastic's gloss, and its cut edge
	float gloss = 0.16 * e + 0.5 * pow(max(dot(n, normalize(normalize(vec3(uD * 0.8, 0.6)) + V)), 0.0), 90.0) * step(0.01, h);
	col = over(col, vec4(vec3(gloss), gloss * 0.4));
	col = over(col, vec4(1.0) * 0.45 * exp(-max(-sd, 0.0) / 0.6));
	return min(col, 1.0) * cov;
}

// What a seal leaves on the page at p: its foil's letters, a little dull,
// and a ghost of its glue
vec4 sealLeft(vec2 p) {
	float inside = clamp(0.5 - sdFilm(p) * uDpr, 0.0, 1.0);
	if (inside <= 0.0) return vec4(0.0);
	vec2 q = p - uFull.xy;
	float on = leftBehind(q);
	vec4 col = vec4(vec3(0.034) * glueOnPage(q), 0.03);
	// (where the foil tore, its edge catches the light)
	float lit = clamp(on - leftBehind(q + vec2(-0.7, -0.9)), 0.0, 1.0);
	vec3 c = foil(q, p, vec3(0.0, 0.0, 1.0), 0.0, 0.9) * 0.92 + 0.25 * lit;
	return over(col, vec4(c, 1.0) * on) * inside;
}

// What light keeps of its colours after a retardation of nm nanometres,
// between two polarisers that cross (a few wavelengths of each colour, so
// that the bands pale as they pile up)
vec3 interference(float nm) {
	vec3 a = sin(PI * nm / vec3(655.0, 580.0, 490.0));
	vec3 b = sin(PI * nm / vec3(615.0, 545.0, 455.0));
	vec3 c = sin(PI * nm / vec3(575.0, 510.0, 425.0));
	return (a * a + b * b + c * c) / 3.0;
}

// What's on the panel at p, through the film: slant, how far the film is
// turned away there (the light goes a longer way through it)
vec3 stressed(vec2 p, float slant) {
	vec2 at = clamp((p - uFull.xy) / (uFull.zw - uFull.xy), 0.0, 1.0);
	vec4 m = texture2D(uBackArt, at);
	vec3 bare = texture2D(uPic, at).rgb;
	vec2 turn = sin(uTilt * vec2(2.4, 1.9));
	float nm = m.r * 3200.0 * (1.0 + 0.085 * turn.x + 0.075 * turn.y + 0.35 * slant);
	// (darker where the stress runs along the film's own axis)
	vec2 way = m.gb * 2.0 - 1.0;
	float a = 0.9 * (turn.x - turn.y);
	float along = dot(way, vec2(cos(a), sin(a)));
	vec3 c = interference(nm) * (1.0 - 0.32 * along * along) * 1.12;
	c *= smoothstep(0.15, 0.7, length(way));
	return min(c + 0.10 * slant, 1.0) * bare;
}

// A polarising film at x, seen at p: smoky, glossy plastic. Flipped over
// itself it crosses its own light, more or less by the way it's pulled:
// from clear to black
vec4 polar(vec2 x, vec2 p, vec3 n, float back, float h) {
	float sd = sdFilm(x);
	float cov = clamp(0.5 - sd * uDpr, 0.0, 1.0);
	if (cov <= 0.0) return vec4(0.0);
	vec3 V = normalize(vec3(uEye - p, uDist - h));
	float cv = clamp(abs(dot(n, V)), 0.0, 1.0);
	float F = 0.04 + 0.96 * pow(1.0 - cv, 5.0);
	float e = env(reflect(-V, n), 0.0);
	float on = clamp(0.5 - sdBox(p - (uFull.xy + uFull.zw) * 0.5, (uFull.zw - uFull.xy) * 0.5) * uDpr, 0.0, 1.0);
	vec4 col;
	if (back < 0.5) {
		col = mix(vec4(0.02, 0.021, 0.025, 0.9), vec4(stressed(p, 1.0 - n.z), 1.0), on);
	} else {
		float twice = 2.0 * (atan(uD.y, uD.x) - 0.42);
		float through = 0.8 * cos(twice) * cos(twice) * on;
		float a = 1.0 - through;
		col = vec4(vec3(0.085, 0.09, 0.105) * (0.8 + 0.4 * dot(n, normalize(LIGHT))) * a, a);
	}
	float spec = pow(max(dot(n, normalize(normalize(vec3(uD * 0.8, 0.6)) + V)), 0.0), 110.0) * step(0.01, h);
	float gloss = clamp(e * mix(back > 0.5 ? 0.13 : 0.05, 1.0, F) + 0.5 * spec, 0.0, 1.0);
	col = over(col, vec4(vec3(0.95, 0.97, 1.0) * gloss, gloss));
	float up = back > 0.5 ? 1.0 : smoothstep(0.0, 3.0, h);
	col = over(col, vec4(0.62) * exp(-max(-sd, 0.0) / 0.8) * up);
	return col * cov;
}

// Clear plastic's own look at x, over what's on it: its gloss, and its cut
// edge catching the light once it's lifted
vec4 clear(vec4 col, vec2 x, vec2 p, vec3 n, float back, float h, float matte) {
	vec3 V = normalize(vec3(uEye - p, uDist - h));
	float F = 0.04 + 0.96 * pow(1.0 - clamp(abs(dot(n, V)), 0.0, 1.0), 5.0);
	float gloss = env(reflect(-V, n), matte) * mix(0.10, 1.0, F);
	gloss += 0.45 * pow(max(dot(n, normalize(normalize(vec3(uD * 0.8, 0.6)) + V)), 0.0), 110.0) * step(0.01, h);
	gloss = clamp(gloss, 0.0, 1.0);
	col = over(col, vec4(vec3(0.95, 0.97, 1.0) * gloss, gloss));
	float up = back > 0.5 ? 1.0 : 0.35 + 0.65 * smoothstep(0.0, 3.0, h);
	return over(col, vec4(0.5) * exp(-max(-sdFilm(x), 0.0) / 0.7) * up);
}

// How much of the lettering at q is down on the page: all of it where it's
// been rubbed enough; where only a little, it breaks
float moved(vec2 q) {
	vec2 at = clamp(q / (uFull.zw - uFull.xy), 0.0, 1.0);
	float rub = texture2D(uMap, at).a;
	float crack = pow(1.0 - abs(2.0 * vnoise(q / 5.5 + uSeed) - 1.0), 5.0);
	float held = 0.34 + 0.34 * (vnoise(q / 2.0 + uSeed) - 0.5) + 0.3 * (vnoise(q / 9.0 + uSeed + 5.0) - 0.5) + 0.3 * crack;
	return smoothstep(held - 0.03, held + 0.03, rub) * smoothstep(0.02, 0.12, rub);
}

// (a trace of what's printed next to it comes with its red: none of that)
float letter(float red) { return clamp((red - 0.14) / 0.76, 0.0, 1.0); }

// The lettering's sheet at x: frosted film; its letters seen through it,
// duller; where they've gone, the film's a little clearer
vec4 lettering(vec2 x, vec2 p, vec3 n, float back, float h) {
	float cov = clamp(0.5 - sdFilm(x) * uDpr, 0.0, 1.0);
	if (cov <= 0.0) return vec4(0.0);
	vec2 q = x - uFull.xy;
	vec2 at = clamp(q / (uFull.zw - uFull.xy), 0.0, 1.0);
	vec4 m = texture2D(uBackArt, at);
	float gone = moved(q);
	float lit = 1.0 + 0.6 * (dot(n, normalize(LIGHT)) - normalize(LIGHT).z);
	float frost = 0.15 - 0.06 * texture2D(uMap, at).a + 0.02 * (hash(floor(q * 2.0)) - 0.5);
	vec4 col = vec4(vec3(0.90, 0.95, 1.0) * frost * lit, frost);
	float on = letter(m.r) * (1.0 - gone);
	// (on the underside: flipped over, they're nearest)
	vec3 ink = uPaper * (back > 0.5 ? 0.86 : 0.50) * lit;
	col = over(col, vec4(ink, 1.0) * on * 0.97);
	col = over(col, vec4(0.62) * m.g * (back > 0.5 ? 0.5 : 0.8));
	return clear(col, x, p, n, back, h, 0.05) * cov;
}

// The letters on the page at p: a thin skin of ink, its edge towards the
// light lit
vec4 landed(vec2 p) {
	float cov = clamp(0.5 - sdFilm(p) * uDpr, 0.0, 1.0);
	if (cov <= 0.0) return vec4(0.0);
	vec2 q = p - uFull.xy;
	vec2 size = uFull.zw - uFull.xy;
	float on = letter(texture2D(uBackArt, clamp(q / size, 0.0, 1.0)).r) * moved(q);
	vec3 c = uPaper * (0.97 + 0.05 * (vnoise(q / 1.4) - 0.5));
	return vec4(min(c, 1.0), 1.0) * on * cov;
}

// The paint at q: its colour, and how much of it is there
vec4 colour(vec2 q) {
	vec4 t = texture2D(uPic, clamp(q / (uFull.zw - uFull.xy), 0.0, 1.0));
	return vec4(t.rgb / max(t.a, 0.001), t.a);
}
float ridge(vec2 q) { return texture2D(uMap, clamp(q / (uFull.zw - uFull.xy), 0.0, 1.0)).a; }

// Wet paint pulled apart, at q: thick and glossy on its ridges, a thin film
// between them. apart: 0 still flat, 1 in ridges
vec4 wet(vec2 q, vec2 p, vec3 n, float h, float apart) {
	vec4 t = colour(q);
	if (t.a <= 0.0) return vec4(0.0);
	float r = ridge(q);
	vec2 slope = vec2(ridge(q + vec2(0.7, 0.0)) - ridge(q - vec2(0.7, 0.0)), ridge(q + vec2(0.0, 0.7)) - ridge(q - vec2(0.0, 0.7)));
	vec3 V = normalize(vec3(uEye - p, uDist - h));
	vec3 N = normalize(n + vec3(-slope * 1.25 * apart, 0.0));
	float thick = mix(1.0, smoothstep(0.02, 0.62, r), apart);
	vec3 L = normalize(LIGHT + vec3(uTilt * 0.5, 0.0));
	float lit = 0.62 + 0.62 * max(dot(N, L), 0.0);
	// (thin, the page shows through it)
	vec3 c = t.rgb * mix(0.36, 1.06, thick) * lit;
	vec3 R = reflect(-V, normalize(N + vec3(uTilt * 0.08, 0.0)));
	float shine = 0.34 * env(R, 0.02) + 0.75 * pow(max(dot(N, normalize(L + V)), 0.0), 60.0) * apart * thick;
	return vec4(min(c + shine * mix(0.35, 1.0, thick), 1.0), 1.0) * t.a;
}

// The clear sheet at x, the paint that stayed on it with it
vec4 smeared(vec2 x, vec2 p, vec3 n, float back, float h) {
	float cov = clamp(0.5 - sdFilm(x) * uDpr, 0.0, 1.0);
	if (cov <= 0.0) return vec4(0.0);
	vec4 col = vec4(vec3(0.9, 0.95, 1.0) * 0.045, 0.045);
	if (h <= 0.0) {
		// (still stuck: flat, seen through the sheet)
		vec4 t = colour(x - uFull.xy);
		col = over(col, vec4(t.rgb * 0.94, 1.0) * t.a);
	} else {
		col = over(col, wet(x - uFull.xy, p, n, h, smoothstep(0.0, 1.2 * uR, h) * (back > 0.5 ? 1.0 : 0.6)) * (back > 0.5 ? 1.0 : 0.94));
	}
	return clear(col, x, p, n, back, h, 0.0) * cov;
}

// One layer of the sheet: a film, or a stamp's paper, or a seal's foil, or a
// polarising film, or lettering's, or paint's
vec4 sheet(vec2 x, vec2 p, vec3 n, float back, float h) {
	if (uDry > 0.5) return lettering(x, p, n, back, h);
	if (uPaint > 0.5) return smeared(x, p, n, back, h);
	if (uFoil > 0.5) return seal(x, p, n, back, h, 0.0);
	if (uPolar > 0.5) return polar(x, p, n, back, h);
	return uStamp > 0.5 ? paper(x, p, n, back, h) : shade(x, p, n, back, h);
}

// How opaque the sheet is: a solid film's opacity, a stamp's 1
float solid() { return max(uCover, uStamp); }

// How much lifted film there is above q, softened by its height
float caster(vec2 q, vec2 Dp) {
	float u = dot(q - uT, uD);
	float v = dot(q - uT, Dp);
	// past the curl's outer side: none under a clear film, where its edge
	// shows as a line of light; a solid one's fades out
	float past = uF - uR - u;
	if (past > 0.0 && solid() <= 0.0) return 0.0;
	u = max(u, uF - uR);
	float us, h;
	if (u >= uF) {
		us = 2.0 * uF - PI * uR - u;
		h = 2.0 * uR;
	} else {
		float th = PI - asin(clamp((uF - u) / max(uR, 1e-3), 0.0, 1.0));
		us = uF - uR * th;
		h = uR * (1.0 - cos(th));
	}
	vec2 x = uT + us * uD + v * Dp;
	float blur = 1.0 + h * 0.45 + uLift * 30.0;
	// (the marked page's holes let the light through)
	float hole = uStamp > 0.5 && uUnder > 0.5 ? smoothstep(DEEP - 0.01, DEEP + 0.01, hold(x - uFull.xy)) : 0.0;
	if (uFoil > 0.5) hole = 0.7 * leftBehind(x - uFull.xy);
	if (uDry > 0.5 || uPaint > 0.5) hole = 0.55;
	return (1.0 - smoothstep(-blur, blur, sdFilm(x))) * (1.0 - smoothstep(0.0, blur, past)) * (1.0 - hole);
}

void main() {
	vec2 p = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
	vec2 Dp = vec2(-uD.y, uD.x);
	float u = dot(p - uT, uD);
	float v = dot(p - uT, Dp);
	vec4 col = vec4(0.0);
	float inFilm = clamp(0.5 - sdFilm(p) * uDpr, 0.0, 1.0);

	// 0. What a stamp leaves on the page, where it has come away
	if (uStamp > 0.5 && uUnder > 0.5 && u < uF) col = over(col, marks(p));
	if (uFoil > 0.5 && u < uF) col = over(col, sealLeft(p));
	if (uDry > 0.5) col = over(col, landed(p));
	// (the paint draws back into its ridges as the sheet leaves it)
	if (uPaint > 0.5 && u < uF) col = over(col, wet(p - uFull.xy, p, vec3(0.0, 0.0, 1.0), 0.0, smoothstep(0.0, 24.0, uF - 0.6 * uR - u)) * inFilm);

	// 1. The film still stuck to the screen (a stamp's is the page's picture,
	// a seal's, a polarising film's, lettering's or paint's drawn over it)
	if (u >= uF) {
		if (uStamp < 0.5) col = over(col, shade(p, p, vec3(0.0, 0.0, 1.0), 0.0, 0.0));
		if (uFoil > 0.5) col = over(col, seal(p, p, vec3(0.0, 0.0, 1.0), 0.0, 0.0, 1.0));
		if (uPolar > 0.5) col = over(col, polar(p, p, vec3(0.0, 0.0, 1.0), 0.0, 0.0));
		if (uDry > 0.5) col = over(col, lettering(p, p, vec3(0.0, 0.0, 1.0), 0.0, 0.0));
		if (uPaint > 0.5) col = over(col, smeared(p, p, vec3(0.0, 0.0, 1.0), 0.0, 0.0));
		// contact shadow along the fold
		float near = exp(-(u - uF) / (0.7 * uR + 1.0));
		col = over(col, vec4(0.0, 0.0, 0.0, 0.10 * near * step(0.5, uR) * inFilm));
	}

	// 1b. At the peel line, the thin wedge of air between film and glass
	// shows rainbow bands, a little wavy as the gap is never even (none
	// worth drawing past 14 px from it)
	float d = u - uF;
	if (uFringe > 0.5 && uR > 0.5 && abs(d) < 14.0) {
		float band = exp(-d * d / 18.0);
		float wob = sin(v * 0.045 + u * 0.01) * 1.6 + sin(v * 0.11) * 0.6;
		vec3 irid = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + (d + wob) * 0.16));
		float a = 0.16 * band * inFilm * (1.0 - solid());
		col = over(col, vec4(irid * a, a * 0.3));
	}

	// 2. Shadow of the lifted film
	float hs = 2.0 * uR + uLift * 160.0;
	vec2 offset = vec2(0.32, 0.62) * hs * 0.75;
	float sh = caster(p - offset, Dp);
	// (a clear film lets most of the light through: a faint shadow, a little
	// darker along its edges, where they bend the light; an opaque one casts
	// a full shadow)
	float rim = 4.0 * sh * (1.0 - sh);
	float shadow = mix(0.04 * sh + 0.1 * rim, 0.26 * sh, solid());
	col = over(col, vec4(0.0, 0.0, 0.0, shadow * (1.0 - 0.55 * uLift)));

	// 3. The curl
	// (a solid film's or a stamp's outer side antialiased)
	float side = solid() > 0.0 ? clamp((u - uF + uR) * uDpr + 0.5, 0.0, 1.0) : step(uF - uR, u);
	if (side > 0.0 && u < uF) {
		float s = clamp((uF - u) / uR, 0.0, 1.0);
		float th = asin(s);
		// lower quarter: the front, curving up
		vec2 x1 = uT + (uF - uR * th) * uD + v * Dp;
		vec3 n1 = vec3(uD * sin(th), cos(th));
		col = over(col, sheet(x1, p, n1, 0.0, uR * (1.0 - cos(th))) * side);
		// the contact shadow on this side of the fold too, where it shows
		col = over(col, vec4(0.0, 0.0, 0.0, 0.10 * solid() * exp(-(uF - u) / (0.7 * uR + 1.0)) * step(0.5, uR) * side * clamp(0.5 - sdFilm(x1) * uDpr, 0.0, 1.0)));
		// upper quarter: the back, curving over
		float th2 = PI - th;
		vec2 x2 = uT + (uF - uR * th2) * uD + v * Dp;
		vec3 n2 = vec3(-uD * sin(th), cos(th));
		col = over(col, sheet(x2, p, n2, 1.0, uR * (1.0 - cos(th2))) * side);
	}

	// 4. The flap, flipped over the rest, going on flat from the curl's top
	if (u >= uF) {
		vec2 x = uT + (2.0 * uF - PI * uR - u) * uD + v * Dp;
		col = over(col, sheet(x, p, vec3(0.0, 0.0, 1.0), 1.0, 2.0 * uR + uLift * 160.0));
	}

	// dither, or the faint reflections band
	float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
	col.rgb += noise / 255.0 * col.a;
	gl_FragColor = col;
}
`;

// The fragment shader for one kind of sheet only: the switches named in is
// (uniforms, 0 or 1) fixed, so what the others need isn't in it
export const fragment = (is) => Object.entries(is).reduce((code, [name, on]) => code.replace(new RegExp(`uniform float ${name};`), `const float ${name} = ${on.toFixed(1)};`), FRAGMENT);
