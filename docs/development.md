# Mio Development Environment

Setup details beyond [`CONTRIBUTING.md`](../.github/CONTRIBUTING.md).

## Prerequisites

Install Node 24, the pnpm version in `packageManager` in [`package.json`](../package.json), and the Bun version in [`config/.bun-version`](../config/.bun-version).

The server, its workers, and its packaged dependencies target Node 24. The compatibility launcher and CLI still target Node 18; the launcher hands off to bundled Node 24 before loading server code. WSL guest programs and host discovery retain their Node 18 minimum. Keep Node 24 APIs and server imports out of these host compatibility paths. Running an unpackaged server directly requires Node 24 or newer.

`corepack enable` needs Corepack 0.34.5 or newer (`npm install -g corepack@latest`). On Windows it fails with `EPERM` outside an elevated shell when Node is in `C:\Program Files\nodejs`; run `npm install -g pnpm@<that version>` instead.

`pnpm install` compiles native modules such as `node-pty`, so a fresh machine also needs:

- **macOS**: Xcode Command Line Tools (`xcode-select --install`).
- **Windows**: Python 3 and Visual Studio Build Tools with the "Desktop development with C++" workload.
- **Linux**: a C++ toolchain, Python 3, Electron's libraries, and `xvfb` (used by `*.electron.test.ts` when `DISPLAY` is unset). On Ubuntu 24.04+ and Debian 13+ (older releases name the last package `libasound2`):

  ```bash
  sudo apt-get update && sudo apt-get install -y build-essential python3 xvfb libgtk-3-0 libnss3 libgbm1 libasound2t64
  ```

Re-run `pnpm -C mobile install --frozen-lockfile` whenever `mobile/pnpm-lock.yaml` changes.

## Dev Profiles and Parallel Instances

`pnpm dev` in a linked Git worktree uses its own profile, renderer port (from 15200), and CDP port (from 9333), so worktrees run side by side. The main checkout uses the shared `mio-dev` profile. The chosen profile and ports are printed on an `MIO_DEV_INSTANCE` line and written to `out/dev-instance.json`.

| Option                                                                 | Effect                                                     |
| ---------------------------------------------------------------------- | ---------------------------------------------------------- |
| `pnpm dev --shared-profile` or `MIO_DEV_PROFILE=shared`                | Use the shared `mio-dev` profile                           |
| `pnpm dev --worktree-profile` or `MIO_DEV_PROFILE=worktree`            | Use a per-worktree profile, including in the main checkout |
| `MIO_DEV_USER_DATA_PATH=<dir>`                                         | Use an explicit profile directory                          |
| `REMOTE_DEBUGGING_PORT=<port>`, `MIO_DEV_RENDERER_PORT=<port>`         | Pin a port                                                 |
| `pnpm dev --seed-profile[=<dir>]` or `MIO_DEV_SEED_PROFILE=<dir or 1>` | Seed an empty profile on first launch                      |

After a worktree is removed and no process still uses its profile, a later `pnpm dev` can automatically delete that profile and its saved state. Back up any state you need before removing the worktree; the `userData` field in `MIO_DEV_INSTANCE` or `out/dev-instance.json` gives the profile directory.

