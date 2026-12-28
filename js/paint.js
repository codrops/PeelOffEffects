// Paint squashed under a clear sheet (js/filmGrid.js). Pulled apart, the air
// gets in between in fingers, and the paint draws back into ridges that run
// the way it's pulled and join into branches, the same on the page and,
// mirrored, on the sheet. They're worked out as it's pulled (ridges()), never
// the same twice: a height map (map), which the shader lights (js/filmCore.js,
// wet()). Then its caption says what it looks like.

import { layAgain, showHint } from './again.js';

const SCALE = 2; // px of the map to one of the item's
const STEP = 2.5; // px the ridges grow by
const TURN = 0.35; // rad: pulled another way than this at first, they're drawn again

const SEEN = ['A fern, from above', 'The coast of Norway', 'Your lungs, probably', 'Two herons, arguing', 'Lightning, but slower', 'Not your mother', 'A very small forest', 'A happy cabbage', 'Rivers, seat 14A', 'Someone else’s X-ray', 'Hair, the morning after', 'Where your keys are', 'Coral, on a Monday', 'Roots, or branches'];
let left = [];
const read = () => {
	if (!left.length) left = SEEN.slice().sort(() => Math.random() - 0.5);
	return left.pop();
};

export function createPaint(item) {
	const line = item.closest('.grid__figure').querySelector('[data-seen]');
	const before = line.textContent;
	const map = document.createElement('canvas');
	const ctx = map.getContext('2d');
	let way = null; // the way they run, once they're there

	// The ridges, the way d it's pulled: from thin tips, each drifts towards
	// its neighbours, and where two meet they go on as one, thicker
	function ridges(d) {
		way = Math.atan2(d[1], d[0]);
		const w = item.clientWidth, h = item.clientHeight;
		map.width = w * SCALE;
		map.height = h * SCALE;
		const half = Math.hypot(w, h) / 2;
		const across = [-d[1], d[0]];
		const at = (s, c) => [w / 2 + d[0] * s + across[0] * c, h / 2 + d[1] * s + across[1] * c];
		const WIDTHS = 14; // drawn by width, a path each
		const paths = Array.from({ length: WIDTHS }, () => new Path2D());
		let all = [];
		for (let s = -half; s < half; s += STEP) {
			// new tips where there's room
			const next = [];
			for (let i = 0; i <= all.length; i++) {
				const a = all[i - 1]?.c ?? -half, b = all[i]?.c ?? half;
				const room = b - a;
				if (room > 6.5 && Math.random() < (room - 5) / 26) next.push({ c: a + room * (0.3 + 0.4 * Math.random()), w: 0.75, v: 0 });
				if (all[i]) next.push(all[i]);
			}
			// drawn to the nearest, the thicker the more
			for (let i = 0; i < next.length; i++) {
				const me = next[i], l = next[i - 1], r = next[i + 1];
				const pull = (o) => (o ? (Math.sign(o.c - me.c) * (0.5 + o.w)) / (Math.abs(o.c - me.c) + 3) : 0);
				me.v = me.v * 0.8 + ((pull(l) + pull(r)) * 1.15) / Math.sqrt(me.w) + (Math.random() - 0.5) * 0.34;
				me.v = Math.max(-0.85, Math.min(0.85, me.v));
			}
			all = [];
			for (const me of next) {
				const from = me.c;
				me.c += me.v * STEP;
				me.w = me.w * 0.996 + 0.004;
				const p = paths[Math.min(WIDTHS - 1, Math.floor(me.w * 2))];
				const last = all[all.length - 1];
				// (met: one from here on)
				if (last && me.c - last.c < 1 + (me.w + last.w) * 0.25) {
					const c = (last.c * last.w + me.c * me.w) / (last.w + me.w);
					p.moveTo(...at(s, from));
					p.lineTo(...at(s + STEP, c));
					last.c = c;
					last.v = (last.v * last.w + me.v * me.w) / (last.w + me.w);
					last.w = Math.min(6.6, Math.hypot(last.w, me.w * 1.1));
					continue;
				}
				p.moveTo(...at(s, from));
				p.lineTo(...at(s + STEP, me.c));
				all.push(me);
			}
		}
		// round-topped: each drawn over itself, narrower and narrower
		ctx.scale(SCALE, SCALE);
		ctx.lineCap = 'round';
		[1.25, 1, 0.76, 0.52, 0.28].forEach((share, i) => {
			ctx.strokeStyle = `rgb(255 255 255 / ${[0.2, 0.28, 0.34, 0.4, 0.4][i]})`;
			paths.forEach((path, k) => {
				ctx.lineWidth = Math.max(0.35, ((k + 1) * 0.54 + 0.75) * share);
				ctx.stroke(path);
			});
		});
		does.version++;
	}

	const does = {
		map,
		version: 0,
		pull({ dir, part }) {
			const turned = way === null ? Infinity : Math.abs(Math.atan2(Math.sin(way - Math.atan2(dir[1], dir[0])), Math.cos(way - Math.atan2(dir[1], dir[0]))));
			if (way === null || (part < 0.1 && turned > TURN)) ridges(dir);
		},
		off() {
			if (way === null) ridges([-0.53, 0.85]);
			line.textContent = read();
			showHint(item);
		},
		bare(layBack, focused) {
			layAgain(item, {
				label: 'Squash it again',
				focused,
				press() {
					line.textContent = before;
					layBack();
				},
			});
		},
		// squashed flat again
		down() {
			way = null;
		},
	};
	return does;
}
