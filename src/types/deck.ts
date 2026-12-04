import type {
  BaseCollectibleCard,
  CardHoloMaskMode,
  CardVariant,
  HoloShaderId,
} from "./card";

/**
 * Single card quantity entry inside a starter or engine decklist.
 */
export interface DeckCardEntry {
  cardId: string;
  quantity: number;
  holoShader?: HoloShaderId;
  holoMask?: CardHoloMaskMode;
  variant?: CardVariant;
}

/**
 * Individual physical card copy inside a custom deck (not grouped by quantity).
 */
export interface DeckCardSlot {
  cardId: string;
  holoShader: HoloShaderId;
  holoMask?: CardHoloMaskMode;
  variant: CardVariant;
}

/**
 * Named deck definition used by starter presets and the match engine.
 */
export interface DeckDefinition<TFaction extends string = string> {
  id: string;
  name: string;
  description: string;
  factions: TFaction[];
  cards: DeckCardEntry[];
}

export interface DeckValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Exact card count or inclusive [minSize, maxSize] bounds for constructed decks.
 */
export type DeckSizeRule =
  | number
  | {
      minSize: number;
      maxSize: number;
    };

/**
 * Declarative constructed deck validation rules supplied by a game configuration.
 */
export interface DeckValidationRules<
  TFaction extends string = string,
  TCard extends BaseCollectibleCard<TFaction, string, string> = BaseCollectibleCard<
    TFaction,
    string,
    string
  >,
> {
  /** Exact card count or inclusive min/max range. */
  deckSize: DeckSizeRule;
  /** Maximum copies allowed per non-unique card name. */
  maxCopiesPerCard: number;
  /** Maximum number of distinct non-neutral factions allowed in a deck. */
  maxFactions: number;
  /** Optional neutral faction identifier excluded from the faction cap. */
  neutralFaction?: TFaction;
  /** Optional game-specific validation callbacks returning human-readable error strings. */
  customRules?: ReadonlyArray<
    (
      deck: DeckDefinition<string>,
      cardRegistry: ReadonlyMap<string, TCard>,
    ) => string[]
  >;
}

/**
 * Account-owned custom deck persisted by the backend and returned by the API.
 */
export interface CustomDeck<TFaction extends string = string> {
  id: string;
  accountId: number;
  name: string;
  description: string;
  factions: TFaction[];
  /** Individual card copies in this deck (one entry per card). */
  cards: DeckCardSlot[];
  validation: DeckValidationResult;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDeckRequest {
  name: string;
  description?: string;
  cards?: DeckCardSlot[];
}

export interface UpdateDeckRequest {
  name?: string;
  description?: string;
  cards?: DeckCardSlot[];
}

export interface DecksListResponse<TFaction extends string = string> {
  decks: CustomDeck<TFaction>[];
}

export interface DeckResponse<TFaction extends string = string> {
  deck: CustomDeck<TFaction>;
}
