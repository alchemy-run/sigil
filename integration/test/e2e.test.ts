// True end-to-end tests: examples run in a PTY against real terminal
// emulator engines (Ghostty's VT core via WebAssembly, and xterm.js), which
// genuinely answer capability queries and interpret every escape sequence.
/* eslint-disable typescript/await-thenable -- the custom matchers return
   Promises (vitest Matchers augmentation in src/matchers.ts); the
   lint's await-thenable analysis misresolves the augmented types even though
   tsrs accepts them. */
import path from "node:path";

import { expect, describe, test } from "vite-plus/test";

import { launchTerminal, terminalMatchers, type TerminalApp } from "../src/index.ts";

expect.extend(terminalMatchers);

// Paths are repo-root relative; fixtures resolve sigil from source.
const repoRoot = path.join(import.meta.dirname, "../..");
const script = (file: string) => ["vpx", "--conditions=source", path.join(repoRoot, file)];

const closing = async (app: TerminalApp, run: () => Promise<void>) => {
  try {
    await run();
  } finally {
    app.close();
  }
};

describe.each(["ghostty", "xterm"] as const)("%s engine", (emulator) => {
  test("router example: full keyboard navigation", async () => {
    const app = await launchTerminal(script("examples/router/index.ts"), { emulator });
    await closing(app, async () => {
      await expect(app.getByText("Welcome!")).toBeVisible();

      // Home link has autofocus; Tab moves to the Users link.
      await app.press("Tab", "Enter");
      await expect(app.getByText("Ada Lovelace")).toBeVisible();

      await app.press("Tab", "Enter");
      await expect(app.getByText(/Viewing Ada Lovelace/)).toBeVisible();

      await app.press("Escape");
      await expect(app.getByText(/Viewing/)).not.toBeVisible();
      await expect(app.getByText("Grace Hopper")).toBeVisible();

      await app.press("q");
      expect(await app.waitForExit()).toBe(0);
    });
  }, 30_000);

  test("wide characters occupy two cells, keeping borders aligned", async () => {
    const app = await launchTerminal(script("integration/test/fixtures/e2e-wide.ts"), { emulator });
    await closing(app, async () => {
      await expect(app.getByText("snake")).toBeVisible();

      // Every border row must end at the same cell column — emoji measured
      // as one cell would pull their rows two columns short.
      const edgeColumns = new Set<number>();
      for (const [row, line] of app.lines().entries()) {
        if (!/[\u2502\u256d\u2570]/.test(line)) {
          continue;
        }

        for (let x = 40; x >= 0; x--) {
          const cell = app.cellAt(x, row);
          if (cell && /[\u2502\u256e\u256f]/.test(cell.text)) {
            edgeColumns.add(x);
            break;
          }
        }
      }

      expect(edgeColumns.size).toBe(1);
      expect([...edgeColumns][0]).toBe(15);
    });
  }, 30_000);

  test("router example: reflows after resize", async () => {
    const app = await launchTerminal(script("examples/router/index.ts"), {
      emulator,
      columns: 100,
      rows: 30,
    });
    await closing(app, async () => {
      await expect(app.getByText("Welcome!")).toBeVisible();

      app.resize(40, 20);
      await app.waitFor(() => app.lines().every((line) => line.length <= 40));
      await expect(app.getByText("Welcome!")).toBeVisible();
    });
  }, 30_000);

  test("a width shrink erases the emulator-rewrapped frame without ghost rows", async () => {
    const app = await launchTerminal(script("integration/test/fixtures/e2e-reflow.ts"), {
      emulator,
      columns: 100,
      rows: 30,
    });
    await closing(app, async () => {
      await expect(app.getByText("footer at 100 columns")).toBeVisible();

      app.resize(40, 30);
      // The footer proves Sigil re-rendered at the new width; by then the old
      // frame's rows, rewrapped by the emulator onto extra rows, must be gone.
      await expect(app.getByText("footer at 40 columns")).toBeVisible();

      expect(app.lines().filter((line) => line.includes("TOPROW")).length).toBe(1);
      expect(app.lines().filter((line) => line.includes("second row")).length).toBe(1);
    });
  }, 30_000);

  test("a drag that resizes the PTY before the emulator rewraps leaves no ghost rows", async () => {
    const app = await launchTerminal(script("integration/test/fixtures/e2e-reflow.ts"), {
      emulator,
      columns: 100,
      rows: 30,
    });
    await closing(app, async () => {
      await expect(app.getByText("footer at 100 columns")).toBeVisible();

      // One event per frame, narrow and back twice, with the emulator's
      // rewrap trailing each PTY resize the way a real terminal app's does.
      const widths: number[] = [];
      for (let round = 0; round < 2; round++) {
        for (let columns = 96; columns >= 24; columns -= 4) widths.push(columns);
        for (let columns = 28; columns <= 100; columns += 4) widths.push(columns);
      }
      for (const columns of widths) {
        app.resize(columns, 30, { emulatorLag: 5 });
        await new Promise((resolve) => setTimeout(resolve, 15));
      }

      // Settles once the frame has been repainted at the final width with
      // every row present exactly once; leftovers never go away on their own.
      const count = (text: string) => app.lines().filter((line) => line.includes(text)).length;
      await app.waitFor(
        () =>
          count("footer at 100 columns") === 1 &&
          count("TOPROW") === 1 &&
          count("second row") === 1 &&
          count("long line x") === 1 &&
          count("another long line") === 1,
      );
    });
  }, 60_000);
});

describe("ghostty engine specifics", () => {
  test("the capability query gets real answers", async () => {
    const app = await launchTerminal(script("examples/capabilities/index.ts"), {
      emulator: "ghostty",
      colorScheme: "dark",
    });
    await closing(app, async () => {
      // The engine answered OSC 10/11 with its actual dark palette, so the
      // theme derives from the real background color.
      await expect(app.getByText(/theme.*dark/)).toBeVisible();
      await expect(app.getByText(/#eeeeee \/ #0d0d0d/)).toBeVisible();

      // DA1 was answered (the query completed): query-only booleans are
      // filled in rather than "undefined".
      await expect(app.getByText(/sixel\s+false/)).toBeVisible();

      await app.press("q");
      expect(await app.waitForExit()).toBe(0);
    });
  }, 30_000);

  test("OSC 8 hyperlinks survive the real parser", async () => {
    const app = await launchTerminal(script("integration/test/fixtures/e2e-hyperlink.ts"), {
      emulator: "ghostty",
      // eslint-disable-next-line @typescript-eslint/naming-convention
      env: { FORCE_HYPERLINK: "1" },
    });
    await closing(app, async () => {
      await expect(app.getByText("Docs")).toBeVisible();

      const row = app.lines().findIndex((line) => line.includes("Docs"));
      const column = app.lines()[row].indexOf("Docs");
      expect(app.cellAt(column, row)?.hyperlink).toBe("https://example.com");
      // The plain line has no hyperlink.
      const plainRow = app.lines().findIndex((line) => line.includes("Plain"));
      expect(app.cellAt(0, plainRow)?.hyperlink).toBeUndefined();
    });
  }, 30_000);
});
