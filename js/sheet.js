// One cut-out drawn by the shader (js/filmCore.js) on a canvas over the
// whole window, or the size size() gives: what's lifted of it (the rest is
// the page's own element, clipped where it's still stuck). For the
// drag-and-drop row and the footer's word; the grid has its own
// (js/filmGrid.js).

import { FRAGMENT, VERTEX, createProgram, guardContext } from './filmCore.js';

const NAMES = ['uSize', 'uDist', 'uDpr', 'uT', 'uD', 'uF', 'uR', 'uLift', 'uEye', 'uGloss', 'uShine', 'uHaze', 'uBack', 'uEdge', 'uRect', 'uPrints', 'uPrintsOn', 'uFringe', 'uPic', 'uMatte', 'uCover', 'uCoverFront', 'uCoverBack', 'uStamp', 'uPaper', 'uUnder', 'uFull', 'uTear', 'uTearO', 'uTearG', 'uSeed', 'uCut', 'uShape', 'uShapeK', 'uVinyl'];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export function createRenderer(canvas, size = () => [window.innerWidth, window.innerHeight]) {
	const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
	if (!gl) return null;
	let program;
	try {
		program = createProgram(gl, VERTEX, FRAGMENT);
	} catch (error) {
		console.error(error);
		return null;
	}
	guardContext(canvas);
	gl.useProgram(program);
	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
	const aPos = gl.getAttribLocation(program, 'aPos');
	gl.enableVertexAttribArray(aPos);
	gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
	const u = {};
	for (const name of NAMES) u[name] = gl.getUniformLocation(program, name);
	gl.clearColor(0, 0, 0, 0);
	gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
	gl.enable(gl.BLEND);
	gl.enable(gl.SCISSOR_TEST);
	gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

	// A texture from a canvas or picture (or replaced in one)
	function texture(source, t = gl.createTexture()) {
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, t);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		if (source) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
		else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
		return t;
	}
	const blank = texture();

	// a stamp's look, and nothing of a film's
	gl.uniform1i(u.uPrints, 0);
	gl.uniform1i(u.uPic, 1);
	gl.uniform1i(u.uShape, 2);
	for (const [name, value] of [['uGloss', 0.3], ['uShine', 0], ['uHaze', 0], ['uBack', 0], ['uEdge', 0], ['uPrintsOn', 0], ['uFringe', 0], ['uMatte', 0], ['uCover', 0], ['uStamp', 1], ['uUnder', 0], ['uTear', 0], ['uCut', 1]]) gl.uniform1f(u[name], value);
	gl.uniform3f(u.uCoverFront, 0, 0, 0);
	gl.uniform3f(u.uCoverBack, 0, 0, 0);

	let W = 0, H = 0, dpr = 1, dist = 1000;
	function resize() {
		[W, H] = size();
		dpr = Math.min(window.devicePixelRatio || 1, 2);
		dist = 1.7 * Math.max(W, H);
		canvas.width = Math.ceil(W * dpr);
		canvas.height = Math.ceil(H * dpr);
		canvas.style.width = `${W}px`;
		canvas.style.height = `${H}px`;
		gl.viewport(0, 0, canvas.width, canvas.height);
	}
	resize();
	window.addEventListener('resize', resize);

	function clear() {
		gl.scissor(0, 0, canvas.width, canvas.height);
		gl.clear(gl.COLOR_BUFFER_BIT);
	}

	// sh, in px on the canvas: rect (the picture), tip and dir (the pull),
	// f and r (the fold), pic and shape (textures), k (px per px of the
	// shape), paper (hex), vinyl, lift (0..1, how high off the page), seed;
	// bounds, what it can cover (by default its rectangle and its shadow
	// round it): only that is drawn
	function draw(sh) {
		const [x0, y0, x1, y1] = sh.rect;
		const m = 0.4 * Math.max(x1 - x0, y1 - y0) + 2 * sh.r + 20;
		const [bx0, by0, bx1, by1] = sh.bounds || [x0 - m, y0 - m, x1 + m, y1 + m];
		const sx = Math.max(0, Math.floor(bx0 * dpr)), sy = Math.max(0, Math.floor(canvas.height - by1 * dpr));
		gl.scissor(sx, sy, Math.max(0, Math.ceil(bx1 * dpr) - sx), Math.max(0, Math.ceil(canvas.height - by0 * dpr) - sy));
		gl.uniform2f(u.uSize, canvas.width / dpr, canvas.height / dpr);
		gl.uniform1f(u.uDist, dist);
		gl.uniform1f(u.uDpr, dpr);
		gl.uniform4f(u.uRect, x0, y0, x1, y1);
		gl.uniform4f(u.uFull, x0, y0, x1, y1);
		gl.uniform1f(u.uSeed, sh.seed || 0);
		gl.uniform2f(u.uEye, (x0 + x1) / 2 - 0.1 * dist, (y0 + y1) / 2 - 0.1 * dist);
		gl.uniform2f(u.uT, sh.tip[0], sh.tip[1]);
		gl.uniform2f(u.uD, sh.dir[0], sh.dir[1]);
		gl.uniform1f(u.uF, sh.f);
		gl.uniform1f(u.uR, sh.r);
		gl.uniform1f(u.uLift, sh.lift || 0);
		gl.uniform1f(u.uShapeK, sh.k || 1);
		gl.uniform1f(u.uVinyl, sh.vinyl || 0);
		gl.uniform3fv(u.uPaper, rgb(sh.paper));
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, blank);
		gl.activeTexture(gl.TEXTURE1);
		gl.bindTexture(gl.TEXTURE_2D, sh.pic);
		gl.activeTexture(gl.TEXTURE2);
		gl.bindTexture(gl.TEXTURE_2D, sh.shape);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	}

	return { texture, resize, clear, draw, get dpr() { return dpr; } };
}
