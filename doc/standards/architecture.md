# Architecture

How modules are shaped and what may depend on what.

- Keep business rules independent of framework and infrastructure code; implementation details never dictate core behavior.
- Model the domain explicitly, with types that make valid states clear and misuse difficult.
- Organize around cohesive modules with small, intentional public interfaces. Split one only when that makes ownership or a boundary clearer.
- Keep dependencies directional. The boundaries in the README's layout are lint rules in `biome.json`: change the rule in the same change that moves a boundary.
- Introduce an abstraction only for an existing boundary or a concrete requirement, never to remove superficial duplication or for speculative flexibility.
