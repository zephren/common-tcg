import { useCallback, useState } from "react";
import type { ScaledCardSize } from "../components/ScaledCardFace/ScaledCardFace";

/** Supported display size presets for cards rendered inside <CardGrid />. */
export type CardGridSize = "sm" | "md" | "lg" | "xl";

export interface CardGridSizeOption {
  value: CardGridSize;
  label: string;
  ariaLabel: string;
  scaledCardSize: ScaledCardSize;
}

/** Ordered list of grid card size presets used by <CardGridSizeSelector />. */
export const CARD_GRID_SIZE_OPTIONS: readonly CardGridSizeOption[] = [
  {
    value: "sm",
    label: "S",
    ariaLabel: "Small cards (150px)",
    scaledCardSize: "grid-sm",
  },
  {
    value: "md",
    label: "M",
    ariaLabel: "Medium cards (225px)",
    scaledCardSize: "grid",
  },
  {
    value: "lg",
    label: "L",
    ariaLabel: "Large cards (300px)",
    scaledCardSize: "preview",
  },
  {
    value: "xl",
    label: "XL",
    ariaLabel: "Extra-large cards (375px)",
    scaledCardSize: "lg",
  },
];

export const DEFAULT_CARD_GRID_SIZE: CardGridSize = "md";

/** Lookup mapping each CardGridSize preset to its corresponding ScaledCardFace size. */
export const CARD_GRID_SCALED_SIZE: Readonly<
  Record<CardGridSize, ScaledCardSize>
> = {
  sm: "grid-sm",
  md: "grid",
  lg: "preview",
  xl: "lg",
};

function isCardGridSize(value: string | null): value is CardGridSize {
  return value === "sm" || value === "md" || value === "lg" || value === "xl";
}

function readStoredGridSize(
  storageKey: string,
  fallback: CardGridSize,
): CardGridSize {
  try {
    const raw = window.localStorage.getItem(storageKey);
    return isCardGridSize(raw) ? raw : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Persists a per-view CardGrid size preset in localStorage so each grid view
 * remembers its preferred card scale across navigation and page reloads.
 */
export function useCardGridSize(
  storageKey: string,
  defaultSize: CardGridSize = DEFAULT_CARD_GRID_SIZE,
): [CardGridSize, (next: CardGridSize) => void] {
  const [size, setSizeState] = useState<CardGridSize>(() =>
    readStoredGridSize(storageKey, defaultSize),
  );

  const setSize = useCallback(
    (next: CardGridSize) => {
      setSizeState(next);
      try {
        window.localStorage.setItem(storageKey, next);
      } catch {
        // Ignore storage write failures (e.g. private browsing quota restrictions)
      }
    },
    [storageKey],
  );

  return [size, setSize];
}
