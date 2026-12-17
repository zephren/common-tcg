import type { HoloShaderConfig, HoloShaderId } from "../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "./shared";

interface MetallicFoilPalette {
  id: HoloShaderId;
  name: string;
  description: string;
  /** Linear RGB for dark recessed metal tones. */
  shadowRgb: [number, number, number];
  /** Linear RGB for the main solid metallic body. */
  midRgb: [number, number, number];
  /** Linear RGB for bright specular foil highlights. */
  highlightRgb: [number, number, number];
}

function formatVec3(rgb: [number, number, number]): string {
  return `vec3(${rgb[0].toFixed(3)}, ${rgb[1].toFixed(3)}, ${rgb[2].toFixed(3)})`;
}

/**
 * Builds a two-tone solid metallic foil shader that converts flat card surfaces
 * into reactive brushed metal while rendering detected visual edges in deep black ink.
 */
export function createMetallicEdgeFoilShader(
  palette: MetallicFoilPalette,
): HoloShaderConfig {
  const fragmentShader = /* glsl */ `
    ${SHARED_FRAGMENT_HELPERS}

    void main() {
      vec4 tex = texture2D(uBaseTexture, vUv);
      vec3 normal = normalize(vWorldNormal);
      vec3 viewDir = normalize(vViewDir);
      vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

      float mask = computeHoloMask(vUv, uMaskMode);

      // 3x3 Sobel edge detection over the rendered 750x1050 card texture
      float mc = samplePerceptualLuma(vUv);
      float edgeMag = length(sobelGradient(vUv, 1.0));

      // Crisp black ink on visual edges plus a subtle dark anchor on deep shadows
      float edgeMask = smoothstep(0.16, 0.48, edgeMag);
      float darkInk = smoothstep(0.14, 0.03, mc) * 0.65;
      float inkMask = clamp(max(edgeMask, darkInk), 0.0, 1.0);

      // View-dependent metallic foil sheen and fine brushed grain
      float brush = sin((vUv.y * 280.0 + vUv.x * 35.0) + uTilt.y * 5.0) * 0.5 + 0.5;
      float sweepPos = vUv.x * 0.8 + vUv.y * 0.55 + uTilt.x * 1.25 - uTilt.y * 0.9;
      float primarySheen = pow(max(0.0, 1.0 - abs(fract(sweepPos) - 0.5) * 2.6), 2.2);
      float secondarySheen = pow(max(0.0, 1.0 - abs(fract(sweepPos + 0.42) - 0.5) * 3.8), 2.8);
      float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.0);

      // Subtle directional lighting across the card face
      vec3 lightDir = normalize(vec3(0.45, 0.65, 1.0));
      float diff = max(dot(normal, lightDir), 0.0);

      // Build solid metallic body with gentle tonal shading from the card's luminance
      vec3 metalShadow = ${formatVec3(palette.shadowRgb)};
      vec3 metalMid = ${formatVec3(palette.midRgb)};
      vec3 metalHighlight = ${formatVec3(palette.highlightRgb)};

      float tone = clamp(0.32 + mc * 0.55, 0.0, 1.0);
      vec3 foilBase = mix(metalShadow, metalMid, tone) * (0.82 + 0.24 * diff);

      float glint = (primarySheen * 0.65 + secondarySheen * 0.28 + fresnel * 0.38) * (0.78 + 0.22 * brush);
      vec3 foilColor = mix(foilBase, metalHighlight, clamp(glint * 0.72, 0.0, 0.92)) + metalHighlight * primarySheen * 0.18;

      // Deep matte-black edge ink with a faint physical specular edge
      vec3 edgeInk = vec3(0.012, 0.012, 0.015) + vec3(0.025) * fresnel;

      vec3 twoToneFoil = mix(foilColor, edgeInk, inkMask);
      vec3 finalColor = mix(lit, twoToneFoil, mask * clamp(uIntensity, 0.0, 1.0));

      gl_FragColor = vec4(finalColor, tex.a);
      // Encode linear working color back to the renderer's sRGB output space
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
