import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const PARALLAX_DEPTH_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  void main() {
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);

    float mask = computeHoloMask(vUv, uMaskMode);
    float amount = mask * clamp(uIntensity, 0.0, 1.0);

    // 4-step iterative luminance parallax occlusion driven by card tilt
    vec2 parallaxDir = vec2(-uTilt.x, uTilt.y) * 0.022 * amount;
    vec2 sampleUv = vUv;
    float depth = samplePerceptualLuma(vUv);

    for (int i = 0; i < 4; i++) {
      sampleUv = clamp(vUv + parallaxDir * (depth - 0.5), vec2(0.002), vec2(0.998));
      depth = mix(depth, samplePerceptualLuma(sampleUv), 0.55);
    }

    vec4 baseTex = texture2D(uBaseTexture, vUv);
    vec4 shiftedTex = texture2D(uBaseTexture, sampleUv);
    vec3 litBase = applyBaseLighting(baseTex.rgb, normal, viewDir);
    vec3 litShifted = applyBaseLighting(shiftedTex.rgb, normal, viewDir);

    // Subtle glass shadowbox vignette and holographic rim sheen
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.1);
    float depthHighlight = smoothstep(0.55, 0.95, depth) * 0.14;
    vec3 rimTint = mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.88, 0.72), 0.5 + 0.5 * uTilt.x);

    vec3 shadowbox = litShifted * (0.94 + 0.12 * depth) + rimTint * (fresnel * 0.32 + depthHighlight);
    vec3 finalColor = mix(litBase, shadowbox, amount);

    gl_FragColor = vec4(finalColor, baseTex.a);
    #include <colorspace_fragment>
  }
`;

/**
 * Pseudo-3D shadowbox parallax shader offsetting UVs by artwork luminance and tilt.
 */
export const parallaxDepthShader: HoloShaderConfig = {
  id: "parallax-depth",
  name: "Parallax Depth",
  description:
    "Luminance-driven 3D shadowbox parallax illusion with subtle holographic glass depth.",
  defaultMask: "art-only",
  defaultIntensity: 0.85,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: PARALLAX_DEPTH_FRAGMENT_SHADER,
};
