import type { BaseCollectibleCard, CardFinishRef } from "../../types/card";

/**
 * Canonical committed filter pill used in CardFilterBar and filter evaluation.
 */
export interface CardFilterToken {
  /** Stable identifier for deduplicating pills (e.g. "rarity:mythic", "cost:>=5"). */
  id: string;
  category: string;
  categoryLabel: string;
  value: string;
  label: string;
}

/**
 * Complete filter bar state: committed filter pills plus live uncommitted search text.
 */
export interface CardFilterState {
  /** Committed filter pills. */
  tokens: CardFilterToken[];
  /** Live uncommitted search text in the filter input. */
  query: string;
}

export const INITIAL_CARD_FILTERS: CardFilterState = {
  tokens: [],
  query: "",
};

export interface CardFilterOptionConfig {
  value: string;
  label: string;
}

/**
 * Declarative definition of a single structured filter category.
 */
export interface CardFilterCategoryConfig<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  category: string;
  label: string;
  /** Alternative search keywords that match this category (e.g. "mana" -> Cost). */
  aliases: string[];
  /** True for categories that only apply to collectible card copies (Inventory / Deck Builder). */
  collectionOnly?: boolean;
  options: CardFilterOptionConfig[];
  /**
   * Evaluates whether a card matches a token value in this category.
   * Omit for finish-level categories ("art", "holo") evaluated via `matchesFinishFilters`.
   */
  matches?: (card: TCard, tokenValue: string) => boolean;
}

/**
 * Dynamic parser that converts raw numeric comparison input (e.g. "cost>=5", "<3")
 * into a structured CardFilterToken suggestion.
 */
export type NumericComparisonParser = (
  rawQuery: string,
) => CardFilterToken | null;

/**
 * Declarative schema configuring how a game's cards are filtered and autocompleted.
 */
export interface CardFilterSchema<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  /** Ordered list of structured filter categories. */
  categories: readonly CardFilterCategoryConfig<TCard>[];
  /** Optional dynamic comparison parsers (e.g. "cost>=5", "mana<=2"). */
  numericComparisonParsers?: readonly NumericComparisonParser[];
  /**
   * Builds the searchable text haystack for a card and its available finishes.
   * Defaults to card name, type, faction, rarity, and tags if omitted.
   */
  buildSearchHaystack?: (
    card: TCard,
    finishes: ReadonlyArray<CardFinishRef>,
  ) => string;
}

export interface CardFilterSuggestionGroup {
  category: string;
  label: string;
  items: CardFilterToken[];
}

export interface NumericComparisonParserOptions {
  category: string;
  categoryLabel: string;
  /** Optional category aliases accepted as prefixes (e.g. ["cost", "mana"]). */
  prefixes: readonly string[];
  /** When true, also matches bare operator expressions without a prefix (e.g. "<3", ">=5"). */
  allowBareOperator?: boolean;
}

const NUMERIC_OPERATOR_SYMBOLS: Record<string, string> = {
  ">=": "≥",
  "<=": "≤",
  ">": ">",
  "<": "<",
  "=": "=",
};

/**
 * Standard collectible finish filter categories ("art" and "holo") reusable across TCGs.
 */
export const DEFAULT_FINISH_FILTER_CATEGORIES: readonly CardFilterCategoryConfig<BaseCollectibleCard>[] =
  [
    {
      category: "art",
      label: "Art",
      aliases: ["art type", "variant", "full art"],
      collectionOnly: true,
      options: [
        { value: "standard", label: "Standard" },
        { value: "full-art", label: "Full Art" },
      ],
    },
    {
      category: "holo",
      label: "Holo",
      aliases: ["finish", "foil", "shader"],
      collectionOnly: true,
      options: [
        { value: "none", label: "Matte" },
        { value: "any_holo", label: "Any Holo" },
        { value: "silver", label: "Silver Chrome" },
        { value: "etched", label: "Etched Diagonal" },
        { value: "cosmos", label: "Cosmos Starfield" },
        { value: "prismatic", label: "Prismatic Rainbow" },
      ],
    },
  ];

/**
 * Builds a canonical CardFilterToken for a given category and option.
 */
export function createCardFilterToken(
  category: string,
  categoryLabel: string,
  value: string,
  label: string,
): CardFilterToken {
  return {
    id: `${category}:${value.toLowerCase()}`,
    category,
    categoryLabel,
    value,
    label,
  };
}

/**
 * Returns true if any filter pills or live search text are active.
 */
export function hasActiveCardFilters(filters: CardFilterState): boolean {
  return filters.tokens.length > 0 || filters.query.trim().length > 0;
}

/**
 * Creates a reusable numeric comparison parser (e.g. "cost>=5", "mana<=2", "<3")
 * that emits a structured filter token for the target category.
 */
