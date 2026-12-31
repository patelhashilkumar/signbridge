/** Finds hand, body and face points in each picture. Everything runs in this browser. */
import { FaceLandmarker, HandLandmarker, PoseLandmarker } from "@mediapipe/tasks-vision";
import type { Frame } from "./points.ts";
import { toFrame } from "./points.ts";

const ENGINE = {
	wasmLoaderPath: "/engine/vision_wasm_internal.js",
	wasmBinaryPath: "/engine/vision_wasm_internal.wasm",
};

export type Finder = (video: HTMLVideoElement, time: number) => Frame;

async function open(delegate: "GPU" | "CPU"): Promise<Finder> {
	const options = (name: string) => ({
		baseOptions: { modelAssetPath: `/models/${name}.task`, delegate },
		runningMode: "VIDEO" as const,
	});
	const hands = await HandLandmarker.createFromOptions(ENGINE, { ...options("hand"), numHands: 2 });
	const body = await PoseLandmarker.createFromOptions(ENGINE, options("pose"));
	const face = await FaceLandmarker.createFromOptions(ENGINE, options("face"));
	return (video, time) => {
		const hand = hands.detectForVideo(video, time);
		return toFrame({
			hands: hand.landmarks,
			labels: hand.handedness.map((one) => one[0]?.categoryName ?? ""),
			body: body.detectForVideo(video, time).landmarks[0],
			face: face.detectForVideo(video, time).faceLandmarks[0],
		});
	};
}

let finder: Promise<Finder> | undefined;

/** Loads the three models once, and keeps them for the next start. */
export function openFinder(): Promise<Finder> {
	finder ??= open("GPU").catch(() => open("CPU"));
	finder.catch(() => {
		finder = undefined;
	});
	return finder;
}

/** The size used for training. A smaller picture is also faster. */
export async function openCamera(video: HTMLVideoElement): Promise<() => void> {
	const stream = await navigator.mediaDevices.getUserMedia({
		audio: false,
		video: { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: "user" },
	});
	const close = () => {
		for (const track of stream.getTracks()) track.stop();
		if (video.srcObject === stream) video.srcObject = null;
	};
	video.srcObject = stream;
	try {
		await video.play();
	} catch (error) {
		close(); // never leave the camera on behind an error message
		throw error;
	}
	return close;
}
