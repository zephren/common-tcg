import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { createMetallicEmbossShader } from "../metallicEmboss";

/**
 * Embossed gold relief shader using Sobel gradients as a live normal map.
 */
export const goldEmbossShader: HoloShaderConfig = createMetallicEmbossShader({
  id: "gold-emboss",
  name: "Gold Emboss",
  description:
    "Sculpted gold relief finish using live edge gradients to emboss the card in luminous gold.",
  darkRgb: [0.14, 0.085, 0.01],
  midRgb: [0.74, 0.5, 0.08],
  brightRgb: [1.0, 0.9, 0.48],
});