Seeding copies projects, workspaces, settings, SSH targets, and the Mio account session from another profile (default `mio-dev`, else the installed app's). Seed from `mio-dev` if you need to stay signed in: dev builds cannot decrypt secrets the installed app encrypted.

```bash
pnpm dev:seed-profile [--from=<profile dir>] [--to=<profile dir>] [--reset]
pnpm dev:fresh [--keep] [--seed-from[=<profile dir>]]   # temporary profile, removed on exit
```

## Installs and Builds

- Local installs use pnpm's global virtual store (`~/pnpm/store`) shared by all worktrees. Do not keep a `node_modules` in your home directory: it hides missing-dependency bugs. Set `MIO_PNPM_GLOBAL_VIRTUAL_STORE=0` in your shell to opt out.
- Before a cross-architecture build (including `pnpm build:mac`, which builds x64 and arm64), run `pnpm install:release`.
- On Linux, `pnpm build`, `pnpm build:native`, and packaging need a running Docker daemon for the clipboard helper. For native Wayland development, run `pnpm build:native` before `pnpm dev`. See the [clipboard build guide](../native/wayland-clipboard/README.md#building-and-testing).

## Troubleshooting

- Slow main-process rebuilds: set `MIO_DEV_MAIN_SOURCEMAPS=0` before `pnpm dev` when you don't need main-process source maps.
- Renderer misbehaving in dev: set `MIO_DEV_BUNDLED=0` to turn off bundled dev mode, and report it.
- Test passes alone but fails after others: add `// @mio-isolated-worker` to the file; `MIO_VITEST_ISOLATE_EVERY_FILE=1` isolates every file to confirm a leak. Windows always isolates every file, because native addons kept across files corrupt the heap.
- Slow typechecks: where supported, `pnpm tc` keeps incremental caches in `.cache/typecheck/`; delete it to force a fresh check.

## OpenIDEA language services, debugging and runs

The Mio source editor can use completion, hover, signature help, inline diagnostics, file structure, definitions and references from an OpenIDEA server on the worktree's execution host. The Mio desktop build includes the protocol 4 server from OpenIDEA commit `4bf91cae0` in its local `miod`. A paired client uses the same server on that host. The first native build uses Git, Rust 1.96 or newer, Cargo and the upstream lockfile to compile the server. Later builds reuse the executable for that revision and Rust target. On a standalone host, `pnpm build:miod:ide` produces an IDE-enabled `out/miod` directory. Copy the complete directory with its matching Node runtime. Each host needs its own language servers and debug adapters.

For upstream development, set `MIO_OPENIDEA_SERVER` to an absolute path before starting the runtime. For example, build the upstream checkout with `cargo build --locked -p ide-host --bin openidea-server` and point the override at that executable. `pnpm dev:tauri` uses an explicit override directly. Packaged desktop builds always include the pinned server. Restart the runtime after installing or replacing an executable.

For offline hosts, run `pnpm pack:openidea` on a builder matching the destination platform, architecture and libc. Linux glibc packages must pass the Ubuntu 20.04 ABI check. On a newer Linux builder, `pnpm pack:openidea out/openidea-release --linux-release` uses Docker for a fresh build. Copy the resulting archive and its `.sha256` from `out/openidea-release` into an administrator-controlled directory on the execution host. Set `MIO_OPENIDEA_PREBUILDS` to that absolute directory in the miod process environment, restart miod and choose **Install IDE service**. Keep write access to that directory limited to trusted administrators.

Each editor view opens a versioned document on its file's execution host. Views on the same host and caller share the project and language servers. Edits use UTF-16 offsets. A conflicting edit returns the current host version and text, and closing a split releases only its own reference. The existing Mio save path handles disk writes. F12, Shift+F12 and the file structure menu query that document, including unsaved imports. Project source locations carry their workspace and execution host through the chooser and Back/Forward history. Virtual documents and library files outside the workspace are omitted from navigation results.

The source editor opens language completion while you type and on Ctrl+Space. Use Enter to accept a candidate or Tab to replace the rest of the identifier. Selecting a candidate loads its documentation from the workspace language server. Accepting it applies the replacement and any additional edits, including auto-imports, together in the open draft. Undo reverts both. If a manual request cannot reach a completion provider, use **Language servers** in the notice to check project trust or install the language server on the workspace host.

Inlay hints show the language server's inferred types and parameter names in the visible editor range. Toggle **Inlay hints** in Settings > Editor. Choose **Call Hierarchy** in the source editor context menu or press Alt+Shift+H (Option+Shift+H on macOS) to see incoming or outgoing calls for the symbol at the cursor or the enclosing function. Choose **Explore** to follow another level, or choose a declaration or call site to open it on the same workspace host. Back and Forward retain the source location. These queries use the current project documents, including unsaved edits.

For a type declaration, choose **Type Hierarchy** in the editor context menu or press Alt+Shift+T (Option+Shift+T on macOS). Switch between supertypes and subtypes, explore a related type or open its declaration. Results use open drafts on the workspace host. The language server must provide type hierarchy, for example gopls for Go.

F2 and Rename Symbol in the editor menu preview text edits across the project. Expand a file to see the affected positions and replacement text. Apply checks the versions and contents from the preview. If another process edits a target file, preview again before applying. The initiating Mio window keeps dirty tabs unsaved, including tabs outside the current split. OpenIDEA writes changes to clean files on the execution host. If a reply drops after commit, retry Apply to recover the same result. Renames that would create, move or delete files are currently unsupported.

Quick Open's **Symbols** toggle searches the workspace index, including unopened files. Enter opens the selected declaration at its line and UTF-16 column on the owning host. While the host indexes the project, the list refreshes with new matches. Turn **Symbols** off to return to file search.

The server reads its own language configuration and trust decisions. `OPENIDEA_SERVER_HOME` selects a separate settings and tools directory. For development with a known project, `OPENIDEA_TRUSTED_ROOT` can name that specific directory. TypeScript completion requires an available TypeScript language server such as vtsls. When connecting through SSH, open the workspace served by the remote managed miod. If that host has no bundled IDE service, open **Language servers** or **Debug adapters** and choose **Install IDE service**. On release builds this downloads the package for the execution host and verifies its SHA-256 against the digest embedded in miod. Release packages cover Windows x64, macOS arm64 and Linux x64 with glibc 2.31 or newer. **Build from source** uses Git, Cargo, Rust 1.96 or newer and native build dependencies. Source builds of Mio and hosts without a matching package offer the Cargo installer. Installation runs outside the project, continues if the dialog closes, and can be cancelled from the same workspace. The host activates the verified executable from its profile without a restart. Trusting a project and installing its language tools are separate actions. A legacy SSH relay can retain terminals while waiting for migration; it cannot serve workspace IDE requests.

Open **Workspace problems** from the workspace menu or the source editor toolbar, then choose **Inspect workspace**. The workspace host checks files with its language servers, including unopened files and unsaved Mio tabs in the selected workspace, including inactive tabs. The panel shows progress, skipped and failed files, and lets you cancel an inspection. Filter the results by severity or select a diagnostic to open its location. The editor's Quick Fix command uses the current document at that location. Inspect again after editing to refresh the results. The host retains the latest inspection for 15 minutes after completion, with up to 5,000 entries.

Open **Run and Test** from the workspace context menu or the source editor toolbar. A host administrator can trust the selected project from the dialog. OpenIDEA stores that decision for the exact project directory. Configurations are discovered on the execution host. Run starts the selected configuration there. Closing the dialog keeps the process running, and reopening it restores live output and recent runs. Stop terminates the selected run. Test configurations that emit supported JUnit XML reports show individual results and failure details. **Open source** follows a reported file and line inside the workspace. The host retains finished runs for 15 minutes and the latest 64 Ki UTF-16 code units of console output per run. Report details are limited to 8 Ki UTF-16 code units per case and 2 Mi across a run, with failures taking priority.

Moving a module between folders in the workspace file tree or renaming it from the tree, editor header or file tab asks the IDE host for import updates. A multi-file drop previews each move against the changes already applied. When it finds references, expand the files in the preview to inspect what will change. Explorer Undo and Redo replay each move and its reference updates together. Open drafts keep their unsaved changes. The host retains recent refactorings for 15 minutes after use.

In the source editor, **Format Document** and **Format Selection** use the workspace host's formatter. Alt+Shift+F formats the selection when one exists and the whole file otherwise. **Organize Imports** (Alt+Shift+O) resolves the language server's import edits for the active file. Both commands change the open draft and can be undone with the editor's ordinary Undo command before saving.

Use **Quick Fix** in the source editor context menu, or press Ctrl+. (Cmd+. on macOS), to request language-server fixes for the diagnostic at the cursor. Select a fix to inspect the proposed text edits before applying them. **Undo workspace edit** in the quick-fix or F2 rename preview restores the affected files and open drafts together when their contents still match the applied edit. Command-only fixes and file creation, moves or deletions need additional host support.

Open **Language servers** in the source editor or **Debug adapters** in the debug sidebar to see the tools on that workspace host. Search by tool or language. A host administrator can install a missing tool or cancel an installation. Reopen the dialog to follow progress. OpenIDEA applies successful installations to the project language service. Each host manages its own tools.

Enable **Settings → General → Editor → Save before running** to save edited workspace files before Run and Test or a debug launch, including its pre-launch build. This setting defaults to off. It covers named, writable editor buffers on the selected workspace host, including inactive tabs. A launch using a selected debug configuration reloads that preset after saving, including edits to its program, arguments and environment. A conflicting buffer or a further edit during saving stops the launch and keeps the draft available. Attach and Continue leave drafts alone. If one file fails to save, earlier successful saves remain on disk.

Press **F5** in an editable source file to start the configuration selected in its debug toolbar. Press **F9** to toggle a breakpoint on the cursor line. On a breakpoint, the editor opens the source and shows the variables and watches for the selected frame. Use **F10** to step over, **F11** to step into, **Shift+F11** to step out, **F5** to continue and **Shift+F5** to stop.

Click a tool in the side activity bar to open its panel. Click the active tool again to collapse the panel. Drag a tool onto the left or right edge to dock it there. The tool button's context menu offers the same move. Each client saves its tool placement.

Use the editor tab strip to configure a debug launch, open Run and Test, or start debugging the open file. Continue, Pause and Stop appear there while a debug session is active. Step controls are in the Debug Panel below the editor. The run and debug actions menu contains Workspace Problems, Attach to Process and breakpoint management.

Click a line number or the breakpoint gutter to toggle a breakpoint. Blank and comment-only lines skip new breakpoints. Use **Alt**-click (**Option**-click on macOS) or **Shift+F9** for a temporary breakpoint. Right-click an existing breakpoint or open **View Breakpoints** to change **Remove after hit**. A temporary breakpoint is removed when it pauses execution, and you can continue from that pause.

The editor toolbar and debug sidebar discover supported launch and attach entries in the workspace host's `.vscode/launch.json`. Your selection follows you between files and both controls in the same workspace. They use the host OS overrides, project and active-file variables, arguments, environment and adapter options. The local desktop also offers its language-specific presets. Launch entries using unsupported adapter variables are skipped.

A launch entry can name a foreground `preLaunchTask` or `postDebugTask` from the workspace host's `.vscode/tasks.json`. F5 waits for a successful build, and Shift+F5 can cancel a build in progress. After a launched session exits or stops, the host runs its post-debug task once. Open **Run and Test** for output, exit status, and manual task runs. Supported tasks include process, shell (PowerShell on Windows, sh on Unix), npm, TypeScript, the default build group, and sequential or parallel label dependencies. Use string arguments for file substitutions. Custom shells and extension-provided task types require their own task provider.

A root `tsconfig.json` provides **tsc: build - tsconfig.json** and **tsc: watch - tsconfig.json**. A `typescript` task in `tasks.json` can also select a nested configuration, including project references. Mio resolves the project compiler first and falls back to the host's `tsc`.

A task's `problemMatcher` publishes compiler locations to **Workspace problems** on the same host. Select a result to open its source, or choose **Build problems** on a run to inspect that run's results. Rebuilding replaces the previous diagnostics for that configuration. Supported named matchers include `$tsc`, `$tsc-watch`, `$gcc`, `$msCompile` and `$go`. Custom single-line matchers support numbered file, line, column, severity, code and message captures, relative or absolute file locations, and RE2 regular expressions. The run output lists unsupported matcher definitions.

Use `isBackground: true` with `$tsc-watch` or a matcher with `background.beginsPattern` and `background.endsPattern` to launch a watcher. F5 waits for the initial successful compilation before starting the debugger. Errors from the first compile appear in Problems and cancel the launch. A successful watcher keeps reporting rebuilds while the debugger runs. Stopping or exiting the debug session also stops its pre-launch watcher. Manual watchers stay in **Run and Test** until stopped.

The debug panel uses the file's execution host on local and paired workspaces. Configure the debug adapter on that host. Breakpoints, stack frames, stepping, variables, watches and console I/O use the same project server as the open documents. Once an adapter initializes, its exception filters appear in the call stack panel and the breakpoints dialog. Toggle a filter while the program runs. When an exception pauses execution, the call stack shows the description supplied by the adapter. A dropped event stream can resume for up to 60 seconds while the host retains its events. The desktop can also use its native debugger for local files when the OpenIDEA runtime is unconfigured. For SSH workspaces, debugging uses the managed miod on the remote machine.

When execution pauses, use the crosshair beside a variable in the call stack panel to set a data breakpoint. Choose a read or write mode offered by the adapter. The **Data breakpoints** list shows whether the adapter verified each breakpoint and lets you remove it. **View Breakpoints** also lists these entries and can mute or clear them alongside line and function breakpoints. These breakpoints belong to the selected debug process and expire when it ends. Availability depends on the adapter and its host platform.

To verify the transport with real tools, set `OPENIDEA_SMOKE_PYTHON` to an interpreter containing debugpy and run `node --import tsx config/scripts/runtime-verification/editor/openidea-smoke.ts` from the Mio checkout. The probe creates a temporary TypeScript and Python project, checks conflicting split-view edits and completion after one view closes, semantic navigation from an unsaved import, cross-file rename with a stale preview and an unsaved draft, and verifies that only the originating caller and workspace can reopen a paused debugger. It replays the stop event, steps over an assignment, and evaluates the updated variable, and runs two npm configurations to check output, idempotent launch, Stop and navigation from a failed JUnit case.
