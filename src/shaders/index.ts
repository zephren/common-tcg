import type {
  HoloMaskMode,
  HoloShaderConfig,
  HoloShaderId,
} from "../ui/types/cardViewer";
import { cosmosShader } from "./cosmos";
import { etchedShader } from "./etched";
import { noneShader } from "./none";
import { prismaticShader } from "./prismatic";
import { silverShader } from "./silver";

export {
  CARD_FRAME_INNER_RECT,
  CARD_TEXTURE_HEIGHT,
  CARD_TEXTURE_WIDTH,
  DEFAULT_CARD_LAYOUT_RECTS,
  DEFAULT_STANDARD_ART_ALIGN_Y,
  RULES_BOX_RECT,
  STANDARD_ART_RECT,
  type CardLayoutRect,
  type CardLayoutRects,
} from "./cardLayout";

export {
  CARD_VERTEX_SHADER,
  SHARED_FRAGMENT_HELPERS,
  createHoloLayoutUniforms,
} from "./shared";

/**
 * Registry of all available holo shaders. Cards reference these by ID.
 */
export const HOLO_SHADERS: Record<HoloShaderId, HoloShaderConfig> = {
  none: noneShader,
  prismatic: prismaticShader,
  cosmos: cosmosShader,
  etched: etchedShader,
  silver: silverShader,
};

export const HOLO_SHADER_LIST: HoloShaderConfig[] = Object.values(HOLO_SHADERS);

export const HOLO_MASK_OPTIONS: Array<{
  value: HoloMaskMode;
  label: string;
  uniformValue: number;
}> = [
  { value: "full-face", label: "Full Face", uniformValue: 0 },
  { value: "art-only", label: "Art Window Only", uniformValue: 1 },
  { value: "border-only", label: "Border & Frame Only", uniformValue: 2 },
];

/**
 * Maps a named holo mask mode to the integer uniform expected by the fragment shaders.
 */
export function getHoloMaskUniformValue(mask: HoloMaskMode): number {
  const match = HOLO_MASK_OPTIONS.find((item) => item.value === mask);
  return match ? match.uniformValue : 0;
}
