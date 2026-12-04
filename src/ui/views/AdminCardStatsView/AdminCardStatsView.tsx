import React, { useMemo, useState } from "react";
import {
  BarChart3,
  Coins,
  Cpu,
  Crown,
  Grid,
  Layers,
  RotateCcw,
  Tag,
  Users,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardBody,
  EmptyState,
  PageHeader,
  Select,
  Tabs,
  type TabItem,
} from "@zephren/common/ui";
import type { BaseCollectibleCard } from "../../../types/card";
import { useOptionalTcgApp } from "../../context/TcgAppContext";
import { useOptionalTcgUi } from "../../context/TcgUiContext";
import {
  buildDynamicFilterOptions,
  computeBaseCardStats,
  formatMetricNumber,
  formatStatLabel,
  type BaseCardStatsReport,
} from "../../lib/cardStats";
import {
  getFactionLabel,
  getRarityLabel,
} from "../../lib/collectionHelpers";
import {
  BreakdownMatrixCard,
  type BreakdownMatrixCardProps,
} from "../../components/BreakdownMatrixCard/BreakdownMatrixCard";
import {
  DistributionCard,
  type DistributionCardProps,
} from "../../components/DistributionCard/DistributionCard";
import "./AdminCardStatsView.css";

/**
 * Custom game-specific analytics tab plugged into <AdminCardStatsView />.
 */
export interface AdminCardStatsExtraTab<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  id: string;
  label: string;
  icon?: React.ReactNode;
  /** Insert position relative to built-in Overview / Breakdowns tabs. Defaults to "after-overview". */
  placement?: "after-overview" | "end";
  render: (
    scopedCards: readonly TCard[],
    baseStats: BaseCardStatsReport,
  ) => React.ReactNode;
}

export interface AdminCardStatsViewProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  /** Card catalog to analyze. Defaults to `cards` from <TcgAppProvider> when omitted. */
  cards?: readonly TCard[];
  /** Resource unit label (e.g. "Mana"). Defaults to "Cost". */
  costLabel?: string;
  /** Optional display order hint for card types. */
  typeOrderHint?: readonly string[];
  /** Optional display order hint for rarities (falls back to `rarities` from context). */
  rarityOrderHint?: readonly string[];
  /** Optional game-specific analytics tabs (e.g. a "Mechanics" tab). */
  extraTabs?: readonly AdminCardStatsExtraTab<TCard>[];
  /** Optional additional distribution cards appended to the Overview tab. */
  extraOverviewDistributions?: (
    scopedCards: readonly TCard[],
    baseStats: BaseCardStatsReport,
  ) => ReadonlyArray<DistributionCardProps & { id: string }>;
}

interface SummaryKpiItem {
  id: string;
  label: string;
  value: string;
  sublabel: string;
  icon: React.ReactNode;
}

/**
 * Dynamic admin analytics view displaying card counts across perspectives
 * (factions, rarities, types, tags), cost distributions, cross-tabulation
 * breakdowns, and any game-specific extra tabs (e.g. Mechanics).
 */
