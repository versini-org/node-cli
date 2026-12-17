import path from "node:path";
import * as esbuild from "esbuild";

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
const MISSING_EXPORT_PATTERN =
	/^No matching export in "(.+)" for import "(.+)"$/;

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
	 * The import path shown to the user, e.g. "uuid" or "pkg/subpath".
	 */
	importPath: string;
	/**
	 * Build options reused to list the module's real exports.
	 */
	platform: esbuild.Platform;
	external: string[];
	target: string;
};

/**
 * List the runtime export names of an ES module by bundling `export *` from it
 * and reading the metafile. Returns an empty list if that build fails.
 */
async function listModuleExports(
	modulePath: string,
	options: Pick<MissingExportOptions, "platform" | "external" | "target">,
): Promise<string[]> {
	try {
		const result = await esbuild.build({
			stdin: {
				contents: `export * from ${JSON.stringify(modulePath)};`,
				resolveDir: path.dirname(modulePath),
			},
			bundle: true,
			write: false,
			format: "esm",
			metafile: true,
			logLevel: "silent",
			loader: { ".node": "empty" },
			...options,
		});
		const [output] = Object.values(result.metafile.outputs);
		return output ? [...output.exports].sort() : [];
	} catch {
		return [];
	}
}

/**
 * Turn esbuild's "No matching export" failure for an export the user asked for
 * into a readable error that names the real exports. Returns undefined for any
 * other error, including a missing export inside the package itself.
 */
export async function getMissingExportError(
	options: MissingExportOptions,
): Promise<Error | undefined> {
	const { error, requestedExports, importPath, ...buildOptions } = options;
	if (
		!requestedExports ||
		typeof error !== "object" ||
		error === null ||
		!("errors" in error) ||
		!Array.isArray(error.errors)
	) {
		return undefined;
	}

	const missing: string[] = [];
	let modulePath: string | undefined;
	for (const err of error.errors as Array<{ text?: unknown }>) {
		const match =
			typeof err.text === "string" && MISSING_EXPORT_PATTERN.exec(err.text);
		if (match && requestedExports.includes(match[2])) {
			// esbuild prints paths relative to its working directory.
			modulePath ??= path.resolve(match[1]);
			missing.push(match[2]);
		}
	}
	if (!modulePath) {
		return undefined;
	}

	const quoted = missing.map((name) => `"${name}"`).join(", ");
	const noun = missing.length === 1 ? "export" : "exports";
	let message = `${importPath} has no ${noun} named ${quoted}.`;

	const available = await listModuleExports(modulePath, buildOptions);
	if (available.length > 0) {
		const listed = available.slice(0, MAX_LISTED_EXPORTS).join(", ");
		const rest = available.length - MAX_LISTED_EXPORTS;
		message += ` Available exports: ${listed}`;
		message += rest > 0 ? `, and ${rest} more.` : ".";
	}
	return new Error(message);
}
