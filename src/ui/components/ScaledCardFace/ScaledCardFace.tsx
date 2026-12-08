import React, { useEffect, useState } from "react";
import type {
  BaseCollectibleCard,
  CardHoloMaskMode,
  CardVariant,
  HoloShaderId,
} from "../../../types/card";
import { useOptionalTcgUi } from "../../context/TcgUiContext";
import {
  getCachedCardHoloSnapshot,
  renderCardHoloSnapshot,
} from "../../lib/cardHoloSnapshotRenderer";
import { getCardRendererCacheId } from "../../lib/cardTextureRenderer";
import { useInView } from "../../lib/useInView";
import type { CardRendererAdapter } from "../../types/cardRenderer";
import "./ScaledCardFace.css";

export type ScaledCardSize =
  | "xs"
  | "sm"
  | "md"
  | "grid-sm"
  | "grid"
  | "preview"
  | "lg";

export interface ScaledCardFaceProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  card: TCard;
  /** Preset display scale maintaining the exact 5:7 TCG card aspect ratio. */
  size: ScaledCardSize;
  /** Optional art layout variant override for a specific collected copy. */
  variant?: CardVariant;
  /** Optional holo shader to bake once into a static snapshot for 2D display. */
  holoShader?: HoloShaderId;
  /** Optional holo mask region paired with `holoShader`. */
  holoMask?: CardHoloMaskMode;
  /** Defers mounting the card face, artwork, and holo snapshot until scrolled into view. */
  lazy?: boolean;
  /** Optional renderer override when not using an enclosing <TcgUiProvider>. */
  cardRenderer?: CardRendererAdapter<TCard>;
  className?: string;
}

/**
 * Renders the full 750x1050 card face scaled cleanly down to a compact
 * display size using CSS transforms (no inline styles). When an active holo
 * shader is provided, bakes a cached one-shot WebGL snapshot and swaps it in.
 */
export function ScaledCardFace<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>({
  card,
  size,
  variant,
  holoShader,
  holoMask,
  lazy = false,
  cardRenderer,
  className = "",
}: ScaledCardFaceProps<TCard>): React.ReactElement {
  const uiCtx = useOptionalTcgUi<TCard>();
  const resolvedRenderer = cardRenderer ?? uiCtx?.cardRenderer;
  if (!resolvedRenderer) {
    throw new Error(
      "ScaledCardFace requires a `cardRenderer` prop or an enclosing <TcgUiProvider>.",
    );
  }

  const { ref: containerRef, isInView } = useInView<HTMLDivElement>({
    enabled: lazy,
  });
  const resolvedVariant = variant ?? "standard";
  const activeShader =
    holoShader && holoShader !== "none" ? holoShader : undefined;

  const cachedUrl = getCachedCardHoloSnapshot(
    card.id,
    resolvedVariant,
    activeShader,
    resolvedRenderer,
    holoMask,
  );
  const [bakedEntry, setBakedEntry] = useState<{
    key: string;
    url: string;
  } | null>(null);

  const rendererKey = getCardRendererCacheId(resolvedRenderer);
  const requestKey = activeShader
    ? `${rendererKey}::${card.id}::${resolvedVariant}::${activeShader}::${holoMask ?? ""}`
    : "";

  useEffect(() => {
    // Wait until the card is in view before fetching art and baking WebGL holo snapshots
    if (!isInView || !activeShader || cachedUrl) {
      return;
    }

    let cancelled = false;
    renderCardHoloSnapshot(
      card,
      resolvedVariant,
      activeShader,
      resolvedRenderer,
      holoMask,
    )
      .then((url) => {
        if (!cancelled) {
          setBakedEntry({ key: requestKey, url });
        }
      })
      .catch((err) => {
        // Keep the HTML/CSS card face fallback visible if offscreen WebGL is unavailable
        console.error("Failed to bake static holo card snapshot:", err);
      });

    return () => {
      cancelled = true;
    };
  }, [
    isInView,
    card,
    resolvedVariant,
    activeShader,
    resolvedRenderer,
    holoMask,
    cachedUrl,
    requestKey,
  ]);

  const snapshotUrl =
    cachedUrl ?? (bakedEntry?.key === requestKey ? bakedEntry.url : null);

  return (
    <div
      ref={containerRef}
      className={`tcg-scaled-card tcg-scaled-card--${size} ${className}`.trim()}
    >
      {!isInView ? null : snapshotUrl ? (
        <img
          className="tcg-scaled-card-holo-snapshot"
          src={snapshotUrl}
          alt={card.name}
          loading="lazy"
          decoding="async"
          draggable={false}
        />
      ) : (
        <div className="tcg-scaled-card-inner">
          {resolvedRenderer.renderCardFace({
            card,
            variant: resolvedVariant,
            imageSrc: card.image,
          })}
        </div>
      )}
    </div>
  );
}
