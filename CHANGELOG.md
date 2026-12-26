# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.4] - 2026-12-26

### Changed

- Every schema is built with pi-schema instead of TypeBox. pi-durable 1.5.0 dropped TypeBox for its own library, and 1.12.0's tool and published-hook contracts are typed through `JsonSchema` and validated with pi-schema's `compile`, so the host no longer carries a compatible TypeBox copy. No behaviour change: objects stay open, and the emitted JSON Schema keeps the same shape apart from pi-schema's own rendering of a literal union (`{ enum }` where TypeBox wrote an `anyOf` of consts). `typebox` is no longer a dependency.

## [0.2.3] - 2026-12-26

### Changed

- pi-durable 1.6.1 tagged hook results, so an `onYield` reminder returns `{ kind: "continue", continue }` instead of `{ continue }`. The nudge itself is unchanged.
- pi-durable 1.12.0, pi-ai 1.12.0 and chord 1.12.0, with the declared peers moved to `~1.12.0` and the dev pins to `1.12.0` — the shape a 1.12.0 host requires, since its loader quarantines an extension whose declared peer excludes the running host and treats pi-durable as an EXACT host module.
- The dev toolchain moves with the family: TypeScript 7.1.2 and vitest 5.1.2.

## [0.2.1] - 2026-11-24

### Fixed
- The fake host gains `settings.declare`'s `effective`, which the host
  contract requires; the tag's typecheck step otherwise failed after every
  test had passed.


## [0.2.0] - 2026-11-24

### Changed

- pi-durable 1.6.0 (and the chord 1.6.0 it pulls in). chord moved `Context`,
  `Draft`, `JsonValue` and `copyJson` off its root into
  `@earendil-works/chord/context`, `/delta` and `/json`, so imports point
  there; a tool's `execute()` may now return a `ToolPark` instead of a
  result, so callers that annotate or read a result handle the union.
  The declared `@earendil-works/*` peers are raised to `~1.6.0`, which is
  what makes this release installable under a 1.6.0 host.

## [0.1.6] - 2026-11-12

### Added
- The factory result declares the display title `Todo` (the extensions
  list and settings page show it).
- The @sigrun/shared peer gains the 0.16.0 line (companion to core 0.16.0).

## [0.2.2] - 2026-12-13

### Changed

- Display title `Todo` on the factory result (core 0.15.0). Peer floor `@sigrun/sigrun >=0.15.0`.

### Fixed
- The `todo` tool accepts a create with no `action`: a call carrying only
  `tasks[]` (or a `subject`) and no other field is read as a create. Such a
  call used to fail validation with `action: missing`, which happened in nine
  conversations between 2026-11-09 and 2026-12-02. A bare call that carries a
  field of another action (`id`, `status`, `note`, `addBlockedBy`,
  `removeBlockedBy`) is still an error naming the six actions, so a rename
  that leaves `action` out does not add a task, and no field is dropped.
  A bare create that carries a field the tool does not define is refused
  too, and the error names that field rather than blaming the action.
- The fake host in the tests satisfies the host contract core 0.23.0 added
  (`spillHints`), so the typecheck passes again.

## [0.1.4] - 2026-11-08
- CI: test against the latest released core (core-ref: release). No code change.

## [0.1.3] - 2026-11-07

## [0.1.5] - 2026-11-10

### Changed

- Settings are declared as JSON Schema through `host.settings.declare`
  (requires sigrun 0.13.0): the operator's `reminderRounds` key now drives a
  generated settings form. The schema carries the old parser's contract — a
  positive integer is honoured, anything else falls back to the default of
  6 — so an existing `settings/sigrun-todo.json` loads unchanged.
- peer pi-durable/pi-ai/chord ~1.5.0 (requires sigrun 0.11.0).

## [0.1.2] - 2026-11-05
### Fixed
- The published 0.1.1 could not load: `src/panel.ts` imported the host's
  block builders (`@sigrun/sigrun/blocks`) at RUNTIME, and an extension
  installed from the registry cannot resolve the host package — it is the
  host, not a dependency. The panel tree is now built as a plain object
  (`{ v: 1, root: … }`) with type-only imports from `@sigrun/shared/blocks`,
  matching `sigrun-escalations`. The tree is unchanged in content and
  still validates against the host's `validateTree`.

## [0.1.1] - 2026-11-04
### Added
- The todo extension: an agent-kept task list with a read-only
  per-conversation Todos panel in the webui.
- The `todo` tool (model-only): create, update, delete, clear, list, and get,
  with the full post-change snapshot carried on every state-changing result
  for transcript replay.
- The freshness checks: an end-of-turn check that asks the agent to account
  for open items (completed, deleted with a note, or kept open with a note),
  and a mid-run reminder every `reminderRounds` work rounds (default 6).
- The Todos panel: open items with an in-flight spinner and `activeForm`
  label, completed items visible and greyed, and a `done/total` line.
  Deleted items are tombstones — never shown, never counted.
