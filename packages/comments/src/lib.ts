import { Logger } from "@node-cli/logger";
import { JSDOC_BLOCK_TAGS } from "./jsdoc-tags.js";

export const logger = new Logger({ boring: process.env.NODE_ENV === "test" });

export interface ProcessOptions {
	width: number;
	wrapLineComments: boolean;
	mergeLineComments: boolean;
}

export interface FileResult {
	original: string;
	transformed: string;
	changed: boolean;
}

interface JsDocMatch {
	indent: string;
	body: string;
	start: number;
	end: number;
}

/**
 * Safety guards / limits (defense-in-depth vs pathological or malicious input)
 * Large indentation sequences (e.g. thousands of tabs) aren't meaningful for
 * real source formatting and could be used to inflate processing time if a
 * regex exhibited super-linear behavior. Our pattern is already linear
 * (tempered), but we still cap accepted indentation length to keep work
 * bounded.
 */
const MAX_JSDOC_INDENT = 256; // characters (tabs + spaces)

/**
 * JSDoc block extraction:
 * Previous pattern used a lazy dot-all: ([\s\S]*?) which could, under
 * pathological inputs, produce excessive backtracking. We replaced it with a
 * tempered pattern that advances linearly by never letting the inner part
 * consume a closing '*\/'. This avoids catastrophic behavior while keeping
 * correctness.
 *
 * Reviewer (PR) concern: potential ReDoS on crafted inputs containing many
 * leading tabs then '/**'. Analysis: The inner quantified group
 *   (?:[^*]|\*(?!/))*
 * is unambiguous: on each iteration it consumes exactly one character and can
 * never match the closing sentinel '*\/' because of the negative lookahead. This
 * means the engine proceeds in O(n) time relative to the block body size.
 * There is no nested ambiguous quantifier (e.g. (a+)*, (.*)+, etc.). The only
 * other quantified part ^[\t ]* is a simple character class that is consumed
 * once per line start with no backtracking explosion potential.
 *
 * Defense-in-depth: we still (1) cap processed body length (see below) and
 * (2) cap accepted indentation length (MAX_JSDOC_INDENT) after match to ensure
 * we skip absurdly indented constructs.
 *
 * Pattern explanation:
 *  (^ [\t ]* )    -> capture indentation at start of line (multiline mode)
 *  /\*\*          -> opening delimiter
 *  (              -> capture group 2 body
 *    (?:[^*]      -> any non-* char
 *      |\*(?!/)   -> or a * not followed by /
 *    )*           -> repeated greedily (cannot cross closing *\/)
 *  )
 *  \n?[\t ]*\*\/   -> optional newline + trailing indent + closing *\/
 * Complexity: linear in length of the matched block.
 *
 */
const JSDOC_REGEX = /(^[\t ]*)\/\*\*((?:[^*]|\*(?!\/))*)\n?[\t ]*\*\//gm;

export function diffLines(a: string, b: string): string {
	if (a === b) {
		return "";
	}
	const A = a.split(/\n/);
	const B = b.split(/\n/);
	const out: string[] = [];
	const m = Math.max(A.length, B.length);
	for (let i = 0; i < m; i++) {
		if (A[i] === B[i]) {
			continue;
		}
		if (A[i] !== undefined) {
			out.push(`- ${A[i]}`);
		}
		if (B[i] !== undefined) {
			out.push(`+ ${B[i]}`);
		}
	}
	return out.join("\n");
}

