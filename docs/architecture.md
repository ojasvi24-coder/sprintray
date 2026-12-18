# Architecture overview

One Next.js app (App Router), one Postgres database, no other services. Everything that looks like an integration is a demo adapter behind an interface.

```mermaid
flowchart TB
  subgraph Browser
    UI[Pages and client components]
    COP[Copilot panel]
    PORTAL[Public portal chat]
  end
  subgraph Edge["proxy.ts"]
    AUTHZ[Session check and section 403]
  end
  subgraph App["Server code"]
    ACT[Server actions and route handlers]
    SRV["src/server: scheduling, patients, cases, claims"]
    MOD["src/modules: ai, portal, clinical, insights, comms"]
    PERM[src/lib/permissions.ts]
    AUD[Audit log writer]
  end
  subgraph Adapters["Demo adapters"]
    ELIG[Eligibility]
    CLH[Clearinghouse]
    PROV["AI provider: mock by default, live if a key is set"]
    MSG[Message sender: records only]
    DET["Findings detector: none installed"]
  end
  DB[(Postgres)]
  UI --> AUTHZ --> ACT
  COP --> ACT
  PORTAL --> ACT
  ACT --> SRV
  ACT --> MOD
  MOD --> SRV
  SRV --> PERM
  MOD --> PERM
  SRV --> AUD
  MOD --> AUD
  SRV --> DB
  MOD --> DB
  AUD --> DB
  MOD --> PROV
  MOD --> MSG
  MOD --> DET
  SRV --> ELIG
  SRV --> CLH
```

## Layers
| Layer | Where | Rule |
|---|---|---|
| Rules | `src/domain` | Pure functions: case state machine, procedure catalog, insurance estimate, time. No database, no React. |
| Data and permissions | `src/server`, `src/modules/*/server.ts` | Every function takes the acting user, checks a permission, validates with Zod, writes an audit row. |
| UI | `src/app`, `src/components`, `src/ui`, `src/modules/*/*.tsx` | Decides what to show from the permission map, never what is allowed. |
| Design tokens | `src/design/tokens.ts`, `src/app/globals.css` | One accent, light and dark, 8px grid. |

## Modules
| Module | State |
|---|---|
| `src/modules/ai` | Staff copilot: tools, guardrails, redaction, retriever over `docs/kb`, proposals, mock and live providers, eval scenarios |
| `src/modules/portal` | Public patient chat: signed session, own-visit lookup, requests and escalation, staff inbox data |
| `src/modules/clinical` | Radiograph viewer, detector interface, SOAP drafting and signing |
| `src/modules/insights` | Fixed metrics, ask-your-data matcher, rules-based no-show score |
| `src/modules/comms` | Message templates and simulated sends |
| Scheduling, patients, cases, billing, inventory, admin | Still in `src/server` and `src/components`. Moving them into `src/modules` is planned and not done (see ADR 0004). |

## How the AI features are kept safe
1. Guardrails run first: emergency wording gets the emergency message, injection attempts and diagnosis requests get a refusal, before any provider is called.
2. The model (mock or live) can only pick from a fixed tool list. Read tools run with the signed-in person's permissions. Write tools only create a proposal.
3. A proposal changes nothing until a person with the right permission approves it. The audit row names the agent as actor and the approver.
4. Text sent to a provider passes through redaction (`src/modules/ai/redact.ts`): names, dates of birth, phone numbers and similar are replaced by placeholders and restored locally.
5. Every AI output carries an "AI draft" chip. Every AI action is audit logged without the message text.
6. Keys are read from environment variables only. With no key the mock runs, and the UI says "Demo mode".

## Feature flags
| Variable | Default | Effect when `false` |
|---|---|---|
| `FEATURE_COPILOT` | on | Copilot button, panel and routes disappear |
| `FEATURE_PATIENT_BOT` | on | `/portal` chat and its routes refuse |
| `FEATURE_CLINICAL_ASSIST` | on | Note drafting panel and route disappear |
| `FEATURE_OPS_AI` | on | Reserved for operations assistants |
| `ANTHROPIC_API_KEY` | unset | Set it to let the copilot use the live provider (never run in this repo) |
