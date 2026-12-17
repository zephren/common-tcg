import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { createMetallicEdgeFoilShader } from "../metallicFoil";

/**
 * Two-tone solid silver foil shader with crisp black visual edges.
 */
export const silverFoilShader: HoloShaderConfig = createMetallicEdgeFoilShader({
  id: "silver-foil",
  name: "Silver Foil",
  description:
    "Two-tone solid metallic silver foil with crisp black-ink visual edges.",
  shadowRgb: [0.2, 0.22, 0.26],
  midRgb: [0.62, 0.66, 0.72],
  highlightRgb: [0.95, 0.97, 1.0],
});
