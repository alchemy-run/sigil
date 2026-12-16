import { isTty } from "#/env.ts";
import type { InputStream } from "#/stream-types.ts";

export type { InputStream, OutputStream } from "#/stream-types.ts";

type RawModeStream = InputStream & {
  isTTY: true;
  setRawMode: (mode: boolean) => void;
  ref?: () => void;
  unref?: () => void;
};

const isRawModeStream = (stdin: InputStream): stdin is RawModeStream => {
  return isTty(stdin) && "setRawMode" in stdin && typeof stdin.setRawMode === "function";
};

export const getRawModeStream = (stdin: InputStream): RawModeStream | undefined => {
  if (!isRawModeStream(stdin)) {
    return;
  }

  return stdin;
};
