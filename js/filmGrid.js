// A protective film on every item of a grid, each peeled off from its
// corner. Once an item's film is off the screen, onPeeled() below is called
// with the item, which also gets .is-peeled.
//
// The corner option (js/filmCore.js), top right here, is the films' corner:
// with none (anywhere), a film rests flat, is taken
// anywhere on its picture and peels the way it's pulled, from its edge
// furthest back. A torn picture has its own options instead (TEARS).
//
// An option per picture, on its item, or for every picture in the page's
// address: data-tear (?tear=), how a torn picture tears (TEARS).
//
// Each item has its own film, in an element over it (.grid-film) that takes
// the pointer and scrolls with it. A resting film is one picture, on a
// canvas in there (drawRest()), made once and again only when that film
// changes: its corner lifts, its gloss follows the pointer. So nothing is drawn as the page scrolls.
//
// A film being pulled, springing back or flying off is drawn every frame
// instead, on a canvas over the whole page (.grid-films), as it can reach
// past its item, with what's seen through it in layers (updateHaze()).
//
// Each picture has its own settings, from its row's look (LOOKS, a row of
// ROW pictures each): a film, or the picture itself peeled off the page like
// a stamp (leaving marks, or nothing), or torn down the middle, or a cut-out
// (a sticker, a postage stamp: its picture on a transparent background, its
// own outline, js/shape.js), or a security seal or a polarising film, drawn
// again as the pointer and the scroll turn them to the light (turns()), and
// over that its own (CARDS).
//
// The page waits behind the loading screen (body.loading, css/base.css)
// until the pictures and the font are ready.

import { cutout } from './shape.js';
import { createSkins, preloadSkin } from './skin.js';
import { createPlastic } from './plastic.js';
import { createInstant } from './instant.js';
import { createLettering } from './lettering.js';
import { createPaint } from './paint.js';
import { papers, uncover } from './walls.js';
import { VERTEX, backPoint, clip, cornerOption, createProgram, createSound, drawFingerprint, flippedOff, flyOff, fold, foldFrom, fragment, fromCorner, guardContext, hazeOutlines, leanOf, normalize, outlineFrom, polygon, reachOf, sides, SIDE, signsFrom, straight, throwVelocity, wayOff } from './filmCore.js';


const gsap = window.gsap;
const grid = document.querySelector('[data-film-grid]');
const canvas = document.querySelector('.grid-films');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Called as an item's film comes off it, with the item: what happens next
// (the item opening, say) goes here. Nothing yet.
const onPeeled = (item) => {};

// The settings (the plain film's), every look's defaults
const DEFAULTS = {
	effect: 0, // what's peeled off: 0 a film, 1 a stamp, 2 a stamp that marks the page, 3 torn, 4 a cut-out
	paper: '#f3efe7', // a stamp's back
	vinyl: 0, // 1: a cut-out's front glossy, as a sticker's
	corner: 1, // 0 top left, 1 top right, 2 bottom left, 3 bottom right, 4 none (anywhere)
	tearFrom: 0, // torn (not free), its tear from the top edge's middle (0) or the bottom's (1)
	blur: 0.5, // px, the picture under the film
	flapBlur: 6.5, // px, under the peeled-back part
	// the film's look
	gloss: 0.3,
	shine: 0,
	haze: 0.095,
	back: 0,
	edge: 0.82,
	curl: 15, // px, the curl's radius once the peel is under way
	lift: 26, // px, how far the corner is lifted at rest (it lifts 28 px more under the pointer)
	// letting go
	finishAt: 26, // %, released past this share of the way, the film comes off (otherwise it settles back)
	stiffness: 300, // how hard it springs back
	bounce: 0.35, // 0: no overshoot; towards 1, more wobble
	ease: 0, // a stamp that marks the page: how much less of it stays there
	// extras
	sound: 1,
	prints: 1,
	// what's under the film, while it's pulled
	fringe: 1, // rainbow bands in the air at the peel line
	// the film's finish
	matte: 0, // matte instead of glossy: soft reflections, anti-glare sparkle
	tint: 0, // tinted plastic, multiplied over the picture
	tintColor: 0, // TINT_RGB: smoke, amber, blue
	tintAmount: 0.5,
	// a film of a solid colour
	solid: 0,
	color: '#2fa84f',
	opacity: 1, // 1: the picture under it doesn't show at all
	backColor: '', // the peeled side's; none, a paler colour than the film's
};

// the corner option on the grid: the films' corner, 4 (anywhere) for none
DEFAULTS.corner = cornerOption(grid, 'top-right') ?? 4;

// The looks, each on a row of ROW pictures, in order: what each changes from
// the defaults (null: the plain film)
const ROW = 5;
const LOOKS = [
	// a stamp
	{ effect: 1, lift: 14 },
	null,
	// stickers in an album, marking the page as they're pulled out: the slot
	// printed behind each (in the item, under its picture)
	{ effect: 2, lift: 0, ease: 0.13 },
	// the picture torn down the middle
	{ effect: 3, lift: 18 },
	// torn too, from wherever it's taken
	{ effect: 3, lift: 18, tear: 'free' },
	// cut-outs: stickers (vinyl, a white backing), taken anywhere (no
	// corner); postage stamps
	{ effect: 4, lift: 22, paper: '#ecebe6', finishAt: 40, vinyl: 1, corner: 4 },
	{ effect: 4, lift: 18, paper: '#efe8d6', finishAt: 40 },
	// an advent calendar: its doors peeled off as the first row's pictures
	// are, a gift behind each (in the item, under its picture)
	{ effect: 1, lift: 14 },
	// old wallpaper: three papers on each wall (js/walls.js), each leaving
	// its marks on what's under it, taken from a corner of its own (WALLS)
	{ effect: 2, lift: 34, curl: 34, finishAt: 34, stiffness: 160, bounce: 0, wall: 1 },
	// security seals: cut-outs in holographic foil (its map, data-back on
	// its picture), that leave it on the page in letters
	{ effect: 4, lift: 24, curl: 16, finishAt: 40, stiffness: 260, bounce: 0, foil: 1, made: 'foil' },
	// clear plastic things on a lit panel, under polarising film: their
	// stress seen through it (its map, data-back on its picture)
	{ effect: 1, lift: 30, curl: 26, finishAt: 34, stiffness: 180, bounce: 0, polar: 1, made: 'film' },
	// instant pictures (js/instant.js): the negative peeled off the print
	{ effect: 1, lift: 16, curl: 24, finishAt: 40, stiffness: 170, bounce: 0, instant: 1, made: 'negative' },
	// dry transfer lettering (js/lettering.js), rubbed down anywhere but on
	// its corner: its map, data-back on its picture; paper, the letters' colour
	{ effect: 1, lift: 26, curl: 22, finishAt: 36, stiffness: 200, bounce: 0, dry: 1, paper: '#ffffff', made: 'film' },
	// paint squashed under a clear sheet (js/paint.js), taken anywhere
	{ effect: 1, curl: 22, finishAt: 60, corner: 4, bounce: 0, paint: 1, made: 'paint' },
	// posters taped to a wall: cut-outs with their tape, each its back from a
	// picture of its own (the magazine's other side, what came off the wall
	// stuck to it, data-back), the wall behind it (in the item)
	{ effect: 4, lift: 34, curl: 38, finishAt: 36, stiffness: 150, bounce: 0, paper: '#efece4', made: 'paper' },
	// plasters: cut-outs, taken anywhere (no corner), each its back from a
	// picture of its own (its pad, data-back on its picture) and a plaster's
	// sound, on skin (js/skin.js)
	{ effect: 4, lift: 18, finishAt: 40, plaster: 1, corner: 4 },
];

// The corners the walls' papers are taken from, a wall a row, its newest
// paper first
const WALLS = [[1, 2, 0], [3, 0, 1], [0, 1, 3], [2, 3, 1], [1, 0, 2]];
// and how much less of each stays on what's under it (ease), the least on
// the wall's drawing
const EASE = [0.07, 0.07, 0.21];