function endsSentence(line: string): boolean {
	return /[.!?](?:['")\]]*)$/.test(line.trim());
}

function needsTerminalPunctuation(line: string): boolean {
	return /[A-Za-z0-9")\]']$/.test(line) && !endsSentence(line);
}

function maybeAddPeriod(line: string): string {
	return needsTerminalPunctuation(line) ? line + "." : line;
}

function normalizeNote(line: string): string {
	return line.replace(/^note:/i, "NOTE:");
}

/**
 * Words a statement cannot end on: articles, prepositions, conjunctions and
 * auxiliaries. A capitalized word after one of them is a name ("from the" then
 * "Playwright config"), not a new statement.
 */
const CONTINUING_WORDS = new Set(
	(
		"a an the and or nor but of to in on at by for with from into onto via as " +
		"than that which who whose if when while is are was were be been do does " +
		"did has have had will would can could should may might must not its " +
		"their our your his her"
	).split(" "),
);

/**
 * Whether `line` may start a new statement after `above`, the line before it
 * (issue 794): `line` starts with a capital letter, and `above` has no closing
 * punctuation (code at its end counts as none) and does not end on a continuing
 * word.
 */
function mayStartStatement(above: string, line: string): boolean {
	const text = above.trim();
	// A split, not /\S+$/, which backtracks on every start in a long word.
	const lastWord = (text.split(/\s/).pop() ?? "").toLowerCase();
	return (
		/^[A-Z]/.test(line) &&
		/[A-Za-z0-9")\]'`]$/.test(text) &&
		!endsSentence(text) &&
		!CONTINUING_WORDS.has(lastWord)
	);
}

/**
 * Whether `text` leaves no quote, parenthesis or code span open. Code spans are
 * dropped first, so a quote or parenthesis inside one counts for nothing.
 */
function closesAll(text: string): boolean {
	const prose = text.replace(/`[^`]*`/g, "");
	return (
		!prose.includes("`") &&
		prose.split('"').length % 2 === 1 &&
		prose.split("(").length === prose.split(")").length
	);
}

/**
 * The longest paragraph, in characters, that is wrapped again to test a
 * statement break, so a huge paragraph is not rewrapped once per line.
 */
const MAX_BREAK_PARA = 2000;

/**
 * Inline code keeps its whitespace through a reflow. While a text is collapsed
 * and split, the spaces and tabs of its code spans are held as private-use
 * characters (not whitespace, so they neither collapse nor break a line). A
 * piece keeps the hold when one of its spans has a run of two spaces or a tab
 * and every line it wraps to fits: each span then wraps as one word, so no line
 * starts inside code, and a later pass, even on a single // line, sees lines
 * that already fit and pairs the same backticks. Otherwise the piece collapses
 * as before, and so does a text whose backticks do not pair up, come in runs
 * (``code``) or are escaped, whose code has other whitespace or a NOTE, or that
 * is too long to hold.
 */
const HELD_SPACE = "\uE000";
const HELD_TAB = "\uE001";
const HELD_ANY = new RegExp(`[${HELD_SPACE}${HELD_TAB}]`);
const HELD_ALL = new RegExp(HELD_ANY.source, "g");
const HELD_RUN = new RegExp(`${HELD_SPACE}{2}|${HELD_TAB}`);
// The JSDoc body cap, so a huge // line never builds per-span arrays either.
const MAX_HELD_TEXT = 500_000;

// The text with its code held, or null when it is not held at all.
function protectCodeSpans(text: string): string | null {
	if (text.length > MAX_HELD_TEXT) {
		return null;
	}
	// One split pairs the backticks in order; an even part count means a stray.
	const parts = text.split("`");
	if (
		parts.length % 2 === 0 ||
		text.includes("``") ||
		text.includes("\\`") ||
		HELD_ANY.test(text) ||
		parts.some(
			(p, i) => i % 2 === 1 && (/[^\S \t]/.test(p) || /NOTE:[ \t]/.test(p)),
		)
	) {
		return null;
	}
	return parts
		.map((p, i) =>
			i % 2 === 1
				? p.replaceAll(" ", HELD_SPACE).replaceAll("\t", HELD_TAB)
				: p,
		)
		.join("`");
}

/**
 * Wraps a piece at `width`. Held code is kept only when the piece has a run of
 * spaces or a tab in code and every wrapped line fits and reads the same on the
 * next pass; otherwise the code collapses and the piece wraps as before.
 */
function wrapCodePiece(
	piece: string,
	width: number,
	held: boolean,
	lineComment = false,
): string[] {
	if (held && HELD_RUN.test(piece)) {
		const lines = wrapWords(piece, width, lineComment);
		// A later line opening with "note:" would be upper-cased by the next pass.
		if (lines.every((l, i) => l.length <= width && !(i && /^note:/i.test(l)))) {
			return lines.map((l) =>
				l.replace(HELD_ALL, (c) => (c === HELD_SPACE ? " " : "\t")),
			);
		}
	}
	const plain = held
		? piece.replace(HELD_ALL, " ").replace(/\s+/g, " ")
		: piece;
	return wrapWords(plain, width, lineComment);
}

/**
 * Splits a paragraph before each 'NOTE: ' that starts a word. A NOTE runs to
 * the next NOTE or the end of the paragraph, not to its first sentence, so the
 * rest of the note stays with it. Inside a NOTE, another 'NOTE: ' starts a new
 * one only after a sentence ends, so a NOTE can mention the marker.
 */
function splitAtNotes(text: string): string[] {
	const segments: string[] = [];
	// `i` is where the current segment starts; `search` skips past non-boundaries.
	let i = 0;
	let search = 0;
	for (;;) {
		const idx = text.indexOf("NOTE: ", search);
		if (idx === -1) {
			segments.push(text.slice(i).trim());
			break;
		}
		search = idx + 6;
		// Not a boundary inside a word ("FOOTNOTE: ") or at the segment start.
		if (idx === i || text[idx - 1] !== " ") {
			continue;
		}
		// Only the tail before `idx` matters, so a long NOTE is not rescanned.
		if (
			text.startsWith("NOTE: ", i) &&
			!/[.!?]['")\]]* $/.test(text.slice(Math.max(i, idx - 16), idx))
		) {
			continue;
		}
		segments.push(text.slice(i, idx).trim());
		i = idx;
	}
	return segments.filter(Boolean);
}

function isListLike(line: string): boolean {
	return /^(?:[-*+] |\d+\. )/.test(line.trim());
}

/**
 * CSS at-rules that can legitimately open a wrapped prose line in a comment
 * describing styles (e.g. "... are registered through the" followed by
 * "@keyframes rule and referenced by name"). None of these names doubles as a
 * JSDoc/TSDoc tag, so a line starting with one of them is sentence
 * continuation, not a tag. At-rules whose name IS also a JSDoc tag (@function,
 * @import, @mixin, @namespace, @property, @return) are deliberately absent so
 * real tags keep working.
 */
const CSS_AT_RULES = new Set([
	"apply",
	"charset",
	"color-profile",
	"container",
	"counter-style",
	"font-face",
	"font-feature-values",
	"font-palette-values",
	"keyframes",
	"layer",
	"media",
	"page",
	"position-try",
	"scope",
	"screen",
	"starting-style",
	"supports",
	"tailwind",
	"view-transition",
]);

function isTagLine(line: string): boolean {
	/**
	 * A JSDoc/TSDoc tag is `@name` (optionally hyphenated) and is never
	 * immediately followed by `/`. The negative lookahead excludes scoped npm
	 * package specifiers like `@auth0/auth0-react` or `@versini/ui-main` that can
	 * legitimately open a wrapped prose line; treating those as tags severs the
	 * sentence and injects a spurious period. CSS at-rules (see CSS_AT_RULES) are
	 * excluded for the same reason.
	 */
	const m = /^@([A-Za-z][\w-]*)(?![\w/-])/.exec(line.trim());
	if (!m) {
		return false;
	}
	return !CSS_AT_RULES.has(m[1].toLowerCase());
}

function isHeadingLike(line: string): boolean {
	const t = line.trim();
	if (!/:$/.test(t) || isTagLine(t)) {
		return false;
	}
	/**
	 * New heuristic: treat as heading only if composed of one or more words that
	 * each start with an uppercase letter (allows Internal IDs with
	 * dashes/underscores too). Examples considered headings: "Overview:",
	 * "Performance Notes:", "API Surface:". Non-headings (treated as sentence
	 * continuation): "tested a little bit differently:", "differently:".
	 */
	return /^[A-Z][A-Za-z0-9_-]*(?: [A-Z][A-Za-z0-9_-]*)*:$/.test(t);
}

function isCodeFence(line: string): boolean {
	return /^```/.test(line.trim());
}

/**
 * The backtick count of the code fence open after `line`, given the one open
 * before it (0 when none). A fence closes only at a bare run of at least as
 * many backticks, so ``` inside a ```` fence is code.
 */
function nextFence(open: number, line: string): number {
	const m = /^(`{3,})(.*)$/.exec(line.trim());
	if (!m) {
		return open;
	}
	if (!open) {
		return m[1].length;
	}
	return m[1].length >= open && m[2].trim() === "" ? 0 : open;
}

/**
 * Whether `line` (with its indent) is an @example tag, so not a package such as
 * "@example/ui", and not indented like code (one stray space is fine). Its body
 * is code, kept line for line like a fence, until endsExample or a closing
 * fence.
 */
function isExampleTag(line: string): boolean {
	return (
		!/^\s{2}/.test(line) &&
		isTagLine(line) &&
		/^@example(?![\w-])/.test(line.trim())
	);
}

/**
 * Whether `line` (with its indent) ends an open @example body: a known block
 * tag (see JSDOC_BLOCK_TAGS), starting lowercase, indented by at most one
 * space, like the tags isExampleTag accepts. A decorator inside the example is
 * code, so an unknown one (`@observable price = 0`), an indented or capitalized
 * one (`@Component({`) does not end it, and neither does one followed by
 * anything but a space, "{", ":" or the end of the line (`@property()`,
 * `@di.injectable()`, `@click="save"`). The JSDoc forms of the names left out
 * of the set for their CSS and Sass forms end it too: `@function` or `@mixin`
 * alone or with one name or JSDoc namepath (`do-thing`, `Cart#add`,
 * `module:foo/bar~baz`), and TypeScript's `@import` with braces, a star or a
 * default name followed by "," or "from". SCSS keeps its "(", "{" or quotes on
 * the line, so it stays code; a bare indented-syntax `@mixin theme` ends the
 * example, as it always has.
 */
function endsExample(line: string): boolean {
	const tag = /^\s?@([a-z][\w-]*)(?=[\s{:]|$)/.exec(line);
	if (tag === null) {
		return false;
	}
	const rest = line.trim();
	return (
		JSDOC_BLOCK_TAGS.has(tag[1].toLowerCase()) ||
		/^@(?:function|mixin)(?:\s+[\w$.:~#/-]+)?$/.test(rest) ||
		// Each branch owns its spaces, so no two quantifiers share a run of them.
		/^@import\s*(?:[{*]|[A-Za-z_$][\w$]*(?:\s*,|\s+from\b))/.test(rest)
	);
}

function isVisuallyIndentedCode(line: string): boolean {
	return /^\s{2,}\S/.test(line);
}

/**
 * A block kept line for line: an arrow, a comment closer or "Pattern
 * explanation:" anywhere, a regex group outside a code fence (a fenced regex
 * example does not freeze the prose around it), and with `optionalColon` an
 * optional colon (":?", as in a regex). The JSDoc reflow counts ":?" and the //
 * merge does not, as in 1.1.6, so every group the merge keeps line for line is
 * also kept by the reflow that follows it.
 */
function isStructuredBlock(lines: string[], optionalColon: boolean): boolean {
	let fence = 0;
	return lines.some((l) => {
		fence = nextFence(fence, l);
		return (
			/->/.test(l) ||
			/\*\//.test(l) ||
			(optionalColon && /:\?/.test(l)) ||
			/Pattern explanation:/i.test(l) ||
			(!fence && /\(\?:/.test(l))
		);
	});
}

/**
 * Detects linter/tool directive comments that should be left untouched. These
 * include ESLint, Biome, Prettier, TypeScript, StyleLint, and coverage tool
 * directives.
 */
function isLinterDirective(text: string): boolean {
	const trimmed = text.trim();
	return /^(@?(?:ts-ignore|ts-expect-error|ts-nocheck|ts-check)|eslint|biome-ignore|prettier-ignore|stylelint-(?:disable|enable)|c8 ignore|v8 ignore|istanbul ignore|tsc:|type:|@ts-)/i.test(
		trimmed,
	);
}

// A run of dashes can introduce a section title, not a sentence or list item.
function isVerbatimLineComment(text: string): boolean {
	return /^\s*-{3,}/.test(text) || isLinterDirective(text);
}

/**
 * A wrapped line that opens with a list marker, code fence, tag, or NOTE (or,
 * in a // comment, a directive or section rule) is read as such on the next
 * pass, which changes the comment (a stray period, a fake list item). `line` is
 * the full rest of the text, since a list marker needs words after it.
 */
function opensStructure(line: string, lineComment: boolean): boolean {
	return (
		isListLike(line) ||
		isCodeFence(line) ||
		isTagLine(line) ||
		/^note:(?: |$)/i.test(line) ||
		(lineComment && isVerbatimLineComment(line))
	);
}

function wrapWords(text: string, width: number, lineComment = false): string[] {
	const words = text.split(/\s+/).filter(Boolean);
	const lines: string[] = [];
	let cur = "";
	for (let i = 0; i < words.length; i++) {
		const w = words[i];
		if (!cur.length) {
			cur = w;
			continue;
		}
		if (cur.length + 1 + w.length <= width) {
			cur += " " + w;
			continue;
		}
		// Carry words down until the new line no longer opens a structure.
		const rest = words.slice(i).join(" ");
		let carried = "";
		while (opensStructure(carried + rest, lineComment) && cur.includes(" ")) {
			const cut = cur.lastIndexOf(" ");
			carried = `${cur.slice(cut + 1)} ${carried}`;
			cur = cur.slice(0, cut);
		}
		const next = `${carried}${w}`;
		if (opensStructure(carried + rest, lineComment)) {
			cur += ` ${next}`;
		} else {
			lines.push(cur);
			cur = next;
		}
	}
	if (cur) {
		lines.push(cur);
	}
	/**
	 * A wrapped line that reads as a heading ("Default Options:") would end the
	 * paragraph on the next pass, so join it to a neighbor.
	 */
	for (let k = 0; k < lines.length && lines.length > 1; k++) {
		if (isHeadingLike(lines[k])) {
			const into = k + 1 < lines.length ? k : k - 1;
			lines.splice(into, 2, `${lines[into]} ${lines[into + 1]}`);
			k = into - 1;
		}
	}
	return lines.length ? lines : [""];
}

function buildJsDoc(indent: string, rawBody: string, width: number): string {
	let lines = rawBody.split(/\n/).map((l) => l.replace(/^\s*\*? ?/, ""));
	/**
	 * Remove a single leading blank line (artifact of regex capture starting after
	 * /**) if content follows.
	 */
	while (
		lines.length > 1 &&
		lines[0].trim() === "" &&
		lines.some((l) => l.trim() !== "")
	) {
		lines = lines.slice(1);
	}
	/**
	 * The last line holds only the indent of the closing delimiter: drop it, or it
	 * becomes an extra ' *' line before the closing delimiter (issue 752). A blank
	 * line the author wrote there is kept.
	 */
	if (lines.length > 1 && lines[lines.length - 1].trim() === "") {
		lines = lines.slice(0, -1);
	}
	const out: string[] = [];
	let para: string[] = [];
	// Characters in `para`, counted as they are added (see MAX_BREAK_PARA).
	let paraChars = 0;
	// Backtick count of the open code fence, 0 when none.
	let fence = 0;
	let example = false;
	const prefix = indent + " * ";
	const avail = Math.max(10, width - prefix.length);

	/**
	 * Detect structured explanatory / regex description blocks where we want to
	 * preserve each original line verbatim (no paragraph joining or sentence
	 * period insertion) to avoid altering carefully aligned or enumerated lines.
	 */
	const structured = isStructuredBlock(lines, true);
	if (structured) {
		for (const raw of lines) {
			const trimmed = raw.trimEnd();
			if (trimmed === "") {
				// ensure a blank line represented by a lone '*'.
				if (
					out.length === 0 ||
					/^(?:\s*\*\s*)$/.test(out[out.length - 1]) === false
				) {
					out.push(prefix.trimEnd());
				}
				continue;
			}
			out.push(prefix + normalizeNote(trimmed));
		}
		// Consistent style: space before closing */
		return `${indent}/**\n${out.join("\n")}\n${indent} */`;
	}

	/**
	 * The wrapped lines of the waiting paragraph. Without `period`, its end is
	 * left as written, since the next line starts a new statement.
	 */
	function paraLines(period: boolean): string[] {
		// Trimmed first, so code wrapped across lines gets one joining space.
		const joined = para.map((l) => l.trim()).join(" ");
		/**
		 * A paragraph that starts like a list item ("1." on a line of its own) is a
		 * list line on the next pass, which then pairs the rest alone: not held.
		 */
		const held = isListLike(joined.replace(/\s+/g, " "))
			? null
			: protectCodeSpans(joined);
		let text = (held ?? joined).replace(/\s+/g, " ").trim();
		text = normalizeNote(text);
		if (period) {
			text = maybeAddPeriod(text);
		}
		const pieces = splitAtNotes(text);
		const wrapped: string[] = [];
		pieces.forEach((piece, i) => {
			/**
			 * Each piece starts its own line, so it gets the NOTE casing and the period
			 * that the next pass would give it. It is also the paragraph the next pass
			 * sees, so the hold is decided per piece.
			 */
			const note = normalizeNote(piece);
			const next =
				period || i < pieces.length - 1 ? maybeAddPeriod(note) : note;
			wrapped.push(...wrapCodePiece(next, avail, held !== null));
		});
		return wrapped;
	}

	function flush(): void {
		if (!para.length) {
			return;
		}
		for (const l of paraLines(true)) {
			out.push(prefix + l);
		}
		para = [];
		paraChars = 0;
	}

	function addToPara(text: string): void {
		para.push(text);
		paraChars += text.length + 1;
	}

	/**
	 * Ends the waiting paragraph without a period when `line` starts a new
	 * statement (see mayStartStatement) and its first word would have fit on the
	 * line above, both as written and once the paragraph is wrapped. The author
	 * broke the line on purpose, since a wrap only breaks before a word that does
	 * not fit. Once wrapped, the last line must leave nothing open (closesAll): it
	 * is the line the next pass sees above the break, so both passes decide alike.
	 * A line whose first word the wrap carried down, so the rest would not open a
	 * structure (see wrapWords), is not a new statement either.
	 */
	function breakBefore(line: string): void {
		const text = line.trim();
		const word = text.split(/\s/, 1)[0];
		const above = para[para.length - 1].trim();
		if (
			paraChars > MAX_BREAK_PARA ||
			above.length + 1 + word.length > avail ||
			!mayStartStatement(above, text) ||
			opensStructure(text.slice(word.length).trim(), false)
		) {
			return;
		}
		const wrapped = paraLines(false);
		const last = wrapped[wrapped.length - 1];
		if (last.length + 1 + word.length > avail || !closesAll(last)) {
			return;
		}
		for (const l of wrapped) {
			out.push(prefix + l);
		}
		para = [];
		paraChars = 0;
	}

	for (const raw of lines) {
		const trimmed = raw.trimEnd();
		const next = nextFence(fence, trimmed);
		if (next !== fence) {
			flush();
			// The prose after a fenced example reflows again.
			example = example && next !== 0;
			fence = next;
			out.push(prefix + trimmed);
			continue;
		}
		if (fence) {
			/**
			 * Inside a code fence we preserve content verbatim, but for a blank line we
			 * still prefer the canonical ' *' (no trailing space after the star) instead
			 * of ' * '.
			 */
			if (trimmed === "") {
				out.push(prefix.trimEnd());
			} else {
				out.push(prefix + trimmed);
			}
			continue;
		}
		if (example && !endsExample(trimmed)) {
			// No line of the example may overtake prose still waiting in `para`.
			flush();
			out.push(trimmed === "" ? prefix.trimEnd() : prefix + trimmed);
			continue;
		}
		example = isExampleTag(trimmed);
		if (
			trimmed === "" ||
			isListLike(trimmed) ||
			isTagLine(trimmed) ||
			isHeadingLike(trimmed) ||
			isVisuallyIndentedCode(raw) ||
			/^NOTE: /.test(normalizeNote(trimmed))
		) {
			flush();
			if (trimmed === "") {
				if (
					out.length === 0 ||
					/^(?:\s*\*\s*)$/.test(out[out.length - 1]) === false
				) {
					out.push(prefix.trimEnd());
				}
			} else {
				const noteLine = normalizeNote(trimmed);
				if (/^NOTE: /.test(noteLine)) {
					// A NOTE starts a paragraph and runs until the next boundary.
					addToPara(noteLine);
				} else {
					out.push(prefix + noteLine);
				}
			}
			continue;
		}
		if (para.length) {
			breakBefore(trimmed);
		}
		addToPara(trimmed);
	}
	flush();
	/**
	 * A fence or @example left open runs to the closing delimiter, and each pass
	 * would add one more trailing blank line inside it: keep only one.
	 */
	while (
		(fence || example) &&
		out.length > 1 &&
		out[out.length - 1] === prefix.trimEnd() &&
		out[out.length - 2] === prefix.trimEnd()
	) {
		out.pop();
	}
	/**
	 * Style: ensure a space precedes the closing *\/ for consistency with blocks
	 * generated elsewhere in this tool (merged line comment groups). Previously we
	 * emitted `${indent}*\/` which produced an off-by-one visual alignment.
	 */
	return `${indent}/**\n${out.join("\n")}\n${indent} */`;
}

function reflowJsDocBlocks(
	content: string,
	width: number,
): { content: string; blocks: number } {
	JSDOC_REGEX.lastIndex = 0;
	const blocks: JsDocMatch[] = [];
	let m: RegExpExecArray | null = JSDOC_REGEX.exec(content);
	while (m) {
		const indent = m[1] || "";
		const body = m[2] || "";
		// Body length guard protects against extremely large comment blocks.
		if (body.length <= 500_000 && indent.length <= MAX_JSDOC_INDENT) {
			blocks.push({
				indent,
				body,
				start: m.index,
				end: m.index + m[0].length,
			});
		}
		m = JSDOC_REGEX.exec(content);
	}
	if (!blocks.length) {
		return { content, blocks: 0 };
	}
	let delta = 0;
	let out = content;
	for (const b of blocks) {
		const original = out.slice(b.start + delta, b.end + delta);
		const built = buildJsDoc(b.indent, b.body, width);
		if (original !== built) {
			out = out.slice(0, b.start + delta) + built + out.slice(b.end + delta);
			delta += built.length - original.length;
		}
	}
	return { content: out, blocks: blocks.length };
}

/**
 * Wraps one // comment body to `width`, adding a period when `addPeriod` is
 * set.
 */
function wrapLineBody(
	indent: string,
	body: string,
	width: number,
	addPeriod: boolean,
): string[] {
	const prefix = indent + "// ";
	const avail = Math.max(10, width - prefix.length);
	// A list item is kept as one line once merged, so it wraps as before.
	const held = isListLike(body.replace(/\s+/g, " "))
		? null
		: protectCodeSpans(body);
	let text = normalizeNote((held ?? body).replace(/\s+/g, " ").trim());
	if (addPeriod) {
		text = maybeAddPeriod(text);
	}
	return wrapCodePiece(text, avail, held !== null, true).map((w) => prefix + w);
}

function wrapLineComments(
	content: string,
	width: number,
): { content: string; applied: boolean } {
	const lines = content.split(/\n/);
	let changed = false;
	const out: string[] = [];
	let i = 0;
	while (i < lines.length) {
		const line = lines[i];
		const m = /^(\s*)\/\/( ?)(.*)$/.exec(line);
		if (!m || /^\/\/\//.test(line)) {
			out.push(line);
			i++;
			continue;
		}
		/**
		 * Collect a group of consecutive simple // lines (not triple slash) that are
		 * eligible to be wrapped/merged. Stop before directives, section rules,
		 * URLs or triple-slash (reference) comments.
		 */
		const group: { raw: string; indent: string; body: string }[] = [];
		let j = i;
		while (j < lines.length) {
			const gm = /^(\s*)\/\/ ?(.*)$/.exec(lines[j]);
			if (!gm || /^\/\/\//.test(lines[j])) {
				break;
			}
			const body = gm[2];
			if (isVerbatimLineComment(body) || /https?:\/\//.test(body)) {
				break;
			}
			group.push({ raw: lines[j], indent: gm[1], body });
			j++;
		}
		if (group.length <= 1) {
			// Single line: existing logic (add period if needed).
			const indent = m[1];
			const body = m[3];
			if (isVerbatimLineComment(body) || /https?:\/\//.test(body)) {
				out.push(line);
				i++;
				continue;
			}
			const wrapped = wrapLineBody(indent, body, width, true);
			if (wrapped.join("\n") !== line) {
				changed = true;
			}
			out.push(...wrapped);
			i++;
			continue;
		}
		/**
		 * Multi-line group: only add terminal punctuation (a single period) to the
		 * final logical sentence if needed. Earlier lines are treated as soft wraps
		 * of the same paragraph; adding periods to each would create spurious
		 * sentence boundaries.
		 */
		for (let k = 0; k < group.length; k++) {
			const { indent, body } = group[k];
			const wrapped = wrapLineBody(indent, body, width, k === group.length - 1);
			if (wrapped.join("\n") !== group[k].raw) {
				changed = true;
			}
			out.push(...wrapped);
		}
		i = j;
	}
	return { content: out.join("\n"), applied: changed };
}

/**
 * The kind of list a line opens or continues: "-" items, numbered items or
 * tags.
 */
function listKind(text: string): string {
	if (/^\d+\. /.test(text)) {
		return "number";
	}
	if (isListLike(text)) {
		return "bullet";
	}
	return isTagLine(text) ? "tag" : "";
}

/**
 * The JSDoc lines for a merged // group, built so the reflow that follows reads
 * them like a hand-written block. Only prose takes a continuation: the line
 * after a list item, tag, heading or indented line keeps its own line (and its
 * indent), and so do blank lines, NOTE lines, fenced code and the body of an
 * example tag on its own line (see isExampleTag). An indented line after a
 * blank line or prose loses its indent. A list, tag or heading line after prose
 * starts its own line only after a sentence end or a colon, or when it
 * continues the list open since the last blank line or heading (the same kind
 * of item). Otherwise it continues the prose, so a hand-wrapped sentence that
 * reaches "@Injectable" or "10." at the start of a line is not split there. A
 * capitalized line after an unpunctuated one keeps its own line too, so the
 * reflow can tell a new statement from a wrapped sentence. The last prose line
 * ends with a period, as in 1.1.6, which matters when the reflow keeps the
 * block line for line.
 */
function mergedJsDocLines(texts: string[]): string[] {
	const lines: string[][] = [];
	// What the current line started as, and the text last added to it.
	let kind = "blank";
	let last = "";
	let openList = "";
	let fence = 0;
	let example = false;
	const start = (text: string, as: string) => {
		lines.push([text]);
		kind = as;
	};
	for (const raw of texts) {
		const text = normalizeNote(raw.trim());
		const next = nextFence(fence, text);
		if (next !== fence) {
			example = example && next !== 0;
			fence = next;
			start(text, "fence");
		} else if (fence || (example && !endsExample(raw))) {
			start(raw.trimEnd(), "fence");
		} else if (text === "") {
			start("", "blank");
			openList = "";
		} else {
			const list = listKind(text);
			const item = list !== "";
			// A bare "NOTE:" starts a NOTE that the next line continues.
			const note = /^NOTE:(?: |$)/.test(text);
			const heading = !item && !note && isHeadingLike(text);
			const keepIndent =
				/^\s/.test(raw) && (item || kind !== "prose") && kind !== "blank";
			if (
				kind !== "prose" ||
				note ||
				// An @example alone or with a caption never continues a sentence, even
				// one without a period. Any other word after it may be prose that wraps
				// there ("an @example JSDoc tag"), so a plain title is not told apart.
				/^@example(?:$|\s+<caption>)/.test(text) ||
				((item || heading) &&
					(endsSentence(last) ||
						/:$/.test(last) ||
						(item && list === openList))) ||
				// The reflow decides whether a new statement starts here.
				(!heading && mayStartStatement(last, text))
			) {
				const as = item ? "item" : heading ? "heading" : "prose";
				start(
					keepIndent ? raw.trimEnd() : text,
					keepIndent && !item ? "indented" : as,
				);
				if (item || heading) {
					openList = list;
				}
				// Only an @example on its own line opens one, not one joined to prose.
				example = isExampleTag(raw);
			} else {
				lines[lines.length - 1].push(text);
			}
		}
		last = text;
	}
	const out = lines.map((parts) => parts.join(" "));
	if (kind === "prose") {
		out[out.length - 1] = maybeAddPeriod(out[out.length - 1]);
	}
	return out;
}

function mergeLineCommentGroups(content: string): {
	content: string;
	merged: boolean;
} {
	const lines = content.split(/\n/);
	const out: string[] = [];
	let i = 0;
	let merged = false;

	while (i < lines.length) {
		if (/^\s*\/\//.test(lines[i]) && !/^\s*\/\/\//.test(lines[i])) {
			const prev = i > 0 ? lines[i - 1] : "";
			const prevTrim = prev.trim();
			const contextEligible = prevTrim === "" || /[{}\]),;]$/.test(prevTrim);
			if (!contextEligible) {
				// Keep the whole run of // lines, so no group starts mid-comment.
				do {
					out.push(lines[i]);
					i++;
				} while (
					i < lines.length &&
					/^\s*\/\//.test(lines[i]) &&
					!/^\s*\/\/\//.test(lines[i])
				);
				continue;
			}
			const group: { indent: string; text: string }[] = [];
			let j = i;
			while (j < lines.length) {
				const lm = /^(\s*)\/\/ ?(.*)$/.exec(lines[j]);
				if (!lm || /^\s*\/\/\//.test(lines[j])) {
					break;
				}
				const txt = lm[2];
				if (
					/license|copyright/i.test(txt) ||
					/https?:\/\//.test(txt) ||
					isVerbatimLineComment(txt)
				) {
					break;
				}
				group.push({ indent: lm[1], text: txt });
				j++;
			}
			if (group.length >= 2) {
				/**
				 * Structured explanatory blocks: now we CONVERT them into a multi-line
				 * JSDoc block while preserving each original line (instead of merging into
				 * a single paragraph). We must escape any raw '*\/' inside the body to
				 * avoid premature termination. Definition of structured: see
				 * isStructuredBlock.
				 */
				const texts = group.map((g) => g.text);
				const structured = isStructuredBlock(texts, false);
				if (structured) {
					const indent = group[0].indent;
					out.push(`${indent}/**`);
					for (const ln of group) {
						// Escape closing sentinel inside content.
						const safe = ln.text.replace(/\*\//g, "*\\/");
						out.push(`${indent} * ${safe}`);
					}
					out.push(`${indent} */`);
					merged = true;
					i = j;
					continue;
				}
				const indent = group[0].indent;
				merged = true;
				/**
				 * The reflow that runs next builds the paragraphs, keeping list items, NOTE
				 * lines and blank lines, which a joined group would lose.
				 */
				out.push(`${indent}/**`);
				for (const text of mergedJsDocLines(texts)) {
					out.push(text ? `${indent} * ${text}` : `${indent} *`);
				}
				out.push(`${indent} */`);
				i = j;
				continue;
			}
		}
		out.push(lines[i]);
		i++;
	}
	return { content: out.join("\n"), merged };
}

export function parseAndTransformComments(
	input: string,
	options: ProcessOptions,
): FileResult {
	let working = input;
	if (options.mergeLineComments) {
		const m = mergeLineCommentGroups(working);
		working = m.content;
	}
	const js = reflowJsDocBlocks(working, options.width);
	working = js.content;
	if (options.wrapLineComments) {
		const w = wrapLineComments(working, options.width);
		working = w.content;
		/**
		 * Wrapping can split one long // line into a group that merging takes, so
		 * merge again now instead of on the next run.
		 */
		if (options.mergeLineComments && w.applied) {
			working = mergeLineCommentGroups(working).content;
			working = reflowJsDocBlocks(working, options.width).content;
		}
	}
	return { original: input, transformed: working, changed: working !== input };
}
