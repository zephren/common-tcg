import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const CRACKED_ICE_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);

    // Voronoi crystal shards in aspect-corrected card space
    vec2 p = vec2(vUv.x * 14.0, vUv.y * 19.6);
    vec2 cell = floor(p);
    vec2 local = fract(p);

    float minDist = 10.0;
    float secondDist = 10.0;
    vec2 bestCell = vec2(0.0);

    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 neighbor = vec2(float(x), float(y));
        vec2 cellId = cell + neighbor;
        vec2 jitter = hash22(cellId);
        vec2 diff = neighbor + jitter - local;
        float d = length(diff);
        if (d < minDist) {
          secondDist = minDist;
          minDist = d;
          bestCell = cellId;
        } else if (d < secondDist) {
          secondDist = d;
        }
      }
    }

    // Per-shard pseudo-normal with tight specular exponent so only angled facets glint
    vec2 randTilt = hash22(bestCell) * 2.0 - 1.0;
    vec3 facetNormal = normalize(normal + vec3(randTilt * 0.65, 0.0));
    vec3 lightDir = normalize(vec3(0.45 + uTilt.x * 1.4, 0.55 - uTilt.y * 1.4, 1.0));
    vec3 halfDir = normalize(lightDir + viewDir);
    float facetSpec = pow(max(dot(facetNormal, halfDir), 0.0), 28.0);
    float facetBroad = pow(max(dot(facetNormal, halfDir), 0.0), 6.0) * 0.08;

    // Delicate crystalline crack lines between Voronoi facets
    float crackLine = 1.0 - smoothstep(0.0, 0.04, secondDist - minDist);
    float shardHue = fract(hash21(bestCell) * 0.35 + uTilt.x * 0.45 - uTilt.y * 0.35 + 0.52);
    vec3 iceTint = mix(vec3(0.86, 0.94, 1.0), hsv2rgb(vec3(shardHue, 0.42, 1.0)), 0.45);

    vec3 iceFoil = iceTint * (facetSpec * 0.85 + facetBroad) + vec3(0.85, 0.93, 1.0) * crackLine * 0.12;
    vec3 finalColor = lit + iceFoil * mask * uIntensity;

    gl_FragColor = vec4(finalColor, tex.a);
    #include <colorspace_fragment>
  }
`;

/**
 * Shattered Voronoi crystal foil shader where individual facets flash independently on tilt.
 */
export const crackedIceShader: HoloShaderConfig = {
  id: "cracked-ice",
  name: "Cracked Ice",
  description:
    "Shattered crystal Voronoi facets that catch and flash light independently as you tilt.",
  defaultMask: "full-face",
  defaultIntensity: 0.15,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: CRACKED_ICE_FRAGMENT_SHADER,
};
