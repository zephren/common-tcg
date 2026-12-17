import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const NOIR_POP_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);

    // Measure color saturation in perceptual space so vivid accents pop out of grayscale
    vec3 srgbApprox = pow(max(tex.rgb, vec3(0.0)), vec3(0.4545));
    float cMax = max(srgbApprox.r, max(srgbApprox.g, srgbApprox.b));
    float cMin = min(srgbApprox.r, min(srgbApprox.g, srgbApprox.b));
    float sat = cMax > 0.001 ? (cMax - cMin) / cMax : 0.0;
    float popMask = smoothstep(0.32, 0.62, sat) * smoothstep(0.08, 0.22, cMax);

    // High-contrast monochrome silver-noir base
    float linLuma = dot(lit, vec3(0.299, 0.587, 0.114));
    float contrastLuma = pow(clamp(linLuma * 1.08, 0.0, 1.0), 1.15);
    vec3 noirSilver = vec3(contrastLuma) * vec3(0.95, 0.97, 1.0);

    // Tilt-reactive metallic sheen concentrated on the vivid color accents
    float sweep = vUv.x * 0.8 + vUv.y * 0.6 + uTilt.x * 1.2 - uTilt.y * 0.85;
    float sheen = pow(max(0.0, 1.0 - abs(fract(sweep) - 0.5) * 3.0), 2.2);
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.0);

    vec3 boostedAccent = lit * (1.25 + 0.55 * sheen) + lit * fresnel * 0.4;
    vec3 noirPop = mix(noirSilver, boostedAccent, popMask)
                 + vec3(0.14, 0.15, 0.17) * sheen * (0.25 + 0.55 * popMask);

    vec3 finalColor = mix(lit, noirPop, mask * clamp(uIntensity, 0.0, 1.0));
    gl_FragColor = vec4(finalColor, tex.a);
    #include <colorspace_fragment>
  }
`;

/**
 * Selective color-pop shader: high-contrast noir monochrome with glowing saturated accents.
 */
export const noirPopShader: HoloShaderConfig = {
  id: "noir-pop",
  name: "Noir Color Pop",
  description:
    "High-contrast monochrome silver finish where saturated accent colors glow with foil sheen.",
  defaultMask: "full-face",
  defaultIntensity: 1.0,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: NOIR_POP_FRAGMENT_SHADER,
};
