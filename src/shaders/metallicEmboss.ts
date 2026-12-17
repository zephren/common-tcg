import type { HoloShaderConfig, HoloShaderId } from "../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "./shared";

interface MetallicEmbossPalette {
  id: HoloShaderId;
  name: string;
  description: string;
  /** Linear RGB for recessed shadow metal tones. */
  darkRgb: [number, number, number];
  /** Linear RGB for main embossed metallic surface. */
  midRgb: [number, number, number];
  /** Linear RGB for bright specular relief highlights. */
  brightRgb: [number, number, number];
}

function formatVec3(rgb: [number, number, number]): string {
  return `vec3(${rgb[0].toFixed(3)}, ${rgb[1].toFixed(3)}, ${rgb[2].toFixed(3)})`;
}

/**
 * Builds an embossed metallic relief shader that uses live Sobel gradients from
 * `uBaseTexture` as a bump normal map with tilt-reactive studio reflections.
 */
export function createMetallicEmbossShader(
  palette: MetallicEmbossPalette,
): HoloShaderConfig {
  const fragmentShader = /* glsl */ `
    ${SHARED_FRAGMENT_HELPERS}

    void main() {
      vec4 tex = texture2D(uBaseTexture, vUv);
      vec3 normal = normalize(vWorldNormal);
      vec3 viewDir = normalize(vViewDir);
      vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

      float mask = computeHoloMask(vUv, uMaskMode);
      float luma = samplePerceptualLuma(vUv);

      // Derive a relief bump normal straight from the rendered card's Sobel gradient
      vec2 grad = sobelGradient(vUv, 1.35);
      vec3 bumpNormal = normalize(normal + vec3(-grad.x * 2.4, grad.y * 2.4, 0.0));

      // Studio key + rim lights driven by card tilt for embossed liquid-metal reflections
      vec3 keyLight = normalize(vec3(0.5 + uTilt.x * 1.5, 0.65 - uTilt.y * 1.5, 0.95));
      vec3 fillLight = normalize(vec3(-0.6 - uTilt.x, -0.3 + uTilt.y, 0.8));

      float keyDiff = max(dot(bumpNormal, keyLight), 0.0);
      float keySpec = pow(max(dot(bumpNormal, normalize(keyLight + viewDir)), 0.0), 26.0);
      float fillSpec = pow(max(dot(bumpNormal, normalize(fillLight + viewDir)), 0.0), 14.0);
      float fresnel = pow(1.0 - max(dot(bumpNormal, viewDir), 0.0), 2.2);

      // Simulated metallic environment reflection bands
      vec3 refl = reflect(-viewDir, bumpNormal);
      float envBand = smoothstep(-0.2, 0.55, sin(refl.y * 7.0 + refl.x * 4.0 + uTilt.x * 3.0));

      vec3 metalDark = ${formatVec3(palette.darkRgb)};
      vec3 metalMid = ${formatVec3(palette.midRgb)};
      vec3 metalBright = ${formatVec3(palette.brightRgb)};

      vec3 embossed = mix(metalDark, metalMid, clamp(0.25 + keyDiff * 0.55 + envBand * 0.25, 0.0, 1.0));
      embossed = mix(embossed, metalBright, clamp(keySpec * 0.85 + fillSpec * 0.35 + fresnel * 0.4, 0.0, 1.0));
      // Retain a subtle trace of card brightness so embossed forms stay crisp
      embossed *= (0.68 + 0.42 * luma);

      vec3 finalColor = mix(lit, embossed, mask * clamp(uIntensity, 0.0, 1.0));
      gl_FragColor = vec4(finalColor, tex.a);
      #include <colorspace_fragment>
    }
  `;

  return {
    id: palette.id,
    name: palette.name,
    description: palette.description,
    defaultMask: "full-face",
    defaultIntensity: 1.0,
    vertexShader: CARD_VERTEX_SHADER,
    fragmentShader,
  };
}
