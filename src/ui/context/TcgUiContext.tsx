import React, { createContext, useContext, useMemo } from "react";
import type {
  BaseCollectibleCard,
  FactionDescriptor,
  RarityDescriptor,
} from "../../types/card";
import type { CardFilterSchema } from "../lib/cardFilterEngine";
import type { CardRendererAdapter } from "../types/cardRenderer";

/**
 * Lightweight UI context value shared by card-rendering primitives
 * (ScaledCardFace, CardViewer3D, CardGrid, CardGridTile, CardFilterBar, etc.).
 */
export interface TcgUiContextValue<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  cardRenderer: CardRendererAdapter<TCard>;
  factions?: readonly FactionDescriptor[];
  rarities?: readonly RarityDescriptor[];
  /** Declarative card filter schema used by CardFilterBar and card filtering views. */
  filterSchema?: CardFilterSchema<TCard>;
}

export interface TcgUiProviderProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> extends TcgUiContextValue<TCard> {
  children: React.ReactNode;
}

// Stored using the base card type internally; typed accessors cast back to the caller's TCard
const TcgUiContext = createContext<TcgUiContextValue | null>(null);

/**
 * Lightweight provider supplying `cardRenderer` (and optional `factions`, `rarities`,
 * `filterSchema`) for any app that renders cards without needing accounts, API, or routing.
 */
export function TcgUiProvider<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>({
  cardRenderer,
  factions,
  rarities,
  filterSchema,
  children,
}: TcgUiProviderProps<TCard>): React.ReactElement {
  const value = useMemo<TcgUiContextValue>(
    () => ({
      cardRenderer: cardRenderer as unknown as CardRendererAdapter,
      factions,
      rarities,
      filterSchema: filterSchema as unknown as CardFilterSchema | undefined,
    }),
    [cardRenderer, factions, rarities, filterSchema],
  );

  return (
    <TcgUiContext.Provider value={value}>{children}</TcgUiContext.Provider>
  );
}

/**
 * Returns the active `TcgUiContextValue` if inside a `TcgUiProvider`, or `null` otherwise.
 */
export function useOptionalTcgUi<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>(): TcgUiContextValue<TCard> | null {
  return useContext(TcgUiContext) as TcgUiContextValue<TCard> | null;
}

/**
 * Returns the active `TcgUiContextValue`, throwing if called outside `<TcgUiProvider>`.
 */
export function useTcgUi<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>(): TcgUiContextValue<TCard> {
  const ctx = useOptionalTcgUi<TCard>();
  if (!ctx) {
    throw new Error("useTcgUi must be used within a <TcgUiProvider>.");
  }
  return ctx;
}