// Each card's own settings over its row's look, by its number (1, the first,
// left to right and down)
const CARDS = {
	1: { paper: '#ffffff' },
	2: { paper: '#45c4cb', lift: 30, curl: 38, stiffness: 60 },
	3: { corner: 0, lift: 42 },
	4: { paper: '#f60001', corner: 4, lift: 13, bounce: 0 },
	5: { corner: 3, lift: 66, bounce: 0 },
	7: { lift: 57, curl: 4, blur: 1.1, flapBlur: 13.5, gloss: 0.9, haze: 0.055, edge: 0.65, bounce: 0, tint: 1, tintColor: 2, tintAmount: 1 },
	8: { blur: 4, bounce: 0, matte: 1 },
	9: { corner: 4, blur: 1.5, gloss: 1.7, haze: 0, stiffness: 520, bounce: 0, tint: 1, tintColor: 1, tintAmount: 0.72 },
	10: { solid: 1, color: '#e0f5f2', backColor: '#ffffff', bounce: 0.15 },
	// the marked page's, each as the first row's card above it (its lift too:
	// the row's own look rests flat)
	11: { paper: '#ffffff', lift: 14 },
	12: { paper: '#45c4cb', lift: 30, curl: 38, stiffness: 60 },
	13: { corner: 0, lift: 42 },
	14: { paper: '#f60001', corner: 4, lift: 13, bounce: 0 },
	15: { corner: 3, lift: 66, bounce: 0 },
	17: { paper: '#4d4938', lift: 33, curl: 60, stiffness: 540, bounce: 0.2 },
	18: { paper: '#2279bd', lift: 100, curl: 60 },
	19: { paper: '#992a0f', curl: 4, stiffness: 660, bounce: 0.02 },
	20: { tearFrom: 1 },
	26: { paper: '#ffffff', corner: 1, lift: 20, curl: 19, bounce: 0 },
	27: { corner: 0, lift: 34, curl: 60, stiffness: 800, bounce: 0.13 },
	29: { corner: 3, stiffness: 60 },
	30: { paper: '#9bbbaa', corner: 2, lift: 28 },
	// the postage stamps, each as the first row's card above it (its lift too)
	31: { paper: '#ffffff', lift: 14 },
	32: { paper: '#45c4cb', lift: 30, curl: 38, stiffness: 60 },
	33: { corner: 0, lift: 42 },
	34: { paper: '#f60001', corner: 4, lift: 13, bounce: 0 },
	35: { corner: 3, lift: 66, bounce: 0 },
	// the advent calendar's doors, each as the first row's card above it
	36: { paper: '#ffffff' },
	37: { paper: '#45c4cb', lift: 30, curl: 38, stiffness: 60 },
	38: { corner: 0, lift: 42 },
	39: { paper: '#f60001', corner: 4, lift: 13, bounce: 0 },
	40: { corner: 3, lift: 66, bounce: 0 },
	// the seals, each from a corner of its own
	47: { corner: 0 },
	48: { corner: 3 },
	50: { corner: 2 },
	// the polarising films, each from a corner of its own
	52: { corner: 0 },
	53: { corner: 3 },
	54: { corner: 2 },
	// the instant pictures, the same
	57: { corner: 0 },
	58: { corner: 3 },
	60: { corner: 2 },
	// the lettering's colours, its sheets lifted where there's little of it
	61: { paper: '#ffffff' },
	62: { paper: '#ff5a2c', corner: 3 },
	63: { paper: '#ffd21f' },
	64: { paper: '#ffffff', corner: 3 },
	65: { paper: '#ff9fc0', corner: 3 },
	// the posters, each from a corner of its own
	72: { corner: 0 },
	73: { corner: 3 },
	75: { corner: 2 },
};

// the picture itself, on paper
const isStamp = (s) => s.effect >= 1;
// torn down the middle (drawn as a stamp)
const isTear = (s) => s.effect === 3;
// a cut-out, its picture's own outline (a stamp)
const isCut = (s) => s.effect === 4;
// what a stamp leaves on the page: 1 marks
const under = (s) => (s.effect === 2 ? 1 : 0);
// it changes as it's turned to the light: a seal's foil, a polarising film,
// wet paint
const turns = (s) => s.foil || s.polar || s.paint;
// let go past KEEP, it stays as it is: a plaster, a sheet with paint on it
const stays = (s) => s.plaster || s.paint;
// all of it drawn by the shader, over the item's picture: the page's own
// picture doesn't go with it
const whole = (s) => s.polar || s.dry || s.paint;
// it stays on the page, or some of it, once the sheet's gone
const leaves = (s) => (under(s) && !s.wall) || s.foil || s.dry || s.paint;
// what it sounds like coming away (js/filmCore.js, MATERIALS): a film, a
// picture on paper, paper leaving marks, torn paper, a plaster, a vinyl
// sticker, a postage stamp (or what its look says it's made of)
const material = (s) => s.made ?? (isCut(s) ? (s.plaster ? 'plaster' : s.vinyl >= 0.5 ? 'sticker' : 'stamp') : isTear(s) ? 'tear' : under(s) ? 'marked' : isStamp(s) ? 'paper' : 'film');

// What its keyboard button says
const PEELS = { negative: 'Peel the picture apart', paint: 'Pull the paint apart', foil: 'Peel off the seal', wallpaper: 'Peel off the wallpaper', film: 'Peel off the film', paper: 'Peel off the picture', marked: 'Peel off the picture', tear: 'Tear the picture', plaster: 'Peel off the plaster', sticker: 'Peel off the sticker', stamp: 'Peel off the stamp' };
const action = ({ item, s }) => (item.querySelector('.advent') ? 'Peel off the door' : item.querySelector('.album') ? 'Peel off the sticker' : item.querySelector('.poster') ? 'Take down the poster' : s.dry ? 'Rub it down and peel' : PEELS[s.wall ? 'wallpaper' : material(s)]);

// An option of a picture's: from the page's address, its item, its look
const params = new URLSearchParams(window.location.search);
const option = (name, item, look, values) => [params.get(name), item.dataset[name], look?.[name]].find((v) => values.includes(v)) ?? values[0];
// How a torn picture tears: from the top edge's middle, its start shown at
// rest (shown) or not (hidden); or from where it's taken (free), down or
// across the way it's pulled, from the edge behind
const TEARS = ['shown', 'hidden', 'free'];
// A torn picture's tear before it's torn (a free one's until it's pulled):
// down from the top edge's middle, or up from the bottom's (tearFrom)
const startLine = (s) => (s.tearFrom >= 0.5 ? { of: [0.5, 1], g: [0, -1] } : { of: [0.5, 0], g: [0, 1] });

// The tints' colours at full strength
const TINT_RGB = [[0.55, 0.55, 0.56], [1, 0.8, 0.52], [0.74, 0.86, 1]];

// The picture under the stuck film is a copy made once, blurred and dulled
// (bake()), not a backdrop-filter, which the browser would work out again on
// every frame of a scroll. Where a canvas can't filter, the haze layer it is.
const BAKE = 'filter' in CanvasRenderingContext2D.prototype;
if (BAKE) grid.classList.add('is-baked');

// taken anywhere (no corner; a tear always has its own)
const anywhere = (s) => s.corner === 4 && !isTear(s);
// (flat at rest: taken anywhere, or a tear whose start isn't shown)
const flat = (film) => anywhere(film.s) || (isTear(film.s) && film.tear !== 'shown');
// (a wallpaper lies flat while there's another over it)
const rest = (film) => film.kept ?? (flat(film) || film.covered ? 0 : film.s.lift);
const hover = (film) => Math.max(film.kept ?? 0, flat(film) ? 0 : film.s.lift + 28);
const ACROSS = 0.62; // resting pull direction: away from the corner, mostly up or down (sideways share)
const GRAB = 50; // px round the corner where it can be taken
const REACH = 5; // px past a torn picture's edge where it can be taken
const KEEP = 12; // %, a plaster or a sheet of paint let go past this share of the way stays as it is, its glue let go there, instead of sticking back down
const FLING = 900; // released faster than this along the pull, px/s, the film comes off anyway
const PARALLAX = 0.5; // how far a film's reflections follow the pointer on it
const MARGIN = 48; // px round a resting film's picture: its lifted corner's shadow

// (the plasters' skins' pictures, js/skin.js, asked for before the films are made)
// (the films' textures, made as their pictures come in)
const made = [];
const skinsIn = [...grid.querySelectorAll('[data-skin]')].map(preloadSkin);
const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
if (gl) {
	guardContext(canvas);
	// (if it can't start, the pictures are there without their films)
	try {
		start();
	} catch (error) {
		console.error(error);
	}
}

// The loading screen lifts once every picture is decoded (and, in start(),
// made into its film's texture and baked copies) and the font is in, a frame
// after the films have been drawn over them
// (the plasters' skins too), or after LONGEST: what's still loading then
// gets its film as it comes in
const LONGEST = 10; // s
const ready = Promise.all([...[...grid.querySelectorAll('img')].map((img) => img.decode().catch(() => {})), ...skinsIn, ...made, document.fonts.ready]);
Promise.race([ready, new Promise((resolve) => setTimeout(resolve, LONGEST * 1000))]).then(() => {
	requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('loading')));
});

