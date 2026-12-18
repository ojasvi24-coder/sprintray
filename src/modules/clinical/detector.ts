/**
 * A findings detector for radiographs. The viewer draws whatever a detector returns.
 * No detector ships with this demo: no open model with verified license, weights and local runtime was adopted,
 * and the DENTEX annotations exist only in the 10.9 GB training archive, not for the validation images shipped here.
 * So the default is NoDetector and the app never presents anything as automatic detection.
 */
export interface Finding { id: string; x: number; y: number; w: number; h: number; label: string; source: "detector" | "dataset" | "clinician" }
export interface FindingsDetector { readonly name: string; readonly kind: "none" | "dataset" | "model"; detect(imageSrc: string): Promise<Finding[]> }
export const NoDetector: FindingsDetector = { name: "None installed", kind: "none", detect: async () => [] };

/** The label required for dataset annotations. Only used when a dataset detector supplies them. */
export const DATASET_LABEL = "Dataset annotations (demo)";
export const CLINICIAN_LABEL = "Clinician markup (demo)";
