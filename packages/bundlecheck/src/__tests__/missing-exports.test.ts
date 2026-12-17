import * as esbuild from "esbuild";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	getMissingExportError,
	isEsbuildBuildFailure,
} from "../missing-exports.js";

vi.mock("esbuild");

const TMP_DIR = "/tmp/bundlecheck-1";
const BASE_OPTIONS = {
	tmpDir: TMP_DIR,
	platform: "browser" as const,
	external: [],
	target: "es2022",
};

type FakeError = {
	text: string;
	location?: { file?: string; lineText?: string } | null;
};

function buildFailure(errors: FakeError[]): Error & { errors: FakeError[] } {
	return Object.assign(new Error("Build failed"), { errors });
}

/**
 * The error esbuild reports for `import { <name> } from "<importPath>"` in an
 * importing file (bundlecheck's entry.js by default).
 */
function missingExport(
	name: string,
	importPath = "uuid",
	file = "entry.js",
): FakeError {
	return {
		text: `No matching export in "node_modules/${importPath}/index.js" for import "${name}"`,
		location: { file, lineText: `import { ${name} } from "${importPath}";` },
	};
}

/**
 * Mock the listing build: the export names come from the import path in the
 * stdin contents.
 */
function mockModuleExports(exportsByImportPath: Record<string, string[]>) {
	vi.mocked(esbuild.build).mockImplementation(async (options) => {
		const importPath = JSON.parse(
			options?.stdin?.contents?.replace(/^export \* from (.+);$/, "$1") ?? "",
		) as string;
		return {
			outputFiles: [],
			errors: [],
			warnings: [],
			metafile: {
				inputs: {},
				outputs: {
					"stdin.js": { exports: exportsByImportPath[importPath] ?? [] },
				},
			},
			mangleCache: {},
		} as unknown as esbuild.BuildResult<{ write: false; metafile: true }>;
	});
}

describe("isEsbuildBuildFailure", () => {
	it("accepts errors with an errors array and rejects others", () => {
		expect(isEsbuildBuildFailure(buildFailure([]))).toBe(true);
		expect(isEsbuildBuildFailure(new Error("plain"))).toBe(false);
		expect(isEsbuildBuildFailure({ errors: "nope" })).toBe(false);
		expect(isEsbuildBuildFailure(null)).toBe(false);
		expect(isEsbuildBuildFailure("a string")).toBe(false);
	});
});

