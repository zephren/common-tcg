import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const GHOST_RARE_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);
    float luma = samplePerceptualLuma(vUv);

    // Derive embossed spectral relief normals from artwork luminance gradients
    vec2 grad = sobelGradient(vUv, 1.35);
    float edgeMag = clamp(length(grad) * 0.85, 0.0, 1.0);
    vec3 reliefNormal = normalize(normal + vec3(-grad.x * 1.65, grad.y * 1.65, 0.0));

    // Tilt-reactive specular light reveals the ghost relief at angled viewing positions
    vec3 keyLight = normalize(vec3(uTilt.x * 1.6 + 0.35, uTilt.y * 1.4 + 0.45, 0.95));
    vec3 halfDir = normalize(keyLight + viewDir);
    float reliefDiff = max(dot(reliefNormal, keyLight), 0.0);
    float reliefSpec = pow(max(dot(reliefNormal, halfDir), 0.0), 28.0);

    float ndotv = clamp(dot(normal, viewDir), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 1.8);
    float tiltReveal = clamp(0.45 + length(uTilt) * 0.85, 0.45, 1.0);

    // Silvery-pearl desaturated ghost base that flattens darks into misty chrome
    float ghostLuma = mix(0.28, 0.92, pow(luma, 0.82));
    vec3 pearlBase = vec3(ghostLuma) * vec3(0.84, 0.89, 0.96);

    // Faint icy cyan-lavender holographic shimmer across the spectral surface
    float holoPhase = vUv.x * 1.1 - vUv.y * 0.85 + uTilt.x * 1.4 + uTilt.y * 1.1 + (1.0 - ndotv) * 1.6;
    vec3 spectralTint = 0.55 + 0.45 * cos(6.28318 * (holoPhase * 0.45 + vec3(0.58, 0.72, 0.86)));
    spectralTint = mix(vec3(0.86, 0.93, 1.0), spectralTint, 0.55);

    // Subtle sheen wave sweeping across the ghostly silver face
    float sweep = fract(vUv.x * 0.75 + vUv.y * 0.55 + uTilt.x * 1.25 - uTilt.y * 0.9);
    float wave = pow(max(0.0, 1.0 - abs(sweep - 0.5) * 2.8), 2.4);

    vec3 ghostRare = pearlBase * (0.68 + 0.38 * reliefDiff * tiltReveal)
                   + spectralTint * (edgeMag * 0.42 * tiltReveal + wave * 0.24 + fresnel * 0.36)
                   + vec3(0.92, 0.97, 1.0) * reliefSpec * 0.48;

    vec3 finalColor = mix(lit, ghostRare, mask * clamp(uIntensity, 0.0, 1.0));
    gl_FragColor = vec4(finalColor, tex.a);
    #include <colorspace_fragment>
  }
`;

/**
 * Ghost Rare spectral foil shader: silvery-pearl monochrome relief with icy view-dependent shimmer.
 */
export const ghostRareShader: HoloShaderConfig = {
  id: "ghost-rare",
  name: "Ghost Rare",
  description:
    "Ethereal silver-pearl spectral relief with icy holographic shimmer that emerges as the card tilts.",
  defaultMask: "art-only",
  defaultIntensity: 0.9,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: GHOST_RARE_FRAGMENT_SHADER,
};
