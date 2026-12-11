import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Frame, Library, PackageOpen, Search, Sparkles } from "lucide-react";
import {
  Badge,
  Button,
  EmptyState,
  LoadingOverlay,
  PageHeader,
  Toggle,
} from "@zephren/common/ui";
import type { BaseCollectibleCard, CardVariant } from "../../../types/card";
import type {
  InventoryCardEntry,
  InventorySummary,
} from "../../../types/inventory";
import { useAccount } from "../../context/AccountContext";
import { useTcgApp } from "../../context/TcgAppContext";
import {
  INITIAL_CARD_FILTERS,
  groupCardItems,
  hasActiveCardFilters,
  matchesCardFilters,
  matchesFinishFilters,
  sortCardItems,
  type CardFilterSchema,
  type CardFilterState,
} from "../../lib/cardFilterEngine";
import {
  FINISH_ORDER,
  MASK_ORDER,
  VARIANT_ORDER,
  formatCopyFinishLabel,
  getRarityLabel,
} from "../../lib/collectionHelpers";
import { AccountRequiredGate } from "../../components/AccountRequiredGate/AccountRequiredGate";
import { CardFilterBar } from "../../components/CardFilterBar/CardFilterBar";
import { CardGrid } from "../../components/CardGrid/CardGrid";
import { CardGridSizeSelector } from "../../components/CardGridSizeSelector/CardGridSizeSelector";
import { CardGridTile } from "../../components/CardGridTile/CardGridTile";
import {
  CollectionCardModal,
  type OwnedFinishOption,
} from "../../components/CollectionCardModal/CollectionCardModal";
import { useCardGridSize } from "../../lib/useCardGridSize";
import "./InventoryView.css";

const INVENTORY_CARD_GRID_SIZE_STORAGE_KEY = "tcg-card-grid-size:inventory";

interface GroupedCollectionCard {
  card: BaseCollectibleCard;
  totalQuantity: number;
  finishes: OwnedFinishOption[];
}

const EMPTY_FILTER_SCHEMA: CardFilterSchema<BaseCollectibleCard> = {
  categories: [],
};

const EMPTY_SUMMARY: InventorySummary = {
  totalCards: 0,
  uniqueCards: 0,
  totalHoloCards: 0,
  totalFullArtCards: 0,
  uniqueFinishes: 0,
};

/**
 * Selects the best owned finish to display for a grouped inventory card:
 * matches the active finish filter first, otherwise prioritizes highest-tier holo
 * (prismatic > cosmos > etched > silver, preferring full-art on ties), falling
 * back to full-art matte then standard matte.
 */
function pickPreferredOwnedFinish(
  finishes: OwnedFinishOption[],
  filters: CardFilterState,
): OwnedFinishOption | undefined {
  if (finishes.length === 0) {
    return undefined;
  }

  // Prefer finishes that match any active Art or Holo filter pills
  const matched = finishes.filter((f) => matchesFinishFilters(f, filters));
  const candidates = matched.length > 0 ? matched : finishes;

  return candidates.reduce((best, current) => {
    const bestShader = FINISH_ORDER.indexOf(best.shaderId);
    const currShader = FINISH_ORDER.indexOf(current.shaderId);
    if (currShader !== bestShader) {
      return currShader > bestShader ? current : best;
    }

    const bestVariant = VARIANT_ORDER.indexOf(best.variant);
    const currVariant = VARIANT_ORDER.indexOf(current.variant);
    if (currVariant !== bestVariant) {
      return currVariant > bestVariant ? current : best;
    }

    const bestMask = MASK_ORDER.indexOf(best.holoMask ?? "full-face");
    const currMask = MASK_ORDER.indexOf(current.holoMask ?? "full-face");
    return currMask > bestMask ? current : best;
  });
}

/**
 * Player collection inventory view grouping owned cards by card ID and holo finish.
 */
