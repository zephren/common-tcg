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
 * Intensity multipliers for the 3D card viewer's idle float animation.
 * A value of 1 matches the default amplitude; 0 disables that axis.
 */
export interface FloatMotionConfig {
  /** Left/right (yaw) tilt intensity multiplier. */
  tiltHorizontal: number;
  /** Up/down (pitch) tilt intensity multiplier. */
  tiltVertical: number;
  /** Up/down vertical float travel distance multiplier. */
  floatDistance: number;
}

export const DEFAULT_FLOAT_MOTION_CONFIG: FloatMotionConfig = {
  tiltHorizontal: 1,
  tiltVertical: 1,
  floatDistance: 1,
};

export type FloatMotionPresetId =
  | "subtle"
  | "default"
  | "holo-showcase"
  | "horizontal-sweep"
  | "vertical-nod"
  | "levitate"
  | "dramatic";

export interface FloatMotionPreset {
  id: FloatMotionPresetId;
  label: string;
  description: string;
  config: FloatMotionConfig;
}

/**
 * Named float motion presets for quickly testing different card tilt and bob profiles.
 */
export const FLOAT_MOTION_PRESETS: FloatMotionPreset[] = [
  {
    id: "subtle",
    label: "Subtle",
    description: "Gentle resting hover",
    config: { tiltHorizontal: 0.5, tiltVertical: 0.5, floatDistance: 0.5 },
  },
  {
    id: "default",
    label: "Default",
    description: "Balanced idle float motion",
    config: { tiltHorizontal: 1, tiltVertical: 1, floatDistance: 1 },
  },
  {
    id: "holo-showcase",
    label: "Holo Showcase",
    description: "Wide tilt to catch foil reflections",
    config: { tiltHorizontal: 3.5, tiltVertical: 2, floatDistance: 0.5 },
  },
  {
    id: "horizontal-sweep",
    label: "Horizontal Sweep",
    description: "Side-to-side tilt only",
    config: { tiltHorizontal: 3, tiltVertical: 0, floatDistance: 0 },
  },
  {
    id: "vertical-nod",
    label: "Vertical Nod",
    description: "Up-and-down tilt only",
    config: { tiltHorizontal: 0, tiltVertical: 3, floatDistance: 0 },
  },
  {
    id: "levitate",
    label: "Levitate",
    description: "Pronounced vertical bob with minimal tilt",
    config: { tiltHorizontal: 0.5, tiltVertical: 0.5, floatDistance: 3 },
  },
  {
    id: "dramatic",
    label: "Dramatic",
    description: "Strong 3D motion across all axes",
    config: { tiltHorizontal: 4, tiltVertical: 3.5, floatDistance: 2.5 },
  },
];

const FLOAT_MATCH_EPSILON = 0.001;

/**
 * Returns the preset matching a FloatMotionConfig, or undefined when customized.
 */
export function findMatchingFloatMotionPreset(
  config: FloatMotionConfig,
): FloatMotionPreset | undefined {
  return FLOAT_MOTION_PRESETS.find(
    (preset) =>
      Math.abs(preset.config.tiltHorizontal - config.tiltHorizontal) <
        FLOAT_MATCH_EPSILON &&
      Math.abs(preset.config.tiltVertical - config.tiltVertical) <
        FLOAT_MATCH_EPSILON &&
      Math.abs(preset.config.floatDistance - config.floatDistance) <
        FLOAT_MATCH_EPSILON,
  );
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