export function AdminCardStatsView<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>({
  cards: cardsProp,
  costLabel = "Cost",
  typeOrderHint,
  rarityOrderHint,
  extraTabs = [],
  extraOverviewDistributions,
}: AdminCardStatsViewProps<TCard>): React.ReactElement {
  const tcgApp = useOptionalTcgApp<TCard>();
  const tcgUi = useOptionalTcgUi<TCard>();
  const cards = cardsProp ?? tcgApp?.cards ?? [];
  const factions = tcgUi?.factions;
  const rarities = tcgUi?.rarities;

  const [activeTab, setActiveTab] = useState<string>("overview");
  const [factionFilter, setFactionFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [rarityFilter, setRarityFilter] = useState<string>("all");

  const resolvedRarityOrder = useMemo(
    () => rarityOrderHint ?? rarities?.map((r) => r.id),
    [rarityOrderHint, rarities],
  );
  const resolvedFactionOrder = useMemo(
    () => factions?.map((f) => f.id),
    [factions],
  );

  const formatFaction = useMemo(
    () =>
      factions
        ? (key: string) => getFactionLabel(key, factions)
        : formatStatLabel,
    [factions],
  );
  const formatRarity = useMemo(
    () =>
      rarities
        ? (key: string) => getRarityLabel(key, rarities)
        : formatStatLabel,
    [rarities],
  );

  // Derive filter dropdown options dynamically from the complete card pool
  const filterControls = useMemo(
    () => [
      {
        id: "faction",
        label: "Faction",
        value: factionFilter,
        options: buildDynamicFilterOptions(
          cards,
          (card) => card.faction,
          "All Factions",
          { sortOrderHint: resolvedFactionOrder, formatLabel: formatFaction },
        ),
        onChange: setFactionFilter,
      },
      {
        id: "type",
        label: "Card Type",
        value: typeFilter,
        options: buildDynamicFilterOptions(
          cards,
          (card) => card.type,
          "All Types",
          { sortOrderHint: typeOrderHint },
        ),
        onChange: setTypeFilter,
      },
      {
        id: "rarity",
        label: "Rarity",
        value: rarityFilter,
        options: buildDynamicFilterOptions(
          cards,
          (card) => card.rarity,
          "All Rarities",
          { sortOrderHint: resolvedRarityOrder, formatLabel: formatRarity },
        ),
        onChange: setRarityFilter,
      },
    ],
    [
      cards,
      factionFilter,
      typeFilter,
      rarityFilter,
      resolvedFactionOrder,
      resolvedRarityOrder,
      typeOrderHint,
      formatFaction,
      formatRarity,
    ],
  );

  const hasActiveFilters =
    factionFilter !== "all" || typeFilter !== "all" || rarityFilter !== "all";

  const handleResetFilters = () => {
    setFactionFilter("all");
    setTypeFilter("all");
    setRarityFilter("all");
  };

  // Filter cards according to the selected scope
  const scopedCards = useMemo(() => {
    return cards.filter((card) => {
      if (factionFilter !== "all" && card.faction !== factionFilter) {
        return false;
      }
      if (typeFilter !== "all" && card.type !== typeFilter) {
        return false;
      }
      if (rarityFilter !== "all" && card.rarity !== rarityFilter) {
        return false;
      }
      return true;
    });
  }, [cards, factionFilter, typeFilter, rarityFilter]);

  // Compute base game-agnostic stats dynamically for the scoped card list
  const stats = useMemo(
    () =>
      computeBaseCardStats(scopedCards, {
        factionOrderHint: resolvedFactionOrder,
        typeOrderHint,
        rarityOrderHint: resolvedRarityOrder,
        formatFactionLabel: formatFaction,
        formatRarityLabel: formatRarity,
        costUnitLabel: costLabel,
      }),
    [
      scopedCards,
      resolvedFactionOrder,
      typeOrderHint,
      resolvedRarityOrder,
      formatFaction,
      formatRarity,
      costLabel,
    ],
  );

  const tabs: TabItem[] = useMemo(() => {
    const afterOverview = extraTabs
      .filter((tab) => (tab.placement ?? "after-overview") === "after-overview")
      .map((tab) => ({ id: tab.id, label: tab.label, icon: tab.icon }));
    const atEnd = extraTabs
      .filter((tab) => tab.placement === "end")
      .map((tab) => ({ id: tab.id, label: tab.label, icon: tab.icon }));

    return [
      { id: "overview", label: "Overview", icon: <BarChart3 size={15} /> },
      ...afterOverview,
      { id: "breakdowns", label: "Breakdowns", icon: <Grid size={15} /> },
      ...atEnd,
    ];
  }, [extraTabs]);

  // Top-level KPI strip config
  const summaryKpis: SummaryKpiItem[] = [
    {
      id: "total",
      label: "Total Cards",
      value: String(stats.totalCards),
      sublabel: `${stats.byFaction.length} factions, ${stats.byType.length} types`,
      icon: <Layers size={16} />,
    },
    {
      id: "avg-cost",
      label: costLabel === "Cost" ? "Avg Cost" : `Avg ${costLabel} Cost`,
      value: stats.cost.summary
        ? formatMetricNumber(stats.cost.summary.mean)
        : "-",
      sublabel: stats.cost.summary
        ? `Range ${stats.cost.summary.min}-${stats.cost.summary.max} (Med ${formatMetricNumber(stats.cost.summary.median)})`
        : "No cards",
      icon: <Coins size={16} />,
    },
    {
      id: "unique",
      label: "Unique Cards",
      value: String(stats.uniqueCards),
      sublabel:
        stats.totalCards > 0
          ? `${Math.round((stats.uniqueCards / stats.totalCards) * 100)}% of pool`
          : "0% of pool",
      icon: <Crown size={16} />,
    },
    {
      id: "behaviors",
      label: "Custom Behaviors",
      value: String(stats.cardsWithBehaviors),
      sublabel: `${stats.totalBehaviors} total engine hooks`,
      icon: <Cpu size={16} />,
    },
  ];

  // Overview perspective distribution cards config
  const overviewDistributions: Array<DistributionCardProps & { id: string }> = [
    {
      id: "cost",
      title: `${costLabel} Curve`,
      icon: <Coins size={15} />,
      badgeText: `${stats.totalCards} cards`,
      buckets: stats.cost.buckets,
      summary: stats.cost.summary,
    },
    {
      id: "faction",
      title: "By Faction",
      icon: <Users size={15} />,
      badgeText: `${stats.byFaction.length} factions`,
      buckets: stats.byFaction,
    },
    {
      id: "type",
      title: "By Card Type",
      icon: <Layers size={15} />,
      badgeText: `${stats.byType.length} types`,
      buckets: stats.byType,
    },
    {
      id: "rarity",
      title: "By Rarity",
      icon: <Crown size={15} />,
      badgeText: `${stats.byRarity.length} rarities`,
      buckets: stats.byRarity,
    },
    ...(extraOverviewDistributions
      ? extraOverviewDistributions(scopedCards, stats)
      : []),
  ];

  // Cross-tabulation matrix cards config
  const breakdownMatrices: Array<BreakdownMatrixCardProps & { id: string }> = [
    {
      id: "faction-type",
      title: "Faction x Card Type",
      icon: <Layers size={15} />,
      rowHeaderLabel: "Faction",
      matrix: stats.factionTypeMatrix,
      extraMetric: "avgCost",
      avgCostHeaderLabel: `Avg ${costLabel}`,
    },
    {
      id: "faction-rarity",
      title: "Faction x Rarity",
      icon: <Crown size={15} />,
      rowHeaderLabel: "Faction",
      matrix: stats.factionRarityMatrix,
      extraMetric: "uniqueCount",
    },
  ];

  const activeExtraTab = extraTabs.find((tab) => tab.id === activeTab);

  return (
    <div className="admin-stats-view">
      <PageHeader
        className="admin-view-header"
        icon={<BarChart3 size={20} />}
        title="Card Statistics"
        description="Dynamic distributions and breakdowns computed live from all configured cards."
        actions={
          <div className="admin-stats-header-actions">
            <Badge size="sm">
              {hasActiveFilters
                ? `${stats.totalCards} of ${cards.length} cards`
                : `${cards.length} cards`}
            </Badge>
            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="md"
                icon={<RotateCcw size={14} />}
                onClick={handleResetFilters}
              >
                Reset Filters
              </Button>
            )}
          </div>
        }
      />

      {/* Dynamic Scope Filters & Section Tabs */}
      <div className="admin-stats-toolbar">
        <div className="admin-stats-filters">
          {filterControls.map((control) => (
            <div key={control.id} className="admin-stats-filter-item">
              <Select
                aria-label={control.label}
                value={control.value}
                options={control.options}
                onValueChange={control.onChange}
              />
            </div>
          ))}
        </div>

        <Tabs
          tabs={tabs}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          aria-label="Statistics sections"
        />
      </div>

      {/* Scrollable Analytics Content */}
      <div className="admin-stats-scroll">
        {scopedCards.length === 0 ? (
          <EmptyState
            icon={<BarChart3 size={32} />}
            title="No matching cards"
            description="Adjust or reset the active filters to inspect card statistics."
            actions={
              hasActiveFilters ? (
                <Button
                  variant="primary"
                  size="md"
                  icon={<RotateCcw size={14} />}
                  onClick={handleResetFilters}
                >
                  Reset Filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="admin-stats-content">
            {activeTab === "overview" && (
              <>
                <section className="admin-stats-kpi-grid">
                  {summaryKpis.map((kpi) => (
                    <Card key={kpi.id} className="admin-stats-kpi-card">
                      <CardBody className="admin-stats-kpi-body">
                        <div className="admin-stats-kpi-top">
                          <span className="admin-stats-kpi-label">
                            {kpi.label}
                          </span>
                          <span className="admin-stats-kpi-icon">
                            {kpi.icon}
                          </span>
                        </div>
                        <div className="admin-stats-kpi-value">{kpi.value}</div>
                        <div className="admin-stats-kpi-sublabel">
                          {kpi.sublabel}
                        </div>
                      </CardBody>
                    </Card>
                  ))}
                </section>

                <section className="admin-stats-card-grid">
                  {overviewDistributions.map(({ id, ...cardProps }) => (
                    <DistributionCard key={id} {...cardProps} />
                  ))}
                </section>
              </>
            )}

            {activeExtraTab && activeExtraTab.render(scopedCards, stats)}

            {activeTab === "breakdowns" && (
              <>
                <section className="admin-stats-stack">
                  {breakdownMatrices.map(({ id, ...matrixProps }) => (
                    <BreakdownMatrixCard key={id} {...matrixProps} />
                  ))}
                </section>

                <section className="admin-stats-stack">
                  <DistributionCard
                    title="All Card Tags"
                    icon={<Tag size={15} />}
                    badgeText={`${stats.byTag.length} unique tags`}
                    buckets={stats.byTag}
                    footerNote="Percentages reflect the share of cards in the current scope carrying each tag."
                    emptyText="No tags found on matching cards."
                  />
                </section>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
