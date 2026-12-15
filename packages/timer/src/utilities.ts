import { Logger, Spinner } from "@node-cli/logger";
import moment, { Duration } from "moment";

import { defaultFlags } from "./defaults.js";
import { notify } from "./notify.js";
import { Configuration } from "./parse.js";

const logger = new Logger();

/**
 * discardStdin must stay off. When it is on, ora puts stdin in raw mode, which
 * stops the tty from turning Ctrl+C into SIGINT and delivers a bare 0x03 byte
 * instead. stdin-discarder means to re-send the signal itself, but it attaches
 * its reader with prependListener (which, unlike on("data"), does not start a
 * paused stream flowing) and only calls resume() when stdin.isPaused() was true
 * beforehand. On a fresh process.stdin, flowing is null, so isPaused() is false
 * and the resume never happens: the byte is never read, the signal is never
 * re-sent, and Ctrl+C is swallowed for the life of the spinner.
 */
const spinner = new Spinner({ discardStdin: false });

const UNITS = {
	ms: 1000,
	s: 1000 * 1000,
	m: 1000 * 1000 * 60,
	h: 1000 * 1000 * 60 * 60,
	d: 1000 * 1000 * 60 * 60 * 24,
	w: 1000 * 1000 * 60 * 60 * 24 * 7,
};

export const timeToMicroseconds = (value: string, unit: string) => {
	const result = UNITS[unit];
	return result ? Number.parseInt(value, 10) * result : 0;
};

export const extractDuration = (config: Configuration): Duration => {
	const { parameters, showHelp } = config;
	let totalMicroseconds = 0;

	/* v8 ignore next 6 */
	if (
		Object.entries(parameters).length === 0 ||
		Object.entries(parameters).length > 1
	) {
		showHelp();
	}

	const groups = parameters["0"].toLowerCase().match(/[+-]?[\d.]+[a-z]+/g);

	/* v8 ignore next 2 */
	if (groups === null) {
		showHelp();
	} else {
		for (const g of groups) {
			const value = g.match(/[\d.]+/g)[0];
			const unit = g.match(/[a-z]+/g)[0];
			totalMicroseconds += timeToMicroseconds(value, unit);
		}
		return moment.duration(totalMicroseconds / UNITS.ms);
	}
};

/* v8 ignore start */
export class Timer {
	config: Configuration;
	startTime: number;
	timerDurationMilliSeconds: number;
	introMessage: string;
	timerDurationSeconds: number;

	constructor(config: Configuration) {
		this.config = config;
		const result: Duration = extractDuration(this.config);
		this.timerDurationMilliSeconds = result.asMilliseconds();
		this.timerDurationSeconds = result.asSeconds();
		this.introMessage = `${result.hours()}h ${result.minutes()}m ${result.seconds()}s`;
	}

	start = () => {
		if (this.timerDurationMilliSeconds > 0) {
			logger.printBox(`${this.introMessage}  `, {
				padding: 0,
				borderColor: "cyan",
				title: "Timer Configuration",
			});

			this.startTime = Date.now();
			spinner.start(this.introMessage);

			// update the spinner every second.
			this.printRemainingTime();
			const timer = setInterval(this.printRemainingTime, 1000);

			// kill the spinner when the timer is done.
			setTimeout(async () => {
				// an empty --message would leave a blank line and a blank notification.
				const message = this.config.flags.message || defaultFlags.message;
				clearInterval(timer);
				this.printRemainingTime(message);
				spinner.stop();

				/**
				 * notifying last, and never fatally: a desktop notification that cannot be
				 * displayed must not take the timer down with it.
				 */
				if (this.config.flags.notification) {
					try {
						await notify({
							banner: this.config.flags.banner,
							message,
							sound: "Funk",
							title: "Timer Notification",
						});
					} catch {
						/**
						 * notify is already total, so this only ever catches a future regression
						 * in it. Rejecting here would be fatal: an async setTimeout callback has
						 * nothing to attach a handler to.
						 */
					}
				}
			}, this.timerDurationMilliSeconds);
		}
	};

	private printRemainingTime = (message: string | void) => {
		if (message) {
			spinner.text = message;
		} else {
			const elapsed = (Date.now() - this.startTime) / 1000;
			const duration = moment.duration(
				(this.timerDurationSeconds - elapsed) * 1000,
			);
			spinner.text = `${duration.hours()}h ${duration.minutes()}m ${duration.seconds()}s`;
		}
	};
}
/* v8 ignore stop */
