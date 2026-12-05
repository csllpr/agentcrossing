# Agent Crossing

Start with [the architecture guide](docs/architecture.md) for the content contract, dependency direction and extension points.

- `content/` owns project records, reverse references, validation, serialization and persistence.
- `sim/` owns the runtime clock, spatial rules, conversations and activity outcomes.
- `residents/` owns the limited observation and proposal contract and controller implementations.
- `client/` presents the world and converts input to simulation commands. `backstage/` edits authored records.
- `app/` selects controllers and composes the local authoring host, browser routes and headless trace.
- `tests/` exercises the shared runtime and content paths. Use a disposable project for desktop acceptance.

Run `npm ci`, `npm test` and `npm run trace`. Launch the local client with `npm start`. Alder Bay is the default town and Garden Plaza is the compact regression map. Keep the checked-in beds dry. Use saved test starts for repeatable district scenarios.

When you complete a task, commit your changes and push the working branch to its remote.
