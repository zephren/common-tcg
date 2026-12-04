import type {
  BaseCollectibleCard,
  CardHoloMaskMode,
  CardVariant,
  HoloShaderId,
} from "../types/card";
import type {
  DeckCardSlot,
  DeckDefinition,
  DeckValidationResult,
  DeckValidationRules,
} from "../types/deck";
import type { InventoryCardEntry } from "../types/inventory";

const VALID_HOLO_SHADERS: ReadonlySet<HoloShaderId> = new Set([
  "none",
  "silver",
  "etched",
  "cosmos",
  "prismatic",
]);

const VALID_VARIANTS: ReadonlySet<CardVariant> = new Set([
  "standard",
  "full-art",
]);

const VALID_HOLO_MASKS: ReadonlySet<CardHoloMaskMode> = new Set([
  "art-only",
  "border-only",
  "full-face",
]);

/** Preferred finish order when auto-selecting owned copies (e.g. cloning a starter deck). */
const FINISH_PRIORITY: HoloShaderId[] = [
  "prismatic",
  "cosmos",
  "etched",
  "silver",
  "none",
];

/** Preferred holo mask order when auto-selecting owned copies (full-face first). */
const MASK_PRIORITY: CardHoloMaskMode[] = [
  "full-face",
  "art-only",
  "border-only",
];

/** Preferred art variant order when auto-selecting owned copies (full-art first). */
const VARIANT_PRIORITY: CardVariant[] = ["full-art", "standard"];

/**
 * Minimal inventory entry shape needed for ownership validation and starter deck cloning.
 */
export type OwnedCardFinishEntry = Pick<
  InventoryCardEntry,
  "cardId" | "holoShader" | "variant" | "quantity"
> & {
  holoMask?: CardHoloMaskMode;
};

function toFinishKey(
  cardId: string,
  holoShader: HoloShaderId,
  variant: CardVariant,
  holoMask: CardHoloMaskMode = "full-face",
): string {
  return `${cardId}::${holoShader}::${holoMask}::${variant}`;
}

/**
 * Derives the unique sorted list of factions present in a decklist,
 * optionally excluding a designated neutral faction.
 */
export function deriveDeckFactions<
  TFaction extends string,
  TCard extends BaseCollectibleCard<TFaction, string, string>,
>(
  cards: ReadonlyArray<{ cardId: string }>,
  cardRegistry: ReadonlyMap<string, TCard>,
  neutralFaction?: NoInfer<TFaction>,
): TFaction[] {
  const factions = new Set<TFaction>();
  for (const entry of cards) {
    const card = cardRegistry.get(entry.cardId);
    if (card && card.faction !== neutralFaction) {
      factions.add(card.faction);
    }
  }
  return Array.from(factions).sort();
}

/**
 * Converts individual custom deck card slots into a DeckDefinition for the match engine.
 * Each slot becomes a quantity-1 entry preserving its chosen holo finish.
 */
export function deckSlotsToDeckDefinition<
  TFaction extends string,
  TCard extends BaseCollectibleCard<TFaction, string, string>,
>(
  id: string,
  name: string,
  description: string,
  cards: DeckCardSlot[],
  cardRegistry: ReadonlyMap<string, TCard>,
  neutralFaction?: NoInfer<TFaction>,
): DeckDefinition<TFaction> {
  return {
    id,
    name,
    description,
    factions: deriveDeckFactions(cards, cardRegistry, neutralFaction),
    cards: cards.map((slot) => ({
      cardId: slot.cardId,
      quantity: 1,
      holoShader: slot.holoShader,
      holoMask: slot.holoMask ?? "full-face",
      variant: slot.variant,
    })),
  };
}

/**
 * Validates a decklist against declarative constructed deck rules:
 * - Card count matching exact size or [minSize, maxSize] bounds
 * - All card IDs exist in the card registry with positive integer quantities
 * - Copy limits per card name (max 1 copy for Unique cards)
 * - Faction count cap (excluding optional neutralFaction)
 * - Any optional game-specific customRules callbacks
 */
export function validateDeck<
  TFaction extends string,
  TCard extends BaseCollectibleCard<TFaction, string, string>,
