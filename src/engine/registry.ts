// Offline comparison registry v1. CISA .gov directory checked 2026-11-29.
const provenance = "https://github.com/cisagov/dotgov-data/blob/main/current-full.csv";
export const agencies = [
  { token: "irs", domain: "irs.gov", owner: "Department of the Treasury", provenance, reviewed: "2026-11-29" },
  { token: "ssa", domain: "ssa.gov", owner: "Social Security Administration", provenance, reviewed: "2026-11-29" }
] as const;
