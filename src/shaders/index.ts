import type {
  HoloMaskMode,
  HoloShaderConfig,
  HoloShaderId,
} from "../ui/types/cardViewer";
import { arcaneBlueprintShader } from "./arcane-blueprint";
import { auroraShader } from "./aurora";
import { bronzeEmbossShader } from "./bronze-emboss";
import { bronzeFoilShader } from "./bronze-foil";
import { causticsShader } from "./caustics";
import { cosmosShader } from "./cosmos";
import { crackedIceShader } from "./cracked-ice";
import { etchedShader } from "./etched";
import { ghostRareShader } from "./ghost-rare";
import { goldEmbossShader } from "./gold-emboss";
import { goldFoilShader } from "./gold-foil";
import { inkWashShader } from "./ink-wash";
import { lenticularShader } from "./lenticular";
import { moltenEmberShader } from "./molten-ember";
import { motherOfPearlShader } from "./mother-of-pearl";
import { noirPopShader } from "./noir-pop";
import { noneShader } from "./none";
import { obsidianGoldShader } from "./obsidian-gold";
import { oilSlickShader } from "./oil-slick";
import { parallaxDepthShader } from "./parallax-depth";
import { prismaticShader } from "./prismatic";
import { silverShader } from "./silver";
import { silverEmbossShader } from "./silver-emboss";
import { silverFoilShader } from "./silver-foil";
import { stainedGlassShader } from "./stained-glass";
import { sunburstShader } from "./sunburst";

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
  "bronze-foil": bronzeFoilShader,
  "silver-foil": silverFoilShader,
  "gold-foil": goldFoilShader,
  "obsidian-gold": obsidianGoldShader,
  "arcane-blueprint": arcaneBlueprintShader,
  "molten-ember": moltenEmberShader,
  "noir-pop": noirPopShader,
  "cracked-ice": crackedIceShader,
  "oil-slick": oilSlickShader,
  "stained-glass": stainedGlassShader,
  "bronze-emboss": bronzeEmbossShader,
  "silver-emboss": silverEmbossShader,
  "gold-emboss": goldEmbossShader,
  sunburst: sunburstShader,
  "parallax-depth": parallaxDepthShader,
  lenticular: lenticularShader,
  "ghost-rare": ghostRareShader,
  "ink-wash": inkWashShader,
  aurora: auroraShader,
  caustics: causticsShader,
  "mother-of-pearl": motherOfPearlShader,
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
