import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const OIL_SLICK_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);
    float luma = samplePerceptualLuma(vUv);

    // Thin-film interference phase driven by view angle, tilt, and subtle organic swirl
    float ndotv = clamp(dot(normal, viewDir), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 1.85);
    float swirl = sin(vUv.x * 5.5 + vUv.y * 3.8 + uTilt.x * 2.2) * 0.16
                + cos(vUv.y * 6.5 - vUv.x * 4.0 + uTilt.y * 2.2) * 0.12;
    float phase = (1.0 - ndotv) * 2.4 + vUv.x * 0.55 + vUv.y * 0.4 + uTilt.x * 0.9 - uTilt.y * 0.7 + swirl;

    // Cosine thin-film palette shifting through violet, teal, emerald, and magenta
    vec3 thinFilm = 0.5 + 0.5 * cos(6.28318 * (phase + vec3(0.0, 0.28, 0.62)));
    thinFilm = pow(thinFilm, vec3(1.35));

    // Darkened anodized-titanium base with rich iridescent sheen
    vec3 darkBase = lit * 0.42;
    float sheenStrength = (0.35 + 0.65 * fresnel) * (0.45 + 0.55 * luma);
    vec3 oilSlick = darkBase + thinFilm * sheenStrength * 0.95 + lit * thinFilm * 0.45;

    vec3 finalColor = mix(lit, oilSlick, mask * clamp(uIntensity, 0.0, 1.0));
    gl_FragColor = vec4(finalColor, tex.a);
    #include <colorspace_fragment>
  }
`;

/**
 * Dark anodized titanium / thin-film oil-slick iridescent foil shader.
 */
export const oilSlickShader: HoloShaderConfig = {
  id: "oil-slick",
  name: "Oil Slick",
  description:
    "Dark anodized titanium finish with view-dependent violet, teal, and magenta thin-film iridescence.",
  defaultMask: "full-face",
  defaultIntensity: 0.85,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: OIL_SLICK_FRAGMENT_SHADER,
};
