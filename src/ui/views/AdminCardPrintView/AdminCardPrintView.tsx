import React, { useMemo, useState } from "react";
import {
  Info,
  Layers,
  LayoutGrid,
  ListPlus,
  Minus,
  Plus,
  Printer,
  Trash2,
} from "lucide-react";
import {
  Badge,
  Button,
  EmptyState,
  NumberInput,
  PageHeader,
  Tabs,
  type TabItem,
} from "@zephren/common/ui";
import type { BaseCollectibleCard } from "../../../types/card";
import { useOptionalTcgUi } from "../../context/TcgUiContext";
import {
  INITIAL_CARD_FILTERS,
  groupCardItems,
  hasActiveCardFilters,
  matchesCardFilters,
  sortCardItems,
  type CardFilterSchema,
  type CardFilterState,
} from "../../lib/cardFilterEngine";
import { getFactionLabel, getRarityLabel } from "../../lib/collectionHelpers";
import { CardFilterBar } from "../../components/CardFilterBar/CardFilterBar";
import "./AdminCardPrintView.css";

const CARDS_PER_SHEET = 9;
const MAX_COPIES_PER_CARD = 99;
const MAX_BACK_SHEETS = 50;

// Slot indices for a full 3x3 sheet of card backs
const BACK_SLOT_INDICES: readonly number[] = Array.from(
  { length: CARDS_PER_SHEET },
  (_, index) => index,
);

type PrintMode = "fronts" | "backs";

const PRINT_MODE_TABS: TabItem[] = [
  {
    id: "fronts",
    label: "Card Fronts",
    icon: <LayoutGrid size={14} />,
  },
  {
    id: "backs",
    label: "Card Backs",
    icon: <Layers size={14} />,
  },
];

const EMPTY_FILTER_SCHEMA: CardFilterSchema<BaseCollectibleCard> = {
  categories: [],
};

interface CropMarkConfig {
  id: string;
  className: string;
}

// 16 outer margin crop marks marking the 4 vertical and 4 horizontal cut lines of the 3x3 card grid
const CROP_MARK_ITEMS: readonly CropMarkConfig[] = [
  { id: "top-col-0", className: "admin-print-crop admin-print-crop--v admin-print-crop--top admin-print-crop--col-0" },
  { id: "top-col-1", className: "admin-print-crop admin-print-crop--v admin-print-crop--top admin-print-crop--col-1" },
  { id: "top-col-2", className: "admin-print-crop admin-print-crop--v admin-print-crop--top admin-print-crop--col-2" },
  { id: "top-col-3", className: "admin-print-crop admin-print-crop--v admin-print-crop--top admin-print-crop--col-3" },
  { id: "bottom-col-0", className: "admin-print-crop admin-print-crop--v admin-print-crop--bottom admin-print-crop--col-0" },
  { id: "bottom-col-1", className: "admin-print-crop admin-print-crop--v admin-print-crop--bottom admin-print-crop--col-1" },
  { id: "bottom-col-2", className: "admin-print-crop admin-print-crop--v admin-print-crop--bottom admin-print-crop--col-2" },
  { id: "bottom-col-3", className: "admin-print-crop admin-print-crop--v admin-print-crop--bottom admin-print-crop--col-3" },
  { id: "left-row-0", className: "admin-print-crop admin-print-crop--h admin-print-crop--left admin-print-crop--row-0" },
  { id: "left-row-1", className: "admin-print-crop admin-print-crop--h admin-print-crop--left admin-print-crop--row-1" },
  { id: "left-row-2", className: "admin-print-crop admin-print-crop--h admin-print-crop--left admin-print-crop--row-2" },
  { id: "left-row-3", className: "admin-print-crop admin-print-crop--h admin-print-crop--left admin-print-crop--row-3" },
  { id: "right-row-0", className: "admin-print-crop admin-print-crop--h admin-print-crop--right admin-print-crop--row-0" },
  { id: "right-row-1", className: "admin-print-crop admin-print-crop--h admin-print-crop--right admin-print-crop--row-1" },
  { id: "right-row-2", className: "admin-print-crop admin-print-crop--h admin-print-crop--right admin-print-crop--row-2" },
  { id: "right-row-3", className: "admin-print-crop admin-print-crop--h admin-print-crop--right admin-print-crop--row-3" },
];

export interface AdminCardPrintViewProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  /** Full card catalog available for selection and printing. */
  cards: readonly TCard[];
}

interface PrintQueueEntry<TCard extends BaseCollectibleCard> {
  key: string;
  card: TCard;
}

