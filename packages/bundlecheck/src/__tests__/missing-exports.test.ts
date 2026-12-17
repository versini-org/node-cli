import path from "node:path";
import * as esbuild from "esbuild";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getMissingExportError } from "../missing-exports.js";

vi.mock("esbuild");

const MODULE_PATH = "/tmp/bundlecheck-1/node_modules/uuid/dist/index.js";
const BUILD_OPTIONS = {
	platform: "browser" as const,
	external: [],
	target: "es2022",
};

function buildFailure(texts: string[]): Error & { errors: { text: string }[] } {
	return Object.assign(new Error("Build failed"), {
		errors: texts.map((text) => ({ text })),
	});
}

function missingExport(name: string, modulePath = MODULE_PATH): string {
	return `No matching export in "${modulePath}" for import "${name}"`;
}

function mockModuleExports(exports: string[]): void {
	vi.mocked(esbuild.build).mockResolvedValue({
		outputFiles: [],
		errors: [],
		warnings: [],
		metafile: { inputs: {}, outputs: { "stdin.js": { exports } } },
		mangleCache: {},
	} as unknown as esbuild.BuildResult<{ write: false; metafile: true }>);
}

describe("getMissingExportError", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("names the missing export and lists the real ones, sorted", async () => {
		mockModuleExports(["v4", "NIL", "v1"]);

		const error = await getMissingExportError({
			error: buildFailure([missingExport("uuidv4")]),
			requestedExports: ["uuidv4"],
			importPath: "uuid",
			...BUILD_OPTIONS,
		});

		expect(error?.message).toBe(
			'uuid has no export named "uuidv4". Available exports: NIL, v1, v4.',
		);
	});

	it("bundles export * from the module esbuild named, with the same options", async () => {
		mockModuleExports(["v4"]);

		await getMissingExportError({
			error: buildFailure([missingExport("uuidv4")]),
			requestedExports: ["uuidv4"],
			importPath: "uuid",
			...BUILD_OPTIONS,
		});

		expect(esbuild.build).toHaveBeenCalledWith(
			expect.objectContaining({
				stdin: {
					contents: `export * from ${JSON.stringify(MODULE_PATH)};`,
					resolveDir: path.dirname(MODULE_PATH),
				},
				...BUILD_OPTIONS,
			}),
		);
	});

	it("resolves a relative module path against the working directory", async () => {
		mockModuleExports(["v4"]);
		const relative = "node_modules/uuid/dist/index.js";

		await getMissingExportError({
			error: buildFailure([missingExport("uuidv4", relative)]),
			requestedExports: ["uuidv4"],
			importPath: "uuid",
			...BUILD_OPTIONS,
		});

		const [[options]] = vi.mocked(esbuild.build).mock.calls;
		expect(options?.stdin?.contents).toBe(
			`export * from ${JSON.stringify(path.resolve(relative))};`,
		);
	});

	it("names every missing export in one message", async () => {
		mockModuleExports(["v4"]);

		const error = await getMissingExportError({
			error: buildFailure([missingExport("uuidv4"), missingExport("foo")]),
			requestedExports: ["uuidv4", "v4", "foo"],
			importPath: "uuid",
			...BUILD_OPTIONS,
		});

		expect(error?.message).toBe(
			'uuid has no exports named "uuidv4", "foo". Available exports: v4.',
		);
	});

	it("truncates a long list of available exports", async () => {
		const names = Array.from(
			{ length: 35 },
			(_, i) => `e${String(i).padStart(2, "0")}`,
		);
		mockModuleExports(names);

		const error = await getMissingExportError({
			error: buildFailure([missingExport("nope")]),
			requestedExports: ["nope"],
			importPath: "big-package",
			...BUILD_OPTIONS,
		});

		expect(error?.message).toContain(", e29, and 5 more.");
		expect(error?.message).not.toContain("e30");
	});

	it("still names the missing export when listing exports fails", async () => {
		vi.mocked(esbuild.build).mockRejectedValue(new Error("boom"));

		const error = await getMissingExportError({
			error: buildFailure([missingExport("uuidv4")]),
			requestedExports: ["uuidv4"],
			importPath: "uuid",
			...BUILD_OPTIONS,
		});

		expect(error?.message).toBe('uuid has no export named "uuidv4".');
	});

	it("ignores a missing export the user did not ask for", async () => {
		const error = await getMissingExportError({
			error: buildFailure([missingExport("internalHelper")]),
			requestedExports: ["v4"],
			importPath: "uuid",
			...BUILD_OPTIONS,
		});

		expect(error).toBeUndefined();
		expect(esbuild.build).not.toHaveBeenCalled();
	});

	it("ignores errors when no exports were requested", async () => {
		const error = await getMissingExportError({
			error: buildFailure([missingExport("uuidv4")]),
			requestedExports: undefined,
			importPath: "uuid",
			...BUILD_OPTIONS,
		});

		expect(error).toBeUndefined();
	});

	it("ignores other build failures and non-esbuild errors", async () => {
		for (const error of [
			buildFailure(['Could not resolve "react"']),
			new Error("plain"),
			"a string",
			null,
		]) {
			expect(
				await getMissingExportError({
					error,
					requestedExports: ["v4"],
					importPath: "uuid",
					...BUILD_OPTIONS,
				}),
			).toBeUndefined();
		}
	});
});
