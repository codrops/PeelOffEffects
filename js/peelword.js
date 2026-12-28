// The footer: a word as one sticker, peeled as the grid's cards are.
// Dragged, it peels under the pointer; let go, it carries on with the drag's
// momentum, as the grid's cards do: early, it springs back; past finishAt %
// of the way (or flung), it's thrown: it comes off and flies on the way it
// was thrown until it's out of the window (flyOff()), drawn meanwhile on a
// canvas over the whole window.
//
// The corner option (js/filmCore.js), none here: it rests flat, is taken
// anywhere on it and peels the way it's pulled, from its edge furthest back.
// With a corner, it rests lifted there and lifts more under the pointer.
//
// Where it's still stuck, the page's own canvas, clipped; what's lifted, drawn
// by the shader (js/sheet.js) on a canvas that scrolls with the word, so
// nothing is drawn as the page scrolls. Its outline comes from its picture
// (js/shape.js): the letters are one sheet, each coming away as the fold
// reaches it.

import { createRenderer } from './sheet.js';
import { cutout } from './shape.js';
import { backPoint, cornerOption, createSound, flippedOff, flyOff, fold, foldFrom, fromCorner, hazeOutlines, leanOf, letGo, normalize, outlineFrom, polygon, reachOf, sides, SIDE, signsFrom, springBack, straight, throwVelocity, wayOff } from './filmCore.js';

const gsap = window.gsap;
const root = document.querySelector('[data-peel-word]');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const WORD = 'SWELL';
const FONT = (size) => `700 ${size}px "Instrument Sans"`; // its heaviest, as the drag-and-drop word
const SIZE = 100; // the font's size the word is measured at: its units
const TRACK = -0.02; // the letters' gaps, tighter than the font's own by this, × the size
const PAD = 3; // units round the word, for its edge
const ACROSS = 0.5; // resting pull: from the corner, across the word, sideways and this much up or down
const LEAVE = 0.08; // taken off from the keyboard: the pull turns to sideways across it, this much up or down
const ABOVE = 2; // the canvas reaches this many heights above the word, for the flap
const GRAB = 50; // px round the corner where it can be taken
const FLING = 900; // px/s: let go faster, it comes off anyway

// Its settings, as the grid's cards': its back, the glue side, and its
// letters' colour; its corner (cornerOption() in js/filmCore.js, 4 for none),
// how far that's lifted at rest (px; under the pointer, 28 px more) and its curl's radius
// (px); peeled past finishAt % of the way and let go, it comes off; its
// spring; its sound
const s = { paper: '#ffffff', ink: '#707070', corner: 4, lift: 32, curl: 60, finishAt: 15, stiffness: 170, bounce: 0, sound: 1 };
if (root) s.corner = cornerOption(root, 'none') ?? 4;

// its corner, as its signs across the word from it; none, taken anywhere
let CORNER = null, SX = -1, SY = 1;
const sidesOf = () => {
	CORNER = s.corner === 4 ? null : sides(s.corner);
	[SX, SY] = CORNER || [-1, 1];
};
sidesOf();

if (root) document.fonts.load(FONT(SIZE), WORD).then(start);

// The word set in units: each letter's origin, and the ink's box
function measure() {
	const ctx = document.createElement('canvas').getContext('2d');
	ctx.font = FONT(SIZE);
	let x = 0, x0 = Infinity, x1 = -Infinity, top = 0, down = 0;
	const letters = [...WORD].map((ch) => {
		const m = ctx.measureText(ch);
		const at = x;
		x0 = Math.min(x0, at - m.actualBoundingBoxLeft);
		x1 = Math.max(x1, at + m.actualBoundingBoxRight);
		top = Math.max(top, m.actualBoundingBoxAscent);
		down = Math.max(down, m.actualBoundingBoxDescent);
		x += m.width + TRACK * SIZE;
		return { ch, at };
	});
	return { letters, x0, top, width: x1 - x0, height: top + down };
}

