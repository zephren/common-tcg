import React from "react";
import { LayoutGrid } from "lucide-react";
import { Badge, PageHeader } from "@zephren/common/ui";
import type { BaseCollectibleCard } from "../../../types/card";
import {
  hasActiveCardFilters,
  type CardFilterState,
} from "../../lib/cardFilterEngine";
import { CardFilterBar } from "../../components/CardFilterBar/CardFilterBar";
import { CardGrid } from "../../components/CardGrid/CardGrid";
import "./AdminCardGridView.css";

export interface AdminCardGridViewProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  cards: readonly TCard[];
  totalCardCount: number;
  filters: CardFilterState;
  selectedCardId: string;
  onFiltersChange: (next: CardFilterState) => void;
  onInspectCard: (cardId: string) => void;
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
}: AdminCardGridViewProps<TCard>): React.ReactElement {
  const isFiltering = hasActiveCardFilters(filters);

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
        />

        <CardGrid
          cards={cards}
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
