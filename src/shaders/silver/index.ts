import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const SILVER_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);

    // Brushed horizontal/diagonal metallic micro-sheen without rainbow hue shift
    float brush = sin((vUv.y * 260.0 + vUv.x * 40.0) + uTilt.y * 6.0) * 0.5 + 0.5;
    float bandPos = vUv.x * 0.75 + vUv.y * 0.65 + uTilt.x * 1.15 - uTilt.y * 0.85;
    float primaryBand = pow(max(0.0, 1.0 - abs(fract(bandPos) - 0.5) * 3.2), 2.0);
    float secondaryBand = pow(max(0.0, 1.0 - abs(fract(bandPos + 0.38) - 0.5) * 4.5), 2.5);
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 1.9);

    vec3 chrome = vec3(0.9, 0.93, 0.97);
    float sheenStrength = (primaryBand * 0.55 + secondaryBand * 0.25 + fresnel * 0.35) * (0.72 + 0.28 * brush);

    vec3 finalColor = lit + chrome * sheenStrength * mask * uIntensity;
    gl_FragColor = vec4(finalColor, tex.a);
    // Encode linear working color back to the renderer's sRGB output space
    #include <colorspace_fragment>
  }
`;

/**
 * Brushed monochrome platinum holo shader with crisp specular bands and no hue shift.
 */
export const silverShader: HoloShaderConfig = {
  id: "silver",
  name: "Silver Chrome",
  description: "Brushed monochrome platinum sheen with crisp specular bands and no hue shift.",
  defaultMask: "full-face",
  defaultIntensity: 0.4,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: SILVER_FRAGMENT_SHADER,
};
