import React, { createContext, useContext, useMemo } from "react";
import type { ModalService } from "@zephren/common/ui";
import type { TcgApiClient } from "../../api/tcgApiClient";
import type {
  BaseCollectibleCard,
  FactionDescriptor,
  RarityDescriptor,
} from "../../types/card";
import type { DeckDefinition, DeckValidationRules } from "../../types/deck";
import type { BoosterPackConfig } from "../../types/pack";
import type { CardFilterSchema } from "../lib/cardFilterEngine";
import type { CardRendererAdapter } from "../types/cardRenderer";
import { TcgUiProvider } from "./TcgUiContext";

/**
 * Route path builders injected into full player/admin views so navigation
 * never hardcodes app-specific URL prefixes.
 */
export interface TcgAppRoutes {
  play?: string;
  match?: (roomId: string) => string;
  decks?: string;
  deckBuilder?: (deckId: string) => string;
  packs?: string;
  inventory?: string;
  adminCards?: string;
  adminCardViewer?: (cardId: string) => string;
  adminStats?: string;
  adminPrint?: string;
}

/**
 * Declarative card-type count bucket displayed in the Deck Builder summary strip.
 */
export interface TcgAppCardTypeBucket<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  id: string;
  label: string;
  matches: (card: TCard) => boolean;
}

/**
 * Declarative cost-curve bar bucket displayed in the Deck Builder cost chart.
 */
export interface TcgAppCostCurveBucket<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  id?: string;
  label: string;
  matches: (card: TCard) => boolean;
}

/**
 * Declarative booster pack section grouping used in the Booster Packs view.
 */
export interface TcgAppPackCategorySection {
  id?: string;
  category: string;
  title: string;
  subtitle?: string;
  description?: string;
}

/**
 * Full application configuration passed to `<TcgAppProvider>`.
 */
export interface TcgAppConfig<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  cardRenderer: CardRendererAdapter<TCard>;
  factions?: readonly FactionDescriptor[];
  rarities?: readonly RarityDescriptor[];
  filterSchema?: CardFilterSchema<TCard>;
  /** Full collectible card catalog for the current game. */
  cards?: readonly TCard[];
  /** Optional pre-indexed map of cards by ID (derived automatically from `cards` if omitted). */
  cardsById?: ReadonlyMap<string, TCard>;
  /** Starter deck presets available in lobby/deck views. */
  starterDecks?: readonly DeckDefinition[];
  /** Default preset deck IDs used for quick match / bot creation (indexed by seat). */
  defaultMatchDeckIds?: readonly string[];
  /** Minimum players required to start a match room (default: 2). */
  minPlayers?: number;
  /** Maximum players allowed in a match room (default: 2). */
  maxPlayers?: number;
  /** Constructed deck validation rules. */
  deckRules?: DeckValidationRules<string, TCard>;
  /** App-scoped ModalService instance from `@zephren/common/ui`. */
  modalService?: ModalService;
  /** Injected TCG API client instance. */
  apiClient?: TcgApiClient;
  /** Route map for in-app navigation. */
  routes?: TcgAppRoutes;
  /** Declarative card-type breakdown buckets for deck views. */
  cardTypeBuckets?: readonly TcgAppCardTypeBucket<TCard>[];
  /** Declarative cost curve buckets for deck views. */
  costCurveBuckets?: readonly TcgAppCostCurveBucket<TCard>[];
  /** Declarative pack category sections for booster pack views. */
  packCategorySections?: readonly TcgAppPackCategorySection[];
  /** Optional icon renderer for booster pack cards. */
  renderPackIcon?: (
    pack: BoosterPackConfig<string, string, string>,
  ) => React.ReactNode;
}

export interface TcgAppContextValue<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> extends TcgAppConfig<TCard> {
  cards: readonly TCard[];
  cardsById: ReadonlyMap<string, TCard>;
  getCardById: (cardId: string) => TCard | undefined;
}

export interface TcgAppProviderProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  config: TcgAppConfig<TCard>;
  children: React.ReactNode;
}

const TcgAppContext = createContext<TcgAppContextValue | null>(null);

/**
 * Full application provider composing `<TcgUiProvider>` with game catalog,
 * deck rules, modalService, API client, and route configuration for player/admin views.
 */
export function TcgAppProvider<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>({ config, children }: TcgAppProviderProps<TCard>): React.ReactElement {
  const value = useMemo<TcgAppContextValue>(() => {
    const cards = (config.cards ?? []) as readonly BaseCollectibleCard[];
    const cardsById: ReadonlyMap<string, BaseCollectibleCard> =
      (config.cardsById as ReadonlyMap<string, BaseCollectibleCard> | undefined) ??
      new Map(cards.map((card) => [card.id, card]));

    return {
      ...(config as unknown as TcgAppConfig),
      cards,
      cardsById,
      getCardById: (cardId: string) => cardsById.get(cardId),
    };
  }, [config]);

  return (
    <TcgUiProvider
      cardRenderer={config.cardRenderer}
      factions={config.factions}
      rarities={config.rarities}
      filterSchema={config.filterSchema}
    >
      <TcgAppContext.Provider value={value}>{children}</TcgAppContext.Provider>
    </TcgUiProvider>
  );
}

/**
 * Returns the active `TcgAppContextValue` if inside a `TcgAppProvider`, or `null` otherwise.
 */
export function useOptionalTcgApp<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>(): TcgAppContextValue<TCard> | null {
  return useContext(TcgAppContext) as TcgAppContextValue<TCard> | null;
}

/**
 * Returns the active `TcgAppContextValue`, throwing if called outside `<TcgAppProvider>`.
 */
export function useTcgApp<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>(): TcgAppContextValue<TCard> {
  const ctx = useOptionalTcgApp<TCard>();
  if (!ctx) {
    throw new Error("useTcgApp must be used within a <TcgAppProvider>.");
  }
  return ctx;
}