export function createNumericComparisonParser(
  options: NumericComparisonParserOptions,
): NumericComparisonParser {
  const escapedPrefixes = options.prefixes.map((prefix) =>
    prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  );
  const prefixGroup =
    escapedPrefixes.length > 0
      ? `(?:(?:${escapedPrefixes.join("|")})\\s*:?\\s*)${options.allowBareOperator ? "?" : ""}`
      : "";
  const pattern = new RegExp(`^${prefixGroup}(>=|<=|>|<|=)\\s*(\\d+)$`, "i");

  return (rawQuery: string): CardFilterToken | null => {
    const match = rawQuery.trim().match(pattern);
    if (!match) {
      return null;
    }

    const operator = match[1];
    const amount = Number(match[2]);
    if (Number.isNaN(amount)) {
      return null;
    }

    if (operator === "=") {
      return createCardFilterToken(
        options.category,
        options.categoryLabel,
        String(amount),
        String(amount),
      );
    }

    const symbol = NUMERIC_OPERATOR_SYMBOLS[operator] ?? operator;
    return createCardFilterToken(
      options.category,
      options.categoryLabel,
      `${operator}${amount}`,
      `${symbol} ${amount}`,
    );
  };
}

/**
 * Evaluates a single numeric token value (exact number or comparison operator)
 * against a numeric card stat (e.g. cost, attack, health).
 */
export function matchesNumericToken(
  value: number,
  tokenValue: string,
): boolean {
  if (tokenValue.startsWith(">=")) {
    return value >= Number(tokenValue.slice(2));
  }
  if (tokenValue.startsWith("<=")) {
    return value <= Number(tokenValue.slice(2));
  }
  if (tokenValue.startsWith(">")) {
    return value > Number(tokenValue.slice(1));
  }
  if (tokenValue.startsWith("<")) {
    return value < Number(tokenValue.slice(1));
  }
  return value === Number(tokenValue);
}

/**
 * Evaluates whether a single collectible finish matches active Art and Holo filter pills.
 */
export function matchesFinishFilters(
  finish: CardFinishRef,
  filters: CardFilterState,
): boolean {
  const artTokens = filters.tokens.filter((t) => t.category === "art");
  if (
    artTokens.length > 0 &&
    !artTokens.some((t) => finish.variant === t.value)
  ) {
    return false;
  }

  const holoTokens = filters.tokens.filter((t) => t.category === "holo");
  if (
    holoTokens.length > 0 &&
    !holoTokens.some((t) =>
      t.value === "any_holo"
        ? finish.shaderId !== "none"
        : finish.shaderId === t.value,
    )
  ) {
    return false;
  }

  return true;
}

/**
 * Default searchable text haystack used when a schema does not provide `buildSearchHaystack`.
 */
function buildDefaultSearchHaystack(card: BaseCollectibleCard): string {
  return [card.name, card.type, card.faction, card.rarity, ...card.tags]
    .join(" ")
    .toLowerCase();
}

/**
 * Evaluates whether a card and its available finishes match the active tag filters
 * and uncommitted live search text using the provided declarative schema.
 *
 * Uses faceted logic: OR within the same structured category, AND across categories,
 * and AND across all free-text terms.
 */
