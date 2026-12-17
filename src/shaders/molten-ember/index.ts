import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const MOLTEN_EMBER_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);
    float luma = samplePerceptualLuma(vUv);
    float edgeMag = length(sobelGradient(vUv, 1.1));
    float edge = smoothstep(0.15, 0.48, edgeMag);

    // Smoky charred basalt base retaining dark card forms
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.1);
    vec3 charred = tex.rgb * 0.24 + vec3(0.025, 0.015, 0.012) * (0.6 + 0.6 * luma);

    // Animated ember flicker along edges and bright artwork highlights
    float flickerA = 0.5 + 0.5 * sin(uTime * 3.1 + vUv.y * 14.0 + vUv.x * 9.0 + uTilt.x * 3.5);
    float flickerB = 0.5 + 0.5 * sin(uTime * 5.3 - vUv.x * 19.0 + vUv.y * 11.0 - uTilt.y * 3.0);
    float heat = clamp(0.45 + 0.35 * flickerA + 0.2 * flickerB, 0.0, 1.0);

    float hotHighlight = smoothstep(0.68, 0.96, luma) * 0.55;
    float magmaMask = clamp(edge * 0.95 + hotHighlight, 0.0, 1.0);

    vec3 deepEmber = vec3(0.75, 0.12, 0.01);
    vec3 moltenGold = vec3(1.0, 0.58, 0.06);
    vec3 whiteHot = vec3(1.0, 0.92, 0.62);

    vec3 emberColor = mix(deepEmber, moltenGold, heat);
    emberColor = mix(emberColor, whiteHot, pow(heat * magmaMask, 2.5) * 0.65);

    vec3 molten = charred + emberColor * magmaMask * (0.95 + 0.4 * fresnel);
    vec3 finalColor = mix(lit, molten, mask * clamp(uIntensity, 0.0, 1.0));

    gl_FragColor = vec4(finalColor, tex.a);
    #include <colorspace_fragment>
  }
`;

/**
 * Charred basalt shader with flickering molten orange-gold edges and highlights.
 */
export const moltenEmberShader: HoloShaderConfig = {
  id: "molten-ember",
  name: "Molten Ember",
  description:
    "Dark smoky basalt finish with flickering molten orange-gold glowing edges.",
  defaultMask: "full-face",
  defaultIntensity: 1.0,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: MOLTEN_EMBER_FRAGMENT_SHADER,
};
