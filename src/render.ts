import { Stream, type Writable } from "node:stream";

import type { ReactNode } from "react";

import type { ClipboardSelection, ProgramStatus, TerminalProgressState } from "#/ansi/osc.ts";
import { createInk, type Ink, type Options as InkOptions, type RenderMetrics } from "#/ink.tsx";
import { instances } from "#/instances.ts";
import { type KittyKeyboardOptions } from "#/kitty-keyboard.ts";
import { type ColorProfile } from "#/screen/color-profile.ts";
import type { InputStream, OutputStream } from "#/stream-types.ts";
import { type ProgramStatusMode } from "#/terminal/session.ts";

export type RenderOptions = {
  /**
	Output stream where the app will be rendered.

	@default process.stdout
	*/
  stdout?: OutputStream;

  /**
	Input stream where app will listen for input.

	@default process.stdin
	*/
  stdin?: InputStream;

  /**
	Error stream.
	@default process.stderr
	*/
  stderr?: OutputStream;

  /**
	If true, each update will be rendered as separate output, without replacing the previous one.

	@default false
	*/
  debug?: boolean;

  /**
	Configure whether Ink should listen for Ctrl+C keyboard input and exit the app. This is needed in case `process.stdin` is in raw mode, because then Ctrl+C is ignored by default and the process is expected to handle it manually.

	@default true
	*/
  exitOnCtrlC?: boolean;

  /**
	Patch console methods to ensure console output doesn't mix with Ink's output.

	Pass `"stdio"` to additionally intercept direct `stdout.write` / `stderr.write` calls on the streams Ink renders to (output from dependencies, native warnings, child tooling). Captured chunks are line-buffered and spliced above the live frame like console output; partial lines are flushed at unmount. Use `onCapturedOutput` to observe captured chunks or take over their display.

	Note: Once unmount starts, Ink restores the native console (and stream writes) before React cleanup runs. Teardown-time output then follows the normal behavior instead of being rerouted through Ink.

	@default true
	*/
  patchConsole?: boolean | "stdio";

  /**
	Observe output captured by `patchConsole` before Ink displays it.

	Receives each captured chunk with its origin (`"console"` or `"stdio"`). Return `true` to take ownership of the chunk: Ink will not display it, so the app can render it itself — for example inside a `<Static>` transcript.
	*/
  onCapturedOutput?: (
    stream: "stdout" | "stderr",
    data: string,
    source: "console" | "stdio",
  ) => boolean | undefined | void;

  /**
	Runs the given callback after each render and re-render with render metrics.

	Note: this callback runs after Ink commits a frame, but it does not wait for `stdout`/`stderr` stream callbacks.
	To run code after output is flushed, use `waitUntilRenderFlush()`.
	*/
  onRender?: (metrics: RenderMetrics) => void;

  /**
	Enable screen reader support. See https://github.com/vadimdemedes/ink/blob/master/readme.md#screen-reader-support

	@default process.env['SIGIL_SCREEN_READER'] === 'true'
	*/
  isScreenReaderEnabled?: boolean;

  /**
	Maximum frames per second for render updates.
	This controls how frequently the UI can update to prevent excessive re-rendering.
	Higher values allow more frequent updates but may impact performance.

	@default 30
	*/
  maxFps?: number;

  /**
	Override the output color profile for this render instance. When omitted,
	the profile follows the capabilities of `stdout` and capability upgrades
	redraw the live frame. Static content already written to scrollback is not
	replayed or recolored.
	*/
  colorProfile?: ColorProfile;

  /**
	Control OSC 7501 program status reports (`setStatus`, `useProgramStatus`).
	- `'auto'`: query the terminal and send reports only if it confirms support
	- `'enabled'`: always send reports
	- `'disabled'`: never send reports

	@default 'auto'
	*/
  programStatus?: ProgramStatusMode;

  /**
	Enable React Concurrent Rendering mode.

	When enabled:
	- Suspense boundaries work correctly with async data
	- `useTransition` and `useDeferredValue` are fully functional
	- Updates can be interrupted for higher priority work

	Note: Concurrent mode changes the timing of renders. Some tests may need to use `act()` to properly await updates. Reusing the same stdout across multiple `render()` calls without unmounting is unsupported. Call `unmount()` first if you need to change the rendering mode or create a fresh instance.

	@default false
	*/
  concurrent?: boolean;

  /**
	Configure kitty keyboard protocol support for enhanced keyboard input.
	Enables additional modifiers (super, hyper, capsLock, numLock) and
	disambiguated key events in terminals that support the protocol.

	@see https://sw.kovidgoyal.net/kitty/keyboard-protocol/
	*/
  kittyKeyboard?: KittyKeyboardOptions;

  /**
	Override automatic interactive mode detection.

	By default, Ink detects whether the environment is interactive based on CI detection (the `CI` environment variable) and `stdout.isTTY`. Most users should not need to set this.

	When non-interactive, Ink disables ANSI erase sequences, cursor manipulation, synchronized output, resize handling, and kitty keyboard auto-detection, writing only the final frame at unmount.

	Set to `false` to force non-interactive mode or `true` to force interactive mode when the automatic detection doesn't suit your use case.

	Note: Reusing the same stdout across multiple `render()` calls without unmounting is unsupported. Call `unmount()` first if you need to change this option or create a fresh instance.

	Default: `true` (`false` if in CI or `stdout.isTTY` is falsy)
	*/
  interactive?: boolean;

  /**
	Render the app in the terminal's alternate screen buffer. When enabled, the app renders on a separate screen, and the original terminal content is restored when the app exits. This is the same mechanism used by programs like vim, htop, and less.

	Note: The terminal's scrollback buffer is not available while in the alternate screen. This is standard terminal behavior; programs like vim use the alternate screen specifically to avoid polluting the user's scrollback history.

	Note: Ink intentionally treats alternate-screen teardown output as disposable. It does not preserve or replay teardown-time frames, hook writes, or `console.*` output after restoring the primary screen.

	Only works in interactive mode. Ignored when `interactive` is `false` or in a non-interactive environment (CI, piped stdout).

	Note: Reusing the same stdout across multiple `render()` calls without unmounting is unsupported. Call `unmount()` first if you need to change this option or create a fresh instance.

	@default false
	*/
  alternateScreen?: boolean;
};

