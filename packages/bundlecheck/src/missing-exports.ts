import * as esbuild from "esbuild";

/**
 * The entry file bundlecheck writes in its temp directory. esbuild reports it
 * by this path because builds run with absWorkingDir set to that directory.
 */
export const ENTRY_FILE_NAME = "entry.js";

/**
 * Most export names to list in the error before truncating, so a package with
 * hundreds of exports does not flood the terminal.
 */
const MAX_LISTED_EXPORTS = 30;

/**
 * Matches esbuild's error for a named import the target module does not export,
 * e.g.: No matching export in "node_modules/uuid/dist/index.js" for import
 * "uuidv4".
 */
const MISSING_EXPORT_PATTERN = /^No matching export in ".+" for import "(.+)"$/;

/**
 * Reads the import path from a generated entry line, e.g. `import { v4 } from
 * "uuid";`.
 */
const IMPORT_PATH_PATTERN = /from\s+"([^"]+)"/;

/**
 * A JavaScript identifier. Only these names can appear in the `import { … }`
 * that bundlecheck generates, and the check also keeps package-controlled
 * string export names (which can hold terminal escape codes) out of the output.
 */
const IDENTIFIER_PATTERN = /^[\p{ID_Start}$_][\p{ID_Continue}$‌‍]*$/u;

type EsbuildBuildFailure = {
	errors: Array<{
		text: string;
		location?: { file?: string; lineText?: string } | null;
	}>;
};

/**
 * Check if an error is an esbuild BuildFailure. BuildFailure has an `errors`
 * array with structured error objects.
 */
export function isEsbuildBuildFailure(
	error: unknown,
): error is EsbuildBuildFailure {
	return (
		typeof error === "object" &&
		error !== null &&
		"errors" in error &&
		Array.isArray((error as { errors: unknown }).errors)
	);
}

type MissingExportOptions = {
	/**
	 * The error thrown by esbuild.build.
	 */
	error: unknown;
	/**
	 * The export names the user asked for.
	 */
	requestedExports: string[] | undefined;
	/**
	 * The temp directory holding the entry file and node_modules.
	 */
	tmpDir: string;
	/**
	 * Build options reused to list a module's real exports.
	 */
	platform: esbuild.Platform;
	external: string[];
	target: string;
};

/**
 * List the identifier export names of an import path by bundling `export *`
 * from it and reading the metafile. Returns an empty list if that build fails.
 */
async function listModuleExports(
	importPath: string,
	options: Omit<MissingExportOptions, "error" | "requestedExports">,
): Promise<string[]> {
	const { tmpDir, ...buildOptions } = options;
	try {
		const result = await esbuild.build({
			stdin: {
				contents: `export * from ${JSON.stringify(importPath)};`,
				resolveDir: tmpDir,
			},
			absWorkingDir: tmpDir,
			bundle: true,
			write: false,
			format: "esm",
			metafile: true,
			logLevel: "silent",
			loader: { ".node": "empty" },
			...buildOptions,
		});
		const [output] = Object.values(result.metafile.outputs);
		return output
			? output.exports.filter((name) => IDENTIFIER_PATTERN.test(name)).sort()
			: [];
	} catch {
		return [];
	}
}

/**
 * Turn esbuild's "No matching export" failures in bundlecheck's own entry file
 * into a readable error that names the real exports of each import path.
 * Returns undefined for any other error, including a missing export inside the
 * package itself.
 */
export async function getMissingExportError(
	options: MissingExportOptions,
): Promise<Error | undefined> {
	const { error, requestedExports, ...listOptions } = options;
	if (!requestedExports || !isEsbuildBuildFailure(error)) {
		return undefined;
	}

	// Missing names grouped by the import path they were requested from.
	const missingByImportPath = new Map<string, string[]>();
	for (const { text, location } of error.errors) {
		const name = MISSING_EXPORT_PATTERN.exec(text)?.[1];
		const importPath = location?.lineText
			? IMPORT_PATH_PATTERN.exec(location.lineText)?.[1]
			: undefined;
		if (
			name &&
			importPath &&
			location?.file === ENTRY_FILE_NAME &&
			requestedExports.includes(name)
		) {
			const names = missingByImportPath.get(importPath) ?? [];
			missingByImportPath.set(importPath, [...names, name]);
		}
	}
	if (missingByImportPath.size === 0) {
		return undefined;
	}

	const sentences: string[] = [];
	for (const [importPath, missing] of missingByImportPath) {
		const quoted = missing.map((name) => `"${name}"`).join(", ");
		const noun = missing.length === 1 ? "export" : "exports";
		let sentence = `${importPath} has no ${noun} named ${quoted}.`;

		const available = await listModuleExports(importPath, listOptions);
		if (available.length > 0) {
			const listed = available.slice(0, MAX_LISTED_EXPORTS).join(", ");
			const rest = available.length - MAX_LISTED_EXPORTS;
			sentence += ` Available exports: ${listed}`;
			sentence += rest > 0 ? `, and ${rest} more.` : ".";
		}
		sentences.push(sentence);
	}
	return new Error(sentences.join("\n"));
}
