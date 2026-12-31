// Puts the engines next to the page, so that no other site is contacted.
import { cpSync, mkdirSync } from "node:fs";

mkdirSync("public/engine", { recursive: true });
for (const [from, files] of [
	[
		"node_modules/onnxruntime-web/dist",
		["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"],
	],
	[
		"node_modules/@mediapipe/tasks-vision/wasm",
		["vision_wasm_internal.js", "vision_wasm_internal.wasm"],
	],
]) {
	for (const file of files) cpSync(`${from}/${file}`, `public/engine/${file}`);
}
