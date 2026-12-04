import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const COSMOS_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  // Procedural multi-cell starfield sparkle layer
  float starLayer(vec2 uv, float scale, vec2 shift) {
    vec2 grid = uv * scale + shift;
    vec2 id = floor(grid);
    vec2 f = fract(grid) - 0.5;
    float rnd = hash21(id);
    if (rnd < 0.76) return 0.0;

    vec2 offset = vec2(hash21(id + 13.7), hash21(id + 41.3)) - 0.5;
    vec2 d = f - offset * 0.55;
    float dist = length(d);

    // 4-point star flare + circular sparkle core
    float core = smoothstep(0.16, 0.01, dist);
    float crossFlare = max(
      smoothstep(0.035, 0.0, abs(d.x)) * smoothstep(0.28, 0.0, abs(d.y)),
      smoothstep(0.035, 0.0, abs(d.y)) * smoothstep(0.28, 0.0, abs(d.x))
    );

    float phase = sin(rnd * 28.0 + uTilt.x * 9.0 + uTilt.y * 7.0 + uTime * 1.4) * 0.5 + 0.5;
    return (core + crossFlare * 0.85) * pow(phase, 2.2);
  }

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 1.6);

    // Layered parallax star speckles
    float s1 = starLayer(vUv, 14.0, uTilt * 0.45);
    float s2 = starLayer(vUv + 0.37, 24.0, -uTilt * 0.75);
    float s3 = starLayer(vUv + 0.71, 38.0, uTilt * 1.1);
    float stars = clamp(s1 * 1.1 + s2 * 0.85 + s3 * 0.6, 0.0, 1.5);

    // Deep cosmic iridescent aura behind the stars
    float nebulaHue = fract(0.62 + vUv.y * 0.35 + uTilt.x * 0.55 - uTilt.y * 0.45 + uTime * 0.02);
    vec3 nebula = hsv2rgb(vec3(nebulaHue, 0.72, 0.95));
    vec3 starTint = mix(vec3(0.95, 0.97, 1.0), hsv2rgb(vec3(fract(nebulaHue + 0.25), 0.5, 1.0)), 0.45);

    vec3 cosmicGlow = nebula * (0.16 + 0.35 * fresnel) + starTint * stars * 0.95;
    vec3 finalColor = lit + cosmicGlow * mask * uIntensity;

    gl_FragColor = vec4(finalColor, tex.a);
    // Encode linear working color back to the renderer's sRGB output space
    #include <colorspace_fragment>
  }
`;

/**
 * Multi-layered twinkling starfield holo shader over a shifting astral shimmer.
 */
export const cosmosShader: HoloShaderConfig = {
  id: "cosmos",
  name: "Cosmos Starfield",
  description: "Multi-layered twinkling foil stars over a shifting astral shimmer.",
  defaultMask: "full-face",
  defaultIntensity: 0.45,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: COSMOS_FRAGMENT_SHADER,
};