export type Instance = {
  /**
	Replace the previous root node with a new one or update props of the current root node.
	*/
  rerender: Ink["render"];

  /**
	Manually unmount the whole Ink app.
	*/
  unmount: Ink["unmount"];

  /**
	Returns a promise that settles when the app is unmounted.

	It resolves with the value passed to `exit(value)` and rejects with the error passed to `exit(error)`.
	When `unmount()` is called manually, it settles after unmount-related stdout writes complete.

	@example
	```jsx
	const {unmount, waitUntilExit} = render(<MyApp />);

	setTimeout(unmount, 1000);

	await waitUntilExit(); // resolves after `unmount()` is called
	```
	*/
  waitUntilExit: Ink["waitUntilExit"];

  /**
	Returns a promise that settles after pending render output is flushed to stdout.

	This can be used after `rerender()` when you need to run code only after the frame is written.

	@example
	```jsx
	const {rerender, waitUntilRenderFlush} = render(<MyApp step="loading" />);

	rerender(<MyApp step="ready" />);
	await waitUntilRenderFlush(); // output for "ready" is flushed

	runNextCommand();
	```
	*/
  waitUntilRenderFlush: Ink["waitUntilRenderFlush"];

  /**
	Unmount the current app and remove the internal Ink instance for this stdout.

	This is mostly useful for advanced cases where you need `render()` to create a fresh instance for the same stream without leaving terminal state such as the alternate screen behind.
	*/
  cleanup: () => void;

  /**
	Clear output.
	*/
  clear: () => void;

  /**
	Copy text to the user's clipboard: OSC 52 (wrapped for tmux or GNU
	screen), `tmux load-buffer`, and the system clipboard tool for local
	sessions. Returns whether any route accepted it.
	*/
  copyToClipboard: (text: string, selection?: ClipboardSelection) => boolean;

  /**
	Enter or leave the alternate screen without remounting. Entering erases
	the inline frame; leaving writes any `<Static>` output produced meanwhile
	to the main screen. Ignored when the output isn't an interactive TTY.
	*/
  setAlternateScreen: (enabled: boolean) => void;

  /** Update terminal-native progress through the renderer-owned session. */
  setProgress: (state: TerminalProgressState, value?: number) => boolean;

  /** Report program status (OSC 7501) through the renderer-owned session. */
  setStatus: (status: ProgramStatus) => boolean;

  /** Clear a program status record set with `setStatus`. */
  clearStatus: (id?: string) => boolean;
};

/**
Mount a component and render the output.
*/
export const render = (node: ReactNode, options?: Writable | RenderOptions): Instance => {
  // Explicitly undefined options fall back to their defaults too.
  const {
    stdout = process.stdout,
    stdin = process.stdin,
    stderr = process.stderr,
    exitOnCtrlC = true,
    patchConsole = true,
    ...renderOptions
  } = getOptions(options);
  const inkOptions: InkOptions = {
    stdout,
    stdin,
    stderr,
    debug: false,
    exitOnCtrlC,
    patchConsole,
    maxFps: 30,
    concurrent: false,
    alternateScreen: false,
    ...renderOptions,
  };

  const instance: Ink = getInstance(inkOptions.stdout, () => createInk(inkOptions));
  instance.render(node);

  return {
    rerender: instance.render,
    unmount() {
      instance.unmount();
    },
    waitUntilExit: instance.waitUntilExit,
    waitUntilRenderFlush: instance.waitUntilRenderFlush,
    cleanup() {
      instance.unmount();
    },
    clear: instance.clear,
    copyToClipboard: instance.copyToClipboard,
    setAlternateScreen: instance.setAlternateScreen,
    setProgress: instance.setProgress,
    setStatus: instance.setStatus,
    clearStatus: instance.clearStatus,
  };
};

const getOptions = (stdout: Writable | RenderOptions | undefined = {}): RenderOptions => {
  if (stdout instanceof Stream) {
    return {
      stdout,
      stdin: process.stdin,
    };
  }

  return stdout;
};

const getInstance = (stdout: OutputStream, createInstance: () => Ink): Ink => {
  const instance = instances.get(stdout);

  if (instance === undefined) {
    const newInstance = createInstance();
    instances.set(stdout, newInstance);
    return newInstance;
  }

  // Ink keeps one live renderer per stdout. Reusing the same stream without
  // unmounting is unsupported, but return the existing instance so we don't
  // create two renderers that compete for the same output. Write the warning
  // directly to native stderr so an existing alternate-screen renderer cannot
  // swallow it via patchConsole.
  process.stderr.write(
    "Warning: render() was called again for the same stdout before the previous Ink instance was unmounted. Reusing stdout across multiple render() calls is unsupported. Call unmount() first.\n",
  );

  return instance;
};
