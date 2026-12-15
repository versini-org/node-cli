/* v8 ignore start */
import { parser } from "@node-cli/parser";
import { defaultFlags } from "./defaults.js";

export type Parameters = {
	["0"]?: string;
};
export type Configuration = {
	flags?: any;
	parameters?: Parameters;
	showHelp?: () => void;
};

/* v8 ignore next 45 */
export const config: Configuration = parser({
	meta: import.meta,
	examples: [
		{
			command: "timer 4h2m15s",
			comment: "## Start a timer for 4 hours, 2 minutes and 15 seconds",
		},
		{
			command: "timer 1m42s",
			comment: "## Start a timer for 1 minute and 42 seconds",
		},
		{
			command: 'timer 25m --message "Take a break!"',
			comment: "## Start a 25-minute timer that ends with a custom message",
		},
	],
	flags: {
		banner: {
			default: defaultFlags.banner,
			description:
				"Show a passive banner instead of a dialog that waits to be dismissed (macOS only)",
			type: "boolean",
		},
		boring: {
			shortFlag: "b",
			default: defaultFlags.boring,
			description: "Do not use color output",
			type: "boolean",
		},
		help: {
			shortFlag: "h",
			description: "Display help instructions",
			type: "boolean",
		},
		message: {
			shortFlag: "m",
			default: defaultFlags.message,
			description: "Text displayed when the timer is done",
			type: "string",
		},
		notification: {
			shortFlag: "n",
			default: defaultFlags.notification,
			description: "Display a notification when the timer is done",
			type: "boolean",
		},
		version: {
			shortFlag: "v",
			description: "Output the current version",
			type: "boolean",
		},
	},
	parameters: {
		formattedTime: {
			description: "Formatted time to start the timer",
		},
	},

	usage: "timer [formattedTime]",
});
/* v8 ignore stop */
