import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const AURORA_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  // Evaluates a single wavy vertical aurora curtain ribbon driven purely by card orientation
  float auroraCurtain(vec2 uv, float freq, float phase, float tiltShift) {
    float wave = sin(uv.x * freq + phase + tiltShift) * 0.14
               + sin(uv.x * (freq * 2.15) - phase * 0.7 + tiltShift * 1.4) * 0.06;
    float dist = abs(uv.y - (0.55 + wave));
    float ribbon = exp(-dist * 7.5);
    // Fine vertical shimmer rays rising through the curtain
    float rays = 0.6 + 0.4 * sin(uv.x * 46.0 + tiltShift * 1.4 + sin(uv.x * 12.0) * 2.0);
    float verticalFade = smoothstep(0.05, 0.42, uv.y) * (1.0 - smoothstep(0.72, 0.98, uv.y));
    return ribbon * rays * verticalFade;
  }

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);
    float luma = samplePerceptualLuma(vUv);

    float tiltX = uTilt.x * 2.4;
    float tiltY = uTilt.y * 0.25;
    float tiltPhase = uTilt.x * 1.5 - uTilt.y * 1.1;

    // Three layered curtains shifted strictly by card orientation
    float c1 = auroraCurtain(vUv + vec2(0.0, tiltY), 4.2, tiltPhase, tiltX);
    float c2 = auroraCurtain(vUv + vec2(0.18, tiltY - 0.12), 5.6, -tiltPhase * 0.8 + 1.7, tiltX * 1.3);
    float c3 = auroraCurtain(vUv + vec2(-0.14, tiltY + 0.14), 3.4, tiltPhase * 0.6 + 3.4, tiltX * 0.8);

    // Emerald, cyan-teal, and polar violet aurora palette
    vec3 emerald = vec3(0.12, 0.95, 0.62);
    vec3 cyan = vec3(0.18, 0.82, 0.98);
    vec3 violet = vec3(0.66, 0.34, 0.96);

    vec3 auroraGlow = emerald * c1 * 0.72
                    + cyan * c2 * 0.62
                    + violet * c3 * 0.58;

    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.0);
    vec3 nightBase = lit * vec3(0.78, 0.84, 0.92);

    // Keep highlights readable while letting the curtains illuminate darker/midtone regions
    float glowWeight = 0.55 + 0.45 * (1.0 - luma * 0.5);
    vec3 aurora = nightBase + auroraGlow * glowWeight * 0.78 + mix(cyan, violet, vUv.y) * fresnel * 0.24;

    vec3 finalColor = mix(lit, aurora, mask * clamp(uIntensity, 0.0, 1.0));
    gl_FragColor = vec4(finalColor, tex.a);
    #include <colorspace_fragment>
  }
`;

/**
 * Orientation-driven northern-lights aurora curtain shader in emerald, cyan, and violet.
 */
export const auroraShader: HoloShaderConfig = {
  id: "aurora",
  name: "Aurora",
  description:
    "Vertical northern-lights curtains of emerald, cyan, and violet that shift with card tilt.",
  defaultMask: "art-only",
  defaultIntensity: 0.85,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: AURORA_FRAGMENT_SHADER,
};
