/**
 * Two pearl hands that sign a word, from the points of real recordings (public/model/replays.bin, made by
 * scripts/make_replays.py). The shape is worked out for every pixel on the graphics card: round bones that melt together.
 */
import { BONES, boneHand, palmOf, spotAt } from "./hands.ts";
import { POINTS } from "./points.ts";

const SIGN_MS = 1900;
const PAUSE_MS = 350;
const FIRST = ["Hello", "Happy", "Bird", "House", "Thank you", "Teacher"];
const STILL_AT = 0.5;
const [FROM, TO] = [0.16, 0.84];
const [NOSE, LEFT, RIGHT] = [42, 43, 44];
const SLOW_MS = 24;
const FAST_MS = 13;

const VERTEX = `#version 300 es
in vec2 spot; void main() { gl_Position = vec4(spot, 0.0, 1.0); }`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size; uniform vec4 frame; uniform float clock;
uniform vec4 bones[${BONES * 4}]; uniform vec4 around[2];
out vec4 colour;
float bone(vec3 p, vec4 a, vec4 b) {
	vec3 pa = p - a.xyz, ba = b.xyz - a.xyz;
	float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
	return length(pa - ba * h) - mix(a.w, b.w, h);
}
float melt(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float hand(vec3 p, int n) {
	vec4 ball = around[n];
	if (ball.w <= 0.0) return 1e3;
	float far = length(p - ball.xyz) - ball.w;
	if (far > 0.25) return far;
	float d = 1e3; int from = n * ${BONES * 2};
	for (int finger = 0; finger < 5; finger++) {
		float one = 1e3;
		for (int i = 0; i < 4; i++) { int at = from + (finger * 4 + i) * 2; one = melt(one, bone(p, bones[at], bones[at + 1]), 0.02); }
		d = melt(d, one, 0.045);
	}
	for (int i = 20; i < ${BONES}; i++) { int at = from + i * 2; d = melt(d, bone(p, bones[at], bones[at + 1]), 0.09); }
	return d;
}
float scene(vec3 p) { return min(hand(p, 0), hand(p, 1)); }
vec3 pearl(float t) { return 0.62 + 0.38 * cos(6.2832 * (t + vec3(0.02, 0.36, 0.62))); }
vec3 sky(vec3 d) {
	vec3 c = mix(vec3(0.78, 0.74, 0.95), vec3(1.0, 0.97, 0.95), smoothstep(-0.6, 0.8, d.y));
	c += vec3(1.0, 0.95, 0.9) * 1.5 * smoothstep(0.78, 0.96, dot(d, normalize(vec3(-0.5, 0.75, 0.55))));
	c += vec3(0.7, 0.9, 1.0) * 0.9 * smoothstep(0.86, 0.97, dot(d, normalize(vec3(0.85, 0.15, 0.5))));
	return c;
}
void main() {
	vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
	vec3 eye = vec3(0.0, frame.w, 7.0);
	vec3 p = vec3((at - frame.xy) / frame.z, 0.6);
	vec3 way = normalize(p - eye);
	float gone = 0.0, d = 0.0, closest = 1.0, best = 0.0;
	for (int i = 0; i < 56; i++) {
		d = scene(p + way * gone);
		if (d < closest) { closest = d; best = gone; }
		if (d < 0.0015 || gone > 2.4) break;
		gone += d * 0.92;
	}
	float edge = 1.4 / frame.z;
	if (closest > edge) { colour = vec4(0.0); return; }
	vec3 q = p + way * best;
	vec2 e = vec2(0.004, -0.004);
	vec3 n = normalize(e.xyy * scene(q + e.xyy) + e.yyx * scene(q + e.yyx) + e.yxy * scene(q + e.yxy) + e.xxx * scene(q + e.xxx));
	vec3 up = vec3(n.x, -n.y, n.z), look = vec3(way.x, -way.y, way.z);
	float rim = pow(1.0 - max(0.0, dot(up, -look)), 2.2);
	float hollow = clamp(0.35 + 0.65 * scene(q + n * 0.11) / 0.11, 0.0, 1.0);
	float day = 0.5 + 0.5 * dot(up, normalize(vec3(-0.45, 0.8, 0.5)));
	vec3 film = pearl(0.55 * rim + 0.28 * up.y + 0.16 * up.x + 0.10 * q.x + clock * 0.03);
	vec3 base = mix(vec3(0.40, 0.31, 0.66), vec3(0.97, 0.93, 0.98), day);
	vec3 c = base * mix(vec3(1.0), film, 0.62);
	c = mix(c, sky(reflect(look, up)) * mix(vec3(1.0), film, 0.45), 0.20 + 0.55 * rim);
	c *= mix(vec3(0.50, 0.40, 0.72), vec3(1.0), hollow);
	// The forearm fades into the air before the elbow.
	float arm = 1.0;
	for (int i = 0; i < 2; i++) {
		if (around[i].w <= 0.0) continue;
		vec4 a = bones[i * ${BONES * 2} + ${BONES * 2 - 2}], b = bones[i * ${BONES * 2} + ${BONES * 2 - 1}];
		float along = dot(q.xy - a.xy, b.xy - a.xy) / max(1e-4, dot(b.xy - a.xy, b.xy - a.xy));
		if (hand(q, i) < edge * 3.0 + 0.01) arm = 1.0 - smoothstep(0.10, 0.80, along);
	}
	float alpha = arm * (1.0 - smoothstep(0.0, edge, closest));
	colour = vec4(clamp(c, 0.0, 1.0) * alpha, alpha);
}`;

function program(gl: WebGL2RenderingContext): WebGLProgram {
	const made = gl.createProgram();
	for (const [kind, source] of [
		[gl.VERTEX_SHADER, VERTEX],
		[gl.FRAGMENT_SHADER, FRAGMENT],
	] as const) {
		const shader = gl.createShader(kind);
		if (!shader) throw new Error("No shader");
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
			throw new Error(gl.getShaderInfoLog(shader) ?? "The shader is wrong");
		gl.attachShader(made, shader);
	}
	gl.linkProgram(made);
	if (!gl.getProgramParameter(made, gl.LINK_STATUS))
		throw new Error(gl.getProgramInfoLog(made) ?? "The shader did not link");
	return made;
}

export function openSigner(
	canvas: HTMLCanvasElement,
	shadow: HTMLCanvasElement,
	words: string[],
	onWord: (index: number) => void,
) {
	const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
	const data = fetch("/model/replays.bin").then(
		async (answer) => new Int16Array(await answer.arrayBuffer()),
	);
	const bones = new Float32Array(BONES * 8 * 2);
	const around = new Float32Array(8);
	let clips: Int16Array | undefined;
	let palms = [0.45, 0.45];
	let word = 0;
	let isChosen = false;
	let start = 0;
	let round = 0;
	let sharp = Math.min(1.5, devicePixelRatio);
	let [last, slow] = [0, 16];

	const gl = canvas.getContext("webgl2", {
		alpha: true,
		premultipliedAlpha: true,
		antialias: false,
	});
	const made = gl && program(gl);
	const at = (name: string) => (gl && made ? gl.getUniformLocation(made, name) : null);
	const [size, frameAt, clock, bonesAt, aroundAt] = [
		"size",
		"frame",
		"clock",
		"bones",
		"around",
	].map(at);
	if (gl && made) {
		gl.useProgram(made);
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
		const spot = gl.getAttribLocation(made, "spot");
		gl.enableVertexAttribArray(spot);
		gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0);
	}

	/** Pixels for one shoulder width, and where the middle of the shoulders stands. */
	const layout = (width: number, height: number) => ({
		x: width / 2,
		y: height * (width < height ? 0.3 : 0.34),
		scale: width < height ? width / 2.7 : Math.min(width / 1.9, height / 2.05),
	});

	function shape(time: number) {
		if (!clips) return;
		const bytes = clips;
		const find = (point: number) => spotAt(bytes, POINTS, word, point, time);
		for (const hand of [0, 1]) {
			const part = bones.subarray(hand * BONES * 8, (hand + 1) * BONES * 8);
			const isSeen = boneHand(find, hand, palms[hand] ?? 0.45, part);
			let [x, y, z, most] = [0, 0, 0, 0];
			if (isSeen) {
				for (let i = 0; i < BONES * 2; i += 1) {
					x += (part[i * 4] ?? 0) / (BONES * 2);
					y += (part[i * 4 + 1] ?? 0) / (BONES * 2);
					z += (part[i * 4 + 2] ?? 0) / (BONES * 2);
				}
				for (let i = 0; i < BONES * 2; i += 1)
					most = Math.max(
						most,
						Math.hypot(
							(part[i * 4] ?? 0) - x,
							(part[i * 4 + 1] ?? 0) - y,
							(part[i * 4 + 2] ?? 0) - z,
						) + (part[i * 4 + 3] ?? 0),
					);
			}
			around.set([x, y, z, most], hand * 4);
		}
	}

	function paint(time: number, now: number) {
		if (!gl || !clips) return;
		shape(time);
		const { x, y, scale } = layout(canvas.width, canvas.height);
		gl.viewport(0, 0, canvas.width, canvas.height);
		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT);
		gl.uniform2f(size ?? null, canvas.width, canvas.height);
		gl.uniform4f(frameAt ?? null, x, y, scale, 0.3);
		gl.uniform1f(clock ?? null, now / 1000);
		gl.uniform4fv(bonesAt ?? null, bones);
		gl.uniform4fv(aroundAt ?? null, around);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	}

	/** A soft shape of a head and shoulders behind the word: where the hands are matters in a sign. */
	function drawShadow() {
		const pen = shadow.getContext("2d");
		if (!pen || !clips) return;
		const bytes = clips;
		const [nose, left, right] = [NOSE, LEFT, RIGHT].map((point) =>
			spotAt(bytes, POINTS, word, point, STILL_AT),
		);
		const { width, height } = shadow;
		pen.setTransform(1, 0, 0, 1, 0, 0);
		pen.clearRect(0, 0, width, height);
		if (!nose || !left || !right) return;
		const { x, y, scale } = layout(width, height);
		pen.setTransform(scale, 0, 0, scale, x, y);
		const fade = pen.createLinearGradient(0, -1.4, 0, 1.7);
		fade.addColorStop(0, "#b9a8ee");
		fade.addColorStop(0.5, "#d3c2f3");
		fade.addColorStop(1, "#d3c2f300");
		pen.fillStyle = pen.strokeStyle = fade;
		pen.beginPath();
		pen.ellipse(nose[0], nose[1] - 0.1, 0.33, 0.45, 0, 0, Math.PI * 2);
		pen.fill();
		const low = Math.max(left[1], right[1]);
		pen.lineJoin = "round";
		pen.lineWidth = 0.36;
		pen.beginPath();
		pen.moveTo(nose[0], nose[1] + 0.35);
		pen.lineTo(Math.max(left[0], right[0]) - 0.02, low + 0.14);
		pen.lineTo(Math.max(left[0], right[0]) + 0.04, 3);
		pen.lineTo(Math.min(left[0], right[0]) - 0.04, 3);
		pen.lineTo(Math.min(left[0], right[0]) + 0.02, low + 0.14);
		pen.closePath();
		pen.stroke();
		pen.fill();
	}

	function choose(index: number) {
		word = index;
		if (clips) {
			const bytes = clips;
			palms = [0, 1].map((hand) => palmOf(bytes, POINTS, word, hand));
		}
		start = performance.now();
		onWord(index);
		drawShadow();
		if (isStill) paint(STILL_AT, 0);
	}

	function resize() {
		canvas.width = Math.round(canvas.clientWidth * sharp);
		canvas.height = Math.round(canvas.clientHeight * sharp);
		shadow.width = Math.round(shadow.clientWidth / 2);
		shadow.height = Math.round(shadow.clientHeight / 2);
		drawShadow();
		if (isStill) paint(STILL_AT, 0);
	}

	/** Draws fewer pixels on a slow graphics card. */
	function keepUp(now: number) {
		slow += (Math.min(100, now - last) - slow) * 0.05;
		last = now;
		if (slow > SLOW_MS && sharp > 0.5) sharp = Math.max(0.5, sharp * 0.8);
		else return;
		slow = (SLOW_MS + FAST_MS) / 2;
		resize();
	}

	function frame(now: number) {
		requestAnimationFrame(frame);
		if (scrollY > innerHeight * 1.1 || document.body.classList.contains("on")) {
			last = now;
			return;
		}
		keepUp(now);
		const passed = now - start;
		// The hands start and end at rest, below the picture, so the middle of the recording is shown.
		paint(FROM + (TO - FROM) * Math.min(1, Math.max(0, passed) / SIGN_MS), now);
		if (passed < SIGN_MS + PAUSE_MS) return;
		round += 1;
		if (isChosen) start = now;
		else choose(Math.max(0, words.indexOf(FIRST[round % FIRST.length] ?? "")));
	}

	void data.then((bytes) => {
		clips = bytes;
		choose(Math.max(0, words.indexOf(FIRST[0] ?? "")));
		new ResizeObserver(resize).observe(canvas);
		if (!isStill) requestAnimationFrame(frame);
	});
	return {
		/** Repeats one word until another is picked. */
		async play(index: number) {
			await data;
			isChosen = true;
			choose(index);
		},
	};
}
