import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const ARCANE_BLUEPRINT_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);
    float luma = samplePerceptualLuma(vUv);
    float edgeMag = length(sobelGradient(vUv, 1.0));
    float edge = smoothstep(0.14, 0.44, edgeMag);

    // Two-layer parallax holographic grid recessed behind the surface wireframe
    vec2 tiltShift = vec2(uTilt.x, -uTilt.y);

    // Mid-depth fine schematic grid
    vec2 midGridUv = fract((vUv + tiltShift * 0.06) * vec2(20.0, 28.0));
    float midLineX = smoothstep(0.92, 0.985, midGridUv.x) + smoothstep(0.08, 0.015, midGridUv.x);
    float midLineY = smoothstep(0.92, 0.985, midGridUv.y) + smoothstep(0.08, 0.015, midGridUv.y);
    float midGrid = clamp(max(midLineX, midLineY), 0.0, 1.0);

    // Deeper coarse holographic grid for 3D depth
    vec2 deepGridUv = fract((vUv + tiltShift * 0.14) * vec2(10.0, 14.0));
    float deepLineX = smoothstep(0.93, 0.985, deepGridUv.x) + smoothstep(0.07, 0.015, deepGridUv.x);
    float deepLineY = smoothstep(0.93, 0.985, deepGridUv.y) + smoothstep(0.07, 0.015, deepGridUv.y);
    float deepGrid = clamp(max(deepLineX, deepLineY), 0.0, 1.0);

    // Animated scan pulse sweeping across the card
    float scanWave = pow(max(0.0, 1.0 - abs(fract(vUv.y * 0.85 - uTime * 0.18 + uTilt.y * 0.35) - 0.5) * 4.5), 2.5);
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.0);
    float holoSweep = pow(0.5 + 0.5 * sin((vUv.x * 3.5 + vUv.y * 2.5) + uTilt.x * 4.5 - uTilt.y * 3.5), 2.0);

    vec3 navyBase = vec3(0.008, 0.022, 0.065) * (0.7 + 0.55 * luma);

    // Holographic cyan-to-violet parallax grid glow
    vec3 midGridTint = mix(vec3(0.04, 0.36, 0.68), vec3(0.26, 0.65, 1.0), holoSweep);
    vec3 deepGridTint = mix(vec3(0.18, 0.14, 0.62), vec3(0.06, 0.52, 0.85), holoSweep);
    vec3 gridColor = midGridTint * midGrid * (0.16 + 0.22 * holoSweep + 0.18 * scanWave)
                   + deepGridTint * deepGrid * (0.10 + 0.16 * fresnel);

    // Tilt-reactive cyan-to-magenta holographic neon wireframe lines
    float hueMix = clamp(0.5 + 0.5 * sin((vUv.x * 2.2 - vUv.y * 1.4) + uTilt.x * 3.0 + uTime * 0.6), 0.0, 1.0);
    vec3 neonCyan = vec3(0.08, 0.82, 1.0);
    vec3 neonMagenta = vec3(0.88, 0.18, 0.95);
    vec3 wireColor = mix(neonCyan, neonMagenta, hueMix * 0.55) * (0.9 + 0.55 * scanWave + 0.35 * fresnel);

    vec3 blueprint = navyBase + gridColor + wireColor * edge * 1.15;
    vec3 finalColor = mix(lit, blueprint, mask * clamp(uIntensity, 0.0, 1.0));

    gl_FragColor = vec4(finalColor, tex.a);
    #include <colorspace_fragment>
  }
`;

/**
 * Deep navy holographic schematic shader with pulsing cyan/magenta neon wireframe edges.
 */
export const arcaneBlueprintShader: HoloShaderConfig = {
  id: "arcane-blueprint",
  name: "Arcane Blueprint",
  description:
    "Holographic navy schematic with glowing cyan-magenta wireframe edges and scan pulse.",
  defaultMask: "full-face",
  defaultIntensity: 1.0,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: ARCANE_BLUEPRINT_FRAGMENT_SHADER,
};