function start() {
	const word = root.querySelector('.peelword__word');
	const set = measure();
	const sheet = document.createElement('canvas');
	sheet.className = 'peelword__sheet';
	sheet.setAttribute('aria-hidden', 'true');
	word.append(sheet);
	const corner = document.createElement('div');
	corner.className = 'peelword__corner';
	word.append(corner);
	const canvas = document.createElement('canvas');
	canvas.className = 'peelword__gl';
	canvas.setAttribute('aria-hidden', 'true');
	root.append(canvas);
	let above = 0, flying = false;
	// (the footer and above it; flying off, the window)
	const renderer = createRenderer(canvas, () => (flying ? [window.innerWidth, window.innerHeight] : [root.clientWidth, root.clientHeight + above]));
	if (!renderer) return;
	const { audio, crackle, click, silence } = createSound(s, 'sticker');

	// the word at its size, its geometry in its own px
	const st = { k: 1, w: 0, h: 0, cut: null, pic: null, shape: null, tip: [0, 0], away: normalize([SX, SY * ACROSS]), dir: normalize([SX, SY * ACROSS]), pull: 0, curl: 1, lift: 0, drag: null, side: null, behind: null, finished: false, done: false };
	const rest = () => (CORNER ? (reducedMotion ? 0.6 : 1) * s.lift : 0);
	// the pull's way, and without a corner, where it peels from: its edge
	// furthest back that way
	const aim = (dir) => {
		st.dir = dir;
		if (!CORNER && !st.side && st.cut) st.tip = backPoint(st.cut.outline, dir);
	};
	// The signs across it from the point it's held by: its corner's, or taken
	// anywhere, the side's it's pulled from (side: null until it is)
	const signs = () => CORNER || st.side;
	const hold = () => (st.side = signsFrom(st.dir, st.tip, [st.w / 2, st.h / 2]));
	word.classList.toggle('is-anywhere', !CORNER);

	function layout() {
		const k = (st.k = word.clientWidth / set.width);
		word.style.setProperty('--word-height', `${set.height * k}px`);
		st.w = (set.width + 2 * PAD) * k;
		st.h = (set.height + 2 * PAD) * k;
		sheet.style.width = `${st.w}px`;
		sheet.style.height = `${st.h}px`;
		sheet.style.transform = `translate(${-PAD * k}px, ${-PAD * k}px)`;
		st.cut = cutout((ctx) => {
			ctx.scale(k, k);
			ctx.font = FONT(SIZE);
			ctx.fillStyle = s.ink;
			for (const l of set.letters) ctx.fillText(l.ch, PAD - set.x0 + l.at, PAD + set.top);
		}, st.w, st.h, renderer.dpr);
		// on the page, the same picture
		sheet.width = st.cut.art.width;
		sheet.height = st.cut.art.height;
		sheet.getContext('2d').drawImage(st.cut.art, 0, 0);
		st.pic = renderer.texture(st.cut.art, st.pic || undefined);
		st.shape = renderer.texture(st.cut.sdf, st.shape || undefined);
		// the corner: the point of its outline furthest towards it
		st.tip = backPoint(st.cut.outline, st.away);
		aim(st.dir);
		st.curl = s.curl;
		if (!st.drag && !st.finished) st.pull = rest();
		above = ABOVE * st.h;
		canvas.style.top = `${-above}px`;
		renderer.resize();
		lastKey = '';
	}

	const reach = (dir = st.dir, tip = st.tip) => Math.max(...st.cut.outline.map((p) => (p[0] - tip[0]) * dir[0] + (p[1] - tip[1]) * dir[1]));
	// The fold: pulled or springing back, from where its outline starts, less
	// and less as it's pulled (outlineFrom(), foldFrom()); off, as it was when
	// it was let go, or, from the keyboard, always from there
	const peeled = () => {
		const { f, r } = fold(st.pull, st.curl);
		if (st.drag || st.stop) st.behind = outlineFrom(st.cut.outline, st.tip, st.dir, signs());
		if (st.behind) return { f: foldFrom(f, st.pull, st.behind), r };
		return { f: f > -1e4 ? f + outlineFrom(st.cut.outline, st.tip, st.dir).start : f, r };
	};
	const progress = () => wayOff(peeled().f, st.behind?.start ?? 0, reach());
	// the word on the canvas, and on the screen
	const offset = () => {
		const a = sheet.getBoundingClientRect(), b = canvas.getBoundingClientRect();
		return { x: a.left - b.left, y: a.top - b.top, left: a.left, top: a.top };
	};
	const cornerAt = () => {
		const { left, top } = offset();
		return [left + st.tip[0] + st.dir[0] * st.pull, top + st.tip[1] + st.dir[1] * st.pull];
	};

	let lastKey = '';
	let last = performance.now();
	let lastF = null;
	gsap.ticker.add(() => {
		const now = performance.now();
		const dt = Math.min(0.1, (now - last) / 1000);
		last = now;
		if (!st.cut || st.done) return;
		const { r, f } = peeled();
		// (how fast it's coming away, while it's still on the page)
		const speed = lastF !== null && (st.drag || st.finished) && lastF < reach() ? Math.abs(f - lastF) / Math.max(dt, 1e-3) : 0;
		lastF = f;
		crackle(speed, dt);
		const { x, y } = offset();
		const key = `${st.pull.toFixed(2)} ${st.dir[0].toFixed(4)} ${st.dir[1].toFixed(4)} ${st.lift.toFixed(3)} ${canvas.width} ${canvas.height} ${x.toFixed(1)} ${y.toFixed(1)}`;
		if (key === lastKey) return;
		lastKey = key;
		// still stuck: the page's own word, clipped (in its own px)
		const corners = [[0, 0], [st.w, 0], [st.w, st.h], [0, st.h]];
		sheet.style.clipPath = polygon(hazeOutlines(corners, st.tip, st.dir, f - 1, r).stuck);
		// where it's taken from (the word's box is moved by PAD)
		const c = [st.tip[0] + st.dir[0] * st.pull, st.tip[1] + st.dir[1] * st.pull];
		corner.style.left = `${c[0] - PAD * st.k}px`;
		corner.style.top = `${c[1] - PAD * st.k}px`;
		// what it can cover: its rectangle, and that turned over the fold,
		// with its shadow round them
		const pts = corners.flatMap((p) => {
			const along = (p[0] - st.tip[0]) * st.dir[0] + (p[1] - st.tip[1]) * st.dir[1];
			return along < f ? [p, [p[0] + 2 * (f - along) * st.dir[0], p[1] + 2 * (f - along) * st.dir[1]]] : [p];
		});
		const m = 3 * r + 160 * st.lift + 24;
		const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
		renderer.clear();
		renderer.draw({
			rect: [x, y, x + st.w, y + st.h],
			bounds: [x + Math.min(...xs) - m, y + Math.min(...ys) - m, x + Math.max(...xs) + m, y + Math.max(...ys) + m],
			tip: [x + st.tip[0], y + st.tip[1]],
			dir: st.dir,
			f,
			r,
			lift: st.lift,
			pic: st.pic,
			shape: st.shape,
			paper: s.paper,
			vinyl: 1,
			seed: 11,
		});
	});

	// near the lifted corner: anywhere from where it's stuck from to where
	// it's lifted to, as lifting it moves it from under the pointer
	const onCorner = (x, y) => {
		const { left, top } = offset();
		const a = [left + st.tip[0], top + st.tip[1]];
		const t = Math.max(0, Math.min(st.pull, (x - a[0]) * st.dir[0] + (y - a[1]) * st.dir[1]));
		return Math.hypot(x - a[0] - st.dir[0] * t, y - a[1] - st.dir[1] * t) < GRAB;
	};
	// where it can be taken: by its corner, or anywhere on it
	const takes = (x, y) => {
		if (CORNER || onCorner(x, y)) return onCorner(x, y);
		const { left, top } = offset();
		return x >= left && x <= left + st.w && y >= top && y <= top + st.h;
	};

	let hovering = false;
	window.addEventListener('pointermove', (e) => {
		if (st.drag && e.pointerId === st.drag.id) return e.buttons ? move(e) : up(e);
		if (st.drag || st.finished || !st.cut) return;
		const over = takes(e.clientX, e.clientY);
		document.documentElement.classList.toggle('is-grab-word', over);
		if (CORNER && over !== hovering && e.pointerType !== 'touch' && !reducedMotion && !st.stop) {
			hovering = over;
			gsap.to(st, { pull: over ? s.lift + 28 : rest(), duration: 0.45, ease: 'power2.out', overwrite: true });
		}
	});
	window.addEventListener('pointerdown', (e) => {
		if (e.button || st.finished || !st.cut || !takes(e.clientX, e.clientY)) return;
		e.preventDefault();
		gsap.killTweensOf(st);
		st.stop?.();
		st.stop = null;
		// (taken anywhere, held by the same point if it's still lifted)
		if (st.pull <= SIDE) st.side = null;
		else if (!CORNER) st.side ??= hold();
		audio();
		const c = cornerAt();
		// the corner follows the pointer, as far from it as it was taken;
		// without one, the pull moves as the pointer does from where it was
		// taken
		st.drag = { id: e.pointerId, ox: e.clientX - c[0], oy: e.clientY - c[1], gx: e.clientX, gy: e.clientY, base: [st.dir[0] * st.pull, st.dir[1] * st.pull], samples: [] };
		document.documentElement.classList.remove('is-grab-word');
		document.documentElement.classList.add('is-peeling-word');
		move(e);
	});
	function move(e) {
		const d = st.drag;
		const { left, top } = offset();
		const x = CORNER ? e.clientX - d.ox - (left + st.tip[0]) : d.base[0] + e.clientX - d.gx;
		const y = CORNER ? e.clientY - d.oy - (top + st.tip[1]) : d.base[1] + e.clientY - d.gy;
		// only over itself: from its corner, or from the point it peels from
		// once it's pulled
		const len = Math.hypot(x, y);
		if (!CORNER && !st.side && len > SIDE) {
			aim([x / len, y / len]);
			hold();
		}
		const from = signs();
		const { pull, dir } = from ? fromCorner(from, reachOf(st.cut.outline, st.tip, from), x, y, st.curl) : { pull: len, dir: len > 0.5 ? [x / len, y / len] : null };
		if (dir) aim(dir);
		st.pull = pull;
		d.samples.push({ t: performance.now(), pull, angle: Math.atan2(st.dir[1], st.dir[0]), x: e.clientX, y: e.clientY });
		if (d.samples.length > 6) d.samples.shift();
	}
	const up = (e) => {
		if (!st.drag || e.pointerId !== st.drag.id) return;
		const { v, w } = letGo(st.drag.samples);
		const thrown = throwVelocity(st.drag.samples);
		st.drag = null;
		document.documentElement.classList.remove('is-peeling-word');
		// (not when the browser took the touch, to scroll the page)
		const scrolled = e.type === 'pointercancel';
		if (!scrolled && (progress() > s.finishAt / 100 || (v > FLING && st.pull > 60))) return finish(thrown);
		// it carries on at the pointer's speed, then springs back to its
		// corner at rest (or flat), as the grid's cards do
		hovering = false;
		const a = Math.atan2(st.dir[1], st.dir[0]);
		const to = CORNER ? st.away : st.side ? straight(st.side, st.dir) : st.dir;
		st.stop = springBack({
			x: st.pull,
			v: scrolled ? 0 : v,
			to: rest(),
			a,
			w: scrolled ? 0 : w,
			toAngle: Math.atan2(to[1], to[0]),
			stiffness: s.stiffness,
			bounce: s.bounce,
			update: (x, b) => {
				st.pull = x;
				const way = [Math.cos(b), Math.sin(b)];
				const from = signs();
				// (leaning no further than it can, pulled as far as it is)
				aim(from ? leanOf(from, reachOf(st.cut.outline, st.tip, from), way, x, st.curl) ?? to : way);
			},
			done() {
				st.stop = st.side = st.behind = null;
				aim(to);
			},
		});
	};
	window.addEventListener('pointerup', up);
	window.addEventListener('pointercancel', up);
	// (another window took over: let go)
	window.addEventListener('blur', () => st.drag && up({ pointerId: st.drag.id }));
	root.querySelector('.peelword__peel').addEventListener('click', () => finish());

	// Thrown (v, the pointer's velocity as it let go; none from the
	// keyboard, which sends it sideways across it): its corner flies on
	// (flyOff()), the rest peeling the way it goes, rising as it leaves,
	// with a click as it comes free, until it's out of the window
	function finish(v) {
		if (st.finished) return;
		st.finished = true;
		st.stop?.();
		st.stop = null;
		document.documentElement.classList.remove('is-grab-word', 'is-peeling-word');
		let free = false;
		const off = () => {
			if (free) return;
			free = true;
			click();
		};
		const done = () => {
			off();
			st.done = true;
			silence();
			root.classList.add('is-peeled');
			renderer.clear();
		};
		if (reducedMotion) return done();
		flying = true;
		canvas.classList.add('is-flying');
		renderer.resize();
		const corners = [[0, 0], [st.w, 0], [st.w, st.h], [0, st.h]];
		const held = [st.tip[0] + st.dir[0] * st.pull, st.tip[1] + st.dir[1] * st.pull];
		flyOff({
			v: v || [0, 0],
			dir: v ? st.dir : normalize([SX, SY * LEAVE]),
			move(dx, dy) {
				held[0] += dx;
				held[1] += dy;
				const d = [held[0] - st.tip[0], held[1] - st.tip[1]];
				st.pull = Math.hypot(d[0], d[1]);
				st.dir = [d[0] / st.pull, d[1] / st.pull];
				const far = reach(), { f } = peeled();
				if (f > far) off();
				st.lift = gsap.utils.clamp(0, 1, (f - 0.7 * far) / (0.3 * far + 0.25 * st.h));
			},
			out() {
				const { left, top } = offset(), { f, r } = peeled();
				return flippedOff(corners, st.tip, st.dir, f, r, [-left, -top, window.innerWidth - left, window.innerHeight - top], 3 * r + 160 * st.lift + 24);
			},
			done,
		});
	}

	new ResizeObserver(layout).observe(word);
}
