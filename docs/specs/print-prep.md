# Feature spec: print preparation from an uploaded scan

Status: built. Code: `src/lib/mesh/parse.ts`, `src/lib/mesh/printPrep.ts`, `src/server/scans.ts`, `src/components/PrintPrepCard.tsx`.

## Problem
A scan reaches the lab as a file. Today someone opens it in separate software to find out whether it is usable, how big it is and how much resin it needs. A bad scan found after printing wastes resin, machine time and a chair appointment. The practice needs that answer when the file arrives, without a specialist.

## Goal
When a scan is uploaded to a case, the case page shows within a second or two: size in millimetres, volume, estimated resin with supports, estimated print time, whether it fits the plate and in which orientation, and a plain list of problems with what to do about each.

## Non-goals
- Repairing meshes, supporting or orienting parts for printing, or slicing.
- Speaking for any specific printer. All printer and resin figures are planning assumptions in `src/domain/config.ts` (`PRINT_PREP`) and are labeled as such on screen.
- Clinical judgment about the scan's anatomy.

## Behavior
| Input | Result |
|---|---|
| STL, binary or ASCII; PLY, ASCII or binary, triangles or quads | Parsed into an indexed mesh. Corners within 0.0001 mm are welded. |
| File over 150 MB, over 3 million triangles, or not a scan | Refused with a plain message. Binary STL must match its declared triangle count exactly. |
| Closed, consistent surface | "Ready to prepare for printing". |
| Open edges | Error: count of open edges, fill or rescan. |
| Flipped faces, three-way edges, negative volume | Error with the fix. |
| More than one connected piece | Warning: stray fragments or intended multi-part print. |
| Under 2 mm or over 500 mm across | Warning: likely unit mix-up. |
| Larger than the plate in every orientation | Error. |

## Method
1. Weld: spatial hash on quantized coordinates, O(n).
2. Edge map keyed by vertex pair; an edge used once is a hole boundary, three or more is non-manifold, two with the same direction is a flipped face. O(n).
3. Union-find over triangle corners gives connected pieces. Near O(n).
4. Volume: sum of signed tetrahedra against the origin (divergence theorem). Exact for closed surfaces and independent of where the origin is.
5. Orientation: for each axis standing up, check the other two dimensions against the plate; choose the lowest height that fits. This uses the axis-aligned bounding box, so it is a conservative approximation, not an optimal packing.
6. Resin = volume x waste factor. Print time = layers x seconds per layer.

## Limits and risks
- Bounding-box fit can reject a part that would fit if rotated at an angle. Accepted for now.
- Volume of an open surface is not meaningful; the result is shown but the open-edge error comes first.
- Files are read fully into memory. The 150 MB and 3 million triangle limits bound this.
- The result is cached per uploaded file for the life of the server process.

## Tests
`src/lib/mesh/mesh.test.ts` (parsers, exact measurements of a known box, flipped and holed meshes, plate fit, unit warnings) and `e2e/scan-upload.spec.ts` (upload a 20 mm cube and read 20.0 x 20.0 x 20.0 mm, 8.00 mL).

## Open questions
- Real plate and resin figures per printer model, once an equipment list or integration exists.
- Whether to feed the resin estimate into the case's material record and inventory automatically.
