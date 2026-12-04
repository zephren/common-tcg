import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const NONE_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 color = applyBaseLighting(tex.rgb, normal, viewDir);
    gl_FragColor = vec4(color, tex.a);
    // Encode linear working color back to the renderer's sRGB output space
    #include <colorspace_fragment>
  }
`;

/**
 * Standard non-holo matte card shader with subtle directional lighting.
 */
export const noneShader: HoloShaderConfig = {
  id: "none",
  name: "None (Matte)",
  description: "Standard non-holo matte card finish with subtle directional lighting.",
  defaultMask: "full-face",
  defaultIntensity: 0,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: NONE_FRAGMENT_SHADER,
};
