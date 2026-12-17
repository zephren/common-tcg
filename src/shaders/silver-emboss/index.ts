import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { createMetallicEmbossShader } from "../metallicEmboss";

/**
 * Embossed silver relief shader using Sobel gradients as a live normal map.
 */
export const silverEmbossShader: HoloShaderConfig = createMetallicEmbossShader({
  id: "silver-emboss",
  name: "Silver Emboss",
  description:
    "Liquid-silver relief finish using live edge gradients to emboss the card in reflective metal.",
  darkRgb: [0.08, 0.09, 0.11],
  midRgb: [0.56, 0.6, 0.67],
  brightRgb: [0.96, 0.98, 1.0],
});
