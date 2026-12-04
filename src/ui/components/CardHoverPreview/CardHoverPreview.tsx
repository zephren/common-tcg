import React, { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Badge } from "@zephren/common/ui";
import type {
  BaseCollectibleCard,
  CardHoloMaskMode,
  CardVariant,
  HoloShaderId,
} from "../../../types/card";
import type { CardRendererAdapter } from "../../types/cardRenderer";
import { ScaledCardFace } from "../ScaledCardFace/ScaledCardFace";
import "./CardHoverPreview.css";

export interface CardHoverPreviewProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  card: TCard;
  /** Optional art variant override for this specific card copy. */
  variant?: CardVariant;
  /** Optional holo shader override for this specific card copy. */
  holoShader?: HoloShaderId;
  /** Optional holo mask override for this specific card copy. */
  holoMask?: CardHoloMaskMode;
  /** Optional live in-match badges displayed below the enlarged card preview. */
  badges?: string[];
  /** Optional CardRendererAdapter override; defaults to `<TcgUiProvider>`. */
  cardRenderer?: CardRendererAdapter<TCard>;
  children: React.ReactNode;
  className?: string;
}

const VIEWPORT_PADDING = 12;
const TRIGGER_GAP = 12;

/**
 * Wraps a compact card element and shows a larger, viewport-clamped tooltip
 * preview of the full card face in a portal on hover.
 */
export function CardHoverPreview<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>({
  card,
  variant,
  holoShader,
  holoMask,
  badges,
  cardRenderer,
  children,
  className = "",
}: CardHoverPreviewProps<TCard>): React.ReactElement {
  const [isHovered, setIsHovered] = useState(false);
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);

  // Measure the trigger and portal popup to position the preview without clipping off-screen
  useLayoutEffect(() => {
    if (!isHovered) return;

    const positionPopup = () => {
      const trigger = triggerRef.current;
      const popup = popupRef.current;
      if (!trigger || !popup) return;

      const rect = trigger.getBoundingClientRect();
      const popupW = popup.offsetWidth;
      const popupH = popup.offsetHeight;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      // Prefer above the hovered card; fall back to right, left, or below if vertical space is tight
      let top = rect.top - popupH - TRIGGER_GAP;
      let left = rect.left + (rect.width - popupW) / 2;

      if (top < VIEWPORT_PADDING) {
        if (rect.right + TRIGGER_GAP + popupW <= vw - VIEWPORT_PADDING) {
          left = rect.right + TRIGGER_GAP;
          top = rect.top + (rect.height - popupH) / 2;
        } else if (rect.left - TRIGGER_GAP - popupW >= VIEWPORT_PADDING) {
          left = rect.left - TRIGGER_GAP - popupW;
          top = rect.top + (rect.height - popupH) / 2;
        } else {
          top = rect.bottom + TRIGGER_GAP;
        }
      }

      // Clamp to viewport bounds so the preview card is always fully visible
      const clampedLeft = Math.max(
        VIEWPORT_PADDING,
        Math.min(left, vw - popupW - VIEWPORT_PADDING),
      );
      const clampedTop = Math.max(
        VIEWPORT_PADDING,
        Math.min(top, vh - popupH - VIEWPORT_PADDING),
      );

      popup.style.setProperty("--card-preview-x", `${clampedLeft}px`);
      popup.style.setProperty("--card-preview-y", `${clampedTop}px`);
    };

    positionPopup();
    window.addEventListener("scroll", positionPopup, true);
    window.addEventListener("resize", positionPopup);
    return () => {
      window.removeEventListener("scroll", positionPopup, true);
      window.removeEventListener("resize", positionPopup);
    };
  }, [isHovered, card.id]);

  return (
    <div
      ref={triggerRef}
      className={`tcg-card-hover-trigger ${className}`.trim()}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {children}
      {isHovered &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popupRef}
            className="tcg-card-hover-popup"
            role="tooltip"
          >
            <ScaledCardFace
              card={card}
              variant={variant}
              holoShader={holoShader}
              holoMask={holoMask}
              cardRenderer={cardRenderer}
              size="preview"
            />
            {badges && badges.length > 0 && (
              <div className="tcg-card-hover-badges">
                {badges.map((label, idx) => (
                  <Badge key={`${label}-${idx}`} size="sm">
                    {label}
                  </Badge>
                ))}
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
