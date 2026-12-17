import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const OBSIDIAN_GOLD_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);
    float luma = samplePerceptualLuma(vUv);
    float edgeMag = length(sobelGradient(vUv, 1.0));
    float edgeMask = smoothstep(0.14, 0.45, edgeMag);

    // Subtle matte obsidian satin surface that still hints at card shading
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.2);
    float satinSweep = pow(max(0.0, 1.0 - abs(fract(vUv.x * 0.65 + vUv.y * 0.45 + uTilt.x * 0.9 - uTilt.y * 0.7) - 0.5) * 3.0), 2.5);
    vec3 obsidian = vec3(0.015, 0.016, 0.02) * (0.65 + 0.75 * luma)
                  + vec3(0.045, 0.045, 0.052) * (satinSweep * 0.45 + fresnel * 0.6);

    // Shimmering liquid-gold foil tracing the detected visual edges
    float goldSweep = vUv.x * 0.95 - vUv.y * 0.65 + uTilt.x * 1.4 + uTilt.y * 0.95;
    float glint = pow(0.5 + 0.5 * sin(goldSweep * 6.28318), 3.0);
    vec3 goldShadow = vec3(0.52, 0.34, 0.05);
    vec3 goldBright = vec3(1.0, 0.88, 0.42);
    vec3 goldEdge = mix(goldShadow, goldBright, clamp(0.35 + glint * 0.65 + fresnel * 0.35, 0.0, 1.0));

    vec3 obsidianGold = mix(obsidian, goldEdge, edgeMask);
    vec3 finalColor = mix(lit, obsidianGold, mask * clamp(uIntensity, 0.0, 1.0));

    gl_FragColor = vec4(finalColor, tex.a);
    #include <colorspace_fragment>
  }
`;

/**
 * Inverted two-tone foil shader: matte obsidian card surface with shimmering gold edges.
 */
export const obsidianGoldShader: HoloShaderConfig = {
  id: "obsidian-gold",
  name: "Obsidian Gold",
  description:
    "Matte obsidian charcoal finish with shimmering metallic gold visual edges.",
  defaultMask: "full-face",
  defaultIntensity: 1.0,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: OBSIDIAN_GOLD_FRAGMENT_SHADER,
};
