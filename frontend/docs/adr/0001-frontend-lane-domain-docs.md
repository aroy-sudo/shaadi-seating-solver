# Keep Frontend Domain Docs Inside `/frontend/`

`AGENTS.md` enforces strict directory and branch lane ownership (`feat/frontend` may only modify files inside `/frontend/`), while `docs/agents/domain.md` normally expects `GLOSSARY.md` and `docs/adr/` at the repository root. We record frontend domain terminology and architectural decisions in `frontend/GLOSSARY.md` and `frontend/docs/adr/` so the `feat/frontend` branch never causes root merge conflicts with the `feat/solver` and `feat/aws-infra` lanes.

## Consequences

- Root-level `GLOSSARY.md` and `docs/adr/` remain untouched until the coordinator merges lanes or explicitly promotes shared cross-lane docs to root.
- All frontend components and tests use the canonical vocabulary in `frontend/GLOSSARY.md`.
