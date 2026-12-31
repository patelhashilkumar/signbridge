/** Runs the trained model with ONNX Runtime, on the CPU of this device. */
import * as ort from "onnxruntime-web/wasm";
import { FRAMES } from "./normalise.ts";
import { POINTS } from "./points.ts";

/** Made by export/onnx.py: the words in order, and how sure the model must be. */
export type Info = { words: string[]; temperature: number; threshold: number };
export type Guess = { word: string; p: number };
export type Answer = { word: string | null; top: Guess[] };

export function decide(scores: ArrayLike<number>, { words, temperature, threshold }: Info): Answer {
	const values = Array.from(scores, (score) => score / temperature);
	const highest = Math.max(...values);
	const parts = values.map((value) => Math.exp(value - highest));
	const sum = parts.reduce((total, part) => total + part, 0);
	const top = words
		.map((word, i) => ({ word, p: (parts[i] ?? 0) / sum }))
		.toSorted((a, b) => b.p - a.p)
		.slice(0, 3);
	const best = top[0];
	return { word: best && best.p >= threshold ? best.word : null, top };
}

export async function openModel(
	bytes: ArrayBuffer | Uint8Array,
	info: Info,
): Promise<(clean: Float32Array) => Promise<Answer>> {
	const session = await ort.InferenceSession.create(bytes as Uint8Array, {
		executionProviders: ["wasm"],
	});
	return async (clean) => {
		const input = new ort.Tensor("float32", clean, [1, FRAMES, POINTS, 3]);
		const { scores } = await session.run({ frames: input });
		return decide(scores?.data as Float32Array, info);
	};
}

export function useLocalEngine(): void {
	ort.env.wasm.numThreads = 1;
	ort.env.wasm.wasmPaths = {
		wasm: "/engine/ort-wasm-simd-threaded.wasm",
		mjs: "/engine/ort-wasm-simd-threaded.mjs",
	};
}
