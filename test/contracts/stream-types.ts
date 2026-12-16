import type { InputStream, OutputStream } from "#/stream-types.ts";

// Node's process streams are Sigil terminal streams without a cast.
export const stdin: InputStream = process.stdin;
export const stdout: OutputStream = process.stdout;
export const stderr: OutputStream = process.stderr;
