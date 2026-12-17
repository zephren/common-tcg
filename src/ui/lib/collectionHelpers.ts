import { HOLO_SHADERS } from "../../shaders";
import {
  ALL_HOLO_SHADER_IDS,
  type CardHoloMaskMode,
  type CardVariant,
  type FactionDescriptor,
  type HoloShaderId,
  type RarityDescriptor,
  type RevealDramaTier,
} from "../../types/card";
import type { BoosterPackConfig, PulledPackCard } from "../../types/pack";

/**
 * Canonical display order for collectible card finishes (matte followed by holo tiers).
 */
export const FINISH_ORDER: HoloShaderId[] = [...ALL_HOLO_SHADER_IDS];

/**
 * Canonical display order for card art variants (standard followed by full-art).
 */
export const VARIANT_ORDER: CardVariant[] = ["standard", "full-art"];

/**
 * Canonical display order for holo mask regions.
 */
export const MASK_ORDER: CardHoloMaskMode[] = [
  "art-only",
  "border-only",
  "full-face",
];

/**
 * Formats an unknown snake_case or kebab-case identifier into a readable Title Case label.
 */
function formatFallbackIdentifier(value: string): string {
  return value
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/**
 * Builds a faction ID -> display label lookup table from ordered faction descriptors.
 */
export function buildFactionLabelMap<TFaction extends string>(
  factions: readonly FactionDescriptor<TFaction>[],
): Record<TFaction, string> {
  const result = {} as Record<TFaction, string>;
  for (const faction of factions) {
    result[faction.id] = faction.label;
  }
  return result;
}

/**
 * Builds a rarity ID -> display label lookup table from ordered rarity descriptors.
 */
export function buildRarityLabelMap<TRarity extends string>(
  rarities: readonly RarityDescriptor<TRarity>[],
): Record<TRarity, string> {
  const result = {} as Record<TRarity, string>;
  for (const rarity of rarities) {
    result[rarity.id] = rarity.label;
  }
  return result;
}

/**
 * Builds a rarity ID -> sort order index lookup table from ordered rarity descriptors.
 */
export function buildRarityOrderMap<TRarity extends string>(
  rarities: readonly RarityDescriptor<TRarity>[],
): Record<TRarity, number> {
  const result = {} as Record<TRarity, number>;
  rarities.forEach((rarity, index) => {
    result[rarity.id] = index;
  });
  return result;
}

/**
 * Resolves a human-readable faction label from configured descriptors (or falls back to Title Case).
 */
export function getFactionLabel(
  factionId: string,
  factions?: readonly FactionDescriptor[],
): string {
  const match = factions?.find((entry) => entry.id === factionId);
  return match ? match.label : formatFallbackIdentifier(factionId);
}

/**
 * Resolves a human-readable rarity label from configured descriptors (or falls back to Title Case).
 */
export function getRarityLabel(
  rarityId: string,
  rarities?: readonly RarityDescriptor[],
): string {
  const match = rarities?.find((entry) => entry.id === rarityId);
  return match ? match.label : formatFallbackIdentifier(rarityId);
}

/**
 * Determines pack-opening reveal animation intensity from rarity descriptors, holo finish,
 * and full-art variant status.
 */
export function getRevealDramaTier(
  pulled: PulledPackCard,
  rarities?: readonly RarityDescriptor[],
): RevealDramaTier {
  const isHolo = pulled.holoShader !== "none";
  const isFullArt = pulled.variant === "full-art";

  const descriptor = rarities?.find((entry) => entry.id === pulled.rarity);
  const baseTier: RevealDramaTier =
    descriptor?.dramaTier ??
    (pulled.rarity === "mythic"
      ? "mythic"
      : pulled.rarity === "rare"
        ? "elevated"
        : "standard");

  if (
    baseTier === "mythic" ||
    (isHolo && isFullArt) ||
    (baseTier === "elevated" && (isHolo || isFullArt))
  ) {
    return "mythic";
  }

  if (baseTier === "elevated" || isHolo || isFullArt) {
    return "elevated";
  }

  return "standard";
}

/**
 * Returns the short human-readable label for a card finish.
 */
export function formatFinishLabel(shaderId: HoloShaderId): string {
  if (shaderId === "none") {
    return "Matte";
  }
  return HOLO_SHADERS[shaderId]?.name ?? shaderId;
}

/**
 * Returns the short human-readable label for a holo mask region.
 */
export function formatHoloMaskLabel(mask: CardHoloMaskMode): string {
  switch (mask) {
    case "art-only":
      return "Art Window";
    case "border-only":
      return "Border & Frame";
    case "full-face":
      return "Full Face";
  }
}

/**
 * Returns a combined human-readable label for a card copy's finish, holo mask, and art variant.
 */
export function formatCopyFinishLabel(
  shaderId: HoloShaderId,
  variant: CardVariant,
  holoMask?: CardHoloMaskMode,
): string {
  const base = formatFinishLabel(shaderId);
  if (variant === "full-art") {
    return `${base} • Full Art`;
  }
  if (shaderId !== "none" && holoMask) {
    return `${base} (${formatHoloMaskLabel(holoMask)})`;
  }
  return base;
}

/**
 * Formats remaining milliseconds until `nextResetAtIso` as `HH:MM:SS`.
 */
export function formatUtcCountdown(
  nextResetAtIso: string,
  nowMs: number,
): string {
  const remainingMs = Math.max(0, new Date(nextResetAtIso).getTime() - nowMs);
  const totalSeconds = Math.floor(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return [hours, minutes, seconds]
    .map((unit) => String(unit).padStart(2, "0"))
    .join(":");
}

export interface PackSummaryTagOptions {
  /** Total collectible card count in the catalog (displayed when a pack draws from all factions). */
  totalCardCount?: number;
  /** Ordered faction descriptors for resolving faction labels. */
  factions?: readonly FactionDescriptor[];
  /** Ordered rarity descriptors (lowest to highest) for resolving high-rarity slot guarantees. */
  rarities?: readonly RarityDescriptor[];
}

/**
 * Summarizes the card pool, high-rarity guarantees, holo range, and full-art range for a booster pack.
 */
export function getPackSummaryTags(
  pack: BoosterPackConfig<string, string, string>,
  options?: PackSummaryTagOptions,
): string[] {
  const poolLabel =
    pack.allowedFactions && pack.allowedFactions.length > 0
      ? `${pack.allowedFactions.map((f) => getFactionLabel(f, options?.factions)).join(", ")} Only`
      : options?.totalCardCount !== undefined
        ? `All ${options.totalCardCount} Cards`
        : "All Cards";

  const holoValues = Object.values(pack.holoChanceByRarity);
  const minHoloPct =
    holoValues.length > 0 ? Math.round(Math.min(...holoValues) * 100) : 0;
  const maxHoloPct =
    holoValues.length > 0 ? Math.round(Math.max(...holoValues) * 100) : 0;

  const fullArtValues = Object.values(pack.fullArtChanceByRarity);
  const minFullArtPct =
    fullArtValues.length > 0 ? Math.round(Math.min(...fullArtValues) * 100) : 0;
  const maxFullArtPct =
    fullArtValues.length > 0 ? Math.round(Math.max(...fullArtValues) * 100) : 0;

  // Identify high-tier rarities (elevated/mythic descriptors, or fallback to top 2 rarities)
  let highRarityIds: Set<string>;
  let highRarityLabel: string;
  if (options?.rarities && options.rarities.length > 0) {
    const dramatic = options.rarities.filter(
      (r) => r.dramaTier === "elevated" || r.dramaTier === "mythic",
    );
    const chosen =
      dramatic.length > 0
        ? dramatic
        : options.rarities.slice(Math.max(0, options.rarities.length - 2));
    highRarityIds = new Set(chosen.map((r) => r.id));
    highRarityLabel = chosen.map((r) => r.label).join("/");
  } else {
    highRarityIds = new Set(["rare", "mythic"]);
    highRarityLabel = "Rare/Mythic";
  }

  const highGuaranteedCount = pack.slots.filter((slot) => {
    const entries = Object.entries(slot.rarityWeights).filter(
      ([, weight]) => typeof weight === "number" && weight > 0,
    );
    return (
      entries.length > 0 &&
      entries.every(([rarityId]) => highRarityIds.has(rarityId))
    );
  }).length;

  return [
    `${pack.slots.length} Cards`,
    poolLabel,
    highGuaranteedCount > 1
      ? `${highGuaranteedCount}+ ${highRarityLabel}`
      : `1+ ${highRarityLabel}`,
    `Holo ${minHoloPct}%–${maxHoloPct}%`,
    `Full Art ${minFullArtPct}%–${maxFullArtPct}%`,
  ];
}
