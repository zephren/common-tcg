import type {
  CardHoloMaskMode,
  CardHoloShaderId,
  CardVariant,
  HoloShaderId,
} from "./card";

export type BoosterPackCategory = "faction" | "special";

/**
 * Configuration for a single card slot inside a booster pack.
 */
export interface PackSlotConfig<TRarity extends string = string> {
  /** Relative probability weights across rarities eligible for this slot. */
  rarityWeights: Partial<Record<TRarity, number>>;
  /** Optional multiplier applied to the pack's base holo chance for this slot. */
  holoChanceMultiplier?: number;
  /** Optional multiplier applied to the pack's base full-art chance for this slot. */
  fullArtChanceMultiplier?: number;
}

/**
 * Full configuration for a booster pack type.
 */
export interface BoosterPackConfig<
  TFaction extends string = string,
  TRarity extends string = string,
  TCategory extends string = BoosterPackCategory,
> {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  category: TCategory;
  /** Restricts the card pool to these factions; omit to include all cards. */
  allowedFactions?: TFaction[];
  /** Ordered slot guarantees for cards rolled from this pack. */
  slots: PackSlotConfig<TRarity>[];
  /** Base probability (0..1) of a rolled card gaining a holo finish by rarity. */
  holoChanceByRarity: Record<TRarity, number>;
  /** Relative probability weights for selecting a specific holo shader when holo hits. */
  holoShaderWeights: Partial<Record<CardHoloShaderId, number>>;
  /** Relative probability weights for selecting a holo mask region on standard-art holo cards. */
  holoMaskWeights?: Partial<Record<CardHoloMaskMode, number>>;
  /** Base probability (0..1) of a rolled card upgrading to full-art by rarity. */
  fullArtChanceByRarity: Record<TRarity, number>;
}

/**
 * Raw card rolled from a booster pack slot before inventory novelty metadata is attached.
 */
export interface RolledPackCard<TRarity extends string = string> {
  cardId: string;
  rarity: TRarity;
  holoShader: HoloShaderId;
  holoMask: CardHoloMaskMode;
  variant: CardVariant;
}

/**
 * Card returned to the player upon opening a pack, annotated with collection novelty.
 */
export interface PulledPackCard<TRarity extends string = string>
  extends RolledPackCard<TRarity> {
  isNewCard: boolean;
  isNewFinish: boolean;
}

/**
 * Persisted record of the daily booster pack opened by an account on a given UTC day.
 */
export interface DailyPackOpeningRecord<TRarity extends string = string> {
  packId: string;
  openedAt: string;
  cards: PulledPackCard<TRarity>[];
}

/**
 * Daily booster pack availability and reset window for the signed-in account.
 */
export interface DailyPackStatus<TRarity extends string = string> {
  canOpenToday: boolean;
  utcDay: string;
  nextResetAt: string;
  lastOpenedToday: DailyPackOpeningRecord<TRarity> | null;
}

export interface BoosterPacksResponse<
  TFaction extends string = string,
  TRarity extends string = string,
  TCategory extends string = BoosterPackCategory,
> {
  packs: BoosterPackConfig<TFaction, TRarity, TCategory>[];
  dailyStatus: DailyPackStatus<TRarity> | null;
}

export interface OpenPackRequest {
  packId: string;
}

export interface OpenPackResponse<TRarity extends string = string> {
  packId: string;
  openedAt: string;
  utcDay: string;
  nextResetAt: string;
  cards: PulledPackCard<TRarity>[];
  dailyStatus: DailyPackStatus<TRarity>;
}
