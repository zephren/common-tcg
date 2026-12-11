import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Frame,
  Layers,
  PackageOpen,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  LoadingOverlay,
  PageHeader,
  Textarea,
} from "@zephren/common/ui";
import {
  deriveDeckFactions,
  validateCustomDeck,
} from "../../../decks/deckValidator";
import type {
  BaseCollectibleCard,
  CardHoloMaskMode,
  CardVariant,
  HoloShaderId,
} from "../../../types/card";
import type {
  CustomDeck,
  DeckCardSlot,
  DeckValidationRules,
} from "../../../types/deck";
import type { InventoryCardEntry } from "../../../types/inventory";
import { useAccount } from "../../context/AccountContext";
import { useTcgApp } from "../../context/TcgAppContext";
import {
  INITIAL_CARD_FILTERS,
  groupCardItems,
  matchesCardFilters,
  sortCardItems,
  type CardFilterSchema,
  type CardFilterState,
} from "../../lib/cardFilterEngine";
import {
  FINISH_ORDER,
  VARIANT_ORDER,
  formatCopyFinishLabel,
  getFactionLabel,
} from "../../lib/collectionHelpers";
import { AccountRequiredGate } from "../../components/AccountRequiredGate/AccountRequiredGate";
import { CardFilterBar } from "../../components/CardFilterBar/CardFilterBar";
import { CardGrid } from "../../components/CardGrid/CardGrid";
import { CardGridSizeSelector } from "../../components/CardGridSizeSelector/CardGridSizeSelector";
import { CardGridTile } from "../../components/CardGridTile/CardGridTile";
import { CardHoverPreview } from "../../components/CardHoverPreview/CardHoverPreview";
import { CollectionCardModal } from "../../components/CollectionCardModal/CollectionCardModal";
import { useCardGridSize } from "../../lib/useCardGridSize";
import "./DeckBuilderView.css";

const DECK_BUILDER_CARD_GRID_SIZE_STORAGE_KEY =
  "tcg-card-grid-size:deck-builder";

interface OwnedCatalogItem {
  key: string;
  card: BaseCollectibleCard;
  holoShader: HoloShaderId;
  holoMask: CardHoloMaskMode;
  variant: CardVariant;
  ownedQuantity: number;
}

interface IndexedDeckCard {
  /** Original index in the deckCards array so removing targets this exact copy. */
  slotIndex: number;
  slot: DeckCardSlot;
  card: BaseCollectibleCard | undefined;
}

const EMPTY_FILTER_SCHEMA: CardFilterSchema<BaseCollectibleCard> = {
  categories: [],
};

const DEFAULT_DECK_RULES: DeckValidationRules<string, BaseCollectibleCard> = {
  deckSize: 40,
  maxCopiesPerCard: 3,
  maxFactions: 2,
};

function formatDeckSizeTarget(
  rules: DeckValidationRules<string, BaseCollectibleCard>,
): string {
  if (typeof rules.deckSize === "number") {
    return String(rules.deckSize);
  }
  return `${rules.deckSize.minSize}-${rules.deckSize.maxSize}`;
}

function toFinishKey(
  cardId: string,
  holoShader: HoloShaderId,
  variant: CardVariant,
  holoMask: CardHoloMaskMode = "full-face",
): string {
  return `${cardId}::${holoShader}::${holoMask}::${variant}`;
}

function serializeDeckState(
  name: string,
  description: string,
  cards: DeckCardSlot[],
): string {
  return JSON.stringify({
    name,
    description,
    cards: cards.map(
      (c) =>
        `${c.cardId}::${c.holoShader}::${c.holoMask ?? "full-face"}::${c.variant}`,
    ),
  });
}

/**
 * Split-pane deck builder: browse owned card finishes on the left,
 * manage deck metadata, cost curve, validation, and individual card entries on the right.
 */
