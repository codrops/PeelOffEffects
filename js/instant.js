// An instant picture (js/filmGrid.js): a print and its negative, developing
// face to face from when they're first seen, until the negative is peeled
// off. The print is as good as the wait was: too soon, pale and blue; as
// long as its sheet says (data-instant, in seconds), right; too late, dark
// and brown. Its caption counts the seconds, then says how it went.
//
// The print is a canvas behind the sheet, in the item, made from its photo
// (data-photo) as the sheet lifts (develop()); the negative, on the sheet's
// back, from the same photo (back()).

import { layAgain, showHint } from './again.js';

const W = 408, H = 510;
const BORDER = 17; // px of them, the print's white edge
const PAPER = [240, 236, 226];

const clamp = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => {
	const t = clamp((v - a) / (b - a));
	return t * t * (3 - 2 * t);
};
// Smooth noise, 0 to 1, its patches `size` px wide: the paste between the
// two sheets is never even
function patches(size, seed) {
	const cols = Math.ceil(W / size) + 2, rows = Math.ceil(H / size) + 2;
	const at = (i, j) => {
		const v = Math.sin(i * 12.9898 + j * 78.233 + seed * 37.7) * 43758.5453;
		return v - Math.floor(v);
	};
	const grid = Array.from({ length: cols * rows }, (_, n) => at(n % cols, Math.floor(n / cols)));
	return (x, y) => {
		const i = Math.floor(x / size), j = Math.floor(y / size);
		const u = smooth(0, 1, x / size - i), v = smooth(0, 1, y / size - j);
		const n = j * cols + i;
		return (grid[n] * (1 - u) + grid[n + 1] * u) * (1 - v) + (grid[n + cols] * (1 - u) + grid[n + cols + 1] * u) * v;
	};
}

const verdict = (k) => (k < 0.45 ? 'too soon' : k < 0.85 ? 'nearly' : k <= 1.7 ? 'just right' : k <= 4 ? 'late' : 'forgotten');
const seconds = (n) => `${n} second${n === 1 ? '' : 's'}`;