function start() {
	// A program for each kind of sheet, made when the first of them is drawn,
	// each only what that kind needs (fragment()): its uniforms' places, u,
	// for the one in use
	const kind = ({ s, back }) => (!isStamp(s) ? 'film' : s.paint ? 'paint' : back && s.foil ? 'foil' : back && s.polar ? 'polar' : back && s.dry ? 'dry' : 'paper');
	const programs = {};
	let program = null, u = null;
	const buffer = gl.createBuffer();
	gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
	function use(name) {
		if (programs[name] && programs[name].program === program) return;
		if (!programs[name]) {
			const is = (k) => (name === k ? 1 : 0);
			const made = createProgram(gl, VERTEX, fragment({ uStamp: 1 - is('film'), uFoil: is('foil'), uPolar: is('polar'), uDry: is('dry'), uPaint: is('paint') }));
			const at = {};
			for (let i = gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
				const uniform = gl.getActiveUniform(made, i).name;
				at[uniform] = gl.getUniformLocation(made, uniform);
			}
			programs[name] = { program: made, at };
			gl.useProgram(made);
			// (the units the textures are on)
			['uPrints', 'uPic', 'uShape', 'uBackArt', 'uMap'].forEach((sampler, unit) => at[sampler] && gl.uniform1i(at[sampler], unit));
			if (at.uShapeK) gl.uniform1f(at.uShapeK, 1);
		}
		({ program, at: u } = programs[name]);
		gl.useProgram(program);
		const aPos = gl.getAttribLocation(program, 'aPos');
		gl.enableVertexAttribArray(aPos);
		gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
	}
	use('film');
	gl.clearColor(0, 0, 0, 0);
	gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
	gl.enable(gl.SCISSOR_TEST);
	// one film over another (the shader's colours are premultiplied)
	gl.enable(gl.BLEND);
	gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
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
	const blank = texture(0);
	texture(1); // the pictures' unit, until they're loaded
	texture(2); // the cut-outs' outlines'
	texture(3); // a sheet's own back (a plaster's)
	texture(4); // where it's been rubbed, how its paint stands

	let W = 0, H = 0, dpr = 1;
	let dist = 0; // the viewer's distance (not changed by a phone's address bar hiding)
	// The skins under the plasters (js/skin.js), drawn on the big canvas
	// and copied to theirs; the films' program put back after
	const skins = createSkins(gl, canvas, {
		prepare(cw, ch) {
			size(Math.max(canvas.width, cw), Math.max(canvas.height, ch));
			clear();
		},
		restore() {
			gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
			program = null; // (the next film drawn puts its own back)
		},
		dpr: () => dpr,
		dist: () => dist,
		reduced: reducedMotion,
	});
	function size(cw, ch) {
		if (canvas.width === cw && canvas.height === ch) return;
		canvas.width = cw;
		canvas.height = ch;
		canvas.style.width = `${cw / dpr}px`;
		canvas.style.height = `${ch / dpr}px`;
		gl.viewport(0, 0, cw, ch);
	}
	function resize() {
		if (W !== window.innerWidth) dist = 1.7 * Math.max(window.innerWidth, window.innerHeight);
		W = window.innerWidth;
		H = window.innerHeight;
		dpr = Math.min(window.devicePixelRatio || 1, 2);
		size(Math.ceil(W * dpr), Math.ceil(H * dpr));
	}
	resize();
	window.addEventListener('resize', resize);

	// Whether the page is scrolling: the pictures then pass under a pointer
	// that isn't moving
	let scrolled = -1e4;
	window.addEventListener('scroll', () => (scrolled = performance.now()), { passive: true });
	const scrolling = () => performance.now() - scrolled < 150;


	// How the seals and the polarising films are held to the light: the pointer, wherever it is on the
	// page, and the scroll turn them, easing (only those in the window are
	// drawn again for it)
	const tilt = { x: 0, y: 0, tx: 0, ty: 0, px: 0, py: 0 };
	const hold = () => {
		tilt.tx = tilt.px;
		tilt.ty = tilt.py + (reducedMotion ? 0 : window.scrollY / 1100);
	};
	window.addEventListener('pointermove', (e) => {
		tilt.px = e.clientX / W - 0.5;
		tilt.py = e.clientY / H - 0.5;
		hold();
	}, { passive: true });
	window.addEventListener('scroll', hold, { passive: true });
	hold();
	tilt.x = tilt.tx;
	tilt.y = tilt.ty;

	// (the sound of the film last taken)
	const voice = { sound: DEFAULTS.sound };
	const { audio, crackle, click } = createSound(voice);
	let settling = 0; // until then, a film settling back still crackles

	// One film per item. Its geometry is in the item's own coordinates, from
	// its top left corner: tip (the corner pulled), away (the pull's
	// direction at rest), dir, pull (how far the corner is pulled).
	// (a wall's items are its papers, the newest first, each with a film)
	const items = [...grid.querySelectorAll('.grid__item')].flatMap((item, card) => {
		const sheets = papers(item);
		return sheets.length ? sheets.map((sheet, layer) => ({ item: sheet, card, layer })) : [{ item, card, layer: 0 }];
	});
	const films = items.map(({ item, card, layer }, index) => {
		const look = LOOKS[Math.floor(card / ROW)] ?? null;
		const paper = item.dataset.paper ? { paper: item.dataset.paper, corner: WALLS[card % ROW][layer], ease: EASE[layer] } : null;
		const el = document.createElement('div');
		el.className = 'grid-film';
		el.innerHTML = '<span class="grid-film__reach"></span><canvas class="grid-film__soft" aria-hidden="true"></canvas><div class="film__haze film__haze--stuck"></div><div class="grid-film__tint"></div><div class="grid-film__cover"></div><div class="film__haze film__haze--curl"></div><canvas class="grid-film__deep" aria-hidden="true"></canvas><div class="grid-film__tint"></div><div class="film__haze film__haze--flap"></div><canvas class="grid-film__deep" aria-hidden="true"></canvas><div class="grid-film__cover"></div><canvas class="grid-film__rest" aria-hidden="true"></canvas><span class="grid-film__corner"></span><button class="grid-film__peel" type="button"></button>';
		item.append(el);
		const film = {
			item,
			el,
			index,
			s: { ...DEFAULTS, ...look, ...CARDS[card + 1], ...paper }, // its settings, its own
			covered: layer > 0, // a wallpaper with another still over it
			hazeStuck: el.querySelector('.film__haze--stuck'),
			rest: el.querySelector('.grid-film__rest'), // the film at rest, all of it
			restKey: '', // what it was last drawn for
			loose: false, // pulled, springing back or flying off: drawn every frame
			version: 0, // of its baked copies
			// where its viewer is, from its middle: the same light, but not in
			// the same place on every picture
			view: ((index * 0.618) % 1) - 0.5,
			eye: { x: 0, y: 0, tx: 0, ty: 0 }, // and as the pointer moves over it
			soft: el.querySelector('.grid-film__soft'), // the baked picture under the stuck film
			deep: el.querySelectorAll('.grid-film__deep'), // and under the curl and the flap
			img: item.querySelector('img'),
			hazeCurl: el.querySelector('.film__haze--curl'),
			hazeFlap: el.querySelector('.film__haze--flap'),
			tints: el.querySelectorAll('.grid-film__tint'), // over the stuck film and the curl, where they aren't baked
			covers: el.querySelectorAll('.grid-film__cover'), // a solid film's colour, where it's stuck and where that shows under the flap
			w: 0,
			h: 0,
			tip: [0, 0],
			away: [0, 1],
			dir: [0, 1],
			pull: 0,
			lifted: false, // its flap over the neighbours: the item raised (.is-lifted)
			spring: null, // springing back: the pull's and the angle's speeds
			picture: null, // the item's picture, a texture once it's loaded
			lift: 0,
			hovering: false,
			drag: null,
			finished: false,
			gone: false,
			done: false,
			lastF: null,
			clipKey: '',
			fingerprints: [],
			printsCanvas: null,
			printsTexture: null,
			pictureKey: '', // a stamp's picture: the outline it was clipped to
			torn: 0, // torn: how far the tear has gone
			tear: option('tear', item, look, TEARS),
			// the tear's line: where it starts on the picture's edge, as a share
			// of its width and height (of), and the way it runs (g, any way):
			// at first from the top or bottom edge's middle (startLine())
			line: null,
			unset: false, // a free tear not started yet
			after: false, // a stamp gone, what it left on the page kept in the item
			outline: null, // a cut-out's outline (js/shape.js), a polygon,
			shape: null, // and its texture
			back: null, // a sheet's own back (data-back on its picture, or made: does.back()), a texture
			map: null, // where it's been rubbed, how its paint stands (does.map), a texture,
			mapped: -1, // and which version of it
			behind: null, // a cut-out's outline from the point it's held by, the way it's pulled (outlineFrom())
			side: null, // taken anywhere, the signs across it from that point (take())
			rub: null, // the pointer rubbing it down
			kept: null, // a plaster let go past KEEP: the pull it stays at
			skin: item.dataset.skin ? skins.add(item) : null, // the skin under a plaster (js/skin.js)
			// what it does as it's peeled (js/plastic.js, js/instant.js, js/lettering.js, js/paint.js)
			does: look?.polar ? createPlastic(item) : look?.instant ? createInstant(item, index) : look?.dry ? createLettering(item) : look?.paint ? createPaint(item) : null,
			seen: false, // in the window (only for those that turn to the light: turns())
		};
		// its keyboard button: what it takes off and, for screen readers, which
		const button = el.querySelector('.grid-film__peel');
		button.textContent = action(film);
		button.setAttribute('aria-label', `${action(film)}: ${item.closest('.grid__figure').querySelector('.grid__title').textContent}`);
		button.disabled = film.covered;
		el.classList.toggle('is-covered', film.covered);
		film.unset = film.tear === 'free';
		film.line = startLine(film.s);
		film.pull = rest(film);
		listen(film);
		const img = film.img;
		// (one with its own back: that picture too, before it's drawn)
		const other = img.dataset.back ? new Image() : null;
		if (other) other.src = img.dataset.back;
		made.push(Promise.all([img.decode(), other ? other.decode().then(() => other) : film.does?.back?.()]).then(([, back]) => {
			if (back) {
				film.back = texture(3);
				gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, back);
			}
			// (a cut-out's at its size, with its outline: place())
			if (isCut(film.s)) return film.w && place(film, item.getBoundingClientRect());
			film.picture = texture(1);
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
			bake(film);
		}).catch(() => {}));
		return film;
	});

	// The corner pulled and the way it peels at rest: across the item, mostly
	// down from a top corner, mostly up from a bottom one (taken anywhere, as
	// from the top right)
	function place(film, box) {
		film.w = box.width;
		film.h = box.height;
		const c = anywhere(film.s) ? 1 : film.s.corner;
		const right = c === 1 || c === 3;
		const bottom = c >= 2;
		film.tip = [right ? film.w : 0, bottom ? film.h : 0];
		film.away = normalize([right ? -ACROSS : ACROSS, bottom ? -1 : 1]);
		if (isTear(film.s)) {
			// from the edge it starts at
			tearTip(film);
			film.away = [1, 0];
			film.torn = Math.max(film.torn, rest(film));
		}
		if (isCut(film.s) && cut(film)) {
			// from the point of its outline furthest towards the corner
			const d = (p) => p[0] * film.away[0] + p[1] * film.away[1];
			film.tip = film.outline.reduce((a, p) => (d(p) < d(a) ? p : a));
			film.el.style.setProperty('--tip-x', `${film.tip[0]}px`);
			film.el.style.setProperty('--tip-y', `${film.tip[1]}px`);
		}
		if (!film.drag && !film.finished) {
			film.dir = film.away.slice();
			film.side = null;
		}
		aim(film, film.dir);
		// (the skin's hairs, none glued where its corner's lifted at rest)
		if (film.skin) film.skin.place(film.w, film.h, { tip: film.tip, dir: film.away, ...fold(rest(film), film.s.curl) });
		film.clipKey = '';
		if (film.printsCanvas) drawPrints(film);
		bake(film);
	}

	// A torn picture's tear: where it starts (o), along it and across it (g,
	// n, towards its second half), how far it can go, to the edge it runs to
	// (len)
	function axes(film) {
		const { of, g } = film.line;
		const o = [of[0] * film.w, of[1] * film.h];
		const to = (p, d, size) => (d > 1e-6 ? (size - p) / d : d < -1e-6 ? -p / d : Infinity);
		return { o, g, n: [g[1], -g[0]], len: Math.min(to(o[0], g[0], film.w), to(o[1], g[1], film.h)) };
	}
	// where it starts, on the edge (and where a touch takes it)
	function tearTip(film) {
		film.tip = axes(film).o.slice();
		film.el.style.setProperty('--tip-x', `${film.tip[0]}px`);
		film.el.style.setProperty('--tip-y', `${film.tip[1]}px`);
	}
	// how far a point is along the tear from where it starts
	function along(film, x, y) {
		const { g } = axes(film);
		return (x - film.tip[0]) * g[0] + (y - film.tip[1]) * g[1];
	}

	// A cut-out at the item's size: its picture and its outline (false
	// until its picture is in)
	function cut(film) {
		const { img } = film;
		if (!img.complete || !img.naturalWidth || !film.w) return false;
		const c = cutout(img, film.w, film.h, dpr);
		film.outline = c.outline;
		if (!film.picture) film.picture = texture(1);
		gl.activeTexture(gl.TEXTURE1);
		gl.bindTexture(gl.TEXTURE_2D, film.picture);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c.art);
		if (!film.shape) film.shape = texture(2);
		gl.activeTexture(gl.TEXTURE2);
		gl.bindTexture(gl.TEXTURE_2D, film.shape);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c.sdf);
		film.version++;
		return true;
	}

	// The picture as it looks through the stuck film: blurred, a little less
	// contrast and colour, at the screen's density
	const DULL = 'contrast(0.94) saturate(0.92)';
	// The tint, multiplied over the picture: white (no change) to its colour
	const tint = (s) => `rgb(${TINT_RGB[s.tintColor].map((v) => Math.round(255 * (1 - (1 - v) * s.tintAmount))).join(' ')})`;
	// drawn into a baked copy, so no layer has to be blended over the page
	function tinted(ctx, s) {
		if (s.tint < 0.5) return;
		ctx.filter = 'none';
		ctx.globalCompositeOperation = 'multiply';
		ctx.fillStyle = tint(s);
		ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
		ctx.globalCompositeOperation = 'source-over';
	}
	// (a stamp has none: what's seen of the picture is the picture)
	function bake(film) {
		const { s } = film;
		if (!BAKE || isStamp(s) || !film.w || !film.img?.complete || !film.img.naturalWidth) return;
		film.version++;
		const c = film.soft;
		c.width = Math.max(1, Math.round(film.w * dpr));
		c.height = Math.max(1, Math.round(film.h * dpr));
		const ctx = c.getContext('2d');
		// (over the sharp picture, as on the page: a blur fades out at the
		// edges, and the tint has to cover them too)
		ctx.drawImage(film.img, 0, 0, c.width, c.height);
		ctx.filter = `blur(${s.blur * dpr}px) ${DULL}`;
		ctx.drawImage(film.img, 0, 0, c.width, c.height);
		tinted(ctx, s);
		// under the curl, the flap's blur; under the flap, that on top of the
		// stuck film's. Blurred this much, half the density is plenty.
		const half = dpr / 2;
		[`blur(${s.flapBlur * half}px)`, `blur(${Math.hypot(s.blur, s.flapBlur) * half}px) ${DULL}`].forEach((filter, i) => {
			const d = film.deep[i];
			d.width = Math.max(1, Math.round(film.w * half));
			d.height = Math.max(1, Math.round(film.h * half));
			const dx = d.getContext('2d');
			dx.drawImage(film.img, 0, 0, d.width, d.height);
			dx.filter = filter;
			dx.drawImage(film.img, 0, 0, d.width, d.height);
			tinted(dx, s);
		});
	}
	const corners = (film) => [[0, 0], [film.w, 0], [film.w, film.h], [0, film.h]];
	// The pull's way, and taken anywhere, where it peels from: its edge (a
	// cut-out's outline) furthest back that way
	function aim(film, dir) {
		film.dir = dir;
		if (anywhere(film.s) && !film.side && film.w) film.tip = backPoint(pointsOf(film), dir);
	}
	const pointsOf = (film) => (isCut(film.s) && film.outline) || corners(film);
	// The signs across the sheet from the point it's held by: its corner's, or
	// taken anywhere, the side's it's pulled from (side: null until it is)
	const signs = (film) => (anywhere(film.s) ? film.side : sides(film.s.corner));
	const take = (film) => (film.side = signsFrom(film.dir, film.tip, [film.w / 2, film.h / 2]));
	// How far along d the item (or other points) reaches from the corner
	function reach(film, d = film.dir, points = corners(film)) {
		let far = 0;
		for (const c of points) far = Math.max(far, (c[0] - film.tip[0]) * d[0] + (c[1] - film.tip[1]) * d[1]);
		return far;
	}

	// The fold now: how far it's folded (f) and the curl's radius (r).
	// Torn, each half folds back from the tear over a line from where the
	// tear has got to (torn) back to the edge it starts at, as far open as
	// it's pulled: a dragged tear goes on as far as it's dragged (it never
	// mends; taken, it tears no further until it's pulled), let go it falls a
	// little closed
	function shape(film) {
		const { s } = film;
		if (!isTear(s)) {
			const { r, f } = fold(film.pull, s.curl);
			// a cut-out's outline (off, as it was when it was let go)
			if ((film.drag || film.spring) && isCut(s) && film.outline) film.behind = outlineFrom(film.outline, film.tip, film.dir, signs(film));
			return { r, f: film.behind ? foldFrom(f, film.pull, film.behind) : f };
		}
		if (film.drag) film.torn = Math.max(film.torn, film.drag.depth);
		else if (film.finished) film.torn = Math.max(film.torn, film.pull);
		const y = Math.max(film.torn, 0.01);
		const gap = 0.1 * y + 0.3 * Math.max(film.pull, 0) + 0.5;
		const len = Math.hypot(y, gap);
		const { n, g } = axes(film);
		film.dir = [(y * n[0] + gap * g[0]) / len, (y * n[1] + gap * g[1]) / len];
		const f = (gap * y) / len;
		return { r: Math.min(s.curl, 0.2 + 0.36 * f), f };
	}
	// What folds: the whole sheet, or torn, its two halves (from the same
	// tip, folding away from each other: the left or top one the other way
	// across the tear), in the item's coordinates
	function sheets(film) {
		if (!isTear(film.s)) return [{ corners: corners(film), rect: [0, 0, film.w, film.h], dir: film.dir, side: 0 }];
		const { n, o } = axes(film), [dx, dy] = film.dir;
		const k = dx * n[0] + dy * n[1];
		const back = [dx - 2 * k * n[0], dy - 2 * k * n[1]];
		// each half: the picture on its side of the tear's line
		const c = o[0] * n[0] + o[1] * n[1];
		const half = (side) => {
			const poly = clip(corners(film), [side * n[0], side * n[1]], side * c);
			const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
			const rect = poly.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [0, 0, 0, 0];
			return { corners: poly, rect, dir: side > 0 ? [dx, dy] : back, side };
		};
		return [half(-1), half(1)];
	}
	// How far the fold has to go for it all to be off (or for other points)
	// (a cut-out's outline)
	const far = (film, points) => Math.max(...sheets(film).map((sh) => reach(film, sh.dir, points || (isCut(film.s) && film.outline) || sh.corners)));

	// A film of a solid colour: how opaque it is (0: a clear film), its
	// peeled side's colour, and whether it hides the picture completely
	const cover = (s) => (!isStamp(s) && s.solid >= 0.5 ? s.opacity : 0);
	const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
	const paler = (s) => `#${rgb(s.color).map((v) => Math.round(255 * (v + (1 - v) * 0.45)).toString(16).padStart(2, '0')).join('')}`;
	const backColor = (s) => s.backColor || paler(s);
	const opaque = (s) => cover(s) >= 1;

	// A film's settings shown on its element: its layers' blur, tint and
	// colour, its corner
	function style(film) {
		const { s, el } = film;
		el.classList.toggle('is-stamp', isStamp(s));
		el.classList.toggle('is-tinted', s.tint >= 0.5);
		el.classList.toggle('is-solid', cover(s) > 0);
		el.classList.toggle('is-torn', isTear(s));
		el.classList.toggle('is-opaque', opaque(s));
		el.classList.toggle('is-lettering', !!s.dry);
		el.dataset.corner = isTear(s) ? (film.unset ? 'anywhere' : 'tear') : anywhere(s) ? 'anywhere' : isCut(s) ? 'cut' : s.corner;
		const set = (name, value) => el.style.setProperty(name, value);
		set('--film-blur', `${s.blur}px`);
		set('--flap-blur', `${s.flapBlur}px`);
		set('--film-tint', tint(s));
		set('--film-cover', s.color);
		set('--film-cover-opacity', s.opacity);
		if (!isStamp(s)) film.img.style.clipPath = film.pictureKey = '';
		// (what's under lettering, or paint, is the page itself)
		if (s.dry || s.paint) film.img.style.opacity = 0;
		film.clipKey = film.restKey = '';
	}

	// A stamp's picture on the page, where it's still stuck: reaching 1 px
	// under the curl, which covers it there
	// (torn, both halves' outlines, in one path)
	function clipPicture(film, r, f) {
		// (drawn over it, it's all there: under a polarising film)
		if (whole(film.s)) return;
		const parts = sheets(film).map((sh) => hazeOutlines(sh.corners, film.tip, sh.dir, f - 1, r).stuck).filter((part) => part.length >= 3);
		const path = (part) => `M${part.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(' L')} Z`;
		const key = parts.length > 1 ? `path('${parts.map(path).join(' ')}')` : polygon(parts[0] || []);
		if (key === film.pictureKey) return;
		film.img.style.clipPath = film.pictureKey = key;
		// (what the wallpaper over it left on it, with it)
		if (film.left) film.left.style.clipPath = key;
	}

	// What a stamp leaves on the page, kept once it's gone: its resting
	// canvas, moved onto the item and drawn with nothing left stuck
	const GONE = 1e5;
	function leave(film) {
		film.after = true;
		film.item.append(film.rest);
		drawRest(film, 0.2, GONE);
	}

	// A wallpaper gone: what it left stays on the sheet under it, part of it
	// from now on (peeled off with it, if that's a paper too), and it's that
	// one's turn, its corner lifting
	function reveal(film) {
		drawRest(film, 0.2, GONE);
		const sheet = film.item.previousElementSibling;
		const left = document.createElement('canvas');
		left.className = 'wall__left';
		left.width = Math.round(film.w * dpr);
		left.height = Math.round(film.h * dpr);
		left.getContext('2d').drawImage(film.rest, -MARGIN * dpr, -MARGIN * dpr);
		uncover(film.item);
		const next = films.find((other) => other.item === sheet);
		// (over the bare wall's drawing; under a paper's film)
		if (!next) return sheet.append(left);
		next.img.after(left);
		const art = document.createElement('canvas');
		art.width = next.img.naturalWidth;
		art.height = next.img.naturalHeight;
		const ctx = art.getContext('2d');
		ctx.drawImage(next.img, 0, 0);
		ctx.drawImage(left, 0, 0, art.width, art.height);
		if (!next.picture) next.picture = texture(1);
		gl.activeTexture(gl.TEXTURE1);
		gl.bindTexture(gl.TEXTURE_2D, next.picture);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
		next.left = left;
		next.version++;
		next.covered = false;
		next.el.classList.remove('is-covered');
		const button = next.el.querySelector('.grid-film__peel');
		button.disabled = false;
		if (film.focused) button.focus({ preventScroll: true });
		gsap.to(next, { pull: rest(next), duration: reducedMotion ? 0 : 0.6, ease: 'power2.out', overwrite: true });
	}

	// The outline of a solid film's colour where it's stuck: it reaches 1 px
	// under the curl and half a px past the picture's edges, or a line of the
	// picture would show there
	function coverOutline(film, r, f) {
		const e = 0.5;
		return hazeOutlines([[-e, -e], [film.w + e, -e], [film.w + e, film.h + e], [-e, film.h + e]], film.tip, film.dir, f - 1, r).stuck;
	}

	// The haze layers' outlines, in the item's coordinates
	// (box: the item on screen; loose: the film pulled or flying off)
	function updateHaze(film, r, f, box, loose) {
		// where the item is matters only while its flap can reach past it
		const at = loose ? ` ${Math.round(box.left)} ${Math.round(box.top)}` : '';
		const key = `${f.toFixed(1)} ${r.toFixed(1)} ${film.dir[0].toFixed(4)} ${film.dir[1].toFixed(4)} ${film.w} ${film.h}${at}`;
		if (key === film.clipKey) return;
		film.clipKey = key;
		const { stuck, curl, flap } = hazeOutlines(corners(film), film.tip, film.dir, f, r);
		// (a stamp has no layers, only its picture)
		if (isStamp(film.s)) return clipPicture(film, r, f);
		film.hazeStuck.style.clipPath = polygon(stuck);
		film.soft.style.clipPath = polygon(stuck);
		// (the tint is in the baked copies; its layers stand in where there are none)
		film.tints[0].style.clipPath = polygon(stuck);
		film.tints[0].style.visibility = BAKE || stuck.length < 3 ? 'hidden' : 'visible';
		const under = coverOutline(film, r, f);
		film.covers[0].style.clipPath = polygon(under, -1, -1);
		film.covers[0].style.visibility = under.length < 3 ? 'hidden' : 'visible';
		// The curl's and the flap's layers are only as big as what they cover
		// (a blur costs by its size, and at rest they're a small corner); none
		// at all when there's nothing. The flap's haze reaches over the other
		// pictures too, on screen; the tints stay on their own picture.
		const item = [0, 0, film.w, film.h];
		const screen = [-box.left, -box.top, W - box.left, H - box.top];
		// (a tint is hidden, not taken out: is-tinted shows them, css/grid.css)
		const fit = (el, shape, [bx0, by0, bx1, by1], tint = false) => {
			const st = el.style;
			const hide = () => (tint ? (st.visibility = 'hidden') : (st.display = 'none'));
			if (shape.length < 3) return hide();
			const x0 = Math.floor(Math.max(Math.min(...shape.map((p) => p[0])), bx0));
			const y0 = Math.floor(Math.max(Math.min(...shape.map((p) => p[1])), by0));
			const x1 = Math.ceil(Math.min(Math.max(...shape.map((p) => p[0])), bx1));
			const y1 = Math.ceil(Math.min(Math.max(...shape.map((p) => p[1])), by1));
			if (x1 <= x0 || y1 <= y0) return hide();
			if (tint) st.visibility = 'visible';
			else st.display = 'block';
			st.left = `${x0}px`;
			st.top = `${y0}px`;
			st.width = `${x1 - x0 + 1}px`;
			st.height = `${y1 - y0 + 1}px`;
			st.clipPath = polygon(shape, x0, y0);
		};
		// over its neighbours while the flap hangs past its own picture
		const out = flap.length >= 3 && flap.some((p) => p[0] < -0.5 || p[1] < -0.5 || p[0] > film.w + 0.5 || p[1] > film.h + 0.5);
		if (out !== film.lifted) film.item.classList.toggle('is-lifted', (film.lifted = out));
		// Only then are they blurred live; otherwise the baked copies, clipped
		// to the curl and the flap, cost nothing as the page scrolls
		// (nor is there anything to blur under an opaque film)
		const live = (out || !BAKE) && !opaque(film.s);
		const baked = !live && !opaque(film.s);
		fit(film.hazeCurl, live ? curl : [], item);
		fit(film.hazeFlap, live ? flap : [], screen);
		[curl, flap].forEach((shape, i) => {
			const st = film.deep[i].style;
			st.display = baked && shape.length >= 3 ? 'block' : 'none';
			st.clipPath = polygon(shape);
		});
		// The curl blurred live gets its tint here; the flap lies over the
		// stuck film, and blurred live takes that tint with it
		fit(film.tints[1], live ? curl : [], item, true);
		// and so it does a solid film's colour; the baked copy under the flap
		// needs it over it
		film.covers[1].style.clipPath = polygon(flap, -1, -1);
		film.covers[1].style.visibility = baked && flap.length >= 3 ? 'visible' : 'hidden';
	}

	// Fingerprints, in a texture over the item, so they peel off with its film
	function drawPrints(film) {
		const c = film.printsCanvas;
		c.width = Math.max(1, Math.round(film.w));
		c.height = Math.max(1, Math.round(film.h));
		const ctx = c.getContext('2d');
		for (const f of film.fingerprints) drawFingerprint(ctx, f);
		uploadPrints(film);
	}
	function uploadPrints(film) {
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, film.printsTexture);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, film.printsCanvas);
	}
	function touch(film, x, y) {
		if (film.s.prints < 0.5 || isStamp(film.s)) return;
		if (!film.printsCanvas) {
			film.printsCanvas = document.createElement('canvas');
			film.printsTexture = texture(0);
			drawPrints(film);
		}
		const f = { x, y, angle: (Math.random() - 0.5) * 1.2, scale: 0.85 + Math.random() * 0.3, alpha: 0.75 + Math.random() * 0.25, seed: Math.random() * 100 };
		film.fingerprints.push(f);
		drawFingerprint(film.printsCanvas.getContext('2d'), f);
		uploadPrints(film);
	}

	// A film's draw, its item's top left corner at left, top on the canvas,
	// limited to an area of it
	function draw(film, r, f, left, top, [x0, y0, x1, y1]) {
		use(kind(film));
		setLook(film);
		gl.uniform2f(u.uSize, canvas.width / dpr, canvas.height / dpr);
		const v = film.view * 0.26 * dist * Math.SQRT1_2; // along the diagonal its window light lies across
		gl.uniform2f(u.uEye, left + film.w / 2 + v + film.eye.x, top + film.h / 2 + v + film.eye.y);
		gl.uniform4f(u.uFull, left, top, left + film.w, top + film.h);
		const tear = axes(film);
		gl.uniform2f(u.uTearO, left + tear.o[0], top + tear.o[1]);
		gl.uniform2f(u.uTearG, tear.g[0], tear.g[1]);
		gl.uniform1f(u.uSeed, (film.index * 7.31) % 50);
		gl.uniform1f(u.uEase, film.s.ease);
		gl.uniform2f(u.uT, left + film.tip[0], top + film.tip[1]);
		gl.uniform1f(u.uF, f);
		gl.uniform1f(u.uR, r);
		gl.uniform1f(u.uLift, film.lift);
		const prints = film.s.prints >= 0.5 && !isStamp(film.s) && film.fingerprints.length;
		gl.uniform1f(u.uPrintsOn, prints ? 1 : 0);
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, prints ? film.printsTexture : blank);
		if (film.picture) {
			gl.activeTexture(gl.TEXTURE1);
			gl.bindTexture(gl.TEXTURE_2D, film.picture);
		}
		const shaped = isCut(film.s) && film.shape;
		gl.uniform1f(u.uCut, shaped ? 1 : 0);
		if (shaped) {
			gl.activeTexture(gl.TEXTURE2);
			gl.bindTexture(gl.TEXTURE_2D, film.shape);
		}
		gl.uniform1f(u.uBackOn, film.back && (shaped ? !film.s.foil : film.s.instant) ? 1 : 0);
		gl.uniform2f(u.uTilt, tilt.x, tilt.y);
		if (film.back) {
			gl.activeTexture(gl.TEXTURE3);
			gl.bindTexture(gl.TEXTURE_2D, film.back);
		}
		if (film.s.dry || film.s.paint) {
			if (!film.map) film.map = texture(4);
			gl.activeTexture(gl.TEXTURE4);
			gl.bindTexture(gl.TEXTURE_2D, film.map);
			if (film.mapped !== film.does.version && film.does.map.width) {
				film.mapped = film.does.version;
				gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, film.does.map);
			}
		}
		const sx = Math.max(0, Math.floor(x0 * dpr));
		const sy = Math.max(0, Math.floor(canvas.height - y1 * dpr));
		gl.scissor(sx, sy, Math.max(0, Math.ceil(x1 * dpr) - sx), Math.max(0, Math.ceil(canvas.height - y0 * dpr) - sy));
		// (a solid film as big as its colour: coverOutline(); a polarising one
		// a pixel of the screen past the lit panel, which would show as a
		// white line where the two don't fall on the same pixels)
		const grow = film.s.polar ? Math.max(0.5, 1 / dpr) : cover(film.s) > 0 ? 0.5 : 0;
		for (const sh of sheets(film)) {
			const [rx0, ry0, rx1, ry1] = sh.rect;
			gl.uniform4f(u.uRect, left + rx0 - grow, top + ry0 - grow, left + rx1 + grow, top + ry1 + grow);
			gl.uniform2f(u.uD, sh.dir[0], sh.dir[1]);
			gl.uniform1f(u.uTear, sh.side);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
		}
		// (the hairs a plaster lifted with it, over it)
		if (film.skin) film.skin.drawTop(left, top);
	}
	function clear() {
		gl.scissor(0, 0, canvas.width, canvas.height);
		gl.clear(gl.COLOR_BUFFER_BIT);
	}
	// A film's look
	function setLook({ s }) {
		gl.uniform1f(u.uDist, dist);
		gl.uniform1f(u.uDpr, dpr);
		gl.uniform1f(u.uGloss, s.gloss);
		gl.uniform1f(u.uShine, s.shine);
		gl.uniform1f(u.uHaze, s.haze);
		gl.uniform1f(u.uBack, s.back);
		gl.uniform1f(u.uEdge, s.edge);
		gl.uniform1f(u.uFringe, s.fringe);
		gl.uniform1f(u.uMatte, s.matte);
		gl.uniform1f(u.uCover, cover(s));
		gl.uniform3fv(u.uCoverFront, rgb(s.color));
		gl.uniform3fv(u.uCoverBack, rgb(backColor(s)));
		gl.uniform3fv(u.uPaper, rgb(s.paper));
		gl.uniform1f(u.uUnder, under(s));
		gl.uniform1f(u.uVinyl, s.vinyl);
	}

	// A resting film, on its own canvas: what's seen through it, then the
	// film, drawn on the big canvas and copied from there
	function drawRest(film, r, f) {
		const w = film.w + 2 * MARGIN, h = film.h + 2 * MARGIN;
		const cw = Math.ceil(w * dpr), ch = Math.ceil(h * dpr);
		const c = film.rest;
		if (c.width !== cw || c.height !== ch) {
			c.width = cw;
			c.height = ch;
			c.style.width = `${cw / dpr}px`;
			c.style.height = `${ch / dpr}px`;
		}
		const ctx = c.getContext('2d');
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, cw, ch);
		const { s } = film;
		// (a stamp's picture is the page's own, clipped where it's lifted)
		if (isStamp(s)) clipPicture(film, r, f);
		// (a tear not started has nothing lifted, not even a shadow)
		if (isTear(s) && film.torn < 0.5 && film.pull < 0.5) return;
		if (!isStamp(s) && BAKE) {
			ctx.setTransform(dpr, 0, 0, dpr, MARGIN * dpr, MARGIN * dpr);
			const inside = (shape, fill) => {
				if (shape.length < 3) return;
				ctx.save();
				ctx.beginPath();
				for (const p of shape) ctx.lineTo(p[0], p[1]);
				ctx.clip();
				fill();
				ctx.restore();
			};
			// (pixel for pixel, or it'd shift a little as it's taken)
			const picture = (copy) => () => ctx.drawImage(copy, 0, 0, film.soft.width / dpr, film.soft.height / dpr);
			const colour = () => {
				ctx.globalAlpha = cover(s);
				ctx.fillStyle = s.color;
				ctx.fillRect(-1, -1, film.w + 2, film.h + 2);
			};
			const { stuck, curl, flap } = hazeOutlines(corners(film), film.tip, film.dir, f, r);
			if (!opaque(s)) inside(stuck, picture(film.soft));
			if (cover(s) > 0) inside(coverOutline(film, r, f), colour);
			if (!opaque(s)) {
				inside(curl, picture(film.deep[0]));
				inside(flap, picture(film.deep[1]));
				if (cover(s) > 0) inside(flap, colour);
			}
			ctx.setTransform(1, 0, 0, 1, 0, 0);
		}
		size(Math.max(canvas.width, cw), Math.max(canvas.height, ch));
		clear();
		draw(film, r, f, MARGIN, MARGIN, [0, 0, w, h]);
		ctx.drawImage(canvas, 0, 0, cw, ch, 0, 0, cw, ch);
	}

	// What a loose film covers on screen, its shadow with it
	function bounds(film, r, f, box) {
		const pts = corners(film);
		for (const sh of sheets(film)) {
			const { curl, flap } = hazeOutlines(sh.corners, film.tip, sh.dir, f, r);
			pts.push(...curl, ...flap);
		}
		const m = 8 + 2 * r + film.lift * 110;
		const xs = pts.map((p) => p[0] + box.left), ys = pts.map((p) => p[1] + box.top);
		return [Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m, Math.max(...ys) + m];
	}

	films.forEach(style);

	// The items' sizes
	const sizes = new ResizeObserver(() => {
		for (const film of films) {
			if (film.done && !film.after) continue;
			const box = film.item.getBoundingClientRect();
			if (box.width === film.w && box.height === film.h) continue;
			place(film, box);
			if (film.after) drawRest(film, 0.2, GONE);
		}
	});
	for (const film of films) sizes.observe(film.item);

	// (drawn again as they're turned to the light only in the window)
	const view = new IntersectionObserver((entries) => {
		for (const { target, isIntersecting } of entries) films.find((film) => film.item === target).seen = isIntersecting;
	});
	for (const film of films) if (turns(film.s)) view.observe(film.item);

	let drawn = false; // something on the big canvas
	let heard = 'film'; // the material heard (the last one coming away)
	let last = performance.now();
	function render() {
		if (gl.isContextLost()) return;
		const now = performance.now();
		const dt = Math.min(0.1, (now - last) / 1000);
		last = now;

		for (const film of films) if (film.spring) step(film, dt);
		if (films.some((f) => f.spring)) settling = now + 100;

		let speed = 0, loudest = 0;
		const moving = (f) => !!(f.drag || f.finished);
		const loose = [];
		let copied = false;
		// the skins under the plasters, as their plasters pull them
		for (const film of films) {
			if (!film.skin || !film.w) continue;
			const { r, f } = shape(film);
			if (film.skin.frame({ tip: film.tip, dir: film.dir, f, r, pulling: moving(film), done: film.done, now, dt })) {
				film.skin.drawSkin();
				copied = true;
			}
		}
		for (const a of ['x', 'y']) {
			const t = tilt[`t${a}`];
			tilt[a] = Math.abs(t - tilt[a]) < 0.0005 ? t : tilt[a] + (t - tilt[a]) * (1 - Math.exp(-dt * 9));
		}
		for (const film of films) {
			// (what a seal, or paint, left on the page shines as it did)
			const light = turns(film.s) && (film.seen || !film.restKey) ? `${tilt.x.toFixed(4)} ${tilt.y.toFixed(4)}` : film.light;
			if (turns(film.s) && film.after && light !== film.light) {
				drawRest(film, 0.2, GONE);
				copied = true;
			}
			film.light = light;
			if (film.done || film.covered || !film.w) continue;
			const { eye } = film;
			for (const [a, t] of [['x', 'tx'], ['y', 'ty']]) {
				eye[a] += (eye[t] - eye[a]) * 0.06;
				if (Math.abs(eye[t] - eye[a]) < 0.2) eye[a] = eye[t];
			}
			const is = !!(moving(film) || film.spring || film.pull > hover(film) + 1);
			if (is !== film.loose) {
				film.loose = is;
				film.el.classList.toggle('is-loose', is);
				film.clipKey = film.restKey = '';
				film.lastF = null;
				if (!is && film.lifted) film.item.classList.toggle('is-lifted', (film.lifted = false));
			}
			if (is) {
				loose.push(film);
				continue;
			}
			const { r, f } = shape(film);
			const key = [film.version, dpr, dist, film.w, film.h, film.pull.toFixed(2), film.torn.toFixed(2), film.dir[0].toFixed(4), film.dir[1].toFixed(4), eye.x.toFixed(1), eye.y.toFixed(1), film.fingerprints.length, !!film.picture, film.skin?.version, film.light, film.does?.version].join(' ');
			if (key === film.restKey) continue;
			film.restKey = key;
			if (!BAKE) updateHaze(film, r, f, { left: 0, top: 0 }, false);
			drawRest(film, r, f);
			copied = true;
		}

		// the films being pulled or flying off last, over the others
		if (copied || loose.length || drawn) clear();
		drawn = loose.length > 0;
		canvas.style.visibility = drawn ? 'visible' : 'hidden';
		for (const film of loose.sort((a, b) => moving(a) - moving(b))) {
			const box = film.item.getBoundingClientRect();
			const { r, f } = shape(film);
			updateHaze(film, r, f, box, true);
			// how fast it's coming away, while it's still on the item
			const end = far(film);
			if (film.lastF !== null && film.lastF > -1e4 && f > -1e4 && film.lastF < end) {
				const v = Math.abs(f - film.lastF) / Math.max(dt, 1e-3);
				speed += v;
				// (it sounds as the one coming away fastest is made)
				if (v > loudest) {
					loudest = v;
					heard = material(film.s);
				}
			}
			if (!film.gone) film.does?.pull?.({ tip: film.tip, dir: film.dir, f, outline: film.outline, speed: film.lastF > -1e4 && f > film.lastF && f < end ? (f - film.lastF) / Math.max(dt, 1e-3) : 0, part: Math.max(0, f / end), dt });
			film.lastF = f;
			if (!film.gone && f > end) peeled(film);
			// (on whole pixels of the screen, as the browser puts the picture
			// under it: between two, a line of light would show along its edge)
			const left = Math.round(box.left * dpr) / dpr, top = Math.round(box.top * dpr) / dpr;
			draw(film, r, f, left, top, bounds(film, r, f, box));
		}
		// (rubbed: how fast, eased, as the pointer moves only now and then)
		const rubbed = films.find((f) => f.rub)?.rub;
		if (rubbed) {
			rubbed.v += (rubbed.gone / Math.max(dt, 1e-3) - rubbed.v) * 0.3;
			rubbed.gone = 0;
			crackle(rubbed.v, dt, 'rub');
		} else crackle(films.some(moving) || now < settling ? speed : 0, dt, heard);
	}
	gsap.ticker.add(render);

	// The film is off the item
	function peeled(film) {
		film.gone = true;
		click(material(film.s));
		film.item.classList.add('is-peeled');
		film.does?.off?.();
		onPeeled(film.item);
	}

	// Where the corner is now, and whether a point (in the item's
	// coordinates) is on it
	function onCorner(film, x, y) {
		// torn: anywhere along the tear, and its end (a free one not started:
		// anywhere on it)
		if (isTear(film.s)) {
			if (film.unset) return x >= -REACH && x <= film.w + REACH && y >= -REACH && y <= film.h + REACH;
			const { n } = axes(film);
			const a = along(film, x, y), b = (x - film.tip[0]) * n[0] + (y - film.tip[1]) * n[1];
			return Math.abs(b) < GRAB && a > -GRAB && a < Math.max(film.torn, film.pull) + GRAB;
		}
		// no corner: anywhere on it
		if (anywhere(film.s)) return x >= 0 && x <= film.w && y >= 0 && y <= film.h;
		const c = [film.tip[0] + film.dir[0] * film.pull, film.tip[1] + film.dir[1] * film.pull];
		return Math.hypot(x - c[0], y - c[1]) < GRAB || Math.hypot(x - film.tip[0], y - film.tip[1]) < GRAB * 1.4;
	}
	const local = (film, e) => {
		const box = film.item.getBoundingClientRect();
		return [e.clientX - box.left, e.clientY - box.top];
	};

	// The pointer on a film moves what it reflects
	function glance(film, e) {
		if (!film.drag && (e.pointerType === 'touch' || scrolling())) return;
		const [x, y] = local(film, e);
		const inside = gsap.utils.clamp(-0.5, 0.5);
		film.eye.tx = inside(x / film.w - 0.5) * film.w * PARALLAX;
		film.eye.ty = inside(y / film.h - 0.5) * film.h * PARALLAX;
	}

	function listen(film) {
		const { el } = film;
		el.addEventListener('pointermove', (e) => {
			glance(film, e);
			if (film.rub && e.pointerId === film.rub.id) return e.buttons ? rub(film, e) : release(film, e);
			if (film.drag && e.pointerId === film.drag.id) return e.buttons ? move(film, e) : release(film, e);
			if (film.drag || film.finished || film.gone || film.spring || scrolling()) return;
			const over = onCorner(film, ...local(film, e));
			el.classList.toggle('is-grab', over);
			// lifted while the pointer's on the picture (with reduced motion,
			// only on its corner); come onto it while the page scrolled under
			// the pointer, it lifts at the first move
			const want = e.pointerType !== 'touch' && (over || !reducedMotion);
			if (want !== film.hovering) setHover(film, want);
		});
		// the pointer coming onto the picture: its corner lifts, to show where
		// the film comes off, and stays lifted until the pointer leaves
		el.addEventListener('pointerenter', (e) => {
			// (not when the page scrolls the picture under a still pointer)
			if (e.pointerType === 'touch' || reducedMotion || film.drag || film.finished || film.gone || film.spring || scrolling()) return;
			setHover(film, true);
		});
		el.addEventListener('pointerleave', () => {
			film.eye.tx = film.eye.ty = 0;
			if (!film.drag && !film.finished && !film.gone && !film.spring && film.hovering) setHover(film, false);
			el.classList.remove('is-grab');
		});
		el.addEventListener('pointerdown', (e) => {
			if (film.finished || film.gone || e.button) return;
			voice.sound = film.s.sound;
			audio();
			const [x, y] = local(film, e);
			touch(film, x, y);
			if (!onCorner(film, x, y) && film.s.dry) {
				// rubbed down, anywhere but on its corner
				e.preventDefault();
				el.setPointerCapture(e.pointerId);
				film.rub = { id: e.pointerId, at: [x, y], gone: 0, v: 0 };
				film.does.rub([x, y], [x, y]);
				return;
			}
			if (!onCorner(film, x, y)) {
				// somewhere else on the film: show where it comes off
				// (one springing back shows it already)
				if (!film.hovering && !film.spring) {
					gsap.timeline()
						.to(film, { pull: hover(film), duration: 0.35, ease: 'power2.out', overwrite: true })
						.to(film, { pull: rest(film), duration: 0.7, ease: 'power3.inOut' });
				}
				return;
			}
			e.preventDefault();
			film.spring = null;
			// (taken anywhere, held by the same point if it's still lifted)
			if (film.pull <= SIDE) film.side = null;
			else if (anywhere(film.s)) film.side ??= take(film);
			gsap.killTweensOf(film);
			el.setPointerCapture(e.pointerId);
			el.classList.add('is-dragging');
			// the corner follows the pointer, keeping the distance it was taken at
			// (taken anywhere, the pull moves as the pointer does from where it
			// was taken; torn, the tear's end does, along the tear, from as far
			// as it's gone, as open as it's lifted: depth, slack)
			if (isTear(film.s)) {
				film.drag = { id: e.pointerId, x0: x, y0: y, oa: film.unset ? 0 : along(film, x, y) - film.torn, depth: film.torn, from: film.torn, slack: Math.max(0, film.pull - film.torn), samples: [] };
			} else {
				const held = [film.tip[0] + film.dir[0] * film.pull, film.tip[1] + film.dir[1] * film.pull];
				film.drag = { id: e.pointerId, ox: x - held[0], oy: y - held[1], gx: x, gy: y, base: [film.dir[0] * film.pull, film.dir[1] * film.pull], samples: [] };
			}
			move(film, e);
		});
		const up = (e) => release(film, e);
		el.addEventListener('pointerup', up);
		el.addEventListener('pointercancel', up);
		// a release the browser never sends (let go outside the window, or
		// another window took over): the film lets go all the same
		el.addEventListener('lostpointercapture', up);
		el.querySelector('.grid-film__peel').addEventListener('click', () => {
			if (film.gone) return;
			film.does?.ready?.();
			finish(film);
		});
	}

	// Rubbed on, to where the pointer is now
	function rub(film, e) {
		const to = local(film, e), { at } = film.rub;
		film.does.rub(at, to);
		film.rub.gone += Math.hypot(to[0] - at[0], to[1] - at[1]);
		film.rub.at = to;
	}

	window.addEventListener('blur', () => {
		for (const film of films) if (film.drag || film.rub) release(film, { pointerId: (film.drag ?? film.rub).id });
	});

	function setHover(film, over) {
		film.hovering = over;
		aim(film, film.away.slice());
		gsap.to(film, { pull: over ? hover(film) : rest(film), duration: 0.45, ease: 'power2.out', overwrite: true });
	}

	function move(film, e) {
		const [px, py] = local(film, e);
		if (isTear(film.s)) {
			const d = film.drag;
			if (film.unset) {
				// a free tear starts once it's pulled: through where it was
				// taken, the way it's pulled (any way), from where that line
				// meets the picture's edge behind (taken just outside it, from
				// where it comes onto it), long enough to tear it in two
				const dx = px - d.x0, dy = py - d.y0;
				if (Math.hypot(dx, dy) < 8) return;
				const g = normalize([dx, dy]);
				const span = (p, v, size) => (Math.abs(v) < 1e-6 ? (p >= 0 && p <= size ? [-Infinity, Infinity] : [Infinity, -Infinity]) : [Math.min(-p / v, (size - p) / v), Math.max(-p / v, (size - p) / v)]);
				const [ax, bx] = span(d.x0, g[0], film.w), [ay, by] = span(d.y0, g[1], film.h);
				const t0 = Math.max(ax, ay), t1 = Math.min(bx, by);
				if (!(t1 > 0 && t1 - t0 > 0.25 * Math.min(film.w, film.h))) return;
				const o = [d.x0 + g[0] * t0, d.y0 + g[1] * t0];
				film.line = { of: [o[0] / film.w, o[1] / film.h], g };
				film.unset = false;
				tearTip(film);
				film.el.dataset.corner = 'tear';
				film.clipKey = '';
				d.oa = along(film, d.x0, d.y0);
			}
			d.depth = Math.max(0, along(film, px, py) - d.oa);
			film.pull = d.depth + d.slack;
			d.samples.push({ t: performance.now(), pull: film.pull, angle: 0, x: px, y: py });
			if (d.samples.length > 6) d.samples.shift();
			return;
		}
		const d = film.drag, free = anywhere(film.s);
		const x = free ? d.base[0] + px - d.gx : px - d.ox - film.tip[0];
		const y = free ? d.base[1] + py - d.gy : py - d.oy - film.tip[1];
		// only over itself: from its corner, or from the point it peels from
		// once it's pulled
		const len = Math.hypot(x, y);
		if (free && !film.side && len > SIDE) {
			aim(film, [x / len, y / len]);
			take(film);
		}
		const from = signs(film);
		const { pull, dir } = from ? fromCorner(from, reachOf(pointsOf(film), film.tip, from), x, y, film.s.curl) : { pull: len, dir: len > 0.5 ? [x / len, y / len] : null };
		if (dir) aim(film, dir);
		film.pull = pull;
		film.drag.samples.push({ t: performance.now(), pull, angle: Math.atan2(film.dir[1], film.dir[0]), x: px, y: py });
		if (film.drag.samples.length > 6) film.drag.samples.shift();
	}

	function release(film, e) {
		if (film.rub?.id === e.pointerId) film.rub = null;
		if (!film.drag || e.pointerId !== film.drag.id) return;
		film.el.classList.remove('is-dragging');
		const s = film.drag.samples;
		const a = s[0], b = s[s.length - 1];
		const speed = b && a && b.t > a.t ? ((b.pull - a.pull) / (b.t - a.t)) * 1000 : 0;
		const thrown = throwVelocity(s);
		// the browser took the touch, to scroll the page: it wasn't a pull
		const scrolled = e.type === 'pointercancel';
		const { f } = shape(film);
		if (scrolled && isTear(film.s)) film.torn = film.drag.from;
		film.drag = null;
		// (torn: how far the tear has gone, of what was left to tear from the
		// start it shows)
		const done = isTear(film.s) ? (film.torn - rest(film)) / (axes(film).len - rest(film)) : wayOff(f, film.behind?.start ?? 0, far(film));
		if (!scrolled && (done > film.s.finishAt / 100 || (speed > FLING && film.pull > 60))) {
			finish(film, speed, thrown);
			return;
		}
		// a free tear barely started (or a touch that scrolled the page
		// instead) is none
		if (isTear(film.s) && film.tear === 'free' && film.torn < 4) {
			film.unset = true;
			film.torn = 0;
			film.el.dataset.corner = 'anywhere';
		}
		// stuck back, or down somewhere else: no longer off
		if (film.gone) {
			film.gone = false;
			film.item.classList.remove('is-peeled');
		}
		film.hovering = false;
		settling = performance.now() + 600;
		// taken anywhere, it settles flat the way it was pulled
		// (or from its point, no longer leaning)
		if (anywhere(film.s)) film.away = film.side ? straight(film.side, film.dir) : film.dir.slice();
		// a plaster or paint past KEEP stays as it's let go (kept, its rest now)
		if (!scrolled && stays(film.s) && done > KEEP / 100) {
			film.kept = film.pull;
			film.away = film.dir.slice();
			return;
		}
		// it carries on at the pointer's speed, then springs back
		const turn = b && a && b.t > a.t ? (wrap(b.angle - a.angle) / (b.t - a.t)) * 1000 : 0;
		film.spring = scrolled ? { v: 0, w: 0 } : { v: speed, w: turn };
	}

	// A film springing back to its resting corner: the pull and the fold's
	// angle, each a damped spring (stiffness, bounce), in short steps
	const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
	function step(film, dt) {
		const k = film.s.stiffness;
		const c = 2 * (1 - film.s.bounce) * Math.sqrt(k);
		const sp = film.spring;
		// (torn, only the pull: the angle is the tear's)
		const tear = isTear(film.s);
		const goal = Math.atan2(film.away[1], film.away[0]);
		let angle = tear ? goal : Math.atan2(film.dir[1], film.dir[0]);
		for (let t = 0; t < dt; t += 1 / 240) {
			const h = Math.min(1 / 240, dt - t);
			sp.v += (-k * (film.pull - rest(film)) - c * sp.v) * h;
			film.pull += sp.v * h;
			// the corner pressed flat stays flat
			if (film.pull < 0) {
				film.pull = 0;
				sp.v = Math.max(0, sp.v);
			}
			sp.w += (-k * wrap(angle - goal) - c * sp.w) * h;
			angle += sp.w * h;
		}
		// (leaning no further than it can, pulled as far as it is)
		const way = [Math.cos(angle), Math.sin(angle)], from = signs(film);
		if (!tear) aim(film, from ? leanOf(from, reachOf(pointsOf(film), film.tip, from), way, film.pull, film.s.curl) ?? film.away.slice() : way);
		if (Math.abs(film.pull - rest(film)) < 0.05 && Math.abs(sp.v) < 1 && Math.abs(wrap(angle - goal)) < 0.001 && Math.abs(sp.w) < 0.01) {
			film.pull = rest(film);
			film.behind = null;
			film.spring = null;
			if (film.kept == null) film.side = null;
			if (!tear) aim(film, film.away.slice());
		}
	}

	// A sheet back on (a polarising film, or a new one): laid down from where
	// it went, its corner last
	function layBack(film) {
		const { item, el } = film;
		Object.assign(film, { done: false, finished: false, lift: 0, loose: false, lastF: null, clipKey: '', restKey: '', hovering: false });
		el.classList.remove('is-off', 'is-loose', 'is-grab');
		// (what it left on the page is drawn with it again)
		if (film.after) {
			film.after = false;
			el.append(film.rest);
		}
		film.kept = null;
		item.append(el);
		item.classList.remove('is-peeled');
		film.pull = 0;
		film.dir = film.away.slice();
		place(film, item.getBoundingClientRect());
		el.querySelector('.grid-film__peel').focus({ preventScroll: true });
		if (reducedMotion) {
			film.pull = rest(film);
			film.gone = false;
			film.does.down?.();
			return;
		}
		// (gone, and not taken, until it's down)
		film.gone = true;
		film.pull = 2 * far(film) + 40;
		settling = performance.now() + 900;
		gsap.to(film, { pull: rest(film), duration: 0.9, ease: 'power2.inOut', overwrite: true, onComplete() {
			film.gone = false;
			film.does.down?.();
		} });
	}

	// Peels the rest off and carries the film out of the viewport; the item
	// underneath can be used once it's off. speed: how fast it was pulled as
	// it was let go, px/s; thrown, the pointer's velocity then, [x, y] px/s
	// (none from the keyboard)
	function finish(film, speed = 0, thrown = [0, 0]) {
		if (film.finished) return;
		film.finished = true;
		film.spring = null;
		gsap.killTweensOf(film);
		film.el.classList.remove('is-grab');
		film.el.classList.add('is-off');
		const { s } = film;
		const remove = () => {
			film.focused = film.el.contains(document.activeElement);
			film.done = true;
			film.el.remove();
			// a stamp's picture is gone with it, what it leaves stays
			if (isStamp(s) && !whole(s)) film.img.style.clipPath = film.pictureKey = polygon([]);
			film.left?.remove();
			if (s.wall) reveal(film);
			else if (leaves(s)) leave(film);
			film.item.classList.remove('is-lifted');
			film.does?.bare?.(() => layBack(film), film.focused);
		};
		if (reducedMotion) {
			peeled(film);
			remove();
			return;
		}
		// fully off when the flap's nearest point is past the viewport, with
		// room for its shadow
		const box = film.item.getBoundingClientRect();
		const view = [[-box.left, -box.top], [W - box.left, -box.top], [W - box.left, H - box.top], [-box.left, H - box.top]];
		const end = far(film);
		let off = end + far(film, view) + 220;
		// torn, a half's tip moves about 0.74 of the pull, and it's all off
		// once the fold is past its far corner, about 0.37
		if (isTear(s)) off = Math.max(off / 0.74, (end + 20) / 0.37);
		const lift = () => {
			film.lift = gsap.utils.clamp(0, 1, (shape(film).f - end) / 500);
		};
		// thrown: its corner flies on with the throw's momentum until
		// it's out of the window (flyOff()), the rest peeling the way it
		// goes; torn, along the tear
		if (isTear(s)) {
			const along = Math.max(0, thrown[0] * film.dir[0] + thrown[1] * film.dir[1]);
			flyOff({
				v: [film.dir[0] * along, film.dir[1] * along],
				dir: film.dir,
				move(dx, dy) {
					film.pull += Math.hypot(dx, dy);
					lift();
				},
				out: () => film.pull >= off,
				done: remove,
			});
			return;
		}
		const held = [film.tip[0] + film.dir[0] * film.pull, film.tip[1] + film.dir[1] * film.pull];
		const points = (isCut(s) && film.outline) || corners(film);
		flyOff({
			v: thrown,
			dir: film.dir,
			move(dx, dy) {
				held[0] += dx;
				held[1] += dy;
				const d = [held[0] - film.tip[0], held[1] - film.tip[1]];
				film.pull = Math.hypot(d[0], d[1]);
				film.dir = [d[0] / film.pull, d[1] / film.pull];
				film.lift = gsap.utils.clamp(0, 1, (shape(film).f - far(film)) / 500);
			},
			out() {
				const b = film.item.getBoundingClientRect(), { f, r } = shape(film);
				return flippedOff(points, film.tip, film.dir, f, r, [-b.left, -b.top, W - b.left, H - b.top], 8 + 2 * r + film.lift * 110);
			},
			done: remove,
		});
	}
}
