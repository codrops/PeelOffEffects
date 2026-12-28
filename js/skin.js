// The skin under the plasters: a close-up of skin
// and its hairs, only where each plaster is (its picture's outline), on a
// canvas behind it (.plaster__skin), drawn with WebGL in the grid's own
// context (js/filmGrid.js) and copied there, only when it changes.
//
// The skin is drawn by a shader (SKIN): its colour, blotchy with melanin and
// blood, freckles, faint veins, the fine lines it's crossed by (two layers of
// cells), lit as the films are, its shadows reddened by the light scattered
// under it, its sheen. Each hair is a thin ribbon, lit along its length
// (HAIR), its shadow on the skin under it. From the plaster's map
// (data-skin-map: where it stuck, its pad, what it pressed into the skin)
// and its wound (data-skin-wound), drawn over the skin under it.
//
// Hairs lying under where it stuck are glued to it. As it peels, what's
// glued goes with it (the fold's own geometry, js/filmCore.js), and a
// hair's free length from its root to the first point glued is pulled
// taut, drawing the skin up at its root (a tent); past what it can take,
// it's plucked, root and all, and goes with the plaster, a red dot coming
// up where it was. A hair once lifted with it is the plaster's: let go, or
// laid back, the plaster takes it with it rather than laying it back on
// the skin. At the peel line, the skin still held is drawn up with it.
// Once the plaster's off, where it stuck reddens.

import { VERTEX, createProgram } from './filmCore.js';

// The scene, mm across (a plaster 72 mm long fits it)
const SCENE = 67;
// How far a hair can draw the skin up before it gives (px)
const TENT = 4.5;
// The skins (data-skin on the item): its colour and its hairs' (terminal
// hairs and the fine vellus ones, per cm², how long in mm, how thick, the
// way they lie, how much that varies, how curly), how freckled it is, how
// much its veins show, how much it reddens
const SKINS = {
	light: { tone: '#d8b29c', hair: '#4b3121', terminal: 8, length: [6, 12], width: 0.07, flow: 1.75, spread: 0.45, curl: 0.7, vellus: 8, freckles: 0.55, veins: 0.7, red: 0.9, seed: 3 },
	deep: { tone: '#6a4634', hair: '#140d0a', terminal: 7, length: [4, 8], width: 0.08, flow: 2.05, spread: 0.7, curl: 1.6, vellus: 3, freckles: 0, veins: 0, red: 0.4, seed: 7 },
	fair: { tone: '#e8c7b3', hair: '#b8946c', terminal: 1, length: [3, 6], width: 0.04, flow: 1.3, spread: 0.6, curl: 0.6, vellus: 26, freckles: 0.9, veins: 0.45, red: 1, seed: 11 },
	tan: { tone: '#a87457', hair: '#24170f', terminal: 11, length: [8, 15], width: 0.08, flow: 1.6, spread: 0.35, curl: 0.8, vellus: 5, freckles: 0.1, veins: 0.15, red: 0.6, seed: 13 },
	olive: { tone: '#c49a7b', hair: '#5a3b26', terminal: 5, length: [5, 10], width: 0.06, flow: 1.25, spread: 0.5, curl: 0.7, vellus: 10, freckles: 0.25, veins: 0.4, red: 0.75, seed: 17 },
};
// A hair's states
const REST = 0, PULLED = 1, PLUCKED = 2, GONE = 3;
// What each hair vertex holds: its middle line (x, y), across it (x, y),
// its side (-1, 1), its half width, how far along it (0 to 1; -1 its root's
// sheath), its height, its rise, its place in the state texture
const STRIDE = 11;

