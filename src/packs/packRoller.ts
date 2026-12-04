import type {
  BaseCollectibleCard,
  CardHoloMaskMode,
  CardHoloShaderId,
  CardVariant,
  HoloShaderId,
} from "../types/card";
import type { BoosterPackConfig, RolledPackCard } from "../types/pack";

/**
 * Default relative probability weights for selecting a holo mask region on standard-art holo cards.
 */
export const DEFAULT_HOLO_MASK_WEIGHTS: Partial<
  Record<CardHoloMaskMode, number>
> = {
  "art-only": 60,
  "border-only": 25,
  "full-face": 15,
};

/**
 * Options for rolling a booster pack against a generic card pool and rarity set.
 */
export interface RollBoosterPackOptions<TRarity extends string = string> {
  /** Ordered list of rarities eligible to be bucketed and rolled. */
  rarities: readonly TRarity[];
  /** Optional [0, 1) RNG function (defaults to `Math.random`). */
  rng?: () => number;
  /** Optional fallback holo mask weights when a pack omits `holoMaskWeights`. */
  defaultHoloMaskWeights?: Partial<Record<CardHoloMaskMode, number>>;
}

/**
 * Selects a key from a positive weight map using the provided [0, 1) RNG.
 */
export function pickWeighted<T extends string>(
  weights: Partial<Record<T, number>>,
  rng: () => number,
): T {
  const entries = Object.entries(weights).filter(
    (entry): entry is [T, number] =>
      typeof entry[1] === "number" && entry[1] > 0,
  );

  if (entries.length === 0) {
    throw new Error("Cannot pick from an empty weight map.");
  }

  let totalWeight = 0;
  for (const [, weight] of entries) {
    totalWeight += weight;
  }

  // Clamp RNG into [0, 1) to guard against custom RNG implementations returning 1
  const normalizedRoll = Math.min(0.999999999, Math.max(0, rng()));
  let threshold = normalizedRoll * totalWeight;

  for (const [key, weight] of entries) {
    threshold -= weight;
    if (threshold < 0) {
      return key;
    }
  }

  return entries[entries.length - 1][0];
}

/**
 * Rolls all slots of a booster pack configuration against a generic card pool.
 * Samples cards with replacement within each slot's resolved rarity bucket.
 */
export function rollBoosterPack<
  TFaction extends string,
  TRarity extends string,
  TCard extends BaseCollectibleCard<TFaction, TRarity, string>,
>(
  pack: BoosterPackConfig<TFaction, TRarity, string>,
  cardPool: readonly TCard[],
  options: RollBoosterPackOptions<TRarity>,
): RolledPackCard<TRarity>[] {
  const rng = options.rng ?? Math.random;
  const defaultHoloMaskWeights =
    options.defaultHoloMaskWeights ?? DEFAULT_HOLO_MASK_WEIGHTS;

  const allowedSet = pack.allowedFactions
    ? new Set<TFaction>(pack.allowedFactions)
    : null;
  const eligibleCards = allowedSet
    ? cardPool.filter((card) => allowedSet.has(card.faction))
    : cardPool;

  if (eligibleCards.length === 0) {
    throw new Error(`Booster pack "${pack.id}" has no eligible cards in pool.`);
  }

  const cardsByRarity = new Map<TRarity, TCard[]>();
  for (const rarity of options.rarities) {
    cardsByRarity.set(rarity, []);
  }

  for (const card of eligibleCards) {
    const bucket = cardsByRarity.get(card.rarity);
    if (bucket) {
      bucket.push(card);
    }
  }

  return pack.slots.map((slot) => {
    // Only allow rarities that actually have at least one eligible card in this pack's pool
    const eligibleWeights: Partial<Record<TRarity, number>> = {};
    for (const rarity of options.rarities) {
      const weight = slot.rarityWeights[rarity];
      const bucket = cardsByRarity.get(rarity);
      if (weight && weight > 0 && bucket && bucket.length > 0) {
        eligibleWeights[rarity] = weight;
      }
    }

    const rolledRarity = pickWeighted<TRarity>(eligibleWeights, rng);
    const bucket = cardsByRarity.get(rolledRarity) ?? [];
    const index = Math.min(
      bucket.length - 1,
      Math.floor(Math.max(0, rng()) * bucket.length),
    );
    const card = bucket[index];

    const baseChance = pack.holoChanceByRarity[card.rarity] ?? 0;
    const multiplier = slot.holoChanceMultiplier ?? 1;
    const holoChance = Math.min(1, Math.max(0, baseChance * multiplier));

    const holoShader: HoloShaderId =
      rng() < holoChance
        ? pickWeighted<CardHoloShaderId>(pack.holoShaderWeights, rng)
        : "none";

    // Independently roll full-art upgrade chance for every pulled card
    const baseFullArtChance = pack.fullArtChanceByRarity[card.rarity] ?? 0;
    const fullArtMultiplier = slot.fullArtChanceMultiplier ?? 1;
    const fullArtChance = Math.min(
      1,
      Math.max(0, baseFullArtChance * fullArtMultiplier),
    );
    const variant: CardVariant = rng() < fullArtChance ? "full-art" : "standard";

    // Full-art holos always use full-face; standard holos roll across configured holo mask regions
    const holoMask: CardHoloMaskMode =
      holoShader === "none" || variant === "full-art"
        ? "full-face"
        : pickWeighted<CardHoloMaskMode>(
            pack.holoMaskWeights ?? defaultHoloMaskWeights,
            rng,
          );

    return {
      cardId: card.id,
      rarity: card.rarity,
      holoShader,
      holoMask,
      variant,
    };
  });
}
