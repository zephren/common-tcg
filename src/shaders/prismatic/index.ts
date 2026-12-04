import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const PRISMATIC_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);

    // View-angle-driven iridescent rainbow wave
    float angleShift = dot(vUv - 0.5, vec2(1.4, 0.9)) + uTilt.x * 1.6 - uTilt.y * 1.2;
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 1.8);
    float hue = fract(angleShift * 0.85 + fresnel * 0.65 + uTime * 0.04);
    vec3 rainbow = hsv2rgb(vec3(hue, 0.78, 1.0));

    // Diagonal moving specular glare band
    float glareCoord = vUv.x * 0.85 + vUv.y * 0.55 + uTilt.x * 0.9 - uTilt.y * 0.6;
    float glare = smoothstep(0.32, 0.5, fract(glareCoord)) * (1.0 - smoothstep(0.5, 0.68, fract(glareCoord)));
    glare = pow(glare, 1.6);

    // Subtle micro-foil grain
    float grain = hash21(floor(vUv * 190.0) + floor(uTilt * 8.0)) * 0.18;

    float luma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
    float foilWeight = (0.35 + 0.65 * luma) * mask * uIntensity;

    vec3 foil = rainbow * (0.28 + 0.55 * glare + 0.45 * fresnel) + vec3(1.0) * (glare * 0.22 + grain * glare);
    vec3 finalColor = lit + foil * foilWeight;

    gl_FragColor = vec4(finalColor, tex.a);
    // Encode linear working color back to the renderer's sRGB output space
    #include <colorspace_fragment>
  }
`;

/**
 * Angle-reactive iridescent rainbow holo shader with a diagonal specular glare band.
 */
export const prismaticShader: HoloShaderConfig = {
  id: "prismatic",
  name: "Prismatic Rainbow",
  description: "Angle-reactive iridescent rainbow sheen with a diagonal specular glare band.",
  defaultMask: "art-only",
  defaultIntensity: 0.45,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: PRISMATIC_FRAGMENT_SHADER,
};
