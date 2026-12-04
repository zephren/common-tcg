import { describe, expect, test } from "bun:test";
import type { BaseCollectibleCard, CardFinishRef } from "../src/types/card";
import {
  DEFAULT_FINISH_FILTER_CATEGORIES,
  INITIAL_CARD_FILTERS,
  createCardFilterToken,
  createNumericComparisonParser,
  getCardFilterSuggestionGroups,
  hasActiveCardFilters,
  matchesCardFilters,
  matchesFinishFilters,
  matchesNumericToken,
  type CardFilterSchema,
} from "../src/ui/lib/cardFilterEngine";

type TestFaction = "solar" | "lunar" | "void";
type TestRarity = "common" | "rare" | "mythic";
type TestCardType = "creature" | "spell";

interface TestCard extends BaseCollectibleCard<TestFaction, TestRarity, TestCardType> {
  rulesText: string;
  keywords?: string[];
}

const TEST_CARDS: TestCard[] = [
  {
    id: "solar_knight",
    name: "Solar Knight",
    faction: "solar",
    type: "creature",
    cost: 3,
    tags: ["Warrior", "Light"],
    rarity: "common",
    image: "",
    rulesText: "Gain +1 attack during daytime.",
    keywords: ["Guard", "Armor 2"],
  },
  {
    id: "lunar_owl",
    name: "Lunar Owl",
    faction: "lunar",
    type: "creature",
    cost: 2,
    tags: ["Beast"],
    rarity: "rare",
    image: "",
    rulesText: "Draw a card when played.",
    keywords: ["Flying"],
  },
  {
    id: "void_nova",
    name: "Void Nova",
    faction: "void",
    type: "spell",
    cost: 6,
    tags: ["Arcane"],
    unique: true,
    rarity: "mythic",
    image: "",
    rulesText: "Deal 5 damage to all creatures.",
  },
];

const parseCostComparison = createNumericComparisonParser({
  category: "cost",
  categoryLabel: "Cost",
  prefixes: ["cost", "mana"],
  allowBareOperator: true,
});

const TEST_SCHEMA: CardFilterSchema<TestCard> = {
  categories: [
    {
      category: "faction",
      label: "Faction",
      aliases: ["fac"],
      options: [
        { value: "solar", label: "Solar" },
        { value: "lunar", label: "Lunar" },
        { value: "void", label: "Void" },
      ],
      matches: (card, value) => card.faction === value,
    },
    {
      category: "type",
      label: "Type",
      aliases: ["card type"],
      options: [
        { value: "creature", label: "Creature" },
        { value: "spell", label: "Spell" },
      ],
      matches: (card, value) => card.type === value,
    },
    {
      category: "cost",
      label: "Cost",
      aliases: ["mana"],
      options: [
        { value: "2", label: "2" },
        { value: "3", label: "3" },
        { value: "6", label: "6" },
      ],
      matches: (card, value) => matchesNumericToken(card.cost, value),
    },
    {
      category: "keyword",
      label: "Keyword",
      aliases: ["kw"],
      options: [
        { value: "Guard", label: "Guard" },
        { value: "Armor", label: "Armor" },
        { value: "Flying", label: "Flying" },
      ],
      matches: (card, value) =>
        Boolean(
          card.keywords?.some((kw) => kw === value || kw.startsWith(`${value} `)),
        ),
    },
    {
      category: "unique",
      label: "Unique",
      aliases: ["singleton"],
      options: [
        { value: "true", label: "Yes" },
        { value: "false", label: "No" },
      ],
      matches: (card, value) => Boolean(card.unique) === (value === "true"),
    },
    ...DEFAULT_FINISH_FILTER_CATEGORIES,
  ],
  numericComparisonParsers: [parseCostComparison],
  buildSearchHaystack: (card) =>
    [
      card.name,
      card.type,
      card.faction,
      card.rarity,
      ...card.tags,
      ...(card.keywords ?? []),
      card.rulesText,
    ]
      .join(" ")
      .toLowerCase(),
};