export const DeckBuilderView: React.FC = () => {
  const { deckId } = useParams<{ deckId: string }>();
  const navigate = useNavigate();
  const { account, isLoading: isAccountLoading } = useAccount();
  const {
    apiClient,
    cardsById,
    factions,
    filterSchema,
    deckRules,
    cardTypeBuckets = [],
    costCurveBuckets = [],
    modalService,
    routes,
  } = useTcgApp();

  const effectiveRules = deckRules ?? DEFAULT_DECK_RULES;
  const deckSizeLabel = formatDeckSizeTarget(effectiveRules);
  const decksRoute = routes?.decks ?? "/decks";
  const packsRoute = routes?.packs ?? "/packs";

  const [savedDeck, setSavedDeck] = useState<CustomDeck | null>(null);
  const [inventory, setInventory] = useState<InventoryCardEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>("");

  // Editable draft state (committed only on explicit Save)
  const [deckName, setDeckName] = useState<string>("");
  const [deckDescription, setDeckDescription] = useState<string>("");
  const [deckCards, setDeckCards] = useState<DeckCardSlot[]>([]);

  // Catalog filters & card grid size
  const [filters, setFilters] = useState<CardFilterState>(INITIAL_CARD_FILTERS);
  const [cardSize, setCardSize] = useCardGridSize(
    DECK_BUILDER_CARD_GRID_SIZE_STORAGE_KEY,
  );

  const loadData = useCallback(async () => {
    if (!deckId) return;
    if (!apiClient) {
      setErrorMessage("TCG API client is not configured.");
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setErrorMessage("");
    try {
      const [loadedDeck, loadedInventory] = await Promise.all([
        apiClient.getPlayerDeck(deckId),
        apiClient.getPlayerInventory(),
      ]);
      setSavedDeck(loadedDeck);
      setInventory(loadedInventory.entries);
      setDeckName(loadedDeck.name);
      setDeckDescription(loadedDeck.description);
      setDeckCards(loadedDeck.cards);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load deck builder.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [apiClient, deckId]);

  useEffect(() => {
    if (isAccountLoading) return;
    if (!account) {
      setIsLoading(false);
      return;
    }
    void loadData();
  }, [account?.id, isAccountLoading, loadData]);

  // Track whether editable draft differs from the last saved snapshot
  const isDirty = useMemo(() => {
    if (!savedDeck) return false;
    return (
      serializeDeckState(deckName, deckDescription, deckCards) !==
      serializeDeckState(savedDeck.name, savedDeck.description, savedDeck.cards)
    );
  }, [savedDeck, deckName, deckDescription, deckCards]);

  // Count how many copies of each (cardId, holoShader) and each card name are in the deck
  const { usedByFinish, usedByCardName } = useMemo(() => {
    const byFinish = new Map<string, number>();
    const byName = new Map<string, number>();

    for (const slot of deckCards) {
      const key = toFinishKey(
        slot.cardId,
        slot.holoShader,
        slot.variant,
        slot.holoMask ?? "full-face",
      );
      byFinish.set(key, (byFinish.get(key) ?? 0) + 1);
      const card = cardsById.get(slot.cardId);
      if (card) {
        byName.set(card.name, (byName.get(card.name) ?? 0) + 1);
      }
    }

    return { usedByFinish: byFinish, usedByCardName: byName };
  }, [deckCards, cardsById]);

  const deckFactions = useMemo(
    () =>
      deriveDeckFactions(deckCards, cardsById, effectiveRules.neutralFaction),
    [deckCards, cardsById, effectiveRules.neutralFaction],
  );

  const validation = useMemo(
    () => validateCustomDeck(deckCards, cardsById, effectiveRules, inventory),
    [deckCards, cardsById, effectiveRules, inventory],
  );

  // Build explicit per-finish catalog items from player inventory
  const ownedCatalogItems = useMemo<OwnedCatalogItem[]>(() => {
    const items: OwnedCatalogItem[] = [];
    for (const entry of inventory) {
      if (entry.quantity <= 0) continue;
      const card = cardsById.get(entry.cardId);
      if (!card) continue;
      const holoMask = entry.holoMask ?? "full-face";
      items.push({
        key: toFinishKey(
          entry.cardId,
          entry.holoShader,
          entry.variant,
          holoMask,
        ),
        card,
        holoShader: entry.holoShader,
        holoMask,
        variant: entry.variant,
        ownedQuantity: entry.quantity,
      });
    }

    items.sort((a, b) => {
      if (a.card.cost !== b.card.cost) return a.card.cost - b.card.cost;
      const nameCmp = a.card.name.localeCompare(b.card.name);
      if (nameCmp !== 0) return nameCmp;
      const variantCmp =
        VARIANT_ORDER.indexOf(a.variant) - VARIANT_ORDER.indexOf(b.variant);
      if (variantCmp !== 0) return variantCmp;
      return (
        FINISH_ORDER.indexOf(a.holoShader) - FINISH_ORDER.indexOf(b.holoShader)
      );
    });

    return items;
  }, [inventory, cardsById]);

  const filteredCatalogItems = useMemo(() => {
    const schema = filterSchema ?? EMPTY_FILTER_SCHEMA;
    const filtered = ownedCatalogItems.filter((item) =>
      matchesCardFilters(
        item.card,
        [{ shaderId: item.holoShader, variant: item.variant }],
        filters,
        schema,
      ),
    );
    return sortCardItems(filtered, (item) => item.card, filters, schema);
  }, [ownedCatalogItems, filters, filterSchema]);

  const catalogSections = useMemo(() => {
    const schema = filterSchema ?? EMPTY_FILTER_SCHEMA;
    return groupCardItems(
      filteredCatalogItems,
      (item) => item.card,
      filters,
      schema,
    );
  }, [filteredCatalogItems, filters, filterSchema]);

  // Sort individual deck cards for display without grouping duplicates
  const sortedDeckCards = useMemo<IndexedDeckCard[]>(() => {
    return deckCards
      .map((slot, slotIndex) => ({
        slotIndex,
        slot,
        card: cardsById.get(slot.cardId),
      }))
      .sort((a, b) => {
        const costA = a.card?.cost ?? 99;
        const costB = b.card?.cost ?? 99;
        if (costA !== costB) return costA - costB;
        const nameA = a.card?.name ?? a.slot.cardId;
        const nameB = b.card?.name ?? b.slot.cardId;
        const nameCmp = nameA.localeCompare(nameB);
        if (nameCmp !== 0) return nameCmp;
        const finishCmp =
          FINISH_ORDER.indexOf(a.slot.holoShader) -
          FINISH_ORDER.indexOf(b.slot.holoShader);
        if (finishCmp !== 0) return finishCmp;
        return a.slotIndex - b.slotIndex;
      });
  }, [deckCards, cardsById]);

  // Compute cost curve counts and discrete height buckets (0–10) for CSS classes
  const costCurve = useMemo(() => {
    const counts = costCurveBuckets.map((bucket) => {
      let count = 0;
      for (const slot of deckCards) {
        const card = cardsById.get(slot.cardId);
        if (card && bucket.matches(card)) {
          count += 1;
        }
      }
      return { bucket, count };
    });

    const maxCount = Math.max(1, ...counts.map((c) => c.count));
    return counts.map((item) => ({
      ...item,
      heightStep:
        item.count === 0
          ? 0
          : Math.max(1, Math.round((item.count / maxCount) * 10)),
    }));
  }, [costCurveBuckets, deckCards, cardsById]);

  const cardTypeBreakdown = useMemo(() => {
    return cardTypeBuckets.map((bucket) => {
      let count = 0;
      for (const slot of deckCards) {
        const card = cardsById.get(slot.cardId);
        if (card && bucket.matches(card)) {
          count += 1;
        }
      }
      return { bucket, count };
    });
  }, [cardTypeBuckets, deckCards, cardsById]);

  const handleAddCard = (
    card: BaseCollectibleCard,
    holoShader: HoloShaderId,
    variant: CardVariant,
    holoMask: CardHoloMaskMode = "full-face",
  ) => {
    const finishKey = toFinishKey(card.id, holoShader, variant, holoMask);
    const owned =
      inventory.find(
        (e) =>
          e.cardId === card.id &&
          e.holoShader === holoShader &&
          (e.holoMask ?? "full-face") === holoMask &&
          e.variant === variant,
      )?.quantity ?? 0;
    const usedFinish = usedByFinish.get(finishKey) ?? 0;
    const usedName = usedByCardName.get(card.name) ?? 0;
    const maxCopies = card.unique ? 1 : effectiveRules.maxCopiesPerCard;

    if (usedFinish >= owned || usedName >= maxCopies) {
      return;
    }

    setDeckCards((prev) => [
      ...prev,
      { cardId: card.id, holoShader, holoMask, variant },
    ]);
  };

  const handleRemoveCard = (slotIndex: number) => {
    setDeckCards((prev) => prev.filter((_, idx) => idx !== slotIndex));
  };

  const handleInspectCatalogItem = (item: OwnedCatalogItem) => {
    if (!modalService) return;
    modalService.open(CollectionCardModal, {
      card: item.card,
      finishes: [
        {
          shaderId: item.holoShader,
          holoMask: item.holoMask,
          variant: item.variant,
          quantity: item.ownedQuantity,
        },
      ],
      initialFinish: item.holoShader,
      initialMask: item.holoMask,
      initialVariant: item.variant,
    });
  };

  const handleDiscard = () => {
    if (!savedDeck) return;
    setDeckName(savedDeck.name);
    setDeckDescription(savedDeck.description);
    setDeckCards(savedDeck.cards);
    setErrorMessage("");
  };

  const handleSave = async () => {
    if (!deckId || isSaving || !apiClient) return;
    if (!deckName.trim()) {
      setErrorMessage("Deck name cannot be empty.");
      return;
    }

    setIsSaving(true);
    setErrorMessage("");
    try {
      const updated = await apiClient.updatePlayerDeck(deckId, {
        name: deckName.trim(),
        description: deckDescription.trim(),
        cards: deckCards,
      });
      setSavedDeck(updated);
      setDeckName(updated.name);
      setDeckDescription(updated.description);
      setDeckCards(updated.cards);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to save deck.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (isAccountLoading || isLoading) {
    return (
      <div className="tcg-deck-builder-view">
        <div className="tcg-deck-builder-loading">
          <LoadingOverlay
            fullScreen={false}
            title="Loading deck builder..."
            subtitle="Fetching your deck and card collection."
          />
        </div>
      </div>
    );
  }

  if (!account) {
    return (
      <div className="tcg-deck-builder-view">
        <PageHeader
          className="tcg-view-header"
          icon={<Layers size={20} />}
          title="Deck Builder"
          description="Sign in to edit your custom decks."
        />
        <AccountRequiredGate
          icon={<Layers size={24} />}
          title="Sign in to Edit Decks"
          description="Custom decks are tied to your account and owned inventory."
        />
      </div>
    );
  }

  if (!savedDeck) {
    return (
      <div className="tcg-deck-builder-view">
        <PageHeader
          className="tcg-view-header"
          icon={<Layers size={20} />}
          title="Deck Not Found"
          actions={
            <Button
              variant="secondary"
              size="md"
              icon={<ArrowLeft size={16} />}
              onClick={() => navigate(decksRoute)}
            >
              Back to Decks
            </Button>
          }
        />
        <div className="tcg-deck-builder-empty-wrap">
          <EmptyState
            icon={<AlertCircle size={32} />}
            title="Unable to Load Deck"
            description={errorMessage || "This deck could not be found."}
            actions={
              <Button
                variant="primary"
                size="md"
                onClick={() => navigate(decksRoute)}
              >
                Return to Decks
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="tcg-deck-builder-view">
      <PageHeader
        className="tcg-view-header"
        icon={<Layers size={20} />}
        title={deckName.trim() || "Untitled Deck"}
        description="Click any owned card finish on the left to add an individual copy to your deck."
        actions={
          <div className="tcg-deck-builder-header-actions">
            {isDirty && <Badge size="sm">Unsaved Changes</Badge>}
            <Button
              variant="ghost"
              size="md"
              icon={<ArrowLeft size={16} />}
              onClick={() => navigate(decksRoute)}
            >
              Decks
            </Button>
            <Button
              variant="secondary"
              size="md"
              icon={<RotateCcw size={15} />}
              disabled={!isDirty || isSaving}
              onClick={handleDiscard}
            >
              Discard
            </Button>
            <Button
              variant="primary"
              size="md"
              icon={<Save size={15} />}
              loading={isSaving}
              disabled={!isDirty || !deckName.trim()}
              onClick={() => void handleSave()}
            >
              Save Deck
            </Button>
          </div>
        }
      />

      {errorMessage && (
        <div className="tcg-deck-builder-error" role="alert">
          {errorMessage}
        </div>
      )}

      <div className="tcg-deck-builder-split">
        {/* Left Pane: Owned Card Finishes Catalog */}
        <section
          className="tcg-deck-catalog-pane"
          aria-label="Owned card catalog"
        >
          <CardFilterBar
            filters={filters}
            onChange={setFilters}
            searchPlaceholder="Search owned cards..."
            searchAriaLabel="Search owned cards"
            trailing={
              <CardGridSizeSelector value={cardSize} onChange={setCardSize} />
            }
          />

          <div className="tcg-deck-catalog-scroll">
            {ownedCatalogItems.length === 0 ? (
              <EmptyState
                icon={<PackageOpen size={32} />}
                title="No Owned Cards Yet"
                description="Open daily booster packs to collect cards before building a custom deck."
                actions={
                  <Button
                    variant="primary"
                    size="md"
                    icon={<PackageOpen size={16} />}
                    onClick={() => navigate(packsRoute)}
                  >
                    Open Booster Packs
                  </Button>
                }
              />
            ) : filteredCatalogItems.length === 0 ? (
              <EmptyState
                icon={<Search size={28} />}
                title="No Matching Owned Cards"
                description="Try clearing or adjusting your catalog filters."
              />
            ) : (
              (() => {
                const renderCatalogTile = (item: OwnedCatalogItem) => {
                  const usedFinish = usedByFinish.get(item.key) ?? 0;
                  const remaining = Math.max(
                    0,
                    item.ownedQuantity - usedFinish,
                  );
                  const usedName = usedByCardName.get(item.card.name) ?? 0;
                  const maxCopies = item.card.unique
                    ? 1
                    : effectiveRules.maxCopiesPerCard;
                  const atCopyLimit = usedName >= maxCopies;
                  const canAdd = remaining > 0 && !atCopyLimit;

                  const availabilityLabel = atCopyLimit
                    ? `Max ${maxCopies}`
                    : `${remaining}/${item.ownedQuantity}`;

                  return (
                    <CardGridTile
                      key={item.key}
                      card={item.card}
                      variant={item.variant}
                      holoShader={item.holoShader}
                      holoMask={item.holoMask}
                      dimmed={!canAdd}
                      interactive={canAdd}
                      ariaLabel={
                        canAdd
                          ? `Add copy of ${item.card.name}`
                          : item.card.name
                      }
                      onClick={
                        canAdd
                          ? () =>
                              handleAddCard(
                                item.card,
                                item.holoShader,
                                item.variant,
                                item.holoMask,
                              )
                          : undefined
                      }
                      footer={
                        <div className="tcg-card-grid-tile-meta">
                          <div className="tcg-card-grid-tile-title-row">
                            <span className="tcg-card-grid-tile-name">
                              {item.card.name}
                            </span>
                            <Badge size="sm">{availabilityLabel}</Badge>
                          </div>

                          <div className="tcg-deck-catalog-footer-row">
                            <div className="tcg-card-grid-tile-badges">
                              <Badge
                                size="sm"
                                icon={
                                  item.holoShader !== "none" ? (
                                    <Sparkles size={11} />
                                  ) : item.variant === "full-art" ? (
                                    <Frame size={11} />
                                  ) : undefined
                                }
                              >
                                {formatCopyFinishLabel(
                                  item.holoShader,
                                  item.variant,
                                  item.holoMask,
                                )}
                              </Badge>
                            </div>

                            <div className="tcg-deck-catalog-actions">
                              <Button
                                variant="secondary"
                                size="md"
                                icon={<Plus size={14} />}
                                disabled={!canAdd}
                                title={
                                  atCopyLimit
                                    ? `Copy limit reached (${maxCopies})`
                                    : remaining <= 0
                                      ? "No copies left in inventory"
                                      : `Add copy of ${item.card.name}`
                                }
                                aria-label={`Add copy of ${item.card.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAddCard(
                                    item.card,
                                    item.holoShader,
                                    item.variant,
                                    item.holoMask,
                                  );
                                }}
                              />
                              <Button
                                variant="secondary"
                                size="md"
                                icon={<Eye size={14} />}
                                title={`Inspect ${item.card.name}`}
                                aria-label={`Inspect ${item.card.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleInspectCatalogItem(item);
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      }
                    />
                  );
                };

                if (catalogSections) {
                  return (
                    <CardGrid
                      ariaLabel="Owned card catalog"
                      cardSize={cardSize}
                      sections={catalogSections.map((group) => ({
                        key: group.key,
                        label: group.label,
                        count: group.items.length,
                        children: group.items.map(renderCatalogTile),
                      }))}
                    />
                  );
                }

                return (
                  <CardGrid ariaLabel="Owned card catalog" cardSize={cardSize}>
                    {filteredCatalogItems.map(renderCatalogTile)}
                  </CardGrid>
                );
              })()
            )}
          </div>
        </section>

        {/* Right Pane: Deck Metadata, Stats, Validation, and Individual Card List */}
        <aside className="tcg-deck-list-pane" aria-label="Deck contents">
          <Card size="md" className="tcg-deck-meta-card">
            <Input
              label="Deck Name"
              value={deckName}
              onChange={(e) => setDeckName(e.target.value)}
              maxLength={60}
              placeholder="Enter deck name"
            />
            <Textarea
              label="Description (optional)"
              value={deckDescription}
              onChange={(e) => setDeckDescription(e.target.value)}
              maxLength={300}
              rows={2}
              placeholder="Strategy notes or win condition..."
            />

            <div className="tcg-deck-status-row">
              <Badge
                size="sm"
                variant={validation.valid ? "primary" : "default"}
              >
                {validation.valid ? (
                  <>
                    <CheckCircle2 size={11} /> Valid for Play
                  </>
                ) : (
                  "Draft"
                )}
              </Badge>
              <Badge size="sm">
                {deckCards.length} / {deckSizeLabel} Cards
              </Badge>
              <Badge size="sm">
                {deckFactions.length} / {effectiveRules.maxFactions} Factions
              </Badge>
              {deckFactions.map((faction) => (
                <Badge key={faction} size="sm">
                  {getFactionLabel(faction, factions)}
                </Badge>
              ))}
            </div>

            {!validation.valid && validation.errors.length > 0 && (
              <ul className="tcg-deck-validation-errors">
                {validation.errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            )}

            {/* Compact Cost Curve & Type Breakdown */}
            {(costCurve.length > 0 || cardTypeBreakdown.length > 0) && (
              <div className="tcg-deck-stats-block">
                {costCurve.length > 0 && (
                  <div className="tcg-deck-mana-curve" aria-label="Cost curve">
                    {costCurve.map(({ bucket, count, heightStep }) => (
                      <div
                        key={bucket.id ?? bucket.label}
                        className="tcg-deck-curve-col"
                      >
                        <span className="tcg-deck-curve-count">{count}</span>
                        <div className="tcg-deck-curve-track">
                          <div
                            className={`tcg-deck-curve-bar tcg-deck-curve-bar--h${heightStep}`}
                          />
                        </div>
                        <span className="tcg-deck-curve-label">
                          {bucket.label}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {cardTypeBreakdown.length > 0 && (
                  <div className="tcg-deck-type-counts">
                    {cardTypeBreakdown.map(({ bucket, count }) => (
                      <Badge key={bucket.id} size="sm">
                        {bucket.label}: {count}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Card>

          <Card size="sm" className="tcg-deck-entries-card">
            <div className="tcg-deck-entries-header">
              <span className="tcg-deck-entries-title">
                Cards in Deck ({deckCards.length})
              </span>
              <span className="tcg-deck-entries-subtitle">
                Each individual copy listed
              </span>
            </div>

            <div className="tcg-deck-entries-scroll">
              {sortedDeckCards.length === 0 ? (
                <div className="tcg-deck-entries-empty">
                  Add owned cards from the catalog on the left to build your{" "}
                  {deckSizeLabel}-card deck.
                </div>
              ) : (
                <div className="tcg-deck-entries-list">
                  {sortedDeckCards.map(({ slotIndex, slot, card }) => {
                    const rowContent = (
                      <div className="tcg-deck-entry-row">
                        <Badge size="sm">{card ? `${card.cost}` : "?"}</Badge>
                        <span className="tcg-deck-entry-name">
                          {card ? card.name : slot.cardId}
                        </span>
                        <Badge size="sm">
                          {slot.holoShader !== "none" ? (
                            <Sparkles size={11} />
                          ) : slot.variant === "full-art" ? (
                            <Frame size={11} />
                          ) : null}
                          {formatCopyFinishLabel(
                            slot.holoShader,
                            slot.variant,
                            slot.holoMask,
                          )}
                        </Badge>
                        <Button
                          variant="ghost"
                          size="md"
                          icon={<X size={14} />}
                          aria-label={`Remove ${card ? card.name : slot.cardId}`}
                          onClick={() => handleRemoveCard(slotIndex)}
                        />
                      </div>
                    );

                    return card ? (
                      <CardHoverPreview
                        key={`${slotIndex}-${slot.cardId}-${slot.holoShader}-${slot.holoMask ?? "full-face"}-${slot.variant}`}
                        card={card}
                        variant={slot.variant}
                        holoShader={slot.holoShader}
                        holoMask={slot.holoMask}
                        badges={
                          slot.holoShader !== "none" ||
                          slot.variant === "full-art"
                            ? [
                                formatCopyFinishLabel(
                                  slot.holoShader,
                                  slot.variant,
                                  slot.holoMask,
                                ),
                              ]
                            : undefined
                        }
                      >
                        {rowContent}
                      </CardHoverPreview>
                    ) : (
                      <div
                        key={`${slotIndex}-${slot.cardId}-${slot.holoShader}-${slot.holoMask ?? "full-face"}-${slot.variant}`}
                      >
                        {rowContent}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
};
