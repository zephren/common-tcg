import React from "react";
import { LayoutGrid } from "lucide-react";
import { Badge, EmptyState } from "@zephren/common/ui";
import type { BaseCollectibleCard, CardVariant } from "../../../types/card";
import type { CardItemGroup } from "../../lib/cardFilterEngine";
import {
  DEFAULT_CARD_GRID_SIZE,
  type CardGridSize,
} from "../../lib/useCardGridSize";
import type { CardRendererAdapter } from "../../types/cardRenderer";
import { CardGridTile } from "../CardGridTile/CardGridTile";
import { CardGridSizeContext } from "./cardGridSizeContext";
import "./CardGrid.css";

/**
 * Custom grouped section for callers composing their own <CardGridTile /> children.
 */
export interface CardGridSection {
  key: string;
  label: string;
  count: number;
  children: React.ReactNode;
}

export interface CardGridProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  /** Convenience list of cards rendered as default <CardGridTile /> items. */
  cards?: readonly TCard[];
  /** Grouped card sections rendered with headers in convenience `cards` mode. */
  groups?: readonly CardItemGroup<TCard>[];
  /** Custom grouped sections for callers supplying their own <CardGridTile /> children. */
  sections?: readonly CardGridSection[];
  /** Art layout variant applied to cards rendered via the `cards` or `groups` prop (defaults to "standard"). */
  variant?: CardVariant;
  /** Display size preset for tiles in the grid (defaults to "md"). */
  cardSize?: CardGridSize;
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
 * Shared responsive grid for TCG cards. Supports flat or grouped layouts via
 * `cards` / `groups` (automatically rendered as <CardGridTile /> items) or
 * custom `children` / `sections`.
 */
export function CardGrid<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>({
  cards,
  groups,
  sections,
  variant = "standard",
  cardSize = DEFAULT_CARD_GRID_SIZE,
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
  const renderCardTile = (card: TCard) => (
    <CardGridTile
      key={card.id}
      card={card}
      variant={variant}
      cardSize={cardSize}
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
  );

  // Resolve grouped sections when either custom `sections` or convenience `groups` are supplied
  const resolvedSections: readonly CardGridSection[] | undefined =
    sections ??
    groups?.map((group) => ({
      key: group.key,
      label: group.label,
      count: group.items.length,
      children: group.items.map(renderCardTile),
    }));

  if (resolvedSections !== undefined) {
    if (resolvedSections.length === 0) {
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
      <CardGridSizeContext.Provider value={cardSize}>
        <div
          className={`tcg-card-grid-sections ${className}`.trim()}
          aria-label={ariaLabel}
        >
          {resolvedSections.map((section) => (
            <section
              key={section.key}
              className="tcg-card-grid-section"
              aria-label={section.label}
            >
              <div className="tcg-card-grid-section-header">
                <h3 className="tcg-card-grid-section-title">{section.label}</h3>
                <Badge size="sm">{section.count}</Badge>
              </div>
              <div
                className={`tcg-card-grid tcg-card-grid--${cardSize}`}
                role="list"
                aria-label={section.label}
              >
                {section.children}
              </div>
            </section>
          ))}
        </div>
      </CardGridSizeContext.Provider>
    );
  }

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
    <CardGridSizeContext.Provider value={cardSize}>
      <div
        className={`tcg-card-grid tcg-card-grid--${cardSize} ${className}`.trim()}
        role="list"
        aria-label={ariaLabel}
      >
        {hasChildren ? children : cards?.map(renderCardTile)}
      </div>
    </CardGridSizeContext.Provider>
  );
}
