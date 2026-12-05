export const round2 = process.env.TRUSTZERO_REVIEW_BUILD === "spatial-r2";
export const spatialDist = round2 ? ".tooling/dist-spatial-r2" : ".tooling/dist-spatial";
export const spatialEvidence = round2 ? ".tooling/spatial-r2-evidence" : ".tooling/spatial-evidence";
