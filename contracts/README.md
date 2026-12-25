# Contracts

Machine-readable API and schema contracts shared across services.

## Contents

- `openapi.yaml` — Public HTTP API contract consumed by `backend/` and `frontend/`.
- `internal-tools.openapi.yaml` — Read-only internal tool endpoints exposed by FastAPI for Langflow (`/internal/tools/*`).
- `roadmap.schema.json` — JSON Schema for structured roadmap output validated by Pydantic.

Prose contracts for Langflow flows stay in [`docs/api/langflow-flows.md`](../docs/api/langflow-flows.md).

## Change Process

1. **Contract first:** update the contract file before changing server or client code.
2. **Joint review:** changes in `contracts/` require review from both code owners (`@fleurdes0ir` and `@DreamingPeanut`).
3. **Regenerate clients:** after editing `openapi.yaml`, run:
   ```bash
   cd frontend && npm run gen:api
   ```
   Commit the regenerated `frontend/src/lib/api/schema.d.ts` in the same PR. CI verifies that it stays in sync.
4. **Compatibility:** avoid silently breaking published fields; prefer adding fields.
