import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const ETCHED_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);

    // Fine diagonal cross-hatched etched foil lines
    float diagA = sin((vUv.x * 165.0 + vUv.y * 165.0) + uTilt.x * 10.0);
    float diagB = sin((vUv.x * 165.0 - vUv.y * 165.0) - uTilt.y * 10.0);
    float hatch = smoothstep(0.35, 0.95, diagA * 0.5 + 0.5) * 0.65 +
                  smoothstep(0.55, 0.98, diagB * 0.5 + 0.5) * 0.35;

    // Anisotropic directional glint sweeping across the etched grooves
    float sweep = vUv.x * 0.9 - vUv.y * 0.5 + uTilt.x * 1.2 + uTilt.y * 0.8;
    float sheen = pow(0.5 + 0.5 * sin(sweep * 6.28318), 4.0);
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 1.7);

    // Warm antique gold & champagne metallic reflection
    vec3 goldTint = mix(vec3(0.92, 0.78, 0.46), vec3(1.0, 0.94, 0.78), sheen);
    float luma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));

    vec3 etchedFoil = goldTint * (hatch * (0.22 + 0.65 * sheen) + fresnel * 0.32) * (0.45 + 0.55 * luma);
    vec3 finalColor = lit + etchedFoil * mask * uIntensity;

    gl_FragColor = vec4(finalColor, tex.a);
    // Encode linear working color back to the renderer's sRGB output space
    #include <colorspace_fragment>
  }
`;

/**
 * Cross-hatched metallic etched foil shader with warm antique gold glint.
 */
export const etchedShader: HoloShaderConfig = {
  id: "etched",
  name: "Etched Diagonal",
  description: "Fine cross-hatched metallic micro-lines with warm antique gold glint.",
  defaultMask: "border-only",
  defaultIntensity: 0.45,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: ETCHED_FRAGMENT_SHADER,
};
