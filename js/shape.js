// A cut-out's outline from its picture (on a transparent background: a
// sticker, a postage stamp, a plaster): the picture drawn at
// its size, and its outline as a signed distance (px from the edge,
// negative inside) the shader reads (js/filmCore.js, uShape), plus the
// outline as a polygon round its middle.
//
// The distance is worked out from the picture's opacity, its antialiased
// edge giving it to a fraction of a pixel (as Mapbox's TinySDF does: a
// squared distance transform, Felzenszwalb & Huttenlocher).

const INF = 1e20;

// the squared distance transform along one row or column
function edt1d(grid, offset, stride, length, f, v, z) {
	v[0] = 0;
	z[0] = -INF;
	z[1] = INF;
	f[0] = grid[offset];
	for (let q = 1, k = 0, s = 0; q < length; q++) {
		f[q] = grid[offset + q * stride];
		const q2 = q * q;
		do {
			const r = v[k];
			s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2;
		} while (s <= z[k] && --k > -1);
		k++;
		v[k] = q;
		z[k] = s;
		z[k + 1] = INF;
	}
	for (let q = 0, k = 0; q < length; q++) {
		while (z[k + 1] < q) k++;
		const r = v[k];
		grid[offset + q * stride] = f[r] + (q - r) * (q - r);
	}
}

function edt(grid, w, h) {
	const n = Math.max(w, h);
	const f = new Float64Array(n), v = new Uint16Array(n), z = new Float64Array(n + 1);
	for (let x = 0; x < w; x++) edt1d(grid, x, w, h, f, v, z);
	for (let y = 0; y < h; y++) edt1d(grid, y * w, 1, w, f, v, z);
}

// A picture (anything drawImage takes, or a function drawing on a 2D
// context sized w × h) as a cut-out at w × h CSS px, at dpr:
// art (its canvas), sdf (the outline's texture: red the distance to ±8 px
// in 1/16 px, green to ±64 px in 1/2 px), d (the distances, CSS px, per
// device pixel), outline (a polygon, CSS px)
export function cutout(picture, w, h, dpr) {
	const W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
	const art = document.createElement('canvas');
	art.width = W;
	art.height = H;
	const ctx = art.getContext('2d', { willReadFrequently: true });
	if (typeof picture === 'function') {
		ctx.setTransform(W / w, 0, 0, H / h, 0, 0);
		picture(ctx);
		ctx.setTransform(1, 0, 0, 1, 0, 0);
	} else ctx.drawImage(picture, 0, 0, W, H);
	const alpha = ctx.getImageData(0, 0, W, H).data;
	const outer = new Float64Array(W * H), inner = new Float64Array(W * H);
	for (let i = 0; i < W * H; i++) {
		const a = alpha[i * 4 + 3] / 255;
		if (a >= 1) {
			outer[i] = 0;
			inner[i] = INF;
		} else if (a <= 0) {
			outer[i] = INF;
			inner[i] = 0;
		} else {
			const e = 0.5 - a;
			outer[i] = e > 0 ? e * e : 0;
			inner[i] = e < 0 ? e * e : 0;
		}
	}
	edt(outer, W, H);
	edt(inner, W, H);
	const d = new Float32Array(W * H);
	const sdf = document.createElement('canvas');
	sdf.width = W;
	sdf.height = H;
	const sctx = sdf.getContext('2d');
	const img = sctx.createImageData(W, H);
	const byte = (v) => Math.max(0, Math.min(255, Math.round(v)));
	for (let i = 0; i < W * H; i++) {
		const dist = (Math.sqrt(outer[i]) - Math.sqrt(inner[i])) / dpr;
		d[i] = dist;
		img.data[i * 4] = byte(128 + dist * 16);
		img.data[i * 4 + 1] = byte(128 + dist * 2);
		img.data[i * 4 + 3] = 255;
	}
	sctx.putImageData(img, 0, 0);

	// the outline: round the middle of what's opaque, its outermost edge at
	// each angle
	let cx = 0, cy = 0, total = 0;
	for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
		const a = alpha[(y * W + x) * 4 + 3];
		cx += x * a;
		cy += y * a;
		total += a;
	}
	cx = total ? cx / total / dpr : w / 2;
	cy = total ? cy / total / dpr : h / 2;
	const at = (x, y) => {
		const px = Math.round(x * dpr), py = Math.round(y * dpr);
		if (px < 0 || py < 0 || px >= W || py >= H) return INF;
		return d[py * W + px];
	};
	const outline = [];
	const reach = Math.hypot(w, h);
	for (let i = 0; i < 120; i++) {
		const a = (i / 120) * Math.PI * 2, ux = Math.cos(a), uy = Math.sin(a);
		let r = reach;
		while (r > 0 && at(cx + ux * r, cy + uy * r) > 0) r -= 1;
		outline.push([cx + ux * r, cy + uy * r]);
	}
	return { art, sdf, d, outline, centre: [cx, cy] };
}