/**
 * Admin view for laying out exact 2.5" x 3.5" TCG cards in a 3x3 edge-to-edge grid
 * on 8.5" x 11" US Letter sheets for home playtest printing.
 */
export function AdminCardPrintView<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>({ cards }: AdminCardPrintViewProps<TCard>): React.ReactElement {
  const uiCtx = useOptionalTcgUi<TCard>();
  const cardRenderer = uiCtx?.cardRenderer;
  const filterSchema = (uiCtx?.filterSchema ??
    EMPTY_FILTER_SCHEMA) as CardFilterSchema<TCard>;
  const factions = uiCtx?.factions ?? [];
  const rarities = uiCtx?.rarities ?? [];

  if (!cardRenderer) {
    throw new Error(
      "AdminCardPrintView requires an enclosing <TcgUiProvider> with a cardRenderer.",
    );
  }

  const [printMode, setPrintMode] = useState<PrintMode>("fronts");
  const [backSheetCount, setBackSheetCount] = useState<number>(1);
  const [filters, setFilters] = useState<CardFilterState>(INITIAL_CARD_FILTERS);
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  // Filter and sort the picker list independently of what is already queued for printing
  const filteredCards = useMemo(() => {
    const filtered = cards.filter((card) =>
      matchesCardFilters(card, [], filters, filterSchema),
    );
    return sortCardItems(filtered, (card) => card, filters, filterSchema);
  }, [cards, filters, filterSchema]);

  const groupedFilteredCards = useMemo(() => {
    return groupCardItems(
      filteredCards,
      (card) => card,
      filters,
      filterSchema,
    );
  }, [filteredCards, filters, filterSchema]);

  // Expand card quantities into an ordered flat list, then chunk into 9-card sheets
  const sheets = useMemo(() => {
    const entries: PrintQueueEntry<TCard>[] = [];
    for (const card of cards) {
      const count = quantities[card.id] ?? 0;
      for (let i = 0; i < count; i += 1) {
        entries.push({ key: `${card.id}::${i}`, card });
      }
    }

    const pages: PrintQueueEntry<TCard>[][] = [];
    for (let i = 0; i < entries.length; i += CARDS_PER_SHEET) {
      pages.push(entries.slice(i, i + CARDS_PER_SHEET));
    }
    return pages;
  }, [cards, quantities]);

  const totalSelectedCards = useMemo(() => {
    return Object.values(quantities).reduce((sum, count) => sum + count, 0);
  }, [quantities]);

  const isFiltering = hasActiveCardFilters(filters);
  const hasCardBackImage = Boolean(cardRenderer.cardBackImage);
  const backSheetIndices = useMemo(
    () => Array.from({ length: backSheetCount }, (_, index) => index),
    [backSheetCount],
  );

  const handlePrintModeChange = (tabId: string) => {
    if (tabId === "fronts" || tabId === "backs") {
      setPrintMode(tabId);
    }
  };

  const handleAdjustQuantity = (cardId: string, delta: number) => {
    setQuantities((prev) => {
      const nextCount = Math.max(
        0,
        Math.min(MAX_COPIES_PER_CARD, (prev[cardId] ?? 0) + delta),
      );
      if (nextCount === 0) {
        const { [cardId]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [cardId]: nextCount };
    });
  };

  const handleAddOneFiltered = () => {
    setQuantities((prev) => {
      const next = { ...prev };
      for (const card of filteredCards) {
        const current = next[card.id] ?? 0;
        next[card.id] = Math.min(MAX_COPIES_PER_CARD, current + 1);
      }
      return next;
    });
  };

  const handleClearQueue = () => {
    setQuantities({});
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="admin-print-view">
      <PageHeader
        className="admin-view-header admin-print-no-print"
        icon={<Printer size={20} />}
        title="Print Sheets"
        description="Lay out exact 2.5&quot; × 3.5&quot; test cards (9 per 8.5&quot; × 11&quot; sheet) for home printing and straight-edge cutting."
        actions={
          <div className="admin-print-header-actions">
            {printMode === "fronts" ? (
              <>
                <Badge size="sm">
                  {totalSelectedCards}{" "}
                  {totalSelectedCards === 1 ? "card" : "cards"}
                </Badge>
                <Badge size="sm">
                  {sheets.length} {sheets.length === 1 ? "sheet" : "sheets"}
                </Badge>
                <Button
                  variant="primary"
                  onClick={handlePrint}
                  disabled={totalSelectedCards === 0}
                >
                  <Printer size={15} />
                  Print Sheets
                </Button>
              </>
            ) : (
              <>
                <Badge size="sm">
                  {backSheetCount * CARDS_PER_SHEET} backs
                </Badge>
                <Badge size="sm">
                  {backSheetCount} {backSheetCount === 1 ? "sheet" : "sheets"}
                </Badge>
                <Button
                  variant="primary"
                  onClick={handlePrint}
                  disabled={!hasCardBackImage}
                >
                  <Printer size={15} />
                  Print Card Backs
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* Mode switcher between printable card front sheets and aligned card back sheets */}
      <div className="admin-print-toolbar admin-print-no-print">
        <Tabs
          tabs={PRINT_MODE_TABS}
          activeTab={printMode}
          onTabChange={handlePrintModeChange}
          aria-label="Print sheet side"
        />

        {printMode === "backs" && (
          <div className="admin-print-back-controls">
            <NumberInput
              label="Sheets"
              value={backSheetCount}
              onChange={setBackSheetCount}
              min={1}
              max={MAX_BACK_SHEETS}
              className="admin-print-back-sheets-input"
            />
            {sheets.length > 0 && backSheetCount !== sheets.length && (
              <Button
                variant="secondary"
                onClick={() =>
                  setBackSheetCount(Math.min(MAX_BACK_SHEETS, sheets.length))
                }
              >
                Match Fronts ({sheets.length})
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="admin-print-workspace">
        {/* Left panel: filterable card picker with per-card quantity steppers (fronts mode only) */}
        {printMode === "fronts" && (
          <aside className="admin-print-picker admin-print-no-print">
          <div className="admin-print-picker-controls">
            <CardFilterBar
              filters={filters}
              onChange={setFilters}
              showFinishFilter={false}
            />

            <div className="admin-print-picker-actions">
              <Button
                variant="secondary"
                onClick={handleAddOneFiltered}
                disabled={filteredCards.length === 0}
              >
                <ListPlus size={15} />
                {isFiltering
                  ? `Add 1× Filtered (${filteredCards.length})`
                  : `Add 1× All (${filteredCards.length})`}
              </Button>
              <Button
                variant="ghost"
                onClick={handleClearQueue}
                disabled={totalSelectedCards === 0}
              >
                <Trash2 size={15} />
                Clear
              </Button>
            </div>
          </div>

          <div className="admin-print-picker-list" role="list" aria-label="Cards to print">
            {filteredCards.length === 0 ? (
              <EmptyState
                title="No matching cards"
                description="Try adjusting your search or filter selections."
              />
            ) : (
              (() => {
                const renderPickerRow = (card: TCard) => {
                  const count = quantities[card.id] ?? 0;
                  const factionLabel = getFactionLabel(card.faction, factions);
                  const rarityLabel = getRarityLabel(card.rarity, rarities);

                  return (
                    <div
                      key={card.id}
                      role="listitem"
                      className={`admin-print-picker-row${count > 0 ? " admin-print-picker-row--selected" : ""}`}
                    >
                      <div className="admin-print-picker-info">
                        <span className="admin-print-picker-name">{card.name}</span>
                        <span className="admin-print-picker-meta">
                          {factionLabel} · {rarityLabel} · Cost {card.cost}
                        </span>
                      </div>

                      <div className="admin-print-qty-controls">
                        <Button
                          variant="ghost"
                          onClick={() => handleAdjustQuantity(card.id, -1)}
                          disabled={count === 0}
                          aria-label={`Remove one copy of ${card.name}`}
                        >
                          <Minus size={14} />
                        </Button>
                        <span className="admin-print-qty-value">{count}</span>
                        <Button
                          variant="secondary"
                          onClick={() => handleAdjustQuantity(card.id, 1)}
                          disabled={count >= MAX_COPIES_PER_CARD}
                          aria-label={`Add one copy of ${card.name}`}
                        >
                          <Plus size={14} />
                        </Button>
                      </div>
                    </div>
                  );
                };

                if (groupedFilteredCards) {
                  return groupedFilteredCards.map((group) => (
                    <div key={group.key} className="admin-print-picker-group">
                      <div className="admin-print-picker-group-header">
                        <span className="admin-print-picker-group-title">
                          {group.label}
                        </span>
                        <Badge size="sm">{group.items.length}</Badge>
                      </div>
                      {group.items.map(renderPickerRow)}
                    </div>
                  ));
                }

                return filteredCards.map(renderPickerRow);
              })()
            )}
          </div>
        </aside>
        )}

        {/* Right panel: live scaled preview on screen, exact 8.5in x 11in sheets when printed */}
        <section className="admin-print-preview" aria-label="Print sheet preview">
          <div className="admin-print-tip admin-print-no-print">
            <Info size={14} />
            {printMode === "fronts" ? (
              <span>
                In the print dialog, set <strong>Scale: 100%</strong>,{" "}
                <strong>Margins: None</strong>, and enable{" "}
                <strong>Background graphics</strong>. Verify accuracy with the
                1-inch ruler in the left margin.
              </span>
            ) : (
              <span>
                Print with the same settings (<strong>Scale: 100%</strong>,{" "}
                <strong>Margins: None</strong>,{" "}
                <strong>Background graphics</strong>). Because the 3×3 grid is
                centered (0.5&quot; L/R, 0.25&quot; T/B), flip your printed card
                sheet over and feed it back through the printer to align the
                backs.
              </span>
            )}
          </div>

          {printMode === "backs" ? (
            !hasCardBackImage ? (
              <div className="admin-print-empty admin-print-no-print">
                <EmptyState
                  icon={<Layers size={28} />}
                  title="No card back image configured"
                  description="Add a cardBackImage to the card renderer to print card back sheets."
                />
              </div>
            ) : (
              <div className="admin-print-sheets">
                {backSheetIndices.map((pageIndex) => (
                  <div
                    key={`back-sheet-${pageIndex}`}
                    className="admin-print-sheet-wrapper"
                  >
                    <div className="admin-print-sheet-caption admin-print-no-print">
                      Card Backs — Sheet {pageIndex + 1} of {backSheetCount} (
                      {CARDS_PER_SHEET} backs)
                    </div>

                    <div className="admin-print-sheet-frame">
                      <div className="admin-print-sheet">
                        {/* Outer margin crop marks matching the front sheet cut lines */}
                        {CROP_MARK_ITEMS.map((mark) => (
                          <span
                            key={mark.id}
                            className={mark.className}
                            aria-hidden="true"
                          />
                        ))}

                        {/* Vertical 1-inch calibration ruler in the 0.5in left margin */}
                        <div
                          className="admin-print-ruler"
                          aria-label="1 inch calibration ruler"
                        >
                          <span className="admin-print-ruler-bar" />
                          <span className="admin-print-ruler-label">1 in</span>
                        </div>

                        {/* Subtle page label in the 0.5in right margin */}
                        <div className="admin-print-page-label" aria-hidden="true">
                          Back · {pageIndex + 1} / {backSheetCount}
                        </div>

                        {/* Centered 3x3 edge-to-edge card back grid (7.5in x 10.5in) */}
                        <div className="admin-print-grid">
                          {BACK_SLOT_INDICES.map((slotIndex) => (
                            <div
                              key={slotIndex}
                              className="admin-print-card-slot"
                            >
                              <img
                                src={cardRenderer.cardBackImage}
                                alt="Card back"
                                className="admin-print-card-back-image"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : sheets.length === 0 ? (
            <div className="admin-print-empty admin-print-no-print">
              <EmptyState
                icon={<Printer size={28} />}
                title="No cards queued for printing"
                description="Use the + buttons on the left or click Add 1× to build your 8.5&quot; × 11&quot; print sheets."
              />
            </div>
          ) : (
            <div className="admin-print-sheets">
              {sheets.map((sheetCards, pageIndex) => (
                <div
                  key={`sheet-${pageIndex}`}
                  className="admin-print-sheet-wrapper"
                >
                  <div className="admin-print-sheet-caption admin-print-no-print">
                    Sheet {pageIndex + 1} of {sheets.length} ({sheetCards.length}/
                    {CARDS_PER_SHEET} cards)
                  </div>

                  <div className="admin-print-sheet-frame">
                    <div className="admin-print-sheet">
                      {/* Outer margin crop marks for 8 straight cuts per sheet */}
                      {CROP_MARK_ITEMS.map((mark) => (
                        <span
                          key={mark.id}
                          className={mark.className}
                          aria-hidden="true"
                        />
                      ))}

                      {/* Vertical 1-inch calibration ruler in the 0.5in left margin */}
                      <div
                        className="admin-print-ruler"
                        aria-label="1 inch calibration ruler"
                      >
                        <span className="admin-print-ruler-bar" />
                        <span className="admin-print-ruler-label">1 in</span>
                      </div>

                      {/* Subtle page label in the 0.5in right margin */}
                      <div className="admin-print-page-label" aria-hidden="true">
                        {pageIndex + 1} / {sheets.length}
                      </div>

                      {/* Centered 3x3 edge-to-edge card grid (7.5in x 10.5in) */}
                      <div className="admin-print-grid">
                        {sheetCards.map((entry) => (
                          <div
                            key={entry.key}
                            className="admin-print-card-slot"
                          >
                            <div className="admin-print-card-face">
                              {cardRenderer.renderCardFace({
                                card: entry.card,
                                variant: "standard",
                                imageSrc: entry.card.image,
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
