import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const SUNBURST_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);

    // Center the radial sunburst engraving on the upper-center art focal point
    vec2 center = vec2(0.5, 0.62);
    vec2 delta = vec2(vUv.x - center.x, (vUv.y - center.y) * 1.4);
    float radius = length(delta);
    float angle = atan(delta.y, delta.x);

    // Ultra-fine brushed radial rays and subtle concentric micro-grooves (faded at exact center)
    float centerFade = smoothstep(0.0, 0.07, radius);
    float fineRays = sin(angle * 140.0 + uTilt.x * 3.0) * 0.5 + 0.5;
    float microRings = sin(radius * 520.0 - uTilt.y * 6.0) * 0.5 + 0.5;
    float microTex = (0.55 + 0.30 * fineRays + 0.15 * microRings) * centerFade;

    // Sleek anisotropic watch-dial bow-tie specular sweep that rotates as you tilt
    float dialSweep = pow(0.5 + 0.5 * cos(angle * 2.0 - uTilt.x * 4.0 + uTilt.y * 2.8), 6.0);
    float softWedge = pow(0.5 + 0.5 * cos(angle * 2.0 + 1.57 - uTilt.x * 4.0 + uTilt.y * 2.8), 4.0) * 0.18;
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.2);

    vec3 champagne = mix(vec3(0.92, 0.80, 0.52), vec3(1.0, 0.96, 0.86), dialSweep);
    float luma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));

    // Keep baseline minimal so the engraving only glints where the specular sweep hits
    float sheenStrength = microTex * (0.04 + 0.88 * dialSweep + softWedge) + fresnel * 0.22;
    vec3 sunburstFoil = champagne * sheenStrength * (0.45 + 0.55 * luma);

    vec3 finalColor = lit + sunburstFoil * mask * uIntensity;
    gl_FragColor = vec4(finalColor, tex.a);
    #include <colorspace_fragment>
  }
`;

/**
 * Luxury watch-dial sunburst and concentric guilloché metallic engraving shader.
 */
export const sunburstShader: HoloShaderConfig = {
  id: "sunburst",
  name: "Sunburst Guilloché",
  description:
    "Micro-etched radial sunburst foil with a rotating anisotropic watch-dial light sweep.",
  defaultMask: "art-only",
  defaultIntensity: 0.28,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: SUNBURST_FRAGMENT_SHADER,
};
