import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const CAUSTICS_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  // Cellular Voronoi ridge distance driven purely by card orientation (no time animation)
  float causticLayer(vec2 uv, float scale, vec2 tiltPhase) {
    // Organic domain warp so filaments curve like refracted water rather than straight polygons
    vec2 warped = uv + vec2(
      sin(uv.y * 9.0 + tiltPhase.x * 1.4) * 0.022,
      cos(uv.x * 8.0 + tiltPhase.y * 1.4) * 0.022
    );
    vec2 p = warped * scale;
    vec2 cell = floor(p);
    vec2 frac = fract(p);

    float minDist1 = 8.0;
    float minDist2 = 8.0;

    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 neighbor = vec2(float(x), float(y));
        vec2 seed = hash22(cell + neighbor);
        // Shift focal points smoothly with card tilt so the web ripples as you rotate the card
        vec2 point = neighbor + 0.5 + 0.32 * sin(tiltPhase.x * 1.6 - tiltPhase.y * 1.2 + 6.28318 * seed);
        float d = length(point - frac);
        if (d < minDist1) {
          minDist2 = minDist1;
          minDist1 = d;
        } else if (d < minDist2) {
          minDist2 = d;
        }
      }
    }

    // Crisp, thin filaments along converging ridges
    float edge = minDist2 - minDist1;
    return pow(clamp(1.0 - edge * 3.4, 0.0, 1.0), 4.2);
  }

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);
    float luma = samplePerceptualLuma(vUv);

    // Orientation-only parallax and phase shift
    vec2 driftUv = vUv + vec2(uTilt.x * 0.06, -uTilt.y * 0.06);
    float webPrimary = causticLayer(driftUv, 6.2, uTilt);
    float webSecondary = causticLayer(driftUv + vec2(0.17, -0.11), 9.4, -uTilt * 0.85 + vec2(1.4, -0.9));

    // Very subtle chromatic dispersion along the caustic filaments
    float webR = causticLayer(driftUv + vec2(0.0025, 0.0012), 6.2, uTilt);
    float webB = causticLayer(driftUv - vec2(0.0025, 0.0012), 6.2, uTilt);
    vec3 dispersedWeb = vec3(webR, webPrimary, webB) * 0.68 + vec3(webSecondary) * 0.32;

    // Directional foil light catch: only filaments catching the current tilt angle gleam brightly
    float sweep = fract(vUv.x * 0.65 + vUv.y * 0.5 + uTilt.x * 1.15 - uTilt.y * 0.95);
    float lightCatch = 0.28 + 0.72 * pow(max(0.0, 1.0 - abs(sweep - 0.5) * 2.2), 1.8);
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.1);

    vec3 aquaTint = vec3(0.55, 0.92, 1.0);
    vec3 causticColor = mix(aquaTint, vec3(0.95, 0.99, 1.0), 0.45);
    float strength = (0.32 * lightCatch + 0.16 * fresnel) * (0.65 + 0.35 * luma);

    vec3 caustics = lit + dispersedWeb * causticColor * strength + aquaTint * fresnel * 0.08;

    vec3 finalColor = mix(lit, caustics, mask * clamp(uIntensity, 0.0, 1.0));
    gl_FragColor = vec4(finalColor, tex.a);
    #include <colorspace_fragment>
  }
`;

/**
 * Orientation-driven water caustics foil shader with subtle, wavy light filaments.
 */
export const causticsShader: HoloShaderConfig = {
  id: "caustics",
  name: "Caustics",
  description:
    "Subtle refracted water caustics foil with wavy light filaments that ripple with card tilt.",
  defaultMask: "art-only",
  defaultIntensity: 0.65,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: CAUSTICS_FRAGMENT_SHADER,
};
