# Working on agentpages

The standard for every change, whether a person or an agent writes it. Principles are adapted from [pstack](https://github.com/cursor/plugins) (MIT).

## Sources of truth

| Fact | Lives in |
|---|---|
| Wire protocol and behavior | [spec/agentpages.md](spec/agentpages.md) |
| What a word means | [spec/glossary.md](spec/glossary.md) |
| What the project is, package map | [README.md](README.md) |
| What agentpages offers beyond the protocol, and what is built | [spec/features.md](spec/features.md) |
| How one package or folder works | a `README.md` in that folder |
| How we work | this file |
| Why a change was made | the pull request description |

A fact is written once, next to what it describes. Link to it; do not restate it. There is no docs folder.

## Design rules

1. **Spec first.** Behavior changes land in the spec before or with the code. Code that disagrees with the spec is a bug.
2. **One way per task.** One owner per piece of state, one API per job. No second path "just in case".
3. **No fallbacks.** No guards, swallowed errors or defaults that hide a state the design says cannot happen. If a workaround seems necessary, the design is wrong: redesign it. Failures of the network or another process are real states: handle them exactly as the spec's reliability section says, and nowhere else.
4. **Fix root causes.** A change integrates as if it had been there from day one. No compatibility shims, no throwaway intermediate states.
5. **Data shapes before logic.** Make illegal states unrepresentable in types. Validate at package boundaries, trust types inside.
6. **Subtract before adding.** Prefer the smallest diff, and deletion over addition.
7. **Safe retries.** Retrying a request never duplicates its effect. Callers choose ids.
8. **Self-documenting code.** Small functions with plain names. No comments except public API docs and links to an external constraint. No lint or type suppressions.
9. **Enforce, don't remind.** A rule gets an automated check in the change that introduces it. Review covers only what cannot be checked.

## Structure

- **Defined once.** Every wire type, schema and constant lives in `protocol`. Other packages import it and never redeclare it. No helper or type exists twice anywhere.
- **Shared code moves down.** Code needed by two files lives in the nearest folder that contains both. Code needed by two packages lives in the lowest package both may depend on.
- **One entry, one folder per concern.** A package exports only through `src/index.ts`. Inside, each concern (`state`, `pages`, `files`, `comments`, `types`) has its own folder.
- **Services behind interfaces.** Store behavior is a set of services that depend only on interfaces for storage, identity, time and logging. A new database or login system is a new implementation of an interface. A new artifact type is published data. Neither changes existing code.

## Tests

A test states a requirement from the spec or a feature from [spec/features.md](spec/features.md), starts its title with the tag (`[STATE-3]`), and checks it through a package's public API. [spec/untested.txt](spec/untested.txt) lists the requirements no test covers yet, and [spec/untagged.txt](spec/untagged.txt) the files that test the old document editor or CI tooling. It must fail when the behavior breaks and survive a rewrite of the internals. No tests of private functions, no mocks of our own packages, no assertions that restate the implementation.

- **Conformance tests** check one implementation against the spec. They are written once and run against every adapter.
- **End-to-end tests** live in `tests/` and run the whole system in one process with in-memory adapters: an agent publishes over MCP, a page loads in a host, viewers write, the agent reads it back. No network, no external services.
- **Browser tests** live in `browser/` and run the built command in Chromium, for what no test in Node can show. Install it once with `pnpm exec playwright install chromium`.
- **Tests of speed** count work, such as what is read or the steps taken. Only browser tests read a clock.
- **Mutation testing** changes the code and reruns the tests. The required score is 100%. After each push to `main`, [Mutation](.github/workflows/mutation.yml) tests mutants on changed lines and those caught before by a test that changed, was deleted or imports a changed helper. Each push compares against the last fully tested commit cached in `verified.txt` when it is an ancestor. A test change also retries survivors and sources with open findings in `open-sources.json`. Each shard runs only tests whose static imports or setup files [reach](scripts/mutation/reach.ts) its sources. Every Monday it tests all mutants again. While you work, run `pnpm test:mutation <file>` for one file or `pnpm test:mutation changed` for your branch.

## Rules and their enforcers

| Rule | Enforcer |
|---|---|
| Package layering, no import cycles | `pnpm lint` |
| Tests import only a package's entry point | `pnpm lint` |
| No unused code or dependencies | `pnpm lint:unused` |
| No duplicated code | `pnpm lint:duplicates` |
| Strict types, no casts, no `any`, no suppressions | `pnpm typecheck`, `pnpm lint` |
| No comments beyond API docs and external links, no inline suppressions | `pnpm lint:source` |
| An exported type has a name of its own, and the glossary and the types agree | `pnpm lint:names` |
| No guards for states the types rule out | `pnpm lint` |
| Functions: 40 lines, 2 parameters, depth 2, complexity 8 at most | `pnpm lint` |
| Tests outside `browser/` read no clock to measure speed | `pnpm lint` |
| Static imports only | `pnpm lint:source` |
| Tests set no time limit of their own | `pnpm lint:source` |
| Behavior | `pnpm test` |
| Behavior that only a browser shows | CI, `pnpm test:browser` |
| Tests detect every code change | Mutation after merge and weekly, `pnpm test:mutation` |
| Survivors, uncovered mutants, errors and unfinished runs stay visible | Mutation fails and updates the issue “Mutation survivors on main” |
| Spec and code agree on version and features | `pnpm test` |
| Every spec requirement has a test or is listed as untested, and every test starts with a known tag | `pnpm lint:spec` |
| A feature is marked built exactly when a test names it | `pnpm lint:spec` |
| Public API changes show up in the diff | `pnpm lint:api`, updated with `pnpm api:update` |
| The MCP Apps text the spec builds on is unchanged | weekly CI, `pnpm check:upstream` |
| Changes reach `main` only by pull request with CI passing | branch rules require `check` and `pr-description` |
| Markdown lives in an allowed place, links resolve | `pnpm lint:docs` |
| Packages resolve for every consumer | `pnpm lint:packages` |
| Bundle budgets | `pnpm size` |
| Pull request description within 250 words | CI |
| Design rules 1 to 7 | review |

`pnpm check:quick` builds, then runs the lints, type checks, tests and size checks together. `pnpm check` adds `test:mutation changed`. On pull requests, [CI](.github/workflows/ci.yml) always runs lint and [selects](scripts/ci-scope.ts) package checks, tests and browser specs from the diff. Run `pnpm test:changed` for affected Vitest files since `origin/main`, including local changes. Pushes to `main` run the full sharded suite.

Mutation remembers outcomes so a shard that runs out of time can resume. Every run on `main`, including a manual run, updates the issue. It closes once every tracked file is clear. To run either workflow on a pushed branch, use `gh workflow run CI --ref <branch>` or `gh workflow run Mutation --ref <branch>`.

## Roles

- **Owner** decides architecture, writes the spec, splits work into independently verifiable units, and re-runs every claim before accepting it.
- **Workers** implement one unit each from a brief that states the goal, the files in scope and what done looks like.
- **Reviewers** get the intent and the diff, never the author's conclusions. A finding counts only with a command or test that demonstrates it.

## Pull requests

1. One logical change, with tests, passing `pnpm check`.
2. `pnpm changeset` for any change to a published package.
3. Description, 250 words at most: what it does in one or two lines, then the decisions (why this approach, what was rejected and why).

## Writing

Plain, short sentences. One name per concept, as the [glossary](spec/glossary.md) has it. No filler, no summaries that repeat the text above them.
