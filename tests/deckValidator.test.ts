import { describe, expect, test } from "bun:test";
import {
  cloneStarterDeckWithInventory,
  deckSlotsToDeckDefinition,
  deriveDeckFactions,
  validateCustomDeck,
  validateDeck,
  type BaseCollectibleCard,
  type DeckCardSlot,
  type DeckDefinition,
  type DeckValidationRules,
} from "../src";

type TestFaction = "fire" | "water" | "earth" | "colorless";
type TestRarity = "bronze" | "silver" | "gold";
type TestCardType = "creature" | "action";
type TestCard = BaseCollectibleCard<TestFaction, TestRarity, TestCardType>;

const TEST_CARDS: TestCard[] = [
  {
    id: "fire_spark",
    name: "Fire Spark",
    faction: "fire",
    type: "action",
    cost: 1,
    tags: ["Flame"],
    rarity: "bronze",
    image: "",
  },
  {
    id: "fire_phoenix",
    name: "Fire Phoenix",
    faction: "fire",
    type: "creature",
    cost: 5,
    tags: ["Beast"],
    unique: true,
    rarity: "gold",
    image: "",
  },
  {
    id: "water_wave",
    name: "Water Wave",
    faction: "water",
    type: "action",
    cost: 2,
    tags: ["Tide"],
    rarity: "bronze",
    image: "",
  },
  {
    id: "earth_golem",
    name: "Earth Golem",
    faction: "earth",
    type: "creature",
    cost: 4,
    tags: ["Construct"],
    rarity: "silver",
    image: "",
  },
  {
    id: "colorless_relic",
    name: "Colorless Relic",
    faction: "colorless",
    type: "action",
    cost: 0,
    tags: ["Artifact"],
    rarity: "bronze",
    image: "",
  },
];

const CARD_REGISTRY = new Map<string, TestCard>(
  TEST_CARDS.map((card) => [card.id, card]),
);

const BASE_RULES: DeckValidationRules<TestFaction, TestCard> = {
  deckSize: 6,
  maxCopiesPerCard: 3,
  maxFactions: 2,
  neutralFaction: "colorless",
};

