import type {
  CardHoloMaskMode,
  CardVariant,
  HoloShaderId,
} from "../../types/card";

/**
 * Identifier for a holo shader registered in HOLO_SHADERS.
 * "none" renders a non-holo matte card finish.
 */
export type { HoloShaderId };

/**
 * Region of the card front where the holo shader effect is applied.
 */
export type HoloMaskMode = CardHoloMaskMode;

export interface HoloShaderConfig {
  id: HoloShaderId;
  name: string;
  description: string;
  defaultMask: HoloMaskMode;
  defaultIntensity: number;
  vertexShader: string;
  fragmentShader: string;
}

/**
 * Effective display state for the card viewer, allowing live overrides
 * on top of a card's default configuration.
 */
export interface EffectiveCardState {
  variant: CardVariant;
  shaderId: HoloShaderId;
  mask: HoloMaskMode;
  intensity: number;
}

/**
 * Full-art cards have no separate art window, so "art-only" falls back to "full-face".
 */
export function normalizeMaskForVariant(
  mask: HoloMaskMode,
  variant: CardVariant,
): HoloMaskMode {
  return variant === "full-art" && mask === "art-only" ? "full-face" : mask;
}

/**
 * Returns the default viewer state (standard matte; both full-art variants and
 * holo finishes are determined by booster pack rolls or live viewer overrides).
 */
export function getCardDefaultState(): EffectiveCardState {
  return {
    variant: "standard",
    shaderId: "none",
    mask: "full-face",
    intensity: 0,
  };
}
