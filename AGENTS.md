# AGENTS.md

SomeQuote publishes one quote a day, the same for everyone, revealed word by word above a writer's desk that counts down to the next one. It is a single Cloudflare Worker serving a React app, a JSON API, and a daily cron, backed by D1, with the core logic and curated content as separate packages.

Favor sound engineering judgment over rigid rules. Start with the [README](README.md) for setup, commands, and layout, then read only the standard that fits the change:

- [Architecture](doc/standards/architecture.md): module boundaries, dependency direction, and when an abstraction is earned.
- [Engineering Principles](doc/standards/engineering-principles.md): how to judge a design.
- [Working Approach](doc/standards/working-approach.md): how to carry out a change.
- [Quality & Verification](doc/standards/quality-and-verification.md): what to run and test, and how to report it.

For UI defaults, use the `ui-golden-rules` skill when available.

## Boundaries

- Never expose secrets, credentials, or sensitive data.
- Do not add code comments unless the context is absolutely necessary and the code cannot fully explain the reason for it.
- Clean up unused code and unneeded docs after every change.
- Organize for findability: group related files in folders named by feature or layer, and give each distinct concern its own clearly named file.
