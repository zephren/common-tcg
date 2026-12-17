import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { createMetallicEdgeFoilShader } from "../metallicFoil";

/**
 * Two-tone solid bronze foil shader with crisp black visual edges.
 */
export const bronzeFoilShader: HoloShaderConfig = createMetallicEdgeFoilShader({
  id: "bronze-foil",
  name: "Bronze Foil",
  description:
    "Two-tone solid metallic bronze foil with crisp black-ink visual edges.",
  shadowRgb: [0.2, 0.09, 0.03],
  midRgb: [0.58, 0.27, 0.09],
  highlightRgb: [0.92, 0.56, 0.28],
});
