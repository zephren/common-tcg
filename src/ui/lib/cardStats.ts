import type { BaseCollectibleCard } from "../../types/card";

/**
 * Summary statistics for any numeric attribute across a card subset.
 */
export interface NumericSummary {
  count: number;
  min: number;
  max: number;
  mean: number;
  median: number;
}

/**
 * Single bucket in a categorical or numeric distribution.
 */
export interface DistributionBucket {
  key: string;
  label: string;
  count: number;
  percentage: number;
}

/**
 * Combined numeric summary and integer bucket distribution.
 */
export interface NumericDistribution {
  summary: NumericSummary | null;
  buckets: DistributionBucket[];
}

/**
 * Dynamic cross-tabulation matrix (e.g. Faction x Card Type or Faction x Rarity).
 */
export interface BreakdownMatrix {
  columns: Array<{ key: string; label: string }>;
  rows: Array<{
    key: string;
    label: string;
    total: number;
    counts: Record<string, number>;
    avgCost: number | null;
    uniqueCount: number;
  }>;
}

/**
 * Options for customizing base card statistics ordering and formatting.
 */
export interface BaseCardStatsOptions {
  factionOrderHint?: readonly string[];
  typeOrderHint?: readonly string[];
  rarityOrderHint?: readonly string[];
  formatFactionLabel?: (key: string) => string;
  formatTypeLabel?: (key: string) => string;
  formatRarityLabel?: (key: string) => string;
  /** Resource unit label appended to cost buckets (e.g. "Mana", "Cost"). Defaults to "Cost". */
  costUnitLabel?: string;
}

/**
 * Game-agnostic card pool statistics derived solely from BaseCollectibleCard fields.
 */
export interface BaseCardStatsReport {
  totalCards: number;
  uniqueCards: number;
  cardsWithBehaviors: number;
  totalBehaviors: number;
  byFaction: DistributionBucket[];
  byType: DistributionBucket[];
  byRarity: DistributionBucket[];
  byTag: DistributionBucket[];
  cost: NumericDistribution;
  factionTypeMatrix: BreakdownMatrix;
  factionRarityMatrix: BreakdownMatrix;
}

/**
 * Dynamically converts snake_case or kebab-case identifiers into readable Title Case labels
 * so newly added factions, types, rarities, or shaders display cleanly without config updates.
 */
export function formatStatLabel(raw: string): string {
  return raw
    .split(/[_-]+/)
    .filter((segment) => segment.length > 0)
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(" ");
}

/**
 * Formats a decimal metric to one decimal place (or integer if exact).
 */
export function formatMetricNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/**
 * Computes min, max, mean, and median for an array of numbers.
 */
export function computeNumericSummary(values: number[]): NumericSummary | null {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, value) => acc + value, 0);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 1
      ? sorted[mid]
      : (sorted[mid - 1] + sorted[mid]) / 2;

  return {
    count: sorted.length,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    mean: sum / sorted.length,
    median,
  };
}

/**
 * Builds a dynamic categorical distribution from raw string values.
 * If sortOrderHint is provided, known keys follow that order while any unknown keys
 * are appended dynamically sorted by count descending, then alphabetically.
 */
export function computeCategoricalDistribution(
  values: string[],
  options?: {
    sortOrderHint?: readonly string[];
    denominator?: number;
    formatLabel?: (key: string) => string;
  },
): DistributionBucket[] {
  const counts = new Map<string, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  const total = options?.denominator ?? values.length;
  const labelFn = options?.formatLabel ?? formatStatLabel;
  const orderHint = options?.sortOrderHint;

  const entries = Array.from(counts.entries());
  entries.sort(([keyA, countA], [keyB, countB]) => {
    if (orderHint) {
      const indexA = orderHint.indexOf(keyA);
      const indexB = orderHint.indexOf(keyB);
      if (indexA !== -1 && indexB !== -1) {
        return indexA - indexB;
      }
      if (indexA !== -1) {
        return -1;
      }
      if (indexB !== -1) {
        return 1;
      }
    }

    if (countB !== countA) {
      return countB - countA;
    }
    return keyA.localeCompare(keyB);
  });

  return entries.map(([key, count]) => ({
    key,
    label: labelFn(key),
    count,
    percentage: total > 0 ? (count / total) * 100 : 0,
  }));
}

/**
 * Builds a contiguous integer bucket distribution spanning from the observed min to max
 * so gaps in curves (such as an empty cost slot) remain visible.
 */
export function computeNumericDistribution(
  values: number[],
  labelFormatter?: (value: number) => string,
): NumericDistribution {
  const summary = computeNumericSummary(values);
  if (!summary) {
    return { summary: null, buckets: [] };
  }

  const counts = new Map<number, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  const format = labelFormatter ?? ((value: number) => String(value));
  const buckets: DistributionBucket[] = [];

  for (let current = summary.min; current <= summary.max; current += 1) {
    const count = counts.get(current) ?? 0;
    buckets.push({
      key: String(current),
      label: format(current),
      count,
      percentage: values.length > 0 ? (count / values.length) * 100 : 0,
    });
  }

  return { summary, buckets };
}

/**
 * Extracts sorted unique filter options for a card property so filter dropdowns
 * automatically reflect any newly added factions, types, or rarities.
 */