const SKIN = /* glsl */ `
precision highp float;
uniform vec2 uSize;      // the canvas, CSS px
uniform float uDpr;
uniform vec2 uItem;      // the scene, CSS px (drawn at the canvas's top left)
uniform float uMm;       // px per mm
uniform vec3 uTone;
uniform float uSeed;
uniform float uFreckles, uVeins, uRed;
uniform vec2 uArm;       // the way the limb runs (its hairs lie along it)
uniform vec2 uT, uD;     // the plaster's fold: its tip and the way it's pulled,
uniform float uF, uR;    // the fold and the curl's radius
uniform float uPull;     // 0..1, how hard it's pulled: the skin drawn up at the peel line
uniform float uRedden;   // 0..1, where it stuck, reddening
uniform vec2 uEye;
uniform float uDist;
uniform sampler2D uMarks; // R red at plucked hairs, G skin drawn up by a hair (8 px), B follicles
uniform sampler2D uMap;   // R where it stuck, G its pad, B what it pressed into the skin (0.5 none)
uniform sampler2D uWound; // the wound and the glue's dirt, premultiplied

const vec3 LIGHT = vec3(-0.38, -0.62, 0.68);

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float vnoise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
	float a = 0.5, s = 0.0;
	for (int i = 0; i < 5; i++) {
		s += a * vnoise(p);
		p = p * 2.03 + 17.0;
		a *= 0.5;
	}
	return s / 0.97;
}
// how near a cell's edge (Voronoi, F2 - F1)
float cells(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	float d1 = 8.0, d2 = 8.0;
	for (int y = -1; y <= 1; y++) {
		for (int x = -1; x <= 1; x++) {
			vec2 g = vec2(float(x), float(y));
			vec2 r = g + hash2(i + g) - f;
			float d = dot(r, r);
			if (d < d1) {
				d2 = d1;
				d1 = d;
			} else if (d < d2) d2 = d;
		}
	}
	return sqrt(d2) - sqrt(d1);
}

// The skin's lines at m (mm): a coarse web drawn out on the slant, a fine one
float lines(vec2 m) {
	vec2 a = mat2(0.8, 0.6, -0.6, 0.8) * m;
	float f1 = 1.0 - smoothstep(0.0, 0.22, cells(a * vec2(1.0, 1.8) / 1.1 + uSeed));
	float f2 = 1.0 - smoothstep(0.0, 0.25, cells(m / 0.55 + uSeed * 1.7 + 30.0));
	return f1 + 0.25 * f2;
}

// The skin drawn up at the peel line where the plaster still holds it (px),
// flat under the curl, falling away behind it
float drawnUp(vec2 p) {
	if (uF < -1e4 || uPull < 0.001) return 0.0;
	float behind = uF - dot(p - uT, uD);
	if (behind < 0.0) return 0.0;
	float sig = 0.25 * uR + 4.0;
	float fall = max(behind - 0.8 * uR, 0.0);
	if (fall > 6.0 * sig) return 0.0;
	// (how much it holds along the peel line, softened, so the skin
	// rises and falls away smoothly at its sides)
	vec2 front = p + behind * uD, side = vec2(-uD.y, uD.x);
	float holds = 0.0;
	for (int i = -3; i <= 3; i++) holds += texture2D(uMap, (front + side * float(i) * 3.0) / uItem).r;
	holds = smoothstep(0.0, 1.0, holds / 7.0);
	return 9.0 * uPull * holds * exp(-fall / sig);
}

// The surface's height at p (px), and where on the skin that is (drawn up,
// it's stretched towards the peel line)
float height(vec2 p, out vec2 q, out float furrow, out float up) {
	up = drawnUp(p);
	q = p - uD * up * 0.8;
	vec2 m = q / uMm;
	furrow = lines(m);
	vec2 uv = p / uItem;
	float h = -0.1 * furrow + 0.25 * (fbm(m * 0.6 + 11.0) - 0.5);
	h += (texture2D(uMap, uv).b - 0.5) * 2.5;
	h += texture2D(uMarks, uv).g * 8.0;
	return h + up;
}

void main() {
	vec2 p = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
	vec2 uv = p / uItem;
	vec2 q, qx, qy;
	float furrow, fx, fy, up, ux, uy;
	float e = 0.5;
	float h = height(p, q, furrow, up);
	float hx = height(p + vec2(e, 0.0), qx, fx, ux);
	float hy = height(p + vec2(0.0, e), qy, fy, uy);
	vec3 n = normalize(vec3(-(hx - h) / e, -(hy - h) / e, 1.0));
	// the limb's roundness, across the way its hairs lie
	vec2 across = vec2(-uArm.y, uArm.x);
	float k = dot(uv - 0.5, across);
	n = normalize(n + vec3(across * k * 0.9, 0.0));
	vec4 map = texture2D(uMap, uv);
	vec4 marks = texture2D(uMarks, uv);
	vec2 m = q / uMm;

	// Its colour: blotchy with melanin, rosier where the blood's nearer
	vec3 c = uTone;
	c *= 1.0 + 0.16 * (fbm(m * 0.3 + uSeed) - 0.5) + 0.06 * (fbm(m * 1.6 + 7.0 + uSeed) - 0.5);
	c = mix(c, c * vec3(1.04, 0.92, 0.92), uRed * 0.35 * smoothstep(0.45, 0.85, fbm(m * 0.5 + 31.0 + uSeed)));
	// faint veins under it
	float vein = 1.0 - smoothstep(0.0, 0.04, abs(fbm(m * vec2(0.08, 0.15) + 3.0 + uSeed) - 0.5));
	c = mix(c, c * vec3(0.86, 0.93, 1.03), uVeins * 0.3 * vein);
	// freckles
	vec2 cell = floor(m / 2.2);
	float fr = length(m / 2.2 - cell - hash2(cell + 5.0)) * 2.2;
	float size = 0.15 + 0.45 * hash(cell + 9.0);
	float freckle = step(1.0 - 0.35 * uFreckles, hash(cell + 2.0)) * (1.0 - smoothstep(size * 0.5, size, fr));
	c = mix(c, c * vec3(0.8, 0.68, 0.6), 0.55 * freckle);
	// its lines, darker and a little redder
	c *= 1.0 - 0.05 * furrow;
	c = mix(c, c * vec3(1.02, 0.94, 0.92), 0.25 * furrow);
	// under the pad, paler for being covered
	c = mix(c, mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))), 0.3) * 1.06, 0.5 * map.g);
	// the follicles
	c *= 1.0 - 0.3 * marks.b;
	// reddened where hairs were plucked, and where it stuck once it's off
	float red = clamp(marks.r + uRedden * map.r * 0.5, 0.0, 1.0) * uRed;
	c = mix(c, c * vec3(1.12, 0.74, 0.72), red);
	// drawn up: stretched, paler
	c = mix(c, c * 1.07 + 0.015, clamp(up / 7.0, 0.0, 1.0) * 0.45);
	// the wound, and the glue's dirt along its edge
	vec4 w = texture2D(uWound, uv);
	c = c * (1.0 - w.a) + w.rgb;

	// Lit as the films are: wrapped round, the light scattered under the
	// skin reddening its shadows; its sheen broad, and sharp where its
	// surface turns to the light (where the glue was, a little glossier)
	vec3 L = normalize(LIGHT);
	vec3 V = normalize(vec3(uEye - p, uDist));
	float ndl = dot(n, L);
	float wrapped = max(0.0, (ndl + 0.35) / 1.35);
	vec3 col = c * (0.32 + 0.82 * wrapped);
	col += c * vec3(0.45, 0.12, 0.07) * (wrapped - max(ndl, 0.0)) * 1.4;
	vec3 H = normalize(L + V);
	float ndh = max(dot(n, H), 0.0);
	float oil = smoothstep(0.4, 0.8, fbm(m * 0.5 + 50.0)) + 0.6 * map.r * uRedden;
	col += vec3(1.0, 0.97, 0.94) * ((0.07 + 0.05 * oil) * pow(ndh, 10.0) + (0.04 + 0.1 * oil) * pow(ndh, 60.0));
	// the lamp falling off, and the limb turning away from it at its sides
	col *= (1.05 - 0.12 * length(uv - vec2(0.25, 0.2))) * (1.0 - 0.5 * k * k);
	float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
	gl_FragColor = vec4(col + noise / 255.0, 1.0);
}
`;

