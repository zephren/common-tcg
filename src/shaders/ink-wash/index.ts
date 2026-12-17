import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const INK_WASH_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  // Smooth 2D value noise for organic rice-paper fibers and ink bleed
  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);
    float luma = samplePerceptualLuma(vUv);

    // Subtle rice-paper / parchment fiber grain
    float paperFine = valueNoise(vUv * vec2(120.0, 165.0));
    float paperFiber = valueNoise(vUv * vec2(26.0, 95.0));
    float paperBroad = valueNoise(vUv * vec2(11.0, 14.0));
    float paperGrain = paperFine * 0.45 + paperFiber * 0.35 + paperBroad * 0.2;

    // Crisp sumi-e ink outlines from Sobel edge detection
    vec2 grad = sobelGradient(vUv, 1.25);
    float inkEdge = smoothstep(0.16, 0.58, length(grad));

    // High-contrast ink-wash tonal curve over warm cream parchment
    float washTone = smoothstep(0.12, 0.88, luma + (paperGrain - 0.5) * 0.14);
    vec3 sumiInk = vec3(0.05, 0.05, 0.06);
    vec3 parchment = vec3(0.91, 0.87, 0.78) * (0.92 + 0.12 * paperGrain);
    vec3 inkBase = mix(sumiInk, parchment, washTone);
    inkBase = mix(inkBase, sumiInk * 0.75, inkEdge * 0.78);

    // Detect warm/reddish hues from original art for subtle vermilion seal-ink accents
    vec3 srgbApprox = pow(max(tex.rgb, vec3(0.0)), vec3(0.4545));
    float warmth = clamp((srgbApprox.r - max(srgbApprox.g, srgbApprox.b)) * 2.2, 0.0, 1.0);
    float vermilionMask = smoothstep(0.18, 0.55, warmth) * smoothstep(0.15, 0.45, luma);
    vec3 vermilion = vec3(0.76, 0.15, 0.11);
    inkBase = mix(inkBase, vermilion, vermilionMask * 0.75);

    // Subtle tilt-reactive antique gold foil gleam along brush ridges and warm accents
    float sweep = fract(vUv.x * 0.65 + vUv.y * 0.85 + uTilt.x * 1.1 - uTilt.y * 0.85);
    float goldWave = pow(max(0.0, 1.0 - abs(sweep - 0.5) * 3.0), 2.5);
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.1);
    float goldMask = clamp(inkEdge * 0.65 + vermilionMask * 0.7 + (1.0 - washTone) * 0.25, 0.0, 1.0);
    vec3 goldGleam = vec3(0.95, 0.76, 0.34) * (goldWave * 0.52 + fresnel * 0.28) * goldMask;

    vec3 inkWash = applyBaseLighting(inkBase, normal, viewDir) + goldGleam;

    vec3 finalColor = mix(lit, inkWash, mask * clamp(uIntensity, 0.0, 1.0));
    gl_FragColor = vec4(finalColor, tex.a);
    #include <colorspace_fragment>
  }
`;

/**
 * Sumi-e ink-wash shader: parchment grain, crisp ink outlines, vermilion accents, and gold foil gleam.
 */
export const inkWashShader: HoloShaderConfig = {
  id: "ink-wash",
  name: "Ink Wash",
  description:
    "Sumi-e parchment and charcoal ink-wash finish with vermilion seal accents and antique gold foil gleam.",
  defaultMask: "full-face",
  defaultIntensity: 0.95,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: INK_WASH_FRAGMENT_SHADER,
};
