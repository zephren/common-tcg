import React from "react";
import { Button } from "@zephren/common/ui";
import {
  CARD_GRID_SIZE_OPTIONS,
  type CardGridSize,
} from "../../lib/useCardGridSize";
import "./CardGridSizeSelector.css";

export interface CardGridSizeSelectorProps {
  value: CardGridSize;
  onChange: (next: CardGridSize) => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Compact segmented preset selector (S / M / L / XL) for adjusting card scale
 * in shared <CardGrid /> views.
 */
export const CardGridSizeSelector: React.FC<CardGridSizeSelectorProps> = ({
  value,
  onChange,
  ariaLabel = "Card size",
  className = "",
}) => {
  return (
    <div
      className={`tcg-card-grid-size-selector ${className}`.trim()}
      role="group"
      aria-label={ariaLabel}
    >
      {CARD_GRID_SIZE_OPTIONS.map((option) => {
        const isActive = option.value === value;
        return (
          <Button
            key={option.value}
            type="button"
            variant="ghost"
            size="sm"
            aria-pressed={isActive}
            aria-label={option.ariaLabel}
            title={option.ariaLabel}
            className={`tcg-card-grid-size-option ${isActive ? "tcg-card-grid-size-option--active" : ""}`.trim()}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </Button>
        );
      })}
    </div>
  );
};