describe("cardFilterEngine", () => {
  test("createCardFilterToken and hasActiveCardFilters", () => {
    const token = createCardFilterToken("faction", "Faction", "Solar", "Solar");
    expect(token.id).toBe("faction:solar");

    expect(hasActiveCardFilters(INITIAL_CARD_FILTERS)).toBe(false);
    expect(hasActiveCardFilters({ tokens: [], query: "   " })).toBe(false);
    expect(hasActiveCardFilters({ tokens: [], query: "owl" })).toBe(true);
    expect(hasActiveCardFilters({ tokens: [token], query: "" })).toBe(true);
  });

  test("matchesNumericToken evaluates exact and comparison operators", () => {
    expect(matchesNumericToken(5, "5")).toBe(true);
    expect(matchesNumericToken(4, "5")).toBe(false);
    expect(matchesNumericToken(5, ">=5")).toBe(true);
    expect(matchesNumericToken(4, ">=5")).toBe(false);
    expect(matchesNumericToken(5, "<=5")).toBe(true);
    expect(matchesNumericToken(6, "<=5")).toBe(false);
    expect(matchesNumericToken(6, ">5")).toBe(true);
    expect(matchesNumericToken(5, ">5")).toBe(false);
    expect(matchesNumericToken(4, "<5")).toBe(true);
    expect(matchesNumericToken(5, "<5")).toBe(false);
  });

  test("createNumericComparisonParser parses prefixed, aliased, and bare comparisons", () => {
    expect(parseCostComparison("cost>=5")).toEqual({
      id: "cost:>=5",
      category: "cost",
      categoryLabel: "Cost",
      value: ">=5",
      label: "≥ 5",
    });

    expect(parseCostComparison("mana<=2")).toEqual({
      id: "cost:<=2",
      category: "cost",
      categoryLabel: "Cost",
      value: "<=2",
      label: "≤ 2",
    });

    expect(parseCostComparison("<3")).toEqual({
      id: "cost:<3",
      category: "cost",
      categoryLabel: "Cost",
      value: "<3",
      label: "< 3",
    });

    // Equality normalizes to an exact value token
    expect(parseCostComparison("cost=4")).toEqual({
      id: "cost:4",
      category: "cost",
      categoryLabel: "Cost",
      value: "4",
      label: "4",
    });

    expect(parseCostComparison("invalid")).toBeNull();
  });

  test("matchesCardFilters applies OR within a category and AND across categories", () => {
    const solar = createCardFilterToken("faction", "Faction", "solar", "Solar");
    const lunar = createCardFilterToken("faction", "Faction", "lunar", "Lunar");
    const costGte3 = createCardFilterToken("cost", "Cost", ">=3", "≥ 3");

    // Solar OR Lunar matches Solar Knight and Lunar Owl, not Void Nova
    const factionMatched = TEST_CARDS.filter((card) =>
      matchesCardFilters(card, [], { tokens: [solar, lunar], query: "" }, TEST_SCHEMA),
    );
    expect(factionMatched.map((c) => c.id)).toEqual(["solar_knight", "lunar_owl"]);

    // (Solar OR Lunar) AND Cost >= 3 matches only Solar Knight
    const combinedMatched = TEST_CARDS.filter((card) =>
      matchesCardFilters(
        card,
        [],
        { tokens: [solar, lunar, costGte3], query: "" },
        TEST_SCHEMA,
      ),
    );
    expect(combinedMatched.map((c) => c.id)).toEqual(["solar_knight"]);
  });

  test("matchesCardFilters supports custom predicates like parameterized keywords and unique", () => {
    const armor = createCardFilterToken("keyword", "Keyword", "Armor", "Armor");
    const uniqueYes = createCardFilterToken("unique", "Unique", "true", "Yes");

    expect(
      matchesCardFilters(TEST_CARDS[0], [], { tokens: [armor], query: "" }, TEST_SCHEMA),
    ).toBe(true);
    expect(
      matchesCardFilters(TEST_CARDS[1], [], { tokens: [armor], query: "" }, TEST_SCHEMA),
    ).toBe(false);
    expect(
      matchesCardFilters(
        TEST_CARDS[2],
        [],
        { tokens: [uniqueYes], query: "" },
        TEST_SCHEMA,
      ),
    ).toBe(true);
  });

  test("matchesFinishFilters and combined Art + Holo filtering require a single copy to satisfy both", () => {
    const fullArt = createCardFilterToken("art", "Art", "full-art", "Full Art");
    const anyHolo = createCardFilterToken("holo", "Holo", "any_holo", "Any Holo");
    const prismatic = createCardFilterToken(
      "holo",
      "Holo",
      "prismatic",
      "Prismatic Rainbow",
    );

    const standardPrismatic: CardFinishRef = {
      shaderId: "prismatic",
      variant: "standard",
    };
    const fullArtMatte: CardFinishRef = {
      shaderId: "none",
      variant: "full-art",
    };
    const fullArtPrismatic: CardFinishRef = {
      shaderId: "prismatic",
      variant: "full-art",
    };

    expect(
      matchesFinishFilters(fullArtPrismatic, {
        tokens: [fullArt, anyHolo],
        query: "",
      }),
    ).toBe(true);
    expect(
      matchesFinishFilters(fullArtMatte, {
        tokens: [fullArt, anyHolo],
        query: "",
      }),
    ).toBe(false);

    // Separate copies (standard prismatic + full-art matte) should NOT satisfy Full Art + Prismatic
    expect(
      matchesCardFilters(
        TEST_CARDS[0],
        [standardPrismatic, fullArtMatte],
        { tokens: [fullArt, prismatic], query: "" },
        TEST_SCHEMA,
      ),
    ).toBe(false);

    // A single full-art prismatic copy satisfies both
    expect(
      matchesCardFilters(
        TEST_CARDS[0],
        [standardPrismatic, fullArtPrismatic],
        { tokens: [fullArt, prismatic], query: "" },
        TEST_SCHEMA,
      ),
    ).toBe(true);
  });

  test("matchesCardFilters evaluates committed text tokens and live query against haystack", () => {
    const textToken = createCardFilterToken("text", "Text", "daytime", "daytime");

    expect(
      matchesCardFilters(
        TEST_CARDS[0],
        [],
        { tokens: [textToken], query: "attack" },
        TEST_SCHEMA,
      ),
    ).toBe(true);

    expect(
      matchesCardFilters(
        TEST_CARDS[0],
        [],
        { tokens: [textToken], query: "draw" },
        TEST_SCHEMA,
      ),
    ).toBe(false);

    // Works with default haystack when schema omits buildSearchHaystack
    const minimalSchema: CardFilterSchema<TestCard> = {
      categories: TEST_SCHEMA.categories,
    };
    expect(
      matchesCardFilters(
        TEST_CARDS[1],
        [],
        { tokens: [], query: "beast" },
        minimalSchema,
      ),
    ).toBe(true);
  });

  test("getCardFilterSuggestionGroups handles discovery, showFinishFilter, active deduplication, colon syntax, and numeric comparisons", () => {
    // Empty query with showFinishFilter=false omits collectionOnly categories ("art", "holo")
    const nonCollectionGroups = getCardFilterSuggestionGroups(
      "",
      [],
      false,
      TEST_SCHEMA,
    );
    expect(nonCollectionGroups.map((g) => g.category)).not.toContain("art");
    expect(nonCollectionGroups.map((g) => g.category)).not.toContain("holo");

    // Empty query with showFinishFilter=true includes "art" and "holo"
    const collectionGroups = getCardFilterSuggestionGroups(
      "",
      [],
      true,
      TEST_SCHEMA,
    );
    expect(collectionGroups.map((g) => g.category)).toContain("art");
    expect(collectionGroups.map((g) => g.category)).toContain("holo");

    // Already active tokens are excluded from suggestions
    const solar = createCardFilterToken("faction", "Faction", "solar", "Solar");
    const afterActive = getCardFilterSuggestionGroups(
      "faction:sol",
      [solar],
      false,
      TEST_SCHEMA,
    );
    const factionGroup = afterActive.find((g) => g.category === "faction");
    expect(factionGroup).toBeUndefined();

    // Alias colon syntax ("fac:lun") matches Lunar
    const aliasColon = getCardFilterSuggestionGroups(
      "fac:lun",
      [],
      false,
      TEST_SCHEMA,
    );
    expect(aliasColon[0]?.category).toBe("faction");
    expect(aliasColon[0]?.items.map((i) => i.value)).toEqual(["lunar"]);
    expect(aliasColon[aliasColon.length - 1]?.category).toBe("text");

    // Dynamic numeric comparison appears as top suggestion group
    const numericGroups = getCardFilterSuggestionGroups(
      "mana>=4",
      [],
      false,
      TEST_SCHEMA,
    );
    expect(numericGroups[0]?.category).toBe("cost");
    expect(numericGroups[0]?.items[0]?.id).toBe("cost:>=4");
  });
});
