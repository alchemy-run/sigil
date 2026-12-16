/**
 * The terminal streams Sigil reads from and writes to, typed by the members
 * Sigil uses. Node's `process.stdin`, `process.stdout` and `process.stderr`
 * satisfy them, and so does any stream with the same members.
 *
 * This module has no imports and declares no Node types, so code that only
 * passes streams to Sigil type-checks without `@types/node` (e.g. a browser
 * project that type-checks shared declarations).
 */

/** A listener registered on a terminal stream. */
// oxlint-disable-next-line typescript/no-explicit-any -- stream listeners take event-specific arguments
export type StreamListener = (...args: any[]) => void;

/** The event-emitter members Sigil uses on every terminal stream. */
export interface StreamEvents {
  on(event: string | symbol, listener: StreamListener): unknown;
  off(event: string | symbol, listener: StreamListener): unknown;
  once(event: string | symbol, listener: StreamListener): unknown;
  addListener(event: string | symbol, listener: StreamListener): unknown;
  removeListener(event: string | symbol, listener: StreamListener): unknown;
  emit(event: string | symbol, ...args: unknown[]): boolean;
}

/** The stream Sigil reads keyboard input from (`process.stdin`). */
export interface InputStream extends StreamEvents {
  readonly isTTY?: boolean;
  read(): string | Uint8Array | null;
  unshift(chunk: string | Uint8Array): void;
  setEncoding(encoding: "utf8"): unknown;
  pause(): unknown;
  resume(): unknown;
  setRawMode?(mode: boolean): unknown;
  ref?(): unknown;
  unref?(): unknown;
}

/** A stream Sigil renders to (`process.stdout`, `process.stderr`). */
export interface OutputStream extends StreamEvents {
  readonly isTTY?: boolean;
  readonly columns?: number;
  readonly rows?: number;
  readonly writable?: boolean;
  readonly destroyed?: boolean;
  readonly writableEnded?: boolean;
  write(chunk: string, callback?: (error?: Error | null) => void): boolean;
}
