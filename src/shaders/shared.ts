import * as THREE from "three";
import {
  CARD_FRAME_INNER_RECT,
  CARD_TEXTURE_HEIGHT,
  CARD_TEXTURE_WIDTH,
  RULES_BOX_RECT,
  STANDARD_ART_RECT,
  type CardLayoutRect,
  type CardLayoutRects,
} from "./cardLayout";

/**
 * Converts a pixel-space layout rect into a vec4(cx, cy, halfW, halfH) uniform vector.
 */
function toRectVec4(rect: CardLayoutRect): THREE.Vector4 {
  return new THREE.Vector4(
    rect.x + rect.width / 2,
    rect.y + rect.height / 2,
    rect.width / 2,
    rect.height / 2,
  );
}

/**
 * Builds the Three.js shader uniforms that control holo mask regions (`art-only` and `border-only`)
 * from an adapter's optional `layoutRects`, falling back to the default 750x1050 card layout.
 */
export function createHoloLayoutUniforms(
  layoutRects?: Partial<CardLayoutRects>,
) {
  const artRect = layoutRects?.standardArtRect ?? STANDARD_ART_RECT;
  const frameRect = layoutRects?.frameInnerRect ?? CARD_FRAME_INNER_RECT;
  const rulesRect = layoutRects?.rulesBoxRect ?? RULES_BOX_RECT;

  return {
    uArtRect: { value: toRectVec4(artRect) },
    uArtRadius: { value: artRect.radius },
    uFrameRect: { value: toRectVec4(frameRect) },
    uFrameRadius: { value: frameRect.radius },
    uRulesRect: { value: toRectVec4(rulesRect) },
    uRulesRadius: { value: rulesRect.radius },
  };
}

/**
 * Shared vertex shader for all card front materials.
 * Passes UVs, world-space normal, and view direction for view-dependent holo effects.
 */
export const CARD_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

/**
 * Shared GLSL helpers for card masking, lighting, and procedural noise.
 * Mask modes:
 *   0 = full-face
 *   1 = art-only (top ~2/3 art window, preserving bottom 1/3 rules readability)
 *   2 = border-only (outer card frame + inner divider borders)
 */
export const SHARED_FRAGMENT_HELPERS = /* glsl */ `
  uniform sampler2D uBaseTexture;
  uniform float uTime;
  uniform float uIntensity;
  uniform int uMaskMode;
  uniform vec2 uTilt;
  uniform vec4 uArtRect;
  uniform float uArtRadius;
  uniform vec4 uFrameRect;
  uniform float uFrameRadius;
  uniform vec4 uRulesRect;
  uniform float uRulesRadius;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  // Samples perceptual (gamma-encoded) luminance from uBaseTexture for crisp edge & tone detection
  float samplePerceptualLuma(vec2 uv) {
    vec3 c = texture2D(uBaseTexture, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
    float linLuma = dot(c, vec3(0.299, 0.587, 0.114));
    return pow(max(linLuma, 0.0), 0.4545);
  }

  // Computes 3x3 Sobel gradient (gx, gy) over the 750x1050 card texture
  vec2 sobelGradient(vec2 uv, float scale) {
    vec2 texel = vec2(scale / ${CARD_TEXTURE_WIDTH.toFixed(1)}, scale / ${CARD_TEXTURE_HEIGHT.toFixed(1)});
    float tl = samplePerceptualLuma(uv + vec2(-texel.x,  texel.y));
    float tc = samplePerceptualLuma(uv + vec2(     0.0,  texel.y));
    float tr = samplePerceptualLuma(uv + vec2( texel.x,  texel.y));
    float ml = samplePerceptualLuma(uv + vec2(-texel.x,      0.0));
    float mr = samplePerceptualLuma(uv + vec2( texel.x,      0.0));
    float bl = samplePerceptualLuma(uv + vec2(-texel.x, -texel.y));
    float bc = samplePerceptualLuma(uv + vec2(     0.0, -texel.y));
    float br = samplePerceptualLuma(uv + vec2( texel.x, -texel.y));
    float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
    float gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
    return vec2(gx, gy);
  }

  vec3 hsv2rgb(vec3 c) {
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
  }

  // Signed distance in top-down 750x1050 card texture pixels to a rounded rectangle
  // (negative inside, 0 on border, positive outside)
  float roundedRectSdf(vec2 px, vec2 center, vec2 halfSize, float radius) {
    vec2 q = abs(px - center) - (halfSize - vec2(radius));
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
  }

  // Computes the holo region mask based on uMaskMode
  float computeHoloMask(vec2 uv, int mode) {
    if (mode == 0) {
      return 1.0;
    }

    // Convert WebGL UV (bottom-left origin) to top-down 750x1050 card pixels
    vec2 cardPx = vec2(uv.x * ${CARD_TEXTURE_WIDTH.toFixed(1)}, (1.0 - uv.y) * ${CARD_TEXTURE_HEIGHT.toFixed(1)});

    if (mode == 1) {
      // Art-only: feather inward so foil stays strictly inside the rounded art window
      float artDist = roundedRectSdf(
        cardPx,
        uArtRect.xy,
        uArtRect.zw,
        uArtRadius
      );
      return 1.0 - smoothstep(-1.5, 0.0, artDist);
    }

    // Border-only: outer card border up to the .tcg-card-frame inner edge + crisp ring along the rules box border
    float frameDist = roundedRectSdf(
      cardPx,
      uFrameRect.xy,
      uFrameRect.zw,
      uFrameRadius
    );
    float outerBorder = smoothstep(-1.5, 0.0, frameDist);

    float rulesDist = roundedRectSdf(
      cardPx,
      uRulesRect.xy,
      uRulesRect.zw,
      uRulesRadius
    );
    float rulesOuter = 1.0 - smoothstep(-1.0, 0.5, rulesDist);
    float rulesInner = 1.0 - smoothstep(-6.0, -4.5, rulesDist);
    float rulesBorder = clamp(rulesOuter - rulesInner, 0.0, 1.0);

    return clamp(outerBorder + rulesBorder * 0.85, 0.0, 1.0);
  }

  // Subtle physical card lighting so even non-holo cards feel tactile in 3D
  vec3 applyBaseLighting(vec3 baseColor, vec3 normal, vec3 viewDir) {
    vec3 lightDir = normalize(vec3(0.45, 0.65, 1.0));
    float diff = max(dot(normal, lightDir), 0.0);
    vec3 halfDir = normalize(lightDir + viewDir);
    float spec = pow(max(dot(normal, halfDir), 0.0), 36.0);
    return baseColor * (0.88 + 0.16 * diff) + vec3(0.05) * spec;
  }
`;
