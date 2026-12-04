import { describe, expect, test } from "bun:test";
import {
  pickWeighted,
  rollBoosterPack,
  type BaseCollectibleCard,
  type BoosterPackConfig,
} from "../src";

type TestFaction = "alpha" | "beta";
type TestRarity = "tier1" | "tier2" | "tier3";
type TestCardType = "unit" | "spell";
type TestCard = BaseCollectibleCard<TestFaction, TestRarity, TestCardType>;

const RARITIES: readonly TestRarity[] = ["tier1", "tier2", "tier3"];

const TEST_POOL: TestCard[] = [
  {
    id: "alpha_common",
    name: "Alpha Common",
    faction: "alpha",
    type: "unit",
    cost: 1,
    tags: [],
    rarity: "tier1",
    image: "",
  },
  {
    id: "alpha_rare",
    name: "Alpha Rare",
    faction: "alpha",
    type: "spell",
    cost: 3,
    tags: [],
    rarity: "tier2",
    image: "",
  },
  {
    id: "beta_mythic",
    name: "Beta Mythic",
    faction: "beta",
    type: "unit",
    cost: 6,
    tags: [],
    rarity: "tier3",
    image: "",
  },
];

function createSequenceRng(values: number[]): () => number {
  let index = 0;
  return () => {
    const value = values[index % values.length];
    index += 1;
    return value;
  };
}

describe("packRoller", () => {
  test("pickWeighted selects keys proportionally and throws on empty weights", () => {
    expect(pickWeighted({ a: 1, b: 3 }, () => 0.1)).toBe("a");
    expect(pickWeighted({ a: 1, b: 3 }, () => 0.99)).toBe("b");
    expect(pickWeighted({ a: 0, b: 2 }, () => 0)).toBe("b");
    expect(() => pickWeighted({}, () => 0.5)).toThrow(
      "Cannot pick from an empty weight map.",
    );
  });

  test("rollBoosterPack filters by allowedFactions and skips unpopulated rarities", () => {
    const pack: BoosterPackConfig<TestFaction, TestRarity> = {
      id: "alpha_pack",
      name: "Alpha Pack",
      subtitle: "Alpha only",
      description: "",
      category: "faction",
      allowedFactions: ["alpha"],
      slots: [
        { rarityWeights: { tier1: 1 } },
        // tier3 has no alpha cards, so slot must resolve to tier2
        { rarityWeights: { tier2: 10, tier3: 90 } },
      ],
      holoChanceByRarity: { tier1: 0, tier2: 0, tier3: 0 },
      holoShaderWeights: { silver: 1, etched: 0, cosmos: 0, prismatic: 0 },
      fullArtChanceByRarity: { tier1: 0, tier2: 0, tier3: 0 },
    };

    const rolled = rollBoosterPack(pack, TEST_POOL, {
      rarities: RARITIES,
      rng: () => 0.5,
    });

    expect(rolled).toEqual([
      {
        cardId: "alpha_common",
        rarity: "tier1",
        holoShader: "none",
        holoMask: "full-face",
        variant: "standard",
      },
      {
        cardId: "alpha_rare",
        rarity: "tier2",
        holoShader: "none",
        holoMask: "full-face",
        variant: "standard",
      },
    ]);
  });

  test("rollBoosterPack rolls holo mask for standard holos and forces full-face for full-art holos", () => {
    const pack: BoosterPackConfig<TestFaction, TestRarity> = {
      id: "foil_pack",
      name: "Foil Pack",
      subtitle: "Guaranteed holo",
      description: "",
      category: "special",
      slots: [
        {
          rarityWeights: { tier1: 1 },
          holoChanceMultiplier: 2,
          fullArtChanceMultiplier: 0,
        },
        {
          rarityWeights: { tier3: 1 },
          holoChanceMultiplier: 1,
          fullArtChanceMultiplier: 1,
        },
      ],
      holoChanceByRarity: { tier1: 0.5, tier2: 0, tier3: 1 },
      holoShaderWeights: { silver: 0, etched: 0, cosmos: 1, prismatic: 0 },
      holoMaskWeights: { "art-only": 0, "border-only": 1, "full-face": 0 },
      fullArtChanceByRarity: { tier1: 1, tier2: 0, tier3: 1 },
    };

    const rolled = rollBoosterPack(pack, TEST_POOL, {
      rarities: RARITIES,
      rng: createSequenceRng([0.1, 0.1, 0.1, 0.1, 0.1, 0.1]),
    });

    expect(rolled[0]).toEqual({
      cardId: "alpha_common",
      rarity: "tier1",
      holoShader: "cosmos",
      holoMask: "border-only",
      variant: "standard",
    });

    expect(rolled[1]).toEqual({
      cardId: "beta_mythic",
      rarity: "tier3",
      holoShader: "cosmos",
      holoMask: "full-face",
      variant: "full-art",
    });
  });

  test("rollBoosterPack throws when allowedFactions matches no cards", () => {
    const pack: BoosterPackConfig<TestFaction, TestRarity> = {
      id: "empty_pack",
      name: "Empty",
      subtitle: "",
      description: "",
      category: "faction",
      allowedFactions: [],
      slots: [{ rarityWeights: { tier1: 1 } }],
      holoChanceByRarity: { tier1: 0, tier2: 0, tier3: 0 },
      holoShaderWeights: { silver: 1, etched: 0, cosmos: 0, prismatic: 0 },
      fullArtChanceByRarity: { tier1: 0, tier2: 0, tier3: 0 },
    };

    expect(() =>
      rollBoosterPack(pack, TEST_POOL, { rarities: RARITIES }),
    ).toThrow('Booster pack "empty_pack" has no eligible cards in pool.');
  });
});
