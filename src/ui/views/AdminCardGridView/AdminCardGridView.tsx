import React, { useMemo, useState } from "react";
import { LayoutGrid } from "lucide-react";
import { Badge, PageHeader, Toggle } from "@zephren/common/ui";
import type { BaseCollectibleCard, CardVariant } from "../../../types/card";
import { useOptionalTcgUi } from "../../context/TcgUiContext";
import {
  groupCardItems,
  hasActiveCardFilters,
  sortCardItems,
  type CardFilterSchema,
  type CardFilterState,
} from "../../lib/cardFilterEngine";
import {
  useCardGridSize,
  type CardGridSize,
} from "../../lib/useCardGridSize";
import { CardFilterBar } from "../../components/CardFilterBar/CardFilterBar";
import { CardGrid } from "../../components/CardGrid/CardGrid";
import { CardGridSizeSelector } from "../../components/CardGridSizeSelector/CardGridSizeSelector";
import "./AdminCardGridView.css";

const ADMIN_CARD_GRID_SIZE_STORAGE_KEY = "tcg-card-grid-size:admin-all-cards";

export interface AdminCardGridViewProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  cards: readonly TCard[];
  totalCardCount: number;
  filters: CardFilterState;
  selectedCardId: string;
  onFiltersChange: (next: CardFilterState) => void;
  onInspectCard: (cardId: string) => void;
  /** Optional controlled art layout variant ("standard" partial art or "full-art"). */
  cardVariant?: CardVariant;
  /** Optional callback when toggling between partial art and full art. */
  onCardVariantChange?: (next: CardVariant) => void;
  /** Optional controlled grid card size preset. */
  cardSize?: CardGridSize;
  /** Optional callback when changing the grid card size preset. */
  onCardSizeChange?: (next: CardGridSize) => void;
}

/**
 * Admin view displaying all configured TCG cards using the shared <CardGrid />
 * and <CardFilterBar />. Clicking any card opens it in the 3D viewer.
 */
export function AdminCardGridView<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>({
  cards,
  totalCardCount,
  filters,
  selectedCardId,
  onFiltersChange,
  onInspectCard,
  cardVariant,
  onCardVariantChange,
  cardSize,
  onCardSizeChange,
}: AdminCardGridViewProps<TCard>): React.ReactElement {
  const uiCtx = useOptionalTcgUi<TCard>();
  const filterSchema = uiCtx?.filterSchema as
    | CardFilterSchema<TCard>
    | undefined;
  const [uncontrolledVariant, setUncontrolledVariant] =
    useState<CardVariant>("standard");
  const [storedCardSize, setStoredCardSize] = useCardGridSize(
    ADMIN_CARD_GRID_SIZE_STORAGE_KEY,
  );
  const activeVariant = cardVariant ?? uncontrolledVariant;
  const activeCardSize = cardSize ?? storedCardSize;
  const isFiltering = hasActiveCardFilters(filters);

  // Apply any active sort pills and optional section grouping from the shared filter schema
  const sortedCards = useMemo(() => {
    if (!filterSchema) return cards;
    return sortCardItems(cards, (card) => card, filters, filterSchema);
  }, [cards, filters, filterSchema]);

  const cardGroups = useMemo(() => {
    if (!filterSchema) return null;
    return groupCardItems(sortedCards, (card) => card, filters, filterSchema);
  }, [sortedCards, filters, filterSchema]);

  const handleCardSizeChange = (next: CardGridSize) => {
    if (onCardSizeChange) {
      onCardSizeChange(next);
    } else {
      setStoredCardSize(next);
    }
  };

  // Switch between partial ("standard") art and full-bleed ("full-art") card faces
  const handleToggleFullArt = (checked: boolean) => {
    const nextVariant: CardVariant = checked ? "full-art" : "standard";
    if (onCardVariantChange) {
      onCardVariantChange(nextVariant);
    } else {
      setUncontrolledVariant(nextVariant);
    }
  };

  return (
    <div className="admin-grid-view">
      <PageHeader
        className="admin-view-header"
        icon={<LayoutGrid size={20} />}
        title="All Cards"
        description="Browse every configured card. Select any card to inspect it in 3D."
        actions={
          <Badge size="sm">
            {isFiltering
              ? `${cards.length} of ${totalCardCount} cards`
              : `${totalCardCount} cards`}
          </Badge>
        }
      />

      <div className="admin-grid-scroll">
        <CardFilterBar
          filters={filters}
          onChange={onFiltersChange}
          showFinishFilter={false}
          trailing={
            <>
              <CardGridSizeSelector
                value={activeCardSize}
                onChange={handleCardSizeChange}
              />
              <Toggle
                id="admin-card-grid-full-art"
                label="Full Art"
                checked={activeVariant === "full-art"}
                onChange={handleToggleFullArt}
              />
            </>
          }
        />

        <CardGrid
          cards={sortedCards}
          groups={cardGroups ?? undefined}
          variant={activeVariant}
          cardSize={activeCardSize}
          selectedCardId={selectedCardId}
          onSelectCard={onInspectCard}
          emptyDescription={
            isFiltering
              ? "Try adjusting your search or filter selections."
              : undefined
          }
          ariaLabel="All cards"
        />
      </div>
    </div>
  );
}
