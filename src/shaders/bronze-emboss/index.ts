import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { createMetallicEmbossShader } from "../metallicEmboss";

/**
 * Embossed bronze relief shader using Sobel gradients as a live normal map.
 */
export const bronzeEmbossShader: HoloShaderConfig = createMetallicEmbossShader({
  id: "bronze-emboss",
  name: "Bronze Emboss",
  description:
    "Burnished bronze relief finish using live edge gradients to emboss the card in warm metal.",
  darkRgb: [0.1, 0.045, 0.015],
  midRgb: [0.54, 0.25, 0.08],
  brightRgb: [0.94, 0.58, 0.3],
});
