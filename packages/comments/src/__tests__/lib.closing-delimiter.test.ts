import { describe, expect, it } from "vitest";
import { parseAndTransformComments } from "../lib.js";

/**
 * A block with several paragraphs gains no blank line before its closing
 * delimiter (issue 752).
 */
const opts = { width: 80, wrapLineComments: true, mergeLineComments: true };
const run = (input: string) =>
	parseAndTransformComments(input, opts).transformed;
const lines = (...l: string[]) => l.join("\n");

describe("parseAndTransformComments keeps the closing delimiter tight", () => {
	it("leaves a two-paragraph block unchanged", () => {
		const input = lines(
			"/**",
			" * First paragraph.",
			" *",
			" * Second paragraph.",
			" */",
			"export const a = 1;",
		);
		expect(run(input)).toBe(input);
	});

	it("adds no blank line when the last paragraph is reflowed", () => {
		const input = lines(
			"/**",
			" * Get all plume element styles with not-plume exclusion.",
			" * Each selector is wrapped to exclude .not-plume elements.",
			" *",
			" * NOTE: These styles incorporate the DEFAULT overrides from ui-styles/typography.ts",
			" * directly, since this is an internal package for this specific monorepo.",
			" */",
			"export const X = 1;",
		);
		const once = run(input);
		expect(once).toBe(
			lines(
				"/**",
				" * Get all plume element styles with not-plume exclusion. Each selector is",
				" * wrapped to exclude .not-plume elements.",
				" *",
				" * NOTE: These styles incorporate the DEFAULT overrides from",
				" * ui-styles/typography.ts directly, since this is an internal package for this",
				" * specific monorepo.",
				" */",
				"export const X = 1;",
			),
		);
		expect(run(once)).toBe(once);
	});

	it("keeps a blank line the author wrote before the closing delimiter", () => {
		const input = lines(
			"\t/**",
			"\t * First paragraph.",
			"\t *",
			"\t * Second paragraph.",
			"\t *",
			"\t */",
		);
		expect(run(input)).toBe(input);
	});
});
