import { describe, expect, it } from "vitest";
import { parseAndTransformComments } from "../lib.js";

/**
 * Line breaks a reflow must respect: an unpunctuated line followed by a new
 * statement the author started on its own line (issue 794), and the closing
 * delimiter of a block with several paragraphs (issue 752).
 */
const opts = { width: 80, wrapLineComments: true, mergeLineComments: true };
const run = (input: string) =>
	parseAndTransformComments(input, opts).transformed;
const lines = (...l: string[]) => l.join("\n");

describe("parseAndTransformComments keeps a new statement on its own line", () => {
	it("does not glue an unpunctuated line onto a capitalized one that would fit", () => {
		const input = lines(
			"/**",
			" * Default/Light colors - used as base and for .plume-light",
			" * Maps to ui-styles tokens: copy-light, copy-medium, copy-lighter, surface-medium",
			" */",
			"export const LIGHT = 1;",
		);
		const once = run(input);
		expect(once).toBe(
			lines(
				"/**",
				" * Default/Light colors - used as base and for .plume-light",
				" * Maps to ui-styles tokens: copy-light, copy-medium, copy-lighter,",
				" * surface-medium.",
				" */",
				"export const LIGHT = 1;",
			),
		);
		expect(run(once)).toBe(once);
	});

	it("keeps the break after a reflowed paragraph", () => {
		const input = lines(
			"/**",
			" * Lighter colors - for .plume-lighter (bright text",
			" * on dark)",
			" * Maps to ui-styles tokens: copy-light",
			" */",
		);
		const once = run(input);
		expect(once).toBe(
			lines(
				"/**",
				" * Lighter colors - for .plume-lighter (bright text on dark)",
				" * Maps to ui-styles tokens: copy-light.",
				" */",
			),
		);
		expect(run(once)).toBe(once);
	});

	it("still joins a capitalized word that did not fit on the line above", () => {
		const input = lines(
			"/**",
			" * The provider reads the token from the outer context that is registered by the",
			" * React tree above it",
			" */",
		);
		expect(run(input)).toBe(
			lines(
				"/**",
				" * The provider reads the token from the outer context that is registered by the",
				" * React tree above it.",
				" */",
			),
		);
	});

	it("joins when the reflowed line above leaves no room for the capitalized word", () => {
		// "React" fits after "the", but not once "by the" joins the long line.
		const input = lines(
			"/**",
			" * The provider reads the token from the outer context that is registered",
			" * by the",
			" * React tree above it",
			" */",
		);
		const once = run(input);
		expect(once).toBe(
			lines(
				"/**",
				" * The provider reads the token from the outer context that is registered by the",
				" * React tree above it.",
				" */",
			),
		);
		expect(run(once)).toBe(once);
	});

	it("still joins after a comma or a sentence end", () => {
		const input = lines(
			"/**",
			" * Reads the token,",
			" * Then the user. Ends here.",
			" * Next sentence",
			" */",
		);
		expect(run(input)).toBe(
			lines(
				"/**",
				" * Reads the token, Then the user. Ends here. Next sentence.",
				" */",
			),
		);
	});

	it.each([
		["after an article", "Anchor it on the", "Playwright config first"],
		["after an auxiliary", "We do", "NOT reuse the server"],
		[
			"inside a quote",
			'Title-case it: "science-fiction" becomes "Science',
			'Fiction"',
		],
		["inside parentheses", "It runs once (see the", "Retry docs)"],
		["inside a code span", "Call `useThing", "Fast()` first"],
	])("joins a capitalized name %s", (_, above, below) => {
		const input = lines("/**", ` * ${above}`, ` * ${below}`, " */");
		expect(run(input)).toBe(lines("/**", ` * ${above} ${below}.`, " */"));
	});

	it("does not glue a merged // line onto a new statement", () => {
		const input = lines(
			"foo();",
			"// Default/Light colors - used as base and for .plume-light",
			"// Maps to ui-styles tokens: copy-light",
			"bar();",
		);
		const once = run(input);
		expect(once).toBe(
			lines(
				"foo();",
				"/**",
				" * Default/Light colors - used as base and for .plume-light",
				" * Maps to ui-styles tokens: copy-light.",
				" */",
				"bar();",
			),
		);
		expect(run(once)).toBe(once);
	});
});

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
