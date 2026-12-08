import React from "react";
import { Badge, Card } from "@zephren/common/ui";
import type {
  BaseCollectibleCard,
  CardHoloMaskMode,
  CardVariant,
  HoloShaderId,
} from "../../../types/card";
import { useOptionalTcgUi } from "../../context/TcgUiContext";
import {
  CARD_GRID_SCALED_SIZE,
  type CardGridSize,
} from "../../lib/useCardGridSize";
import type { CardRendererAdapter } from "../../types/cardRenderer";
import { useCardGridSizeContext } from "../CardGrid/cardGridSizeContext";
import { ScaledCardFace } from "../ScaledCardFace/ScaledCardFace";
import "./CardGridTile.css";

export interface CardGridTileProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  card: TCard;
  /** Optional art layout variant for this tile (defaults to "standard"). */
  variant?: CardVariant;
  /** Optional display size preset override (defaults to the enclosing <CardGrid /> size). */
  cardSize?: CardGridSize;
  /** Optional holo shader to bake for 2D grid display. */
  holoShader?: HoloShaderId;
  /** Optional holo mask region paired with `holoShader`. */
  holoMask?: CardHoloMaskMode;
  /** Highlights the tile border as currently selected. */
  selected?: boolean;
  /** Mutes the tile (e.g. unowned inventory cards or exhausted deck copies). */
  dimmed?: boolean;
  /** Enables interactive hover/focus styling and click/keyboard handlers. */
  interactive?: boolean;
  /** Defers mounting the card face, artwork, and holo snapshot until scrolled into view. */
  lazy?: boolean;
  /** Shows the readable rules-only overlay when hovering over the card preview. */
  showRulesOnHover?: boolean;
  /** Shows default name + type/rarity badges when `footer` is not provided. */
  showDefaultFooter?: boolean;
  /** Custom footer rendered below the card preview. */
  footer?: React.ReactNode;
  /** Optional renderer override when not using an enclosing <TcgUiProvider>. */
  cardRenderer?: CardRendererAdapter<TCard>;
  ariaLabel?: string;
  className?: string;
  onClick?: () => void;
}

/**
 * Shared grid tile container for displaying a TCG card using <ScaledCardFace size="grid" />,
 * an optional hover overlay with readable card rules/stats (supplied by `CardRendererAdapter`),
 * and a standardized footer slot.
 */
export function CardGridTile<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>({
  card,
  variant = "standard",
  cardSize,
  holoShader,
  holoMask,
  selected = false,
  dimmed = false,
  interactive,
  lazy = true,
  showRulesOnHover = true,
  showDefaultFooter = true,
  footer,
  cardRenderer,
  ariaLabel,
  className = "",
  onClick,
}: CardGridTileProps<TCard>): React.ReactElement {
  const uiCtx = useOptionalTcgUi<TCard>();
  const resolvedRenderer = cardRenderer ?? uiCtx?.cardRenderer;
  const gridSizeContext = useCardGridSizeContext();
  const resolvedCardSize = cardSize ?? gridSizeContext;
  const scaledCardSize = CARD_GRID_SCALED_SIZE[resolvedCardSize];
  const isInteractive = interactive ?? Boolean(onClick);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!onClick || !isInteractive) {
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onClick();
    }
  };

  return (
    <Card
      interactive={isInteractive}
      size="sm"
      role="listitem"
      tabIndex={isInteractive ? 0 : undefined}
      aria-label={ariaLabel ?? card.name}
      className={[
        "tcg-card-grid-tile",
        `tcg-card-grid-tile--${resolvedCardSize}`,
        isInteractive ? "tcg-card-grid-tile--interactive" : "",
        selected ? "tcg-card-grid-tile--selected" : "",
        dimmed ? "tcg-card-grid-tile--dimmed" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      onClick={isInteractive ? onClick : undefined}
      onKeyDown={isInteractive && onClick ? handleKeyDown : undefined}
    >
      <div className="tcg-card-grid-tile-preview">
        <ScaledCardFace
          card={card}
          variant={variant}
          holoShader={holoShader}
          holoMask={holoMask}
          size={scaledCardSize}
          lazy={lazy}
          cardRenderer={resolvedRenderer}
        />
        {showRulesOnHover && resolvedRenderer?.renderRulesOverlay?.(card)}
      </div>

      {footer !== undefined
        ? footer
        : showDefaultFooter && (
            <div className="tcg-card-grid-tile-meta">
              <div className="tcg-card-grid-tile-title-row">
                <span className="tcg-card-grid-tile-name">{card.name}</span>
              </div>
              <div className="tcg-card-grid-tile-badges">
                <Badge size="sm">{card.type}</Badge>
                <Badge size="sm">{card.rarity}</Badge>
              </div>
            </div>
          )}
    </Card>
  );
}
