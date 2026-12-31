import { defineConfig } from "vite-plus";

export default defineConfig({
	build: { target: "es2023", chunkSizeWarningLimit: 1200, assetsInlineLimit: 0 },
	resolve: {
		conditions: ["onnxruntime-web-use-extern-wasm", "module", "browser", "import", "default"],
	},
	fmt: {
		useTabs: true,
		ignorePatterns: [
			"**/*.md",
			"**/*.html",
			"**/*.json",
			"**/*.py",
			"public/**",
			"data/**",
			"results/**",
		],
	},
	lint: { ignorePatterns: ["public/**", "dist/**"], options: { typeAware: true, typeCheck: true } },
	test: { include: ["web/test/**/*.test.ts"] },
});