const HAIR_VERTEX = /* glsl */ `
attribute vec2 aC;
attribute vec2 aN;
attribute float aSide;
attribute vec4 aH;   // half width, along, height, rise
attribute vec2 aIdx; // in the state texture (x < 0: none)
uniform vec2 uSize;
uniform float uDpr;
uniform vec2 uOrigin;
uniform float uShadow; // 1: its shadow on the skin, cast by the light, softer the higher it is
varying vec4 vH;
varying float vAcross;
varying vec3 vTan;
varying vec2 vIdx;
void main() {
	float spread = 1.0 + uShadow * (1.2 + aH.z * 0.35);
	float half_ = (max(aH.x, 0.5 / uDpr) + 1.0 / uDpr) * spread;
	vec2 pos = uOrigin + aC + uShadow * vec2(0.56, 0.91) * aH.z + aN * aSide * half_;
	vAcross = aSide * half_;
	vH = vec4(aH.x * spread, aH.y, aH.z, spread);
	vTan = vec3(vec2(aN.y, -aN.x) * sqrt(max(0.0, 1.0 - aH.w * aH.w)), aH.w);
	vIdx = aIdx;
	vec2 clip = pos / uSize * 2.0 - 1.0;
	gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}
`;

const HAIR_FRAGMENT = /* glsl */ `
precision highp float;
uniform float uDpr;
uniform float uShadow;
uniform vec3 uHair;
uniform sampler2D uState;
varying vec4 vH;
varying float vAcross;
varying vec3 vTan;
varying vec2 vIdx;
void main() {
	// (drawn on its own while it moves)
	if (vIdx.x >= 0.0 && texture2D(uState, vIdx).r > 0.5) discard;
	float w = vH.x * uDpr, d = abs(vAcross) * uDpr;
	float t = vH.y;
	if (uShadow > 0.5) {
		float a = (1.0 - smoothstep(0.0, max(w, 0.5) + 1.0, d)) * min(1.0, vH.x / vH.w * uDpr * 1.6) * 0.16 / vH.w;
		gl_FragColor = vec4(0.0, 0.0, 0.0, a * (1.0 - 0.5 * smoothstep(0.6, 1.0, t)));
		return;
	}
	float a = clamp(max(w, 0.5) + 0.5 - d, 0.0, 1.0) * min(1.0, w / 0.5);
	// lit along its length (Kajiya-Kay): a broad light, a sharp glint
	vec3 T = normalize(vTan);
	vec3 L = normalize(vec3(-0.38, -0.62, 0.68));
	vec3 Hh = normalize(L + vec3(0.0, 0.0, 1.0));
	float tl = dot(T, L), th = dot(T, Hh);
	float diff = sqrt(max(0.0, 1.0 - tl * tl));
	float spec = pow(sqrt(max(0.0, 1.0 - th * th)), 60.0);
	vec3 c = uHair * (0.45 + 0.7 * diff) + vec3(1.0, 0.95, 0.88) * spec * 0.3 + uHair * spec * 0.8;
	// a hair lets some light through; finer and paler to its tip
	a *= 0.85 * (1.0 - 0.7 * smoothstep(0.45, 1.0, t));
	c = mix(c, c * 1.6 + 0.05, smoothstep(0.5, 1.0, t) * 0.5);
	// a plucked one's root sheath: whitish, translucent
	if (t < 0.0) {
		c = vec3(0.93, 0.89, 0.83);
		a *= 0.75;
	}
	gl_FragColor = vec4(c * a, a);
}
`;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
function random(seed) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
function noise2(x, y) {
	const h = (i, j) => {
		const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
		return s - Math.floor(s);
	};
	const ix = Math.floor(x), iy = Math.floor(y);
	let fx = x - ix, fy = y - iy;
	fx = fx * fx * (3 - 2 * fx);
	fy = fy * fy * (3 - 2 * fy);
	return mix(mix(h(ix, iy), h(ix + 1, iy), fx), mix(h(ix, iy + 1), h(ix + 1, iy + 1), fx), fy);
}