describe("getMissingExportError", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("names the missing export and lists the real ones, sorted", async () => {
		mockModuleExports({ uuid: ["v4", "NIL", "v1"] });

		const error = await getMissingExportError({
			error: buildFailure([missingExport("uuidv4")]),
			requestedExports: ["uuidv4"],
			...BASE_OPTIONS,
		});

		expect(error?.message).toBe(
			'uuid has no export named "uuidv4". Available exports: NIL, v1, v4.',
		);
	});

	it("bundles export * from the import path inside the temp directory", async () => {
		mockModuleExports({ uuid: ["v4"] });

		await getMissingExportError({
			error: buildFailure([missingExport("uuidv4")]),
			requestedExports: ["uuidv4"],
			...BASE_OPTIONS,
		});

		expect(esbuild.build).toHaveBeenCalledWith(
			expect.objectContaining({
				stdin: { contents: 'export * from "uuid";', resolveDir: TMP_DIR },
				absWorkingDir: TMP_DIR,
				platform: "browser",
				external: [],
				target: "es2022",
			}),
		);
	});

	it("names every missing export from the same import path in one sentence", async () => {
		mockModuleExports({ uuid: ["v4"] });

		const error = await getMissingExportError({
			error: buildFailure([missingExport("uuidv4"), missingExport("foo")]),
			requestedExports: ["uuidv4", "v4", "foo"],
			...BASE_OPTIONS,
		});

		expect(error?.message).toBe(
			'uuid has no exports named "uuidv4", "foo". Available exports: v4.',
		);
	});

	it("reports each import path with its own label and exports", async () => {
		mockModuleExports({ "pkg/a": ["alpha"], "pkg/b": ["beta"] });

		const error = await getMissingExportError({
			error: buildFailure([
				missingExport("One", "pkg/a"),
				missingExport("Two", "pkg/b"),
			]),
			requestedExports: ["One", "Two"],
			...BASE_OPTIONS,
		});

		expect(error?.message).toBe(
			'pkg/a has no export named "One". Available exports: alpha.\n' +
				'pkg/b has no export named "Two". Available exports: beta.',
		);
	});

	it("truncates a long list of available exports", async () => {
		const names = Array.from(
			{ length: 35 },
			(_, i) => `e${String(i).padStart(2, "0")}`,
		);
		mockModuleExports({ uuid: names });

		const error = await getMissingExportError({
			error: buildFailure([missingExport("nope")]),
			requestedExports: ["nope"],
			...BASE_OPTIONS,
		});

		expect(error?.message).toContain(", e29, and 5 more.");
		expect(error?.message).not.toContain("e30");
	});

	it("lists only identifier names, dropping string names with escape codes", async () => {
		mockModuleExports({
			uuid: ["v4", "\u001b]52;c;aGk=\u0007", "has space", "$ok", "_ok", "été"],
		});

		const error = await getMissingExportError({
			error: buildFailure([missingExport("uuidv4")]),
			requestedExports: ["uuidv4"],
			...BASE_OPTIONS,
		});

		expect(error?.message).toBe(
			'uuid has no export named "uuidv4". Available exports: $ok, _ok, v4, été.',
		);
	});

	it("still names the missing export when listing exports fails", async () => {
		vi.mocked(esbuild.build).mockRejectedValue(new Error("boom"));

		const error = await getMissingExportError({
			error: buildFailure([missingExport("uuidv4")]),
			requestedExports: ["uuidv4"],
			...BASE_OPTIONS,
		});

		expect(error?.message).toBe('uuid has no export named "uuidv4".');
	});

	it("ignores a missing export inside the package, even with a requested name", async () => {
		const error = await getMissingExportError({
			error: buildFailure([
				missingExport("foo", "dep", "node_modules/pkg/index.js"),
			]),
			requestedExports: ["foo"],
			...BASE_OPTIONS,
		});

		expect(error).toBeUndefined();
		expect(esbuild.build).not.toHaveBeenCalled();
	});

	it("ignores a missing export the user did not ask for", async () => {
		const error = await getMissingExportError({
			error: buildFailure([missingExport("internalHelper")]),
			requestedExports: ["v4"],
			...BASE_OPTIONS,
		});

		expect(error).toBeUndefined();
	});

	it("ignores errors when no exports were requested", async () => {
		const error = await getMissingExportError({
			error: buildFailure([missingExport("uuidv4")]),
			requestedExports: undefined,
			...BASE_OPTIONS,
		});

		expect(error).toBeUndefined();
	});

	it("ignores errors without a usable location", async () => {
		const text = missingExport("uuidv4").text;
		for (const location of [
			undefined,
			null,
			{ file: "entry.js" },
			{ file: "entry.js", lineText: "export { uuidv4 };" },
		]) {
			expect(
				await getMissingExportError({
					error: buildFailure([{ text, location }]),
					requestedExports: ["uuidv4"],
					...BASE_OPTIONS,
				}),
			).toBeUndefined();
		}
	});

	it("ignores other build failures and non-esbuild errors", async () => {
		for (const error of [
			buildFailure([{ text: 'Could not resolve "react"' }]),
			new Error("plain"),
			"a string",
			null,
		]) {
			expect(
				await getMissingExportError({
					error,
					requestedExports: ["v4"],
					...BASE_OPTIONS,
				}),
			).toBeUndefined();
		}
	});
});
