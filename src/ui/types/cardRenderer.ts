import type React from "react";
import type { BaseCollectibleCard, CardVariant } from "../../types/card";
import type { BoosterPackConfig } from "../../types/pack";
import type { CardLayoutRect, CardLayoutRects } from "../../shaders/cardLayout";

export type { CardLayoutRect, CardLayoutRects };

/**
 * Props passed to a game's card face renderer when rendering either live 2D DOM
 * or static SVG-rasterized 3D textures.
 */
export interface CardFaceRenderProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  card: TCard;
  variant: CardVariant;
  /** Present when rendering live 2D DOM; omitted when rasterizing the HTML overlay for Three.js. */
  imageSrc?: string;
}

/**
 * Game-specific rendering adapter injected via `TcgUiProvider` (or per-component props)
 * so `@zephren/common-tcg` can render 2D/3D cards, hover overlays, and 3D booster pouches
 * without coupling to any specific game's card layout or factions.
 */
export interface CardRendererAdapter<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  /** Optional stable identifier used to namespace texture & snapshot caches. */
  id?: string;
  /** Renders the 750x1050 card face markup for a given card and variant. */
  renderCardFace: (props: CardFaceRenderProps<TCard>) => React.ReactNode;
  /** Raw CSS string embedded into SVG <foreignObject> when rasterizing 3D card textures. */
  cardFaceCss: string;
  /** Resolved image URL for the card back face. */
  cardBackImage: string;
  /** Optional overrides for the 750x1050 art window, frame, and rules box pixel rects. */
  layoutRects?: Partial<CardLayoutRects>;
  /** Optional hover rules overlay rendered inside <CardGridTile />. */
  renderRulesOverlay?: (card: TCard) => React.ReactNode;
  /** Optional canvas painter for game-specific booster pack emblems on 3D foil pouches. */
  drawPackEmblem?: (
    ctx: CanvasRenderingContext2D,
    pack: BoosterPackConfig<string, string, string>,
    cx: number,
    cy: number,
    radius: number,
  ) => void;
}