describe("deckValidator", () => {
  test("deriveDeckFactions returns sorted non-neutral factions", () => {
    const factions = deriveDeckFactions(
      [
        { cardId: "water_wave" },
        { cardId: "colorless_relic" },
        { cardId: "fire_spark" },
        { cardId: "water_wave" },
      ],
      CARD_REGISTRY,
      "colorless",
    );

    expect(factions).toEqual(["fire", "water"]);
  });

  test("deckSlotsToDeckDefinition converts slots with default full-face mask", () => {
    const slots: DeckCardSlot[] = [
      { cardId: "fire_spark", holoShader: "silver", variant: "standard" },
      {
        cardId: "water_wave",
        holoShader: "cosmos",
        holoMask: "art-only",
        variant: "standard",
      },
    ];

    const def = deckSlotsToDeckDefinition(
      "deck-1",
      "Steam",
      "Fire and Water",
      slots,
      CARD_REGISTRY,
      "colorless",
    );

    expect(def.factions).toEqual(["fire", "water"]);
    expect(def.cards).toEqual([
      {
        cardId: "fire_spark",
        quantity: 1,
        holoShader: "silver",
        holoMask: "full-face",
        variant: "standard",
      },
      {
        cardId: "water_wave",
        quantity: 1,
        holoShader: "cosmos",
        holoMask: "art-only",
        variant: "standard",
      },
    ]);
  });

  test("validateDeck accepts a valid exact-size deck with neutral cards", () => {
    const deck: DeckDefinition<TestFaction> = {
      id: "valid",
      name: "Valid",
      description: "",
      factions: ["fire", "water"],
      cards: [
        { cardId: "fire_spark", quantity: 2 },
        { cardId: "fire_phoenix", quantity: 1 },
        { cardId: "water_wave", quantity: 2 },
        { cardId: "colorless_relic", quantity: 1 },
      ],
    };

    const result = validateDeck(deck, CARD_REGISTRY, BASE_RULES);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  test("validateDeck enforces size ranges, copy limits, unique cards, faction cap, and custom rules", () => {
    const rules: DeckValidationRules<TestFaction, TestCard> = {
      deckSize: { minSize: 4, maxSize: 6 },
      maxCopiesPerCard: 2,
      maxFactions: 2,
      neutralFaction: "colorless",
      customRules: [
        (deck) =>
          deck.cards.some((entry) => entry.cardId === "colorless_relic")
            ? ["Colorless Relic is banned in this format."]
            : [],
      ],
    };

    const badDeck: DeckDefinition<TestFaction> = {
      id: "bad",
      name: "Bad",
      description: "",
      factions: ["fire", "water", "earth"],
      cards: [
        { cardId: "fire_spark", quantity: 3 },
        { cardId: "fire_phoenix", quantity: 2 },
        { cardId: "water_wave", quantity: 1 },
        { cardId: "earth_golem", quantity: 1 },
        { cardId: "colorless_relic", quantity: 1 },
        { cardId: "missing_card", quantity: 1 },
      ],
    };

    const result = validateDeck(badDeck, CARD_REGISTRY, rules);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("at most 6 cards"))).toBe(true);
    expect(result.errors.some((e) => e.includes("exceeds max 2 copies"))).toBe(
      true,
    );
    expect(result.errors.some((e) => e.includes("Unique card"))).toBe(true);
    expect(result.errors.some((e) => e.includes("at most 2 Factions"))).toBe(
      true,
    );
    expect(result.errors.some((e) => e.includes("Unknown card ID"))).toBe(true);
    expect(
      result.errors.some((e) => e.includes("Colorless Relic is banned")),
    ).toBe(true);
  });

  test("validateCustomDeck validates finish fields and owned inventory", () => {
    const slots: DeckCardSlot[] = [
      { cardId: "fire_spark", holoShader: "none", variant: "standard" },
      { cardId: "fire_spark", holoShader: "none", variant: "standard" },
      { cardId: "fire_spark", holoShader: "prismatic", variant: "full-art" },
      { cardId: "water_wave", holoShader: "none", variant: "standard" },
      { cardId: "water_wave", holoShader: "none", variant: "standard" },
      { cardId: "colorless_relic", holoShader: "none", variant: "standard" },
    ];

    const insufficientResult = validateCustomDeck(
      slots,
      CARD_REGISTRY,
      BASE_RULES,
      [
        { cardId: "fire_spark", holoShader: "none", variant: "standard", quantity: 2 },
        { cardId: "water_wave", holoShader: "none", variant: "standard", quantity: 2 },
        { cardId: "colorless_relic", holoShader: "none", variant: "standard", quantity: 1 },
      ],
    );

    expect(insufficientResult.valid).toBe(false);
    expect(
      insufficientResult.errors.some((e) =>
        e.includes('Not enough owned copies of "Fire Spark" (prismatic Full Art)'),
      ),
    ).toBe(true);

    const sufficientResult = validateCustomDeck(
      slots,
      CARD_REGISTRY,
      BASE_RULES,
      [
        { cardId: "fire_spark", holoShader: "none", variant: "standard", quantity: 2 },
        { cardId: "fire_spark", holoShader: "prismatic", variant: "full-art", quantity: 1 },
        { cardId: "water_wave", holoShader: "none", variant: "standard", quantity: 2 },
        { cardId: "colorless_relic", holoShader: "none", variant: "standard", quantity: 1 },
      ],
    );

    expect(sufficientResult.valid).toBe(true);
  });

  test("cloneStarterDeckWithInventory prefers full-art and rarer holo finishes", () => {
    const starter: DeckDefinition<TestFaction> = {
      id: "starter",
      name: "Starter",
      description: "",
      factions: ["fire"],
      cards: [{ cardId: "fire_spark", quantity: 3 }],
    };

    const cloned = cloneStarterDeckWithInventory(starter, [
      {
        cardId: "fire_spark",
        holoShader: "none",
        holoMask: "full-face",
        variant: "standard",
        quantity: 3,
      },
      {
        cardId: "fire_spark",
        holoShader: "silver",
        holoMask: "art-only",
        variant: "standard",
        quantity: 1,
      },
      {
        cardId: "fire_spark",
        holoShader: "prismatic",
        holoMask: "full-face",
        variant: "full-art",
        quantity: 1,
      },
    ]);

    expect(cloned).toEqual([
      {
        cardId: "fire_spark",
        holoShader: "prismatic",
        holoMask: "full-face",
        variant: "full-art",
      },
      {
        cardId: "fire_spark",
        holoShader: "silver",
        holoMask: "art-only",
        variant: "standard",
      },
      {
        cardId: "fire_spark",
        holoShader: "none",
        holoMask: "full-face",
        variant: "standard",
      },
    ]);
  });
});
