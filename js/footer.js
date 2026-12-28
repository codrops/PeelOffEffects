// The drag-and-drop row: small pictures across the page, each a sticker (the
// <img>s in its .stamps__word, used once they're in). Taken and pulled, a
// sticker peels as the grid's stamps do, curling back over itself under the
// pointer; pulled all the way, it's off and carried, its back up, and the
// others make room for it as it passes over them; let go, it goes to its new
// place and is stuck down again, the same peel run backwards. Let go before
// it's off, it's stuck back where it was.
//
// A sticker is its picture drawn on its own canvas; its outline comes from
// it (js/shape.js). While it's peeled, carried or stuck down, what's lifted
// is drawn by the shader (js/sheet.js), and the sticker on the page is
// clipped to what's still stuck.

import { createRenderer } from './sheet.js';
import { cutout } from './shape.js';
import { createSound, fromSide, hazeOutlines, letGo, polygon, roll, springBack, unroll } from './filmCore.js';

const gsap = window.gsap;
const root = document.querySelector('[data-drag-drop]');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const HEIGHT = 100; // a sticker's height, the units the row is measured in (its width as its picture's)
const GAP = 14; // units between the stickers
const PAD = 4; // units round each sticker, for its edge and its shadow
const HELD = 0.04; // how high a sticker's carried, off (the shader's lift)
const HANG = 0.3; // carried, its fold this far (× its height) past its far edge and curl: it hangs flat
const BEND = 0.3; // carried and laid down, its curl this wide (× its height): held loosely, not folded tight
const DROP = 0.95; // s, let go off: to its new place and stuck down there, in one go

// Each sticker's settings, as the grid's cards': its back, the glue side; its curl's radius as it's peeled (px); how it springs
// back, let go before it's off; its sound
const pictures = root ? [...root.querySelectorAll('.stamps__word img')] : [];
const settings = pictures.map(() => ({ paper: '#ecebe6', curl: 10, stiffness: 300, bounce: 0, sound: 1 }));
let stickers = [];

if (root) {
	Promise.all(pictures.map((img) => img.decode().catch(() => {}))).then(start);
}