export function matchesCardFilters<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>(
  card: TCard,
  finishes: ReadonlyArray<CardFinishRef>,
  filters: CardFilterState,
  schema: CardFilterSchema<TCard>,
): boolean {
  const tokensByCategory = new Map<string, CardFilterToken[]>();
  for (const token of filters.tokens) {
    const group = tokensByCategory.get(token.category);
    if (group) {
      group.push(token);
    } else {
      tokensByCategory.set(token.category, [token]);
    }
  }

  // Evaluate each card-level category declared in the schema
  for (const categoryConfig of schema.categories) {
    if (!categoryConfig.matches) {
      continue;
    }
    const tokens = tokensByCategory.get(categoryConfig.category);
    if (tokens && !tokens.some((t) => categoryConfig.matches!(card, t.value))) {
      return false;
    }
  }

  // Evaluate Art and Holo pills together so a single copy satisfies both when combined
  const hasFinishPills =
    tokensByCategory.has("art") || tokensByCategory.has("holo");
  if (
    hasFinishPills &&
    !finishes.some((finish) => matchesFinishFilters(finish, filters))
  ) {
    return false;
  }

  // Collect committed text pills plus any live uncommitted search query
  const textTerms: string[] = [];
  const textTokens = tokensByCategory.get("text");
  if (textTokens) {
    for (const token of textTokens) {
      const normalized = token.value.trim().toLowerCase();
      if (normalized) {
        textTerms.push(normalized);
      }
    }
  }
  const liveQuery = filters.query.trim().toLowerCase();
  if (liveQuery) {
    textTerms.push(liveQuery);
  }

  if (textTerms.length > 0) {
    const haystack = (
      schema.buildSearchHaystack
        ? schema.buildSearchHaystack(card, finishes)
        : buildDefaultSearchHaystack(card)
    ).toLowerCase();

    for (const term of textTerms) {
      if (!haystack.includes(term)) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Computes grouped filter suggestions for the current input query, excluding
 * already-active pills. Supports discovery on empty input, category/value
 * substring matching, "category:value" syntax, declarative numeric comparisons
 * (e.g. "cost>=5"), and committing free-text queries as "Text" pills.
 */
export function getCardFilterSuggestionGroups<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>(
  rawQuery: string,
  activeTokens: ReadonlyArray<CardFilterToken>,
  showFinishFilter: boolean,
  schema: CardFilterSchema<TCard>,
): CardFilterSuggestionGroup[] {
  const activeIds = new Set(activeTokens.map((t) => t.id));
  const categories = showFinishFilter
    ? schema.categories
    : schema.categories.filter((c) => !c.collectionOnly);

  const trimmed = rawQuery.trim();
  const normalized = trimmed.toLowerCase();

  // Empty input: return all available categories and unselected options for discovery
  if (!normalized) {
    const groups: CardFilterSuggestionGroup[] = [];
    for (const cat of categories) {
      const items = cat.options
        .map((opt) =>
          createCardFilterToken(cat.category, cat.label, opt.value, opt.label),
        )
        .filter((token) => !activeIds.has(token.id));
      if (items.length > 0) {
        groups.push({ category: cat.category, label: cat.label, items });
      }
    }
    return groups;
  }

  const groups: CardFilterSuggestionGroup[] = [];

  // Run any dynamic numeric comparison parsers declared on the schema
  if (schema.numericComparisonParsers) {
    for (const parseComparison of schema.numericComparisonParsers) {
      const comparisonToken = parseComparison(trimmed);
      if (!comparisonToken || activeIds.has(comparisonToken.id)) {
        continue;
      }
      const existingGroup = groups.find(
        (g) => g.category === comparisonToken.category,
      );
      if (existingGroup) {
        if (!existingGroup.items.some((i) => i.id === comparisonToken.id)) {
          existingGroup.items.push(comparisonToken);
        }
      } else {
        groups.push({
          category: comparisonToken.category,
          label: comparisonToken.categoryLabel,
          items: [comparisonToken],
        });
      }
    }
  }

  // Parse optional "category:value" syntax
  const colonIdx = normalized.indexOf(":");
  const hasColonSyntax = colonIdx !== -1;
  const catQuery = hasColonSyntax ? normalized.slice(0, colonIdx).trim() : "";
  const valQuery = hasColonSyntax ? normalized.slice(colonIdx + 1).trim() : "";

  for (const cat of categories) {
    const categoryKeywords = [
      cat.category.toLowerCase(),
      cat.label.toLowerCase(),
      ...cat.aliases.map((alias) => alias.toLowerCase()),
    ];
    const matchesCategoryName = hasColonSyntax
      ? categoryKeywords.some((kw) => kw.includes(catQuery))
      : categoryKeywords.some((kw) => kw.includes(normalized));

    if (hasColonSyntax && !matchesCategoryName) {
      continue;
    }

    const matchedItems: Array<{ token: CardFilterToken; rank: number }> = [];

    for (const opt of cat.options) {
      const token = createCardFilterToken(
        cat.category,
        cat.label,
        opt.value,
        opt.label,
      );
      if (activeIds.has(token.id)) {
        continue;
      }

      const labelLower = opt.label.toLowerCase();
      const valueLower = opt.value.toLowerCase();
      const fullLower = `${cat.label.toLowerCase()}: ${labelLower}`;

      if (hasColonSyntax) {
        if (!valQuery) {
          matchedItems.push({ token, rank: 2 });
        } else if (
          labelLower.startsWith(valQuery) ||
          valueLower.startsWith(valQuery)
        ) {
          matchedItems.push({ token, rank: 0 });
        } else if (
          labelLower.includes(valQuery) ||
          valueLower.includes(valQuery)
        ) {
          matchedItems.push({ token, rank: 1 });
        }
      } else if (
        labelLower.startsWith(normalized) ||
        valueLower.startsWith(normalized)
      ) {
        matchedItems.push({ token, rank: 0 });
      } else if (
        labelLower.includes(normalized) ||
        valueLower.includes(normalized)
      ) {
        matchedItems.push({ token, rank: 1 });
      } else if (matchesCategoryName || fullLower.includes(normalized)) {
        matchedItems.push({ token, rank: 2 });
      }
    }

    if (matchedItems.length > 0) {
      matchedItems.sort((a, b) => a.rank - b.rank);
      const existingGroup = groups.find((g) => g.category === cat.category);
      const tokens = matchedItems.map((m) => m.token);
      if (existingGroup) {
        for (const token of tokens) {
          if (!existingGroup.items.some((i) => i.id === token.id)) {
            existingGroup.items.push(token);
          }
        }
      } else {
        groups.push({
          category: cat.category,
          label: cat.label,
          items: tokens,
        });
      }
    }
  }

  // Always offer committing the raw query as a removable "Text" filter pill
  const textToken = createCardFilterToken("text", "Text", trimmed, trimmed);
  if (!activeIds.has(textToken.id)) {
    groups.push({
      category: "text",
      label: "Search Text",
      items: [textToken],
    });
  }

  return groups;
}
