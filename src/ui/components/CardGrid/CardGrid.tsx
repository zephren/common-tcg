import React from "react";
import { LayoutGrid } from "lucide-react";
import { EmptyState } from "@zephren/common/ui";
import type { BaseCollectibleCard } from "../../../types/card";
import type { CardRendererAdapter } from "../../types/cardRenderer";
import { CardGridTile } from "../CardGridTile/CardGridTile";
import "./CardGrid.css";

export interface CardGridProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  /** Convenience list of cards rendered as default <CardGridTile /> items. */
  cards?: readonly TCard[];
  /** Custom <CardGridTile /> children when callers need per-copy finishes or actions. */
  children?: React.ReactNode;
  selectedCardId?: string;
  onSelectCard?: (cardId: string) => void;
  showMeta?: boolean;
  renderCardFooter?: (card: TCard) => React.ReactNode;
  /** Defers mounting each card's face and artwork until scrolled into view. */
  lazy?: boolean;
  /** Shows the readable rules-only overlay on card preview hover. */
  showRulesOnHover?: boolean;
  /** Optional renderer override when not using an enclosing <TcgUiProvider>. */
  cardRenderer?: CardRendererAdapter<TCard>;
  emptyTitle?: string;
  emptyDescription?: string;
  ariaLabel?: string;
  className?: string;
}

/**
 * Shared responsive grid for TCG cards. Supports either passing a `cards` array
 * (automatically rendered as <CardGridTile /> items) or composing custom
 * <CardGridTile /> children directly.
 */
export function CardGrid<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>({
  cards,
  children,
  selectedCardId,
  onSelectCard,
  showMeta = true,
  renderCardFooter,
  lazy = true,
  showRulesOnHover = true,
  cardRenderer,
  emptyTitle = "No cards found",
  emptyDescription,
  ariaLabel = "Cards",
  className = "",
}: CardGridProps<TCard>): React.ReactElement {
  const hasChildren = children !== undefined;

  if (!hasChildren && (!cards || cards.length === 0)) {
    return (
      <EmptyState
        icon={<LayoutGrid size={28} />}
        title={emptyTitle}
        description={emptyDescription}
        className={className}
      />
    );
  }

  return (
    <div
      className={`tcg-card-grid ${className}`.trim()}
      role="list"
      aria-label={ariaLabel}
    >
      {hasChildren
        ? children
        : cards?.map((card) => (
            <CardGridTile
              key={card.id}
              card={card}
              selected={card.id === selectedCardId}
              interactive={Boolean(onSelectCard)}
              ariaLabel={onSelectCard ? `Select ${card.name}` : card.name}
              onClick={onSelectCard ? () => onSelectCard(card.id) : undefined}
              lazy={lazy}
              showRulesOnHover={showRulesOnHover}
              showDefaultFooter={showMeta}
              footer={renderCardFooter ? renderCardFooter(card) : undefined}
              cardRenderer={cardRenderer}
            />
          ))}
    </div>
  );
}