function start() {
	const word = root.querySelector('.stamps__word');
	const canvas = document.createElement('canvas');
	canvas.className = 'stamps__gl';
	canvas.setAttribute('aria-hidden', 'true');
	document.body.append(canvas);
	const renderer = createRenderer(canvas);
	if (!renderer) return;
	// (the sound of the sticker last taken)
	const voice = { sound: 1 };
	const { audio, crackle, click } = createSound(voice, 'sticker');

	// each sticker as wide as its picture is for its height; the row as wide
	// as them and their gaps
	stickers = pictures.map((img, index) => {
		const el = document.createElement('canvas');
		el.className = 'stamps__sticker';
		el.setAttribute('aria-hidden', 'true');
		word.append(el);
		const sticker = { el, index, img, s: settings[index], width: (HEIGHT * img.naturalWidth) / Math.max(1, img.naturalHeight), w: 0, h: 0, slot: 0, x: 0, y: 0, mode: 'rest', cut: null, pic: null, shape: null, tip: [0, 0], dir: [0, 1], inward: [0, 1], pull: 0, curl: 1, bend: null, hang: null, lag: 0, lift: 0, f: -1e5, r: 0, pointer: null, key: '' };
		listen(sticker);
		return sticker;
	});
	const WIDTH = stickers.reduce((a, l) => a + l.width, 0) + GAP * (stickers.length - 1);
	root.classList.add('is-ready');
	let order = stickers.slice();
	let k = 1; // px per unit

	// The stickers' sizes, outlines and places for the row's width
	function layout() {
		k = word.clientWidth / WIDTH;
		word.style.setProperty('--word-height', `${HEIGHT * k}px`);
		for (const l of stickers) {
			l.w = (l.width + 2 * PAD) * k;
			l.h = (HEIGHT + 2 * PAD) * k;
			l.el.style.width = `${l.w}px`;
			l.el.style.height = `${l.h}px`;
			l.cut = cutout((ctx) => ctx.drawImage(l.img, PAD * k, PAD * k, l.width * k, HEIGHT * k), l.w, l.h, renderer.dpr);
			// on the page, the same picture
			l.el.width = l.cut.art.width;
			l.el.height = l.cut.art.height;
			l.el.getContext('2d').drawImage(l.cut.art, 0, 0);
			l.pic = renderer.texture(l.cut.art, l.pic || undefined);
			l.shape = renderer.texture(l.cut.sdf, l.shape || undefined);
		}
		slots();
		for (const l of stickers) if (l.mode === 'rest') place(l, l.slot, -PAD * k);
	}
	// Each sticker's place in the current order
	function slots(list = order) {
		let x = 0;
		for (const l of list) {
			l.slot = x - PAD * k;
			x += (l.width + GAP) * k;
		}
	}
	new ResizeObserver(layout).observe(word);
	// (the tags step aside while either footer is in view, css/stamps.css)
	const seen = new Set();
	const io = new IntersectionObserver((entries) => {
		for (const e of entries) seen[e.isIntersecting ? 'add' : 'delete'](e.target);
		document.documentElement.classList.toggle('is-footer', seen.size > 0);
	});
	for (const el of document.querySelectorAll('.stamps__word, .peelword__word')) io.observe(el);

	// a sticker's place in the row (where it's stuck, or would be)
	function place(l, x, y, duration = 0) {
		l.x = x;
		l.y = y;
		if (duration) gsap.to(l.el, { x, y, duration, ease: 'power3.out', overwrite: 'auto' });
		else gsap.set(l.el, { x, y, overwrite: 'auto' });
	}
	const corners = (l) => [[0, 0], [l.w, 0], [l.w, l.h], [0, l.h]];
	const reach = (l) => Math.max(...l.cut.outline.map((p) => (p[0] - l.tip[0]) * l.dir[0] + (p[1] - l.tip[1]) * l.dir[1]));
	// how far behind the edge it's taken by its outline starts, the pull's
	// way (≤ 0: the pull turned from straight across, part of a curved edge
	// is behind it)
	const back = (l) => Math.min(...l.cut.outline.map((p) => (p[0] - l.tip[0]) * l.dir[0] + (p[1] - l.tip[1]) * l.dir[1]));
	// the fold, from where its outline starts, so nothing of it is lifted
	// before the fold gets there
	const peeled = (l) => {
		const { f, r } = roll(l.pull, l.curl);
		return { f: f > -1e4 ? f + back(l) : f, r };
	};
	// Where it's taken: the point of its outline furthest that way from its
	// middle, pulled straight across it
	function from(l, toward) {
		const [cx, cy] = l.cut.centre;
		const len = Math.hypot(toward[0], toward[1]) || 1;
		const t = [toward[0] / len, toward[1] / len];
		l.tip = l.cut.outline.reduce((a, p) => ((p[0] - cx) * t[0] + (p[1] - cy) * t[1] > (a[0] - cx) * t[0] + (a[1] - cy) * t[1] ? p : a));
		l.dir = [-t[0], -t[1]];
		l.inward = l.dir.slice();
	}
	// what's still stuck of it, on the page
	function clipStuck(l) {
		const key = `${l.f.toFixed(2)} ${l.r.toFixed(2)} ${l.dir[0].toFixed(4)} ${l.dir[1].toFixed(4)}`;
		if (key === l.key) return;
		l.key = key;
		l.el.style.clipPath = polygon(hazeOutlines(corners(l), l.tip, l.dir, l.f - 1, l.r).stuck);
	}
	const inside = (l, x, y) => {
		const { d } = l.cut;
		const dpr = renderer.dpr;
		const W = Math.round(l.w * dpr);
		const px = Math.round(x * dpr), py = Math.round(y * dpr);
		return px >= 0 && py >= 0 && px < W && py < Math.round(l.h * dpr) && d[py * W + px] < 1.5;
	};

	function listen(l) {
		const { el } = l;
		el.addEventListener('pointermove', (e) => {
			if (l.pointer && e.pointerId === l.pointer.id) return e.buttons ? move(l, e) : up(e);
			if (l.mode !== 'rest') return;
			const box = el.getBoundingClientRect();
			el.classList.toggle('is-grab', inside(l, e.clientX - box.left, e.clientY - box.top));
		});
		el.addEventListener('pointerdown', (e) => {
			if (e.button || l.mode !== 'rest' || stickers.some((o) => o.pointer)) return;
			const box = el.getBoundingClientRect();
			const x = e.clientX - box.left, y = e.clientY - box.top;
			if (!inside(l, x, y)) return;
			e.preventDefault();
			el.setPointerCapture(e.pointerId);
			voice.sound = l.s.sound;
			audio();
			from(l, [x - l.cut.centre[0], y - l.cut.centre[1]]);
			l.curl = l.s.curl;
			l.pull = 0;
			l.mode = 'peel';
			el.classList.remove('is-grab');
			document.documentElement.classList.add('is-peeling');
			// its edge follows the pointer, as far from it as it was taken
			l.pointer = { id: e.pointerId, ox: e.clientX - (box.left + l.tip[0]), oy: e.clientY - (box.top + l.tip[1]), samples: [] };
		});
		const up = (e) => {
			if (!l.pointer || e.pointerId !== l.pointer.id) return;
			const { v } = letGo(l.pointer.samples);
			l.pointer = null;
			document.documentElement.classList.remove('is-peeling');
			if (l.mode === 'held') drop(l);
			else if (l.mode === 'peel') stickBack(l, v);
		};
		el.addEventListener('pointerup', up);
		el.addEventListener('pointercancel', up);
		el.addEventListener('lostpointercapture', up);
		// (another window took over: let go)
		window.addEventListener('blur', () => l.pointer && up({ pointerId: l.pointer.id }));
	}

	function move(l, e) {
		const word0 = word.getBoundingClientRect();
		// where its edge is wanted, on the page
		const px = e.clientX - l.pointer.ox, py = e.clientY - l.pointer.oy;
		if (l.mode === 'peel') {
			// peeling: pulled from where it's stuck
			const dx = px - (word0.left + l.x + l.tip[0]), dy = py - (word0.top + l.y + l.tip[1]);
			const { pull, dir } = fromSide(l.inward, dx, dy);
			if (dir) l.dir = dir;
			l.pull = pull;
			l.pointer.samples.push({ t: performance.now(), pull: l.pull });
			if (l.pointer.samples.length > 6) l.pointer.samples.shift();
			if (peeled(l).f >= reach(l) + 1) {
				l.want = [px, py];
				comeOff(l);
			}
			return;
		}
		if (l.mode !== 'held') return;
		l.want = [px, py];
		carry(l);
	}

	// Carried: it's all off, its edge under the pointer; where it would be
	// stuck moves with it
	function carry(l) {
		const word0 = word.getBoundingClientRect();
		const [px, py] = l.want;
		const x = px + l.dir[0] * (2 * l.lag - l.pull) - l.tip[0] - word0.left;
		const y = py + l.dir[1] * (2 * l.lag - l.pull) - l.tip[1] - word0.top;
		l.x = x;
		l.y = y;
		// (set at once: eased, its edge would trail the pointer, and the
		// sticker would shift as its fold moves on)
		gsap.set(l.el, { x, y, overwrite: 'auto' });
		// the order that puts a place nearest where it's seen: its middle,
		// turned over (a point s along the pull from its edge is seen at
		// pull − s, the edge itself under the pointer)
		const [cx, cy] = l.cut.centre;
		const s = (cx - l.tip[0]) * l.dir[0] + (cy - l.tip[1]) * l.dir[1];
		const seen = x + (l.pull - 2 * s) * l.dir[0];
		const others = order.filter((o) => o !== l);
		let best = order, near = Infinity;
		for (let i = 0; i <= others.length; i++) {
			const list = [...others.slice(0, i), l, ...others.slice(i)];
			slots(list);
			const gap = Math.abs(l.slot - seen);
			if (gap < near) {
				near = gap;
				best = list;
			}
		}
		const changed = best.some((o, i) => o !== order[i]);
		order = best;
		slots();
		if (changed) for (const o of others) if (o.mode === 'rest') place(o, o.slot, o.y, 0.45);
	}

	// Pulled past its far edge: it's off. Its fold goes on past its curl,
	// so it hangs flat (its edge staying under the pointer, nothing of it
	// changes but where it would be stuck)
	function comeOff(l) {
		l.mode = 'held';
		l.el.classList.add('is-held');
		click();
		// and its curl opens out, as a sticker's held loosely (its fold and
		// curl set from here on: l.bend; where its edge is follows from them)
		const from = peeled(l);
		// (its edge kept as far short of the pointer as it was peeling)
		l.lag = back(l);
		const r = BEND * l.h;
		const f = reach(l) + Math.PI * r + HANG * l.h;
		const state = { e: 0 };
		l.hang = gsap.to(state, {
			e: 1,
			duration: 0.35,
			ease: 'power2.out',
			onUpdate: () => {
				l.bend = { f: from.f + (f - from.f) * state.e, r: from.r + (r - from.r) * state.e };
				l.pull = 2 * l.bend.f - Math.PI * l.bend.r;
				if (l.mode === 'held') carry(l);
			},
		});
		gsap.to(l, { lift: HELD, duration: 0.3, ease: 'power2.out' });
	}

	// Let go before it's off: stuck back where it was, the peel run back
	// (it carries on at the pointer's speed, as the grid's cards do, then
	// springs back: its fold, not its pull, as near the end the fold moves
	// far faster than the pull; as stiff and bouncy as its settings say, no
	// bounce at first, as there's nothing to bounce past)
	function stickBack(l, v = 0) {
		l.mode = 'back';
		const done = () => rest(l);
		if (reducedMotion) return done();
		const f = Math.max(0, roll(l.pull, l.curl).f);
		const dfdp = roll(l.pull + 1, l.curl).f - roll(l.pull, l.curl).f;
		l.stop = springBack({ x: f, v: v * dfdp, to: 0, stiffness: l.s.stiffness, bounce: l.s.bounce, update: (x) => (l.pull = unroll(x, l.curl)), done });
	}


	// Let go, off: to its new place, and stuck down there, the peel run
	// backwards (its far edge first, the edge it was taken by last), in one
	// motion. Its curl stays as wide as it's held. Its fold closes on one
	// ease from where it hangs to nothing, so it rolls down at one pace;
	// where it would be stuck glides to its new place on its own ease,
	// arriving as the fold reaches its far edge, the moment it touches.
	function drop(l) {
		l.mode = 'drop';
		l.el.classList.remove('is-held');
		gsap.killTweensOf(l);
		gsap.killTweensOf(l.el);
		if (l.hang) l.hang.kill();
		const sx = l.slot, sy = -PAD * k;
		if (reducedMotion) {
			place(l, sx, sy);
			return rest(l);
		}
		const far = reach(l);
		const now = l.bend || roll(l.pull, l.curl);
		const R = now.r;
		const f0 = Math.max(far, now.f);
		const f1 = l.lag; // all down: the fold back where its outline starts
		const x0 = gsap.getProperty(l.el, 'x'), y0 = gsap.getProperty(l.el, 'y');
		const closing = gsap.parseEase('sine.inOut');
		const glide = gsap.parseEase('power2.inOut');
		// when it touches: where the fold's ease has closed it to its far edge
		let lo = 0, hi = 1;
		for (let i = 0; i < 24; i++) {
			const mid = (lo + hi) / 2;
			if (f1 + (f0 - f1) * (1 - closing(mid)) > far) lo = mid;
			else hi = mid;
		}
		const touch = Math.max(hi, 1e-3);
		const lift0 = l.lift;
		const state = { t: 0 };
		gsap.to(state, {
			t: 1,
			duration: DROP,
			ease: 'none',
			onUpdate() {
				const t = state.t;
				const f = f1 + (f0 - f1) * (1 - closing(t));
				l.bend = { f, r: R };
				l.pull = 2 * f - Math.PI * R;
				const g = glide(Math.min(1, t / touch));
				place(l, x0 + (sx - x0) * g, y0 + (sy - y0) * g);
				l.lift = lift0 * (1 - g);
				l.mode = t < touch ? 'drop' : 'lay';
			},
			onComplete() {
				place(l, sx, sy);
				click();
				rest(l);
			},
		});
	}

	function rest(l) {
		l.mode = 'rest';
		l.bend = null;
		l.pull = 0;
		l.lift = 0;
		l.key = '';
		l.el.style.clipPath = '';
	}

	// What's lifted, while a sticker is peeled, carried or stuck down
	let drawn = false;
	let last = performance.now();
	gsap.ticker.add(() => {
		const now = performance.now();
		const dt = Math.min(0.1, (now - last) / 1000);
		last = now;
		const busy = stickers.filter((l) => l.mode !== 'rest');
		let speed = 0;
		for (const l of busy) {
			const { f, r } = l.bend || (l.mode === 'peel' || l.mode === 'back' ? peeled(l) : roll(l.pull, l.curl));
			// (how fast it's coming away or going down, for its sound)
			if (l.f > -1e4 && f > -1e4 && (l.mode === 'peel' || l.mode === 'lay' || l.mode === 'back')) speed += Math.abs(f - l.f) / Math.max(dt, 1e-3);
			l.f = f;
			l.r = r;
			clipStuck(l);
		}
		crackle(speed, dt);
		if (!busy.length && !drawn) return;
		renderer.clear();
		drawn = busy.length > 0;
		canvas.style.visibility = drawn ? 'visible' : 'hidden';
		for (const l of busy) {
			const box = l.el.getBoundingClientRect();
			// what it can cover: its rectangle, and that turned over the fold,
			// with its shadow round them
			const pts = corners(l).flatMap((p) => {
				const along = (p[0] - l.tip[0]) * l.dir[0] + (p[1] - l.tip[1]) * l.dir[1];
				return along < l.f ? [p, [p[0] + 2 * (l.f - along) * l.dir[0], p[1] + 2 * (l.f - along) * l.dir[1]]] : [p];
			});
			const m = 3 * l.r + 120 * l.lift + 24;
			const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
			renderer.draw({
				rect: [box.left, box.top, box.left + l.w, box.top + l.h],
				bounds: [box.left + Math.min(...xs) - m, box.top + Math.min(...ys) - m, box.left + Math.max(...xs) + m, box.top + Math.max(...ys) + m],
				tip: [box.left + l.tip[0], box.top + l.tip[1]],
				dir: l.dir,
				f: l.f,
				r: l.r,
				lift: l.lift,
				pic: l.pic,
				shape: l.shape,
				paper: l.s.paper,
				vinyl: 1,
				seed: l.index * 3.1,
			});
		}
	});
}
