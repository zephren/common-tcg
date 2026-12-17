import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const LENTICULAR_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  void main() {
    vec4 baseTex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 litBase = applyBaseLighting(baseTex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);
    float amount = mask * clamp(uIntensity, 0.0, 1.0);

    // Fine vertical cylindrical lenticule ribs across the card width
    float ribPhase = vUv.x * 240.0;
    float ribSlope = cos(ribPhase);
    float ribProfile = 0.5 + 0.5 * sin(ribPhase);

    // Subtle tilt-driven horizontal RGB separation and lens refraction
    float luma = samplePerceptualLuma(vUv);
    float splitStrength = (0.0008 + 0.0024 * abs(uTilt.x)) * (0.55 + 0.45 * ribProfile) * amount;
    float shift = (uTilt.x * 0.0042 + ribSlope * 0.0006) * (luma - 0.45) * amount;

    vec2 uvR = clamp(vUv + vec2(shift + splitStrength, 0.0), vec2(0.002), vec2(0.998));
    vec2 uvG = clamp(vUv + vec2(shift, 0.0), vec2(0.002), vec2(0.998));
    vec2 uvB = clamp(vUv + vec2(shift - splitStrength, 0.0), vec2(0.002), vec2(0.998));

    vec3 refractedTex = vec3(
      texture2D(uBaseTexture, uvR).r,
      texture2D(uBaseTexture, uvG).g,
      texture2D(uBaseTexture, uvB).b
    );
    vec3 litRefracted = applyBaseLighting(refractedTex, normal, viewDir);

    // Delicate specular ridge highlights along the lenticular grooves on horizontal tilt
    vec3 ribNormal = normalize(normal + vec3(ribSlope * 0.18, 0.0, 0.0));
    vec3 lightDir = normalize(vec3(uTilt.x * 1.35 + 0.25, uTilt.y * 0.4 + 0.5, 1.0));
    vec3 halfDir = normalize(lightDir + viewDir);
    float ribSpec = pow(max(dot(ribNormal, halfDir), 0.0), 48.0);

    // Soft prismatic shimmer band sweeping horizontally as the card tilts left/right
    float sweep = fract(vUv.x * 1.4 + uTilt.x * 1.85 + ribProfile * 0.06);
    float band = pow(max(0.0, 1.0 - abs(sweep - 0.5) * 3.6), 2.6);
    vec3 bandColor = hsv2rgb(vec3(fract(vUv.x * 0.9 + uTilt.x * 1.1 + 0.55), 0.36, 1.0));

    // Gentle vertical groove shading for tactile ribbed lens depth without muddying text
    float grooveShade = 0.965 + 0.055 * ribProfile;
    vec3 lenticular = litRefracted * grooveShade
                    + bandColor * band * 0.09
                    + vec3(0.92, 0.96, 1.0) * ribSpec * 0.18;

    vec3 finalColor = mix(litBase, lenticular, amount);
    gl_FragColor = vec4(finalColor, baseTex.a);
    #include <colorspace_fragment>
  }
`;

/**
 * Vertical micro-ribbed lenticular lens shader with subtle horizontal tilt refraction and ridge sheen.
 */
export const lenticularShader: HoloShaderConfig = {
  id: "lenticular",
  name: "Lenticular",
  description:
    "Vertical micro-ribbed lenticular lens finish with subtle tilt-driven RGB refraction and ridge shimmer.",
  defaultMask: "art-only",
  defaultIntensity: 0.65,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: LENTICULAR_FRAGMENT_SHADER,
};
