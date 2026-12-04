import { describe, expect, test } from "bun:test";
import type { BaseCollectibleCard } from "../src/types/card";
import {
  buildBreakdownMatrix,
  buildDynamicFilterOptions,
  computeBaseCardStats,
  computeCategoricalDistribution,
  computeNumericDistribution,
  computeNumericSummary,
  formatMetricNumber,
  formatStatLabel,
} from "../src/ui/lib/cardStats";

function makeCard(
  overrides: Partial<BaseCollectibleCard> & { id: string; name: string },
): BaseCollectibleCard {
  return {
    faction: "alpha_order",
    type: "unit",
    cost: 2,
    tags: [],
    rarity: "common",
    image: "/card.png",
    ...overrides,
  };
}

describe("cardStats utilities", () => {
  test("formatStatLabel converts snake_case and kebab-case to Title Case", () => {
    expect(formatStatLabel("astral_conclave")).toBe("Astral Conclave");
    expect(formatStatLabel("full-art")).toBe("Full Art");
    expect(formatStatLabel("unit")).toBe("Unit");
  });

  test("formatMetricNumber formats integers cleanly and decimals to 1 place", () => {
    expect(formatMetricNumber(4)).toBe("4");
    expect(formatMetricNumber(3.456)).toBe("3.5");
  });

  test("computeNumericSummary calculates min, max, mean, and median", () => {
    expect(computeNumericSummary([])).toBeNull();
    expect(computeNumericSummary([1, 2, 10])).toEqual({
      count: 3,
      min: 1,
      max: 10,
      mean: 13 / 3,
      median: 2,
    });
    expect(computeNumericSummary([1, 2, 4, 5])).toEqual({
      count: 4,
      min: 1,
      max: 5,
      mean: 3,
      median: 3,
    });
  });

  test("computeNumericDistribution fills contiguous integer gaps", () => {
    const dist = computeNumericDistribution([1, 1, 4], (v) => `${v} Mana`);
    expect(dist.summary?.count).toBe(3);
    expect(dist.buckets.map((b) => [b.label, b.count])).toEqual([
      ["1 Mana", 2],
      ["2 Mana", 0],
      ["3 Mana", 0],
      ["4 Mana", 1],
    ]);
  });

  test("computeCategoricalDistribution respects sortOrderHint and appends unknown keys", () => {
    const dist = computeCategoricalDistribution(
      ["rare", "common", "custom_tier", "common"],
      { sortOrderHint: ["common", "uncommon", "rare"] },
    );
    expect(dist.map((b) => [b.key, b.count])).toEqual([
      ["common", 2],
      ["rare", 1],
      ["custom_tier", 1],
    ]);
    expect(dist[2].label).toBe("Custom Tier");
  });

  test("buildDynamicFilterOptions includes all option and counts", () => {
    const cards = [
      makeCard({ id: "1", name: "A", rarity: "rare" }),
      makeCard({ id: "2", name: "B", rarity: "common" }),
      makeCard({ id: "3", name: "C", rarity: "common" }),
    ];
    const opts = buildDynamicFilterOptions(cards, (c) => c.rarity, "All Rarities", {
      sortOrderHint: ["common", "rare"],
    });
    expect(opts).toEqual([
      { value: "all", label: "All Rarities" },
      { value: "common", label: "Common (2)" },
      { value: "rare", label: "Rare (1)" },
    ]);
  });

  test("buildBreakdownMatrix and computeBaseCardStats compute distributions and matrices", () => {
    const cards: BaseCollectibleCard[] = [
      makeCard({
        id: "1",
        name: "Alpha Guard",
        faction: "alpha_order",
        type: "unit",
        cost: 2,
        rarity: "common",
        tags: ["Soldier"],
      }),
      makeCard({
        id: "2",
        name: "Alpha Citadel",
        faction: "alpha_order",
        type: "structure",
        cost: 4,
        rarity: "rare",
        unique: true,
        tags: ["Fortress"],
        behaviors: [{} as never, {} as never],
      }),
      makeCard({
        id: "3",
        name: "Beta Bolt",
        faction: "beta_guild",
        type: "spell",
        cost: 1,
        rarity: "common",
        tags: ["Soldier", "Arcane"],
      }),
    ];

    const stats = computeBaseCardStats(cards, {
      costUnitLabel: "Mana",
      rarityOrderHint: ["common", "rare"],
      typeOrderHint: ["unit", "spell", "structure"],
    });

    expect(stats.totalCards).toBe(3);
    expect(stats.uniqueCards).toBe(1);
    expect(stats.cardsWithBehaviors).toBe(1);
    expect(stats.totalBehaviors).toBe(2);
    expect(stats.cost.summary?.min).toBe(1);
    expect(stats.cost.summary?.max).toBe(4);
    expect(stats.factionTypeMatrix.rows).toHaveLength(2);
    expect(stats.factionTypeMatrix.rows[0].key).toBe("alpha_order");
    expect(stats.factionTypeMatrix.rows[0].total).toBe(2);
    expect(stats.factionTypeMatrix.rows[0].avgCost).toBe(3);
    expect(stats.factionTypeMatrix.rows[0].uniqueCount).toBe(1);

    const matrix = buildBreakdownMatrix(
      cards,
      (c) => c.faction,
      (c) => c.rarity,
      { colOrderHint: ["common", "rare"] },
    );
    expect(matrix.columns.map((c) => c.key)).toEqual(["common", "rare"]);
    expect(matrix.rows[0].counts).toEqual({ common: 1, rare: 1 });
  });
});
