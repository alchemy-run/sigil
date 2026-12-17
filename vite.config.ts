import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: {
      index: "src/index.ts",
      ansi: "src/ansi/index.ts",
      yoga: "src/yoga/index.ts",
      router: "src/router/index.ts",
      capabilities: "src/capabilities/index.ts",
      color: "src/color/index.ts",
      screen: "src/screen/index.ts",
      terminal: "src/terminal/index.ts",
      stream: "src/stream-types.ts",
      react: "src/react.ts",
      "jsx-runtime": "src/jsx-runtime.ts",
      "jsx-dev-runtime": "src/jsx-dev-runtime.ts",
    },
    format: "esm",
    define: { "process.env.NODE_ENV": '"production"' },
    outExtensions: () => ({ js: ".js", dts: ".d.ts" }),
    dts: { generator: "tsrs" },
    nodeProtocol: true,
  },
  test: {
    projects: [
      {
        test: {
          alias: { "yoga-layout": "test/yoga/yoga-layout-compat.ts" },
          globalSetup: ["test/yoga/reference/setup.ts"],
          include: [".vendor/yoga/javascript/tests/**/*.test.ts"],
          exclude: [".vendor/yoga/javascript/tests/Benchmarks/**"],
          globals: true,
        },
      },
      {
        test: {
          include: ["test/**/*.test.{ts,tsx}"],
          // Fixture-spawning tests regularly exceed the default 5s.
          testTimeout: 60_000,
          hookTimeout: 60_000,
          env: { FORCE_COLOR: "true", SIGIL_CLIPBOARD: "osc52" },
          // Ink patches and restores the real console; tests assert against
          // native console behavior, so keep Vitest's interception off.
          disableConsoleIntercept: true,
        },
      },
      // Emulator and PTY driven tests, in their own workspace package.
      "integration",
    ],
  },
  lint: {
    categories: { correctness: "error", suspicious: "warn" },
    options: { typeAware: true, typeCheck: true },
    rules: {
      "typescript/consistent-return": "off",
      "unicorn/consistent-function-scoping": "off",
      // Deliberate narrowing casts are structural here: the reconciler host
      // config receives `unknown` props, and test fakes are EventEmitters
      // dressed up as streams.
      "typescript/no-unsafe-type-assertion": "off",
      // Fights platform names (`__dirname`) and upstream Yoga's
      // trailing-underscore private fields (`margin_`).
      "no-underscore-dangle": "off",
      // `toReversed()` allocates a copy; render-path code reverses
      // locally-owned arrays in place on purpose.
      "unicorn/no-array-reverse": "off",
      // This is a terminal library: regexes matching ESC and friends are the
      // whole point (escape-sequence parsing), not an accident.
      "no-control-regex": "off",
    },
    ignorePatterns: [".reference", ".vendor", "dist", "test/yoga/**"],
  },
  fmt: {
    ignorePatterns: [".reference", ".vendor", "dist"],
    printWidth: 100,
    semi: true,
    sortImports: true,
    sortPackageJson: true,
    useTabs: false,
    trailingComma: "all",
    singleQuote: false,
  },
});
