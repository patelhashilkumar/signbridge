import { readFileSync } from "node:fs";
import * as ort from "onnxruntime-web/wasm";
import { expect, it } from "vite-plus/test";
import type { Info } from "../src/model.ts";
import { decide } from "../src/model.ts";
import { FRAMES } from "../src/normalise.ts";
import { POINTS } from "../src/points.ts";

const info = JSON.parse(readFileSync("public/model/info.json", "utf8")) as Info;

it("gives the same scores as Python on 50 samples", async () => {
	ort.env.wasm.numThreads = 1;
	ort.env.wasm.wasmPaths = undefined;
	const session = await ort.InferenceSession.create(
		new Uint8Array(readFileSync("public/model/signs.onnx")),
	);
	const bytes = readFileSync("web/test/samples.bin");
	const all = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
	const size = FRAMES * POINTS * 3;
	const words = info.words.length;
	for (let i = 0; i < 50; i += 1) {
		const { scores } = await session.run({
			frames: new ort.Tensor("float32", all.slice(i * size, (i + 1) * size), [
				1,
				FRAMES,
				POINTS,
				3,
			]),
		});
		const mine = scores?.data as Float32Array;
		const theirs = all.subarray(50 * size + i * words, 50 * size + (i + 1) * words);
		expect(mine.indexOf(Math.max(...mine))).toBe(theirs.indexOf(Math.max(...theirs)));
		expect(
			Math.max(...mine.map((value, k) => Math.abs(value - (theirs[k] ?? Number.NaN)))),
		).toBeLessThan(0.001);
	}
});

it("says it is not sure when no word is likely enough", () => {
	const facts = { words: ["a", "b", "c"], temperature: 1, threshold: 0.6 };
	expect(decide([5, 0, 0], facts).word).toBe("a");
	expect(decide([1, 0.9, 0.8], facts)).toMatchObject({
		word: null,
		top: [{ word: "a" }, { word: "b" }, { word: "c" }],
	});
});
