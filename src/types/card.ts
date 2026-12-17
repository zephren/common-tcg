import type { CardBehavior } from "@zephren/tcg-engine";

/**
 * Visual layout variant for a collectible TCG card.
 * - "standard": Top ~2/3 framed art window with a bordered bottom 1/3 info box.
 * - "full-art": Full-bleed artwork behind all card elements with no opaque info box.
 */
export type CardVariant = "standard" | "full-art";

/**
 * Available card layout variants for live inspection and filtering controls.
 */
export const CARD_VARIANT_OPTIONS: Array<{ value: CardVariant; label: string }> = [
  { value: "standard", label: "Standard (2/3 Art)" },
  { value: "full-art", label: "Full Art" },
];

/**
 * Ordered list of collectible holo shader identifiers (excluding matte "none").
 */
export const CARD_HOLO_SHADER_IDS = [
  "silver",
  "etched",
  "cosmos",
  "prismatic",
  "bronze-foil",
  "silver-foil",
  "gold-foil",
  "obsidian-gold",
  "arcane-blueprint",
  "molten-ember",
  "noir-pop",
  "cracked-ice",
  "oil-slick",
  "stained-glass",
  "bronze-emboss",
  "silver-emboss",
  "gold-emboss",
  "sunburst",
  "parallax-depth",
  "lenticular",
  "ghost-rare",
  "ink-wash",
  "aurora",
  "caustics",
  "mother-of-pearl",
] as const;

/**
 * Collectible holo shader identifiers (excluding matte "none").
 */
export type CardHoloShaderId = (typeof CARD_HOLO_SHADER_IDS)[number];

/**
 * Ordered list of all card finish shader identifiers including matte "none".
 */
export const ALL_HOLO_SHADER_IDS = ["none", ...CARD_HOLO_SHADER_IDS] as const;

/**
 * Collectible card finish: "none" for standard matte, or one of the holo shaders.
 */
export type HoloShaderId = (typeof ALL_HOLO_SHADER_IDS)[number];

/**
 * Spatial region on a card face that receives the holo shader effect.
 */
export type CardHoloMaskMode = "art-only" | "border-only" | "full-face";

/**
 * Reference to a specific collectible finish combination for a card.
 */
export interface CardFinishRef {
  shaderId: HoloShaderId;
  variant: CardVariant;
  holoMask?: CardHoloMaskMode;
}

/**
 * Reveal choreography intensity tier used when unveiling cards from booster packs.
 */
export type RevealDramaTier = "standard" | "elevated" | "mythic";

/**
 * Declarative faction metadata descriptor used to derive labels and filter options.
 */
export interface FactionDescriptor<TFaction extends string = string> {
  id: TFaction;
  label: string;
}

/**
 * Declarative rarity metadata descriptor used to derive labels, ordering, and reveal drama tiers.
 */
export interface RarityDescriptor<TRarity extends string = string> {
  id: TRarity;
  label: string;
  dramaTier?: RevealDramaTier;
}

/**
 * Game-agnostic base fields shared by all collectible TCG card definitions.
 */
export interface BaseCollectibleCard<
  TFaction extends string = string,
  TRarity extends string = string,
  TCardType extends string = string,
> {
  id: string;
  name: string;
  faction: TFaction;
  type: TCardType;
  /** Resource cost of the card. */
  cost: number;
  /** Subtypes/tags used for filtering and game-specific synergies. */
  tags: string[];
  /** When true, limits deck inclusion to 1 copy (and any game-specific uniqueness rule). */
  unique?: boolean;
  rarity: TRarity;
  /** Resolved artwork asset URL. */
  image: string;
  /**
   * Optional vertical crop alignment (0 = top, 0.5 = center, 1 = bottom) used when
   * framing the artwork inside the Standard art window.
   */
  artAlignY?: number;
  flavorText?: string;
  /** Optional co-located card behaviors indexed by `@zephren/tcg-engine`. */
  behaviors?: CardBehavior[];
}