export function buildDynamicFilterOptions<TCard>(
  cards: readonly TCard[],
  selector: (card: TCard) => string,
  allLabel: string,
  options?: {
    sortOrderHint?: readonly string[];
    formatLabel?: (key: string) => string;
  },
): Array<{ value: string; label: string }> {
  const distribution = computeCategoricalDistribution(cards.map(selector), {
    sortOrderHint: options?.sortOrderHint,
    formatLabel: options?.formatLabel,
  });

  return [
    { value: "all", label: allLabel },
    ...distribution.map((bucket) => ({
      value: bucket.key,
      label: `${bucket.label} (${bucket.count})`,
    })),
  ];
}

/**
 * Builds a dynamic cross-tabulation matrix grouping cards by rowKey and columnKey.
 */
export function buildBreakdownMatrix<TCard extends BaseCollectibleCard>(
  cards: readonly TCard[],
  rowSelector: (card: TCard) => string,
  colSelector: (card: TCard) => string,
  options?: {
    colOrderHint?: readonly string[];
    formatRowLabel?: (key: string) => string;
    formatColLabel?: (key: string) => string;
  },
): BreakdownMatrix {
  const colDist = computeCategoricalDistribution(cards.map(colSelector), {
    sortOrderHint: options?.colOrderHint,
    formatLabel: options?.formatColLabel,
  });
  const columns = colDist.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
  }));

  const rowMap = new Map<
    string,
    {
      total: number;
      costSum: number;
      uniqueCount: number;
      counts: Record<string, number>;
    }
  >();

  for (const card of cards) {
    const rowKey = rowSelector(card);
    const colKey = colSelector(card);
    let entry = rowMap.get(rowKey);
    if (!entry) {
      entry = { total: 0, costSum: 0, uniqueCount: 0, counts: {} };
      rowMap.set(rowKey, entry);
    }

    entry.total += 1;
    entry.costSum += card.cost;
    if (card.unique) {
      entry.uniqueCount += 1;
    }
    entry.counts[colKey] = (entry.counts[colKey] ?? 0) + 1;
  }

  const formatRow = options?.formatRowLabel ?? formatStatLabel;

  const rows = Array.from(rowMap.entries())
    .sort(([keyA, a], [keyB, b]) => {
      if (b.total !== a.total) {
        return b.total - a.total;
      }
      return keyA.localeCompare(keyB);
    })
    .map(([key, entry]) => ({
      key,
      label: formatRow(key),
      total: entry.total,
      counts: entry.counts,
      avgCost: entry.total > 0 ? entry.costSum / entry.total : null,
      uniqueCount: entry.uniqueCount,
    }));

  return { columns, rows };
}

/**
 * Computes game-agnostic card counts, cost distributions, and cross-perspective
 * breakdowns from any array of BaseCollectibleCard objects.
 */
export function computeBaseCardStats<TCard extends BaseCollectibleCard>(
  cards: readonly TCard[],
  options?: BaseCardStatsOptions,
): BaseCardStatsReport {
  let uniqueCards = 0;
  let cardsWithBehaviors = 0;
  let totalBehaviors = 0;
  const allTags: string[] = [];

  for (const card of cards) {
    if (card.unique) {
      uniqueCards += 1;
    }
    const behaviorCount = card.behaviors?.length ?? 0;
    if (behaviorCount > 0) {
      cardsWithBehaviors += 1;
      totalBehaviors += behaviorCount;
    }
    for (const tag of card.tags) {
      allTags.push(tag);
    }
  }

  const costUnit = options?.costUnitLabel ?? "Cost";

  return {
    totalCards: cards.length,
    uniqueCards,
    cardsWithBehaviors,
    totalBehaviors,

    byFaction: computeCategoricalDistribution(
      cards.map((c) => c.faction),
      {
        sortOrderHint: options?.factionOrderHint,
        formatLabel: options?.formatFactionLabel,
      },
    ),
    byType: computeCategoricalDistribution(
      cards.map((c) => c.type),
      {
        sortOrderHint: options?.typeOrderHint,
        formatLabel: options?.formatTypeLabel,
      },
    ),
    byRarity: computeCategoricalDistribution(
      cards.map((c) => c.rarity),
      {
        sortOrderHint: options?.rarityOrderHint,
        formatLabel: options?.formatRarityLabel,
      },
    ),
    byTag: computeCategoricalDistribution(allTags, {
      denominator: cards.length,
      formatLabel: (tag) => tag,
    }),

    cost: computeNumericDistribution(
      cards.map((c) => c.cost),
      (cost) => `${cost} ${costUnit}`,
    ),

    factionTypeMatrix: buildBreakdownMatrix(
      cards,
      (c) => c.faction,
      (c) => c.type,
      {
        colOrderHint: options?.typeOrderHint,
        formatRowLabel: options?.formatFactionLabel,
        formatColLabel: options?.formatTypeLabel,
      },
    ),
    factionRarityMatrix: buildBreakdownMatrix(
      cards,
      (c) => c.faction,
      (c) => c.rarity,
      {
        colOrderHint: options?.rarityOrderHint,
        formatRowLabel: options?.formatFactionLabel,
        formatColLabel: options?.formatRarityLabel,
      },
    ),
  };
}
