import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { createMetallicEdgeFoilShader } from "../metallicFoil";

/**
 * Two-tone solid gold foil shader with crisp black visual edges.
 */
export const goldFoilShader: HoloShaderConfig = createMetallicEdgeFoilShader({
  id: "gold-foil",
  name: "Gold Foil",
  description:
    "Two-tone solid metallic gold foil with crisp black-ink visual edges.",
  shadowRgb: [0.28, 0.17, 0.02],
  midRgb: [0.76, 0.52, 0.08],
  highlightRgb: [1.0, 0.88, 0.45],
});
