// Age ranges are completed years, without gaps between successive categories.
export function ageRangeMatches(ageMonths: number | null | undefined, range: string) {
  if (ageMonths == null || !Number.isFinite(ageMonths) || ageMonths < 0) return false;
  if (range === "0-2") return ageMonths < 36;
  if (range === "3-6") return ageMonths >= 36 && ageMonths < 84;
  if (range === "7+") return ageMonths >= 84;
  return true;
}

type CompatibilityRow = Record<string, unknown>;

// The canonical columns match the public adoption detail. Legacy aliases are
// considered only when the canonical value is absent, never when it is false.
export function adoptionCompatible(animal: CompatibilityRow, kind: "dogs" | "cats" | "kids") {
  const value = animal["good_with_" + kind] ?? animal["with_" + kind] ??
    animal["compatible_with_" + kind] ?? (kind === "kids" ? animal.with_children : undefined);
  return value === true || ["true", "1", "yes"].includes(String(value ?? "").trim().toLowerCase());
}