export function createInstant(item, index) {
	const line = item.closest('.grid__figure').querySelector('[data-clock]');
	const needs = Number(item.dataset.instant);
	const print = document.createElement('canvas');
	print.className = 'instant__print';
	print.width = W;
	print.height = H;
	print.setAttribute('role', 'img');
	print.setAttribute('aria-label', item.dataset.alt);
	item.append(print);
	const ctx = print.getContext('2d');

	const photo = new Image();
	photo.src = item.dataset.photo;
	let pixels = null; // the photo's, inside the border
	const loaded = photo.decode().then(() => {
		const c = document.createElement('canvas');
		c.width = W;
		c.height = H;
		const x = c.getContext('2d', { willReadFrequently: true });
		x.drawImage(photo, 0, 0, W, H);
		pixels = x.getImageData(0, 0, W, H).data;
		develop(0);
	});

	const coarse = patches(64, index + 1), fine = patches(9, index + 7);
	// (clouds of them, for how far along each part of it is, bent so that no
	// square shows)
	const middle = patches(31, index + 3), bend = patches(46, index + 5);
	const cloud = (x, y) => {
		const u = Math.min(W - 1, Math.max(0, x + 34 * (bend(x, y) - 0.5))), v = Math.min(H - 1, Math.max(0, y + 34 * (bend(W - 1 - x, y) - 0.5)));
		return 0.62 * coarse(u, v) + 0.38 * middle(u, v);
	};
	// how far a point is inside the picture's edge, px: a ragged edge, where
	// the paste stopped
	const inside = (x, y) => Math.min(x, y, W - 1 - x, H - 1 - y) - BORDER - 5 * (fine(x, y) - 0.5) - 4 * (coarse(x, y) - 0.5);

	// The print after k of the time it needs
	function develop(k) {
		if (!pixels) return;
		const out = ctx.createImageData(W, H), d = out.data;
		for (let y = 0, n = 0; y < H; y++) {
			for (let x = 0; x < W; x++, n += 4) {
				const edge = inside(x, y);
				const picture = clamp(edge + 0.5);
				let r = PAPER[0], g = PAPER[1], b = PAPER[2];
				if (picture > 0) {
					// (ahead in some patches, behind in others, and slower at the edges)
					const at = cloud(x, y);
					const kk = k * (1 + 0.42 * (at - 0.5)) * (0.8 + 0.2 * smooth(0, 40, edge));
					const up = smooth(0, 1, kk * 1.05);
					// (its dyes don't come at the same pace: the yellow last)
					const pr = up ** 0.85, pg = up ** 1.2, pb = up ** 1.9;
					let ir = PAPER[0] + (pixels[n] - PAPER[0]) * pr, ig = PAPER[1] + (pixels[n + 1] - PAPER[1]) * pg, ib = 246 + (pixels[n + 2] - 246) * pb;
					// too long: darker, more contrast, burnt towards brown
					const burnt = smooth(1.5, 6, kk);
					if (burnt > 0) {
						const grey = 0.3 * ir + 0.55 * ig + 0.15 * ib;
						ir = ir + (grey * 0.98 + 16 - ir) * burnt * 0.62;
						ig = ig + (grey * 0.7 + 3 - ig) * burnt * 0.66;
						ib = ib + (grey * 0.42 - ib) * burnt * 0.74;
						const dark = 1 - burnt * (0.1 + 0.42 * smooth(34, 0, edge) + 0.22 * smooth(0.4, 0.9, at));
						ir *= dark;
						ig *= dark;
						ib *= dark;
					}
					r += (ir - r) * picture;
					g += (ig - g) * picture;
					b += (ib - b) * picture;
				}
				d[n] = r;
				d[n + 1] = g;
				d[n + 2] = b;
				d[n + 3] = 255;
			}
		}
		ctx.putImageData(out, 0, 0);
	}

	// The clock: from when most of it is first in the window
	// (lifted, the air stops it: held, its age then; let go and stuck back
	// down, it goes on)
	let since = 0, held = 0, lifted = -1e4, ticking = 0;
	const age = () => (since ? (performance.now() - since) / 1000 : 0);
	const tick = () => {
		if (performance.now() - lifted > 300) line.textContent = `${Math.floor(age())} of ${seconds(needs)}`;
	};
	function begin() {
		since = performance.now();
		clearInterval(ticking);
		ticking = setInterval(tick, 200);
		tick();
	}
	const seen = new IntersectionObserver((entries) => {
		if (!entries.some((e) => e.isIntersecting)) return;
		seen.disconnect();
		begin();
	}, { threshold: 0.6 });
	seen.observe(item);

	function lift() {
		if (performance.now() - lifted > 300) {
			held = age();
			develop(held / needs);
		}
		lifted = performance.now();
	}

	return {
		// The negative, on the sheet's back
		back: () => loaded.then(() => {
			const c = document.createElement('canvas');
			c.width = W;
			c.height = H;
			const x = c.getContext('2d');
			const out = x.createImageData(W, H), d = out.data;
			for (let j = 0, n = 0; j < H; j++) {
				for (let i = 0; i < W; i++, n += 4) {
					const on = clamp(inside(i, j) + 0.5), paste = 0.86 + 0.28 * (coarse(i, j) - 0.5) + 0.2 * (fine(i, j) - 0.5);
					const v = [255 - pixels[n], 255 - pixels[n + 1], 255 - pixels[n + 2]];
					const edge = [58, 44, 36];
					[v[0] * 0.62 + 46, v[1] * 0.45 + 24, v[2] * 0.36 + 22].forEach((c, q) => (d[n + q] = (edge[q] + (c - edge[q]) * on) * paste));
					d[n + 3] = 255;
				}
			}
			x.putImageData(out, 0, 0);
			return c;
		}),
		pull: lift,
		off() {
			lift();
			clearInterval(ticking);
			line.textContent = `${seconds(Math.floor(held))}, ${verdict(held / needs)}`;
			showHint(item);
		},
		bare(layBack, focused) {
			layAgain(item, {
				label: 'Take another',
				focused,
				press() {
					begin();
					layBack();
				},
			});
		},
	};
}
