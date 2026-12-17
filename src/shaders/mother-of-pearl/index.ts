import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const MOTHER_OF_PEARL_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  // Smooth 2D value noise for organic nacreous shell patches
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

  float fbmNacre(vec2 p) {
    float v = 0.0;
    v += 0.55 * valueNoise(p);
    v += 0.30 * valueNoise(p * 2.1 + vec2(3.7, 1.9));
    v += 0.15 * valueNoise(p * 4.3 + vec2(-2.4, 5.1));
    return v;
  }

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);
    float luma = samplePerceptualLuma(vUv);

    // Organic swirling nacre patches that shift pastel hues with viewing angle and tilt
    vec2 warp = vec2(
      fbmNacre(vUv * 3.2 + vec2(uTilt.x * 0.35, 0.0)),
      fbmNacre(vUv * 3.2 + vec2(4.2, uTilt.y * 0.35))
    );
    float nacrePattern = fbmNacre(vUv * 4.4 + warp * 1.15);

    float ndotv = clamp(dot(normal, viewDir), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 1.75);

    // Pastel opal/nacre cosine palette: pearl cream, rose pink, soft aqua-mint, pale lavender
    float phase = nacrePattern * 1.45 + (1.0 - ndotv) * 1.15 + uTilt.x * 0.55 - uTilt.y * 0.45;
    vec3 pastelIridescence = 0.76 + 0.24 * cos(6.28318 * (phase + vec3(0.02, 0.31, 0.58)));

    // Broad milky satin sheen sweeping across the pearlescent surface
    vec3 sheenLight = normalize(vec3(uTilt.x * 1.2 + 0.35, uTilt.y * 1.1 + 0.55, 1.0));
    vec3 halfDir = normalize(sheenLight + viewDir);
    float satinSheen = pow(max(dot(normal, halfDir), 0.0), 14.0);
    float glossySpec = pow(max(dot(normal, halfDir), 0.0), 64.0);

    // Gently lift and pearl-tint the base while preserving artwork readability
    vec3 pearlBase = mix(lit, lit * pastelIridescence * 1.06, 0.52);
    float sheenStrength = (0.28 + 0.45 * fresnel + 0.35 * satinSheen) * (0.45 + 0.55 * luma);
    vec3 motherOfPearl = pearlBase
                       + pastelIridescence * sheenStrength * 0.46
                       + vec3(1.0, 0.98, 0.96) * glossySpec * 0.28;

    vec3 finalColor = mix(lit, motherOfPearl, mask * clamp(uIntensity, 0.0, 1.0));
    gl_FragColor = vec4(finalColor, tex.a);
    #include <colorspace_fragment>
  }
`;

/**
 * Mother-of-Pearl / opal nacre shader with milky pastel iridescence and soft satin sheen.
 */
export const motherOfPearlShader: HoloShaderConfig = {
  id: "mother-of-pearl",
  name: "Mother of Pearl",
  description:
    "Milky opalescent nacre finish with soft pastel pink, aqua, and cream iridescence.",
  defaultMask: "full-face",
  defaultIntensity: 0.85,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: MOTHER_OF_PEARL_FRAGMENT_SHADER,
};