>(
  deck: DeckDefinition<string>,
  cardRegistry: ReadonlyMap<string, TCard>,
  rules: DeckValidationRules<TFaction, TCard>,
): DeckValidationResult {
  const errors: string[] = [];
  let totalCards = 0;
  const countsByName = new Map<string, number>();
  const factionsUsed = new Set<TFaction>();

  for (const entry of deck.cards) {
    if (entry.quantity <= 0 || !Number.isInteger(entry.quantity)) {
      errors.push(
        `Invalid quantity (${entry.quantity}) for card "${entry.cardId}".`,
      );
      continue;
    }

    const card = cardRegistry.get(entry.cardId);
    if (!card) {
      errors.push(`Unknown card ID "${entry.cardId}".`);
      continue;
    }

    totalCards += entry.quantity;
    const nextCount = (countsByName.get(card.name) ?? 0) + entry.quantity;
    countsByName.set(card.name, nextCount);

    const maxAllowed = card.unique ? 1 : rules.maxCopiesPerCard;
    if (nextCount > maxAllowed) {
      errors.push(
        card.unique
          ? `Unique card "${card.name}" exceeds max 1 copy (found ${nextCount}).`
          : `Card "${card.name}" exceeds max ${rules.maxCopiesPerCard} copies (found ${nextCount}).`,
      );
    }

    if (card.faction !== rules.neutralFaction) {
      factionsUsed.add(card.faction);
    }
  }

  if (typeof rules.deckSize === "number") {
    if (totalCards !== rules.deckSize) {
      errors.push(
        `Deck must contain exactly ${rules.deckSize} cards (found ${totalCards}).`,
      );
    }
  } else {
    if (totalCards < rules.deckSize.minSize) {
      errors.push(
        `Deck must contain at least ${rules.deckSize.minSize} cards (found ${totalCards}).`,
      );
    }
    if (totalCards > rules.deckSize.maxSize) {
      errors.push(
        `Deck must contain at most ${rules.deckSize.maxSize} cards (found ${totalCards}).`,
      );
    }
  }

  if (factionsUsed.size > rules.maxFactions) {
    const neutralSuffix = rules.neutralFaction ? " plus Neutral" : "";
    errors.push(
      `Deck may include at most ${rules.maxFactions} Factions${neutralSuffix} (found ${Array.from(factionsUsed).join(", ")}).`,
    );
  }

  if (rules.customRules) {
    for (const customRule of rules.customRules) {
      errors.push(...customRule(deck, cardRegistry));
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Validates individual custom deck card slots against constructed deck rules
 * and (optionally) against a player's owned inventory finishes.
 */
export function validateCustomDeck<
  TFaction extends string,
  TCard extends BaseCollectibleCard<TFaction, string, string>,
>(
  cards: DeckCardSlot[],
  cardRegistry: ReadonlyMap<string, TCard>,
  rules: DeckValidationRules<TFaction, TCard>,
  ownedInventory?: ReadonlyArray<OwnedCardFinishEntry>,
): DeckValidationResult {
  const errors: string[] = [];

  for (const slot of cards) {
    if (!VALID_HOLO_SHADERS.has(slot.holoShader)) {
      errors.push(
        `Invalid finish "${slot.holoShader}" for card "${slot.cardId}".`,
      );
    }
    if (slot.holoMask !== undefined && !VALID_HOLO_MASKS.has(slot.holoMask)) {
      errors.push(
        `Invalid holo mask "${slot.holoMask}" for card "${slot.cardId}".`,
      );
    }
    if (!VALID_VARIANTS.has(slot.variant)) {
      errors.push(
        `Invalid art variant "${slot.variant}" for card "${slot.cardId}".`,
      );
    }
  }

  const baseResult = validateDeck(
    deckSlotsToDeckDefinition(
      "custom",
      "Custom",
      "",
      cards,
      cardRegistry,
      rules.neutralFaction,
    ),
    cardRegistry,
    rules,
  );
  // Deduplicate repeated per-copy copy-limit errors when validating individual slots
  for (const err of baseResult.errors) {
    if (!errors.includes(err)) {
      errors.push(err);
    }
  }

  if (ownedInventory) {
    const ownedCounts = new Map<string, number>();
    for (const inv of ownedInventory) {
      const key = toFinishKey(
        inv.cardId,
        inv.holoShader,
        inv.variant,
        inv.holoMask ?? "full-face",
      );
      ownedCounts.set(key, (ownedCounts.get(key) ?? 0) + inv.quantity);
    }

    const usedCounts = new Map<string, number>();
    for (const slot of cards) {
      const key = toFinishKey(
        slot.cardId,
        slot.holoShader,
        slot.variant,
        slot.holoMask ?? "full-face",
      );
      usedCounts.set(key, (usedCounts.get(key) ?? 0) + 1);
    }

    for (const [key, used] of usedCounts.entries()) {
      const owned = ownedCounts.get(key) ?? 0;
      if (used > owned) {
        const [cardId, holoShader, _holoMask, variant] = key.split("::");
        const cardName = cardRegistry.get(cardId)?.name ?? cardId;
        const shaderLabel = holoShader === "none" ? "Matte" : holoShader;
        const finishLabel =
          variant === "full-art" ? `${shaderLabel} Full Art` : shaderLabel;
        errors.push(
          `Not enough owned copies of "${cardName}" (${finishLabel}): need ${used}, own ${owned}.`,
        );
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Clones a starter decklist using only copies the player currently owns in inventory,
 * preferring full-art and rarer holo finishes first when multiple finishes of a card are owned.
 */
export function cloneStarterDeckWithInventory(
  starter: DeckDefinition<string>,
  ownedInventory: ReadonlyArray<OwnedCardFinishEntry>,
): DeckCardSlot[] {
  const remainingByFinish = new Map<string, number>();
  for (const inv of ownedInventory) {
    if (inv.quantity <= 0) continue;
    const key = toFinishKey(
      inv.cardId,
      inv.holoShader,
      inv.variant,
      inv.holoMask ?? "full-face",
    );
    remainingByFinish.set(
      key,
      (remainingByFinish.get(key) ?? 0) + inv.quantity,
    );
  }

  const result: DeckCardSlot[] = [];
  for (const entry of starter.cards) {
    let needed = entry.quantity;
    for (const variant of VARIANT_PRIORITY) {
      for (const shader of FINISH_PRIORITY) {
        for (const mask of MASK_PRIORITY) {
          if (needed <= 0) break;
          const key = toFinishKey(entry.cardId, shader, variant, mask);
          const available = remainingByFinish.get(key) ?? 0;
          const take = Math.min(needed, available);
          for (let i = 0; i < take; i += 1) {
            result.push({
              cardId: entry.cardId,
              holoShader: shader,
              holoMask: mask,
              variant,
            });
          }
          if (take > 0) {
            remainingByFinish.set(key, available - take);
            needed -= take;
          }
        }
      }
    }
  }

  return result;
}
