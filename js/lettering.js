// A sheet of dry transfer lettering (js/filmGrid.js): rubbed, its letters
// let go of the sheet and stay on the page once it's peeled off; the others
// go with it, and one half rubbed breaks. Where it's been rubbed is a
// canvas (map), which the shader reads (js/filmCore.js, moved()). Its
// caption says how much of it stayed.

import { layAgain, showHint } from './again.js';

const W = 204, H = 255;
const TIP = 15; // px, the burnisher's tip, on a sheet W wide
const PRESS = 0.17; // how hard it presses, each time it passes

export function createLettering(item) {
	const line = item.closest('.grid__figure').querySelector('[data-some]');
	const before = line.textContent;
	const map = document.createElement('canvas');
	map.width = W;
	map.height = H;
	const ctx = map.getContext('2d', { willReadFrequently: true });
	const tip = document.createElement('canvas');
	tip.width = tip.height = TIP * 2;
	const t = tip.getContext('2d');
	const soft = t.createRadialGradient(TIP, TIP, 0, TIP, TIP, TIP);
	soft.addColorStop(0, `rgb(255 255 255 / ${PRESS})`);
	soft.addColorStop(0.55, `rgb(255 255 255 / ${PRESS * 0.8})`);
	soft.addColorStop(1, 'rgb(255 255 255 / 0)');
	t.fillStyle = soft;
	t.fillRect(0, 0, TIP * 2, TIP * 2);

	const does = {
		map,
		version: 0, // of the map
		// rubbed from one point to another, in the item's coordinates
		rub([x0, y0], [x1, y1]) {
			const k = W / item.clientWidth;
			const n = Math.max(1, Math.ceil((Math.hypot(x1 - x0, y1 - y0) * k) / 3));
			for (let i = 1; i <= n; i++) ctx.drawImage(tip, (x0 + ((x1 - x0) * i) / n) * k - TIP, (y0 + ((y1 - y0) * i) / n) * k - TIP);
			does.version++;
		},
		// (from the keyboard: all of it)
		ready() {
			if (does.share() > 0) return;
			ctx.fillStyle = '#fff';
			ctx.fillRect(0, 0, W, H);
			does.version++;
		},
		// how much of the lettering has been rubbed down
		share() {
			const letters = document.createElement('canvas');
			letters.width = W;
			letters.height = H;
			const x = letters.getContext('2d');
			x.drawImage(item.querySelector('img'), 0, 0, W, H);
			const a = x.getImageData(0, 0, W, Math.round(H * 0.88)).data, b = ctx.getImageData(0, 0, W, Math.round(H * 0.88)).data;
			let all = 0, down = 0;
			for (let i = 0; i < a.length; i += 4) {
				if (a[i] < 130) continue;
				all++;
				if (b[i + 3] > 110) down++;
			}
			return all ? down / all : 0;
		},
		off() {
			const share = does.share();
			line.textContent = share < 0.015 ? 'Nothing stayed: rub it first' : share < 0.9 ? line.dataset.some : line.dataset.all;
			showHint(item);
		},
		bare(layBack, focused) {
			layAgain(item, {
				label: 'Take a new sheet',
				focused,
				press() {
					line.textContent = before;
					layBack();
				},
			});
		},
		// a new sheet is down: nothing rubbed on it yet
		down() {
			ctx.clearRect(0, 0, W, H);
			does.version++;
		},
	};
	return does;
}
