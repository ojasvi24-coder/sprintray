# ADR 0002: internal procedure codes behind an adapter

**Decision.** The app uses its own catalog with codes `SR-nnn` (`src/domain/procedures.ts`). No ADA CDT code or descriptor is embedded. Code that needs a code set talks to the `ProcedureCodeSet` interface, so a licensed set can be plugged in by a practice that holds the license.

**Why.** CDT is licensed by its owner. Shipping it in a concept project would be a licensing problem we cannot verify away.

**Consequences.** Exported claims carry internal codes and cannot be submitted anywhere real. A migration renames the stored columns and remaps old values; the remap was not exercised on a database that held old codes.