export const InventoryView: React.FC = () => {
  const navigate = useNavigate();
  const { account, isLoading: isAccountLoading } = useAccount();
  const {
    apiClient,
    cards,
    rarities,
    filterSchema,
    modalService,
    routes,
  } = useTcgApp();

  const [entries, setEntries] = useState<InventoryCardEntry[]>([]);
  const [summary, setSummary] = useState<InventorySummary>(EMPTY_SUMMARY);
  const [isLoadingInventory, setIsLoadingInventory] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string>("");

  const [filters, setFilters] = useState<CardFilterState>(INITIAL_CARD_FILTERS);
  const [showUnowned, setShowUnowned] = useState<boolean>(false);
  const [cardSize, setCardSize] = useCardGridSize(
    INVENTORY_CARD_GRID_SIZE_STORAGE_KEY,
  );

  const loadInventory = useCallback(async () => {
    if (!apiClient) {
      setErrorMessage("TCG API client is not configured.");
      setIsLoadingInventory(false);
      return;
    }
    setIsLoadingInventory(true);
    setErrorMessage("");
    try {
      const response = await apiClient.getPlayerInventory();
      setEntries(response.entries);
      setSummary(response.summary);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load inventory.",
      );
    } finally {
      setIsLoadingInventory(false);
    }
  }, [apiClient]);

  useEffect(() => {
    if (isAccountLoading) return;
    if (!account) {
      setEntries([]);
      setSummary(EMPTY_SUMMARY);
      setIsLoadingInventory(false);
      return;
    }
    void loadInventory();
  }, [account?.id, isAccountLoading, loadInventory]);

  // Group raw (cardId, holoShader, holoMask, variant) rows into a per-card finish map
  const finishesByCardId = useMemo(() => {
    const grouped = new Map<string, Map<string, number>>();
    for (const entry of entries) {
      let finishMap = grouped.get(entry.cardId);
      if (!finishMap) {
        finishMap = new Map<string, number>();
        grouped.set(entry.cardId, finishMap);
      }
      const mask = entry.holoMask ?? "full-face";
      finishMap.set(
        `${entry.holoShader}::${mask}::${entry.variant}`,
        entry.quantity,
      );
    }
    return grouped;
  }, [entries]);

  const groupedCards = useMemo<GroupedCollectionCard[]>(() => {
    const schema = filterSchema ?? EMPTY_FILTER_SCHEMA;
    const filtered = cards
      .map((card) => {
        const finishMap = finishesByCardId.get(card.id);
        const finishes: OwnedFinishOption[] = [];
        let totalQuantity = 0;

        if (finishMap) {
          for (const variant of VARIANT_ORDER) {
            for (const shaderId of FINISH_ORDER) {
              for (const holoMask of MASK_ORDER) {
                const qty =
                  finishMap.get(`${shaderId}::${holoMask}::${variant}`) ?? 0;
                if (qty > 0) {
                  finishes.push({
                    shaderId,
                    holoMask,
                    variant,
                    quantity: qty,
                  });
                  totalQuantity += qty;
                }
              }
            }
          }
        }

        return { card, totalQuantity, finishes };
      })
      .filter(({ card, totalQuantity, finishes }) => {
        if (!showUnowned && totalQuantity === 0) {
          return false;
        }
        return matchesCardFilters(card, finishes, filters, schema);
      });

    return sortCardItems(filtered, (item) => item.card, filters, schema);
  }, [cards, finishesByCardId, showUnowned, filters, filterSchema]);

  const cardSections = useMemo(() => {
    const schema = filterSchema ?? EMPTY_FILTER_SCHEMA;
    return groupCardItems(groupedCards, (item) => item.card, filters, schema);
  }, [groupedCards, filters, filterSchema]);

  const hasActiveFilters = hasActiveCardFilters(filters);

  const handleResetFilters = () => {
    setFilters(INITIAL_CARD_FILTERS);
  };

  const handleInspectCard = (item: GroupedCollectionCard) => {
    if (!modalService) return;
    if (item.totalQuantity === 0) {
      modalService.open(CollectionCardModal, {
        card: item.card,
        finishes: [{ shaderId: "none", variant: "standard", quantity: 0 }],
        initialFinish: "none",
        initialVariant: "standard",
        isUnowned: true,
      });
      return;
    }

    // Match the exact preferred finish displayed on the inventory tile
    const preferred = pickPreferredOwnedFinish(item.finishes, filters);

    modalService.open(CollectionCardModal, {
      card: item.card,
      finishes: item.finishes,
      initialFinish: preferred?.shaderId ?? "none",
      initialMask: preferred?.holoMask ?? "full-face",
      initialVariant: preferred?.variant ?? "standard",
    });
  };

  const packsRoute = routes?.packs ?? "/packs";

  const summaryBadges = account ? (
    <div className="tcg-inventory-summary-badges">
      <Badge size="sm">
        Unique: {summary.uniqueCards} / {cards.length}
      </Badge>
      <Badge size="sm">Total: {summary.totalCards}</Badge>
      <Badge size="sm" icon={<Sparkles size={12} />}>
        Holos: {summary.totalHoloCards}
      </Badge>
      <Badge size="sm" icon={<Frame size={12} />}>
        Full Art: {summary.totalFullArtCards}
      </Badge>
    </div>
  ) : (
    <Badge size="sm">Account Required</Badge>
  );

  return (
    <div className="tcg-inventory-view">
      <PageHeader
        className="tcg-view-header"
        icon={<Library size={20} />}
        title="Inventory"
        description="Browse your collected cards and inspect matte and holo finishes in 3D."
        actions={summaryBadges}
      />

      {isAccountLoading || (account && isLoadingInventory) ? (
        <div className="tcg-inventory-loading">
          <LoadingOverlay
            fullScreen={false}
            title="Loading inventory..."
            subtitle="Fetching your card collection."
          />
        </div>
      ) : !account ? (
        <AccountRequiredGate
          icon={<Library size={40} />}
          title="Sign in to view your collection"
          description="Your card inventory and holo finishes are saved per account. Sign in or create an account, then open your daily booster pack."
        />
      ) : (
        <div className="tcg-inventory-content">
          {errorMessage && (
            <div className="tcg-inventory-error">{errorMessage}</div>
          )}

          <CardFilterBar
            filters={filters}
            onChange={setFilters}
            searchPlaceholder="Search cards or tags..."
            searchAriaLabel="Search cards or tags"
            trailing={
              <>
                <CardGridSizeSelector
                  value={cardSize}
                  onChange={setCardSize}
                />
                <Toggle
                  id="tcg-inventory-show-unowned"
                  label="Show Unowned Cards"
                  checked={showUnowned}
                  onChange={setShowUnowned}
                />
              </>
            }
          />

          {summary.totalCards === 0 && !showUnowned ? (
            <EmptyState
              icon={<PackageOpen size={42} />}
              title="Your inventory is empty"
              description={`Open your daily booster pack to start collecting cards, or toggle Show Unowned Cards above to browse all ${cards.length} cards.`}
              actions={
                <>
                  <Button
                    variant="primary"
                    size="md"
                    icon={<PackageOpen size={16} />}
                    onClick={() => navigate(packsRoute)}
                  >
                    Open Daily Booster Pack
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => setShowUnowned(true)}
                  >
                    Show All {cards.length} Cards
                  </Button>
                </>
              }
            />
          ) : groupedCards.length === 0 ? (
            <EmptyState
              icon={<Search size={36} />}
              title="No matching cards"
              description="Try adjusting your search or filter selections."
              actions={
                hasActiveFilters ? (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={handleResetFilters}
                  >
                    Reset Filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            (() => {
              const renderInventoryTile = (item: GroupedCollectionCard) => {
                const isUnowned = item.totalQuantity === 0;
                const preferredFinish = pickPreferredOwnedFinish(
                  item.finishes,
                  filters,
                );
                const previewVariant: CardVariant =
                  preferredFinish?.variant ?? "standard";

                return (
                  <CardGridTile
                    key={item.card.id}
                    card={item.card}
                    variant={previewVariant}
                    holoShader={preferredFinish?.shaderId}
                    holoMask={preferredFinish?.holoMask}
                    dimmed={isUnowned}
                    interactive
                    ariaLabel={`Inspect ${item.card.name}`}
                    onClick={() => handleInspectCard(item)}
                    footer={
                      <div className="tcg-card-grid-tile-meta">
                        <div className="tcg-card-grid-tile-title-row">
                          <span className="tcg-card-grid-tile-name">
                            {item.card.name}
                          </span>
                          <Badge size="sm">
                            {isUnowned ? "Unowned" : `x${item.totalQuantity}`}
                          </Badge>
                        </div>

                        <div className="tcg-card-grid-tile-badges">
                          <Badge size="sm">
                            {getRarityLabel(item.card.rarity, rarities)}
                          </Badge>
                          {item.finishes.map((finish) => (
                            <Badge
                              key={`${item.card.id}-${finish.shaderId}-${finish.holoMask ?? "full-face"}-${finish.variant}`}
                              size="sm"
                              icon={
                                finish.shaderId !== "none" ? (
                                  <Sparkles size={11} />
                                ) : finish.variant === "full-art" ? (
                                  <Frame size={11} />
                                ) : undefined
                              }
                            >
                              {formatCopyFinishLabel(
                                finish.shaderId,
                                finish.variant,
                                finish.holoMask,
                              )}{" "}
                              x{finish.quantity}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    }
                  />
                );
              };

              if (cardSections) {
                return (
                  <CardGrid
                    ariaLabel="Card collection"
                    cardSize={cardSize}
                    sections={cardSections.map((group) => ({
                      key: group.key,
                      label: group.label,
                      count: group.items.length,
                      children: group.items.map(renderInventoryTile),
                    }))}
                  />
                );
              }

              return (
                <CardGrid ariaLabel="Card collection" cardSize={cardSize}>
                  {groupedCards.map(renderInventoryTile)}
                </CardGrid>
              );
            })()
          )}
        </div>
      )}
    </div>
  );
};
