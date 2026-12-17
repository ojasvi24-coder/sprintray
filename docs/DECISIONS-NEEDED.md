# Decisions that need the owner

## 1. Real-patient scan meshes
The eight 3D scans are from ProsthoObjects3D (CC BY 4.0, verified, see [ATTRIBUTION](../ATTRIBUTION.md)). The license covers copyright, and explicitly leaves privacy rights unlicensed. The dataset record gives no consent, ethics or de-identification statement. The files are arch surfaces with no names, photos or text, and scan numbers are replaced with opaque ids.

Options: keep them as sample images (current state, now stated on `/privacy`), or replace them with generated meshes (a tooth-like shape, a cube, a deliberately broken mesh) and delete `public/meshes`. Not done, because the license is clear and your rule for replacing was an unclear or unverifiable license.