// The pictures each skin needs, loaded with the page's (the grid waits for
// them): its plaster's map and its wound
const loads = new WeakMap();
export function preloadSkin(item) {
	const map = new Image(), wound = new Image();
	map.src = item.dataset.skinMap;
	wound.src = item.dataset.skinWound;
	const ready = Promise.all([map.decode(), wound.decode()]).then(() => true, () => false);
	loads.set(item, { map, wound, ready });
	return ready;
}

// The skins in the grid's GL context. prepare(w, h): the big canvas at least
// that big (device px), cleared; restore(): the films' program back as it
// was; dpr(), dist(): the grid's
export function createSkins(gl, canvas, { prepare, restore, dpr, dist, reduced }) {
	const skinProgram = createProgram(gl, VERTEX, SKIN);
	const hairProgram = createProgram(gl, HAIR_VERTEX, HAIR_FRAGMENT);
	const uniforms = (program, names) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)]));
	const su = uniforms(skinProgram, ['uSize', 'uDpr', 'uItem', 'uMm', 'uTone', 'uSeed', 'uFreckles', 'uVeins', 'uRed', 'uArm', 'uT', 'uD', 'uF', 'uR', 'uPull', 'uRedden', 'uEye', 'uDist', 'uMarks', 'uMap', 'uWound']);
	const hu = uniforms(hairProgram, ['uSize', 'uDpr', 'uOrigin', 'uShadow', 'uHair', 'uState']);
	const sPos = gl.getAttribLocation(skinProgram, 'aPos');
	const attrs = ['aC', 'aN', 'aSide', 'aH', 'aIdx'].map((n) => gl.getAttribLocation(hairProgram, n));
	const SIZES = [2, 2, 1, 4, 2];
	const triangle = gl.createBuffer();
	gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
	// (units 5 to 7: the films' use 0 to 4)
	const texture = (unit) => {
		const t = gl.createTexture();
		gl.activeTexture(gl.TEXTURE0 + unit);
		gl.bindTexture(gl.TEXTURE_2D, t);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
		return t;
	};
	const upload = (unit, t, source) => {
		gl.activeTexture(gl.TEXTURE0 + unit);
		gl.bindTexture(gl.TEXTURE_2D, t);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
	};
	const hairAttributes = (buffer) => {
		gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
		let offset = 0;
		attrs.forEach((a, i) => {
			if (a < 0) return void (offset += SIZES[i] * 4);
			gl.enableVertexAttribArray(a);
			gl.vertexAttribPointer(a, SIZES[i], gl.FLOAT, false, STRIDE * 4, offset);
			offset += SIZES[i] * 4;
		});
	};
	const hairsDone = () => attrs.forEach((a) => a >= 0 && gl.disableVertexAttribArray(a));

	// A hair's ribbon, its points [x, y, z] (px), into out from at (floats):
	// its width tapering to its tip, its points' normals mitred
	function ribbon(out, at, pts, hw, idx, t0 = 0, t1 = 1, side = null) {
		const n = pts.length;
		if (n < 2) return at;
		const normals = [];
		for (let i = 0; i < n; i++) {
			const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
			let dx = b[0] - a[0], dy = b[1] - a[1];
			const l = Math.hypot(dx, dy) || 1;
			normals.push([-dy / l, dx / l]);
		}
		const vert = (i, s, t) => {
			const p = pts[i], q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)];
			const d3 = Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]) || 1;
			out[at++] = p[0];
			out[at++] = p[1];
			out[at++] = normals[i][0];
			out[at++] = normals[i][1];
			out[at++] = s;
			out[at++] = hw * (1 - 0.65 * Math.max(t, 0));
			out[at++] = t;
			out[at++] = p[2];
			out[at++] = (q[2] - o[2]) / d3;
			out[at++] = idx[0];
			out[at++] = idx[1];
		};
		for (let i = 0; i < n - 1; i++) {
			// (side: which segments to take, by their height: the skin's, or above it)
			if (side !== null && ((pts[i][2] + pts[i + 1][2]) / 2 > 0.6) !== side) continue;
			const ta = t0 + ((t1 - t0) * i) / (n - 1), tb = t0 + ((t1 - t0) * (i + 1)) / (n - 1);
			vert(i, -1, ta);
			vert(i, 1, ta);
			vert(i + 1, -1, tb);
			vert(i + 1, -1, tb);
			vert(i, 1, ta);
			vert(i + 1, 1, tb);
		}
		return at;
	}

	function add(item) {
		const { map, wound, ready } = loads.get(item) ?? {};
		const preset = SKINS[item.dataset.skin] ?? SKINS.light;
		const el = document.createElement('canvas');
		el.className = 'plaster__skin';
		el.setAttribute('aria-hidden', 'true');
		item.prepend(el);
		const ctx = el.getContext('2d');
		const plaster = item.querySelector('img');
		const tone = hex(preset.tone), hair = hex(preset.hair);
		const marksTex = texture(5), mapTex = texture(6), woundTex = texture(7), stateTex = texture(5);
		const staticBuffer = gl.createBuffer(), skinBuffer = gl.createBuffer(), topBuffer = gl.createBuffer();
		let loaded = false, glue = null, GW = 0, GH = 0;
		let pending = null; // placed before its pictures were in
		ready?.then((ok) => {
			if (!ok) return;
			upload(6, mapTex, map);
			upload(7, woundTex, wound);
			// where it stuck, to read here too
			const c = document.createElement('canvas');
			GW = c.width = map.naturalWidth;
			GH = c.height = map.naturalHeight;
			const g = c.getContext('2d', { willReadFrequently: true });
			g.drawImage(map, 0, 0);
			glue = g.getImageData(0, 0, GW, GH).data;
			loaded = true;
			skin.key = '';
			if (pending) place(...pending);
		});

		const skin = {
			el,
			version: 0,
			key: '',
			w: 0,
			h: 0,
			hairs: [],
			glued: [], // the hairs glued to it
			marks: document.createElement('canvas'), // its texture's picture
			follicles: document.createElement('canvas'),
			state: null, // a byte per hair, drawn on its own (1) or with the rest (0)
			stateW: 64,
			stateH: 1,
			staticCount: 0,
			skinFloats: null,
			topFloats: null,
			skinCount: 0,
			topCount: 0,
			pull: 0,
			busyUntil: 0,
			doneAt: 0,
			fold: null,
			place,
			frame,
			drawSkin,
			drawTop,
		};

		// where it stuck, at a point (px)
		const stuck = (x, y) => {
			if (!glue) return 0;
			const gx = Math.floor((x / skin.w) * GW), gy = Math.floor((y / skin.h) * GH);
			if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) return 0;
			return glue[(gy * GW + gx) * 4] / 255;
		};

		// A point of the plaster (px) where the fold has it now: [x, y, height]
		// (js/filmCore.js's FRAGMENT, its curl and its flap, the other way
		// round)
		function lay(x, y, fold) {
			const { tip, dir, f, r } = fold;
			const u = (x - tip[0]) * dir[0] + (y - tip[1]) * dir[1];
			if (f < -1e4 || u >= f) return [x, y, 0];
			const v = -(x - tip[0]) * dir[1] + (y - tip[1]) * dir[0];
			const a = f - u;
			let us, z;
			if (a <= Math.PI * r) {
				us = f - r * Math.sin(a / r);
				z = r * (1 - Math.cos(a / r));
			} else {
				us = 2 * f - Math.PI * r - u;
				z = 2 * r;
			}
			return [tip[0] + us * dir[0] - v * dir[1], tip[1] + us * dir[1] + v * dir[0], z];
		}
		const lifted = (x, y, fold) => fold.f > -1e4 && (x - fold.tip[0]) * fold.dir[0] + (y - fold.tip[1]) * fold.dir[1] < fold.f;

		// Its hairs, for the scene at w × h px, with nothing glued that the
		// plaster's corner lifts at rest (fold)
		function place(w, h, rest) {
			if (!w || !h) return;
			if (!loaded) return void (pending = [w, h, rest]);
			pending = null;
			// (the same size: its hairs as they are)
			if (w === skin.w && h === skin.h) return;
			grow(w, h);
			for (const hr of skin.hairs) {
				hr.glued = hr.pts.map(([x, y], k) => k > 0 && stuck(x, y) > 0.5 && !lifted(x, y, rest));
				hr.kg = hr.glued.indexOf(true);
				hr.free = 0;
				for (let k = 1; k <= Math.max(hr.kg, 0); k++) hr.free += Math.hypot(hr.pts[k][0] - hr.pts[k - 1][0], hr.pts[k][1] - hr.pts[k - 1][1]);
				hr.state = REST;
				hr.tent = 0;
				hr.taken = false; // lifted with the plaster: it's the plaster's
				hr.peak = 0; // how high its first point glued has been lifted
			}
			skin.glued = skin.hairs.filter((hr) => hr.kg > 0);
			skin.state.fill(0);
			upload(5, stateTex, new ImageData(new Uint8ClampedArray(skin.state.buffer), skin.stateW, skin.stateH));
			skin.key = '';
		}

		function grow(w, h) {
			skin.w = w;
			skin.h = h;
			const mm = w / SCENE;
			const rnd = random(preset.seed * 7919);
			const area = (w / mm / 10) * (h / mm / 10); // cm²
			const hairs = [];
			const flow = (x, y) => preset.flow + preset.spread * 2 * (noise2(x / (w * 0.35) + preset.seed, y / (w * 0.35)) - 0.5);
			for (const vellus of [false, true]) {
				const count = Math.round(area * (vellus ? preset.vellus : preset.terminal));
				for (let i = 0; i < count; i++) {
					const lenMm = vellus ? 0.8 + 2.2 * rnd() : mix(preset.length[0], preset.length[1], rnd() ** 1.3);
					const L = lenMm * mm;
					// (roots from past the edges too, so hairs cross into it)
					const x = -L * 0.6 + rnd() * (w + L * 1.2), y = -L * 0.6 + rnd() * (h + L * 1.2);
					const segs = vellus ? 3 : 6;
					let ang = flow(x, y) + (rnd() - 0.5) * (vellus ? 1.4 : 0.7);
					// (each bent its own way, more towards its tip)
					const turn = ((rnd() - 0.5) * 2 * preset.curl) / segs;
					const pts = [[x, y, 0]];
					let s = 0;
					for (let k = 1; k <= segs; k++) {
						ang += turn * (0.5 + k / segs) + (rnd() - 0.5) * 0.1 * (1 + preset.curl);
						const p = pts[k - 1];
						s += L / segs;
						// (rising from its follicle, then lying on the skin)
						pts.push([p[0] + Math.cos(ang) * (L / segs), p[1] + Math.sin(ang) * (L / segs), Math.min(s * 0.25, 0.35)]);
					}
					const hw = Math.max((preset.width * (vellus ? 0.45 : 0.8 + 0.4 * rnd()) * mm) / 2, vellus ? 0.1 : 0.16);
					hairs.push({
						pts,
						hw,
						vellus,
						ripT: (vellus ? 0.8 : 1.4) + rnd() * (vellus ? 1.5 : 3.5),
						q: pts.map((p) => p.slice()),
						state: REST,
						tent: 0,
						at: 0,
					});
				}
			}
			skin.hairs = hairs;
			const W = skin.stateW, H = Math.ceil(hairs.length / W);
			skin.stateH = H;
			skin.state = new Uint8Array(W * H * 4);
			hairs.forEach((hr, i) => {
				hr.i = i;
				hr.idx = [((i % W) + 0.5) / W, (Math.floor(i / W) + 0.5) / H];
			});
			// the hairs as they lie, drawn together: vellus ones lighter
			const floats = new Float32Array(hairs.reduce((n, hr) => n + (hr.pts.length - 1) * 6 * STRIDE, 0));
			let at = 0;
			for (const hr of hairs) at = ribbon(floats, at, hr.pts, hr.hw, hr.idx);
			skin.staticCount = at / STRIDE;
			gl.bindBuffer(gl.ARRAY_BUFFER, staticBuffer);
			gl.bufferData(gl.ARRAY_BUFFER, floats, gl.STATIC_DRAW);
			// the follicles, as the marks' blue
			for (const c of [skin.marks, skin.follicles]) {
				c.width = Math.ceil(w);
				c.height = Math.ceil(h);
			}
			const f = skin.follicles.getContext('2d');
			f.fillStyle = '#000';
			f.fillRect(0, 0, w, h);
			f.globalCompositeOperation = 'lighter';
			f.fillStyle = 'rgb(0, 0, 150)';
			for (const hr of hairs) {
				if (hr.vellus) continue;
				f.beginPath();
				f.arc(hr.pts[0][0], hr.pts[0][1], 0.75, 0, Math.PI * 2);
				f.fill();
			}
			const max = hairs.length * 8 * 6 * STRIDE + 64;
			skin.skinFloats = new Float32Array(max);
			skin.topFloats = new Float32Array(max);
			el.width = Math.round(w * dpr());
			el.height = Math.round(h * dpr());
		}

		// A frame: the hairs pulled by the plaster as its fold has it now
		// (tip, dir, f, r), whether it's pulled (pulling: taken or thrown;
		// nothing moves for a pointer only passing over it), and whether
		// it's gone. True if the skin's to be drawn again.
		function frame({ tip, dir, f, r, pulling, done, now, dt }) {
			if (!loaded || !skin.w) return false;
			const fold = { tip, dir, f, r };
			const goal = pulling && !done ? 1 : 0;
			skin.pull += (goal - skin.pull) * (1 - Math.exp(-dt / 0.08));
			if (Math.abs(goal - skin.pull) < 0.002) skin.pull = goal;
			if (done && !skin.doneAt) {
				skin.doneAt = now;
				// what was still glued goes with it, plucked
				for (const hr of skin.glued) {
					if (hr.state === REST || hr.state === PULLED) hr.at = reduced ? now - 1e4 : now;
					hr.state = GONE;
				}
			}
			const key = done ? 'done' : `${f.toFixed(2)} ${r.toFixed(2)} ${tip[0].toFixed(1)} ${tip[1].toFixed(1)} ${dir[0].toFixed(4)} ${dir[1].toFixed(4)} ${skin.pull.toFixed(3)}`;
			let busy = key !== skin.key || now < skin.busyUntil;
			skin.key = key;
			skin.fold = fold;
			if (!busy) return false;

			let skinAt = 0, topAt = 0, changed = false;
			const tents = [], reds = [];
			for (const hr of skin.glued) {
				let hidden = 1;
				const q = hr.state === REST || hr.state === PULLED ? pull(hr, fold, pulling, now) : null;
				if (hr.state === PLUCKED && done) hr.state = GONE;
				if (hr.state === PLUCKED) {
					// with the plaster: all of it where it's stuck to it, its
					// root's sheath with it
					const pts = hr.pts.map(([x, y]) => lay(x, y, fold));
					const root = hr.pts[0], next = hr.pts[1];
					const l = Math.hypot(next[0] - root[0], next[1] - root[1]) || 1;
					const sheath = [lay(root[0] - ((next[0] - root[0]) / l) * 0.9, root[1] - ((next[1] - root[1]) / l) * 0.9, fold), pts[0]];
					skinAt = ribbon(skin.skinFloats, skinAt, pts, hr.hw, [-1, -1], 0, 1, false);
					topAt = ribbon(skin.topFloats, topAt, pts, hr.hw, [-1, -1], 0, 1, true);
					topAt = ribbon(skin.topFloats, topAt, sheath, hr.hw * 1.7, [-1, -1], -1, -1, true);
					hr.tent *= Math.exp(-dt * 25);
				} else if (hr.state === PULLED) {
					skinAt = ribbon(skin.skinFloats, skinAt, q, hr.hw, [-1, -1], 0, 1, false);
					topAt = ribbon(skin.topFloats, topAt, q, hr.hw, [-1, -1], 0, 1, true);
				} else if (hr.state === REST) hidden = 0;
				if (skin.state[hr.i * 4] !== hidden * 255) {
					skin.state[hr.i * 4] = hidden * 255;
					changed = true;
				}
				if (hr.tent > 0.02) tents.push(hr);
				if (hr.state === GONE || hr.state === PLUCKED) reds.push(hr);
			}
			if (changed) upload(5, stateTex, new ImageData(new Uint8ClampedArray(skin.state.buffer), skin.stateW, skin.stateH));
			skin.skinCount = skinAt / STRIDE;
			skin.topCount = topAt / STRIDE;
			gl.bindBuffer(gl.ARRAY_BUFFER, skinBuffer);
			gl.bufferData(gl.ARRAY_BUFFER, skin.skinFloats.subarray(0, skinAt), gl.DYNAMIC_DRAW);
			gl.bindBuffer(gl.ARRAY_BUFFER, topBuffer);
			gl.bufferData(gl.ARRAY_BUFFER, skin.topFloats.subarray(0, topAt), gl.DYNAMIC_DRAW);

			// the marks: follicles, a red dot coming up where each hair was
			// plucked, the skin drawn up where each is pulled
			const m = skin.marks.getContext('2d');
			m.globalCompositeOperation = 'copy';
			m.drawImage(skin.follicles, 0, 0);
			m.globalCompositeOperation = 'lighter';
			for (const hr of reds) {
				const k = reduced ? 1 : clamp01((now - hr.at) / 900);
				if (k < 1) skin.busyUntil = Math.max(skin.busyUntil, now + 50);
				const s = hr.vellus ? 0.45 : 1;
				dot(m, hr.pts[0], 5, `rgb(${Math.round(30 * k * s)}, 0, 0)`);
				dot(m, hr.pts[0], 1.7, `rgb(${Math.round(150 * k * s)}, 0, 0)`);
			}
			for (const hr of tents) {
				dot(m, hr.pts[0], 2.5 + hr.tent * 0.8, `rgb(0, ${Math.round((hr.tent / 8) * 255)}, 0)`);
				if (hr.state !== PULLED) skin.busyUntil = Math.max(skin.busyUntil, now + 50);
			}
			upload(5, marksTex, skin.marks);
			// where it stuck, reddening once it's off
			if (done && !reduced && now - skin.doneAt < 2800) skin.busyUntil = Math.max(skin.busyUntil, now + 50);
			skin.redden = done ? (reduced ? 1 : 1 - (1 - clamp01((now - skin.doneAt) / 2600)) ** 2) : 0.15 * skin.pull;
			skin.version++;
			return true;
		}
		// a soft round mark, added
		function dot(m, [x, y], r, colour) {
			const g = m.createRadialGradient(x, y, 0, x, y, r);
			g.addColorStop(0, colour);
			g.addColorStop(1, 'rgb(0, 0, 0)');
			m.fillStyle = g;
			m.fillRect(x - r, y - r, 2 * r, 2 * r);
		}

		// A glued hair as the fold has it: what's glued where the plaster has
		// it, its free length from its root to the first point glued pulled
		// taut once that's lifted, the skin drawn up at its root; past what it
		// takes (taken or thrown), plucked. Once that point's been lifted with
		// it, it's the plaster's: let go, or the plaster laid back, it's
		// plucked then, rather than laid back on the skin.
		function pull(hr, fold, pulling, now) {
			const { pts, kg } = hr;
			const q = pts.map(([x, y, z], k) => (k >= kg ? lay(x, y, fold) : [x, y, z]));
			for (let k = kg; k < pts.length; k++) if (q[k][2] < 0.01) q[k][2] = pts[k][2];
			const any = q.some((p, k) => k >= kg && p[2] > pts[k][2] + 0.01);
			const A = q[kg];
			if (hr.taken && (!pulling || A[2] < hr.peak - 0.3)) {
				hr.state = PLUCKED;
				hr.at = now;
				return q;
			}
			if (A[2] <= pts[kg][2] + 0.01) {
				hr.tent = 0;
				hr.state = any ? PULLED : REST;
				return q;
			}
			hr.state = PULLED;
			if (pulling) {
				hr.taken = true;
				hr.peak = Math.max(hr.peak, A[2]);
			}
			// its free length, from its root to where it's held, under the plaster
			// as far as the peel line if its root's still under it
			const R = pts[0];
			const u0 = (R[0] - fold.tip[0]) * fold.dir[0] + (R[1] - fold.tip[1]) * fold.dir[1];
			const ug = (pts[kg][0] - fold.tip[0]) * fold.dir[0] + (pts[kg][1] - fold.tip[1]) * fold.dir[1];
			let C = null;
			if (u0 >= fold.f && ug < fold.f) {
				const t = (u0 - fold.f) / (u0 - ug);
				C = [R[0] + (pts[kg][0] - R[0]) * t, R[1] + (pts[kg][1] - R[1]) * t, 0.2];
			}
			const from = C ?? R;
			const span = Math.hypot(A[0] - from[0], A[1] - from[1], A[2] - from[2]) + (C ? Math.hypot(C[0] - R[0], C[1] - R[1]) : 0);
			const T = span - hr.free;
			hr.tent = T > 0 ? Math.min(T * 0.9, TENT) : 0;
			if (pulling && T > hr.ripT) {
				hr.state = PLUCKED;
				hr.at = now;
				return q;
			}
			// the root drawn up with the skin, towards the pull
			const l = Math.hypot(A[0] - R[0], A[1] - R[1]) || 1;
			const root = C ? [R[0], R[1], 0.2] : [R[0] + ((A[0] - R[0]) / l) * hr.tent * 0.35, R[1] + ((A[1] - R[1]) / l) * hr.tent * 0.35, hr.tent];
			// the free length: taut, straight; slack, sagging
			const start = C ?? root;
			const n = kg;
			const sag = T < 0 ? Math.min(-T, hr.free) * 0.5 : 0;
			const mid = [(start[0] + A[0]) / 2, (start[1] + A[1]) / 2, Math.max(0.2, (start[2] + A[2]) / 2 - sag)];
			const line = [];
			if (C) line.push(root);
			for (let k = 0; k <= n; k++) {
				const t = k / n;
				const a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t;
				line.push([a * start[0] + b * mid[0] + c * A[0], a * start[1] + b * mid[1] + c * A[1], a * start[2] + b * mid[2] + c * A[2]]);
			}
			return [...line, ...q.slice(kg + 1)];
		}

		// The skin, on its canvas
		function drawSkin() {
			const d = dpr();
			const cw = Math.round(skin.w * d), ch = Math.round(skin.h * d);
			if (el.width !== cw || el.height !== ch) {
				el.width = cw;
				el.height = ch;
			}
			prepare(cw, ch);
			const W = canvas.width / d, H = canvas.height / d;
			const { tip, dir, f, r } = skin.fold;
			gl.useProgram(skinProgram);
			gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
			gl.enableVertexAttribArray(sPos);
			gl.vertexAttribPointer(sPos, 2, gl.FLOAT, false, 0, 0);
			gl.uniform2f(su.uSize, W, H);
			gl.uniform1f(su.uDpr, d);
			gl.uniform2f(su.uItem, skin.w, skin.h);
			gl.uniform1f(su.uMm, skin.w / SCENE);
			gl.uniform3fv(su.uTone, tone);
			gl.uniform1f(su.uSeed, preset.seed * 3.7);
			gl.uniform1f(su.uFreckles, preset.freckles);
			gl.uniform1f(su.uVeins, preset.veins);
			gl.uniform1f(su.uRed, preset.red);
			gl.uniform2f(su.uArm, Math.cos(preset.flow), Math.sin(preset.flow));
			gl.uniform2f(su.uT, tip[0], tip[1]);
			gl.uniform2f(su.uD, dir[0], dir[1]);
			gl.uniform1f(su.uF, skin.doneAt ? -1e5 : f);
			gl.uniform1f(su.uR, r);
			gl.uniform1f(su.uPull, skin.pull);
			gl.uniform1f(su.uRedden, skin.redden ?? 0);
			gl.uniform2f(su.uEye, skin.w * 0.5, skin.h * 0.5);
			gl.uniform1f(su.uDist, dist());
			gl.uniform1i(su.uMarks, 5);
			gl.uniform1i(su.uMap, 6);
			gl.uniform1i(su.uWound, 7);
			for (const [unit, t] of [[5, marksTex], [6, mapTex], [7, woundTex]]) {
				gl.activeTexture(gl.TEXTURE0 + unit);
				gl.bindTexture(gl.TEXTURE_2D, t);
			}
			gl.scissor(0, canvas.height - ch, cw, ch);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
			gl.disableVertexAttribArray(sPos);
			// its hairs: their shadows, then them
			hairs(0, 0, W, H, d);
			gl.activeTexture(gl.TEXTURE5);
			gl.bindTexture(gl.TEXTURE_2D, stateTex);
			for (const shadow of [1, 0]) {
				gl.uniform1f(hu.uShadow, shadow);
				draw(staticBuffer, skin.staticCount);
				draw(skinBuffer, skin.skinCount);
				if (shadow) draw(topBuffer, skin.topCount);
			}
			hairsDone();
			ctx.globalCompositeOperation = 'copy';
			ctx.drawImage(canvas, 0, 0, cw, ch, 0, 0, cw, ch);
			// (only under it: cut to its picture's outline)
			ctx.globalCompositeOperation = 'destination-in';
			ctx.drawImage(plaster, 0, 0, cw, ch);
			restore();
		}
		function hairs(left, top, W, H, d) {
			gl.useProgram(hairProgram);
			gl.uniform2f(hu.uSize, W, H);
			gl.uniform1f(hu.uDpr, d);
			gl.uniform2f(hu.uOrigin, left, top);
			gl.uniform3fv(hu.uHair, hair);
			gl.uniform1i(hu.uState, 5);
		}
		function draw(buffer, count) {
			if (!count) return;
			hairAttributes(buffer);
			gl.drawArrays(gl.TRIANGLES, 0, count);
		}

		// The hairs lifted with it, over it (on the big canvas, the plaster
		// drawn: its item's top left corner at left, top)
		function drawTop(left, top) {
			if (!skin.topCount || skin.doneAt) return;
			const d = dpr();
			hairs(left, top, canvas.width / d, canvas.height / d, d);
			gl.uniform1f(hu.uShadow, 0);
			draw(topBuffer, skin.topCount);
			hairsDone();
			restore();
		}

		return skin;
	}

	return { add };
}
