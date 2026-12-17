import type { HoloShaderConfig } from "../../ui/types/cardViewer";
import { CARD_VERTEX_SHADER, SHARED_FRAGMENT_HELPERS } from "../shared";

const STAINED_GLASS_FRAGMENT_SHADER = /* glsl */ `
  ${SHARED_FRAGMENT_HELPERS}

  void main() {
    vec4 tex = texture2D(uBaseTexture, vUv);
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDir = normalize(vViewDir);
    vec3 lit = applyBaseLighting(tex.rgb, normal, viewDir);

    float mask = computeHoloMask(vUv, uMaskMode);

    // Voronoi mosaic cells sampling the card texture at each cell's center
    vec2 gridScale = vec2(15.0, 21.0);
    vec2 p = vUv * gridScale;
    vec2 cell = floor(p);
    vec2 local = fract(p);

    float minDist = 10.0;
    float secondDist = 10.0;
    vec2 bestCenterUv = vUv;
    vec2 bestCell = cell;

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
          bestCenterUv = (cellId + jitter) / gridScale;
        } else if (d < secondDist) {
          secondDist = d;
        }
      }
    }

    vec3 cellColor = texture2D(uBaseTexture, clamp(bestCenterUv, vec2(0.001), vec2(0.999))).rgb;

    // Jewel-toned glossy specular highlight per glass pane
    vec2 paneSlope = (hash22(bestCell + 19.3) * 2.0 - 1.0) * 0.28;
    vec3 paneNormal = normalize(normal + vec3(paneSlope, 0.0));
    vec3 lightDir = normalize(vec3(0.4 + uTilt.x * 1.2, 0.6 - uTilt.y * 1.2, 1.0));
    vec3 halfDir = normalize(lightDir + viewDir);
    float spec = pow(max(dot(paneNormal, halfDir), 0.0), 20.0);

    // Slightly deepen saturation for cathedral stained-glass richness
    float cellLuma = dot(cellColor, vec3(0.299, 0.587, 0.114));
    vec3 jewelColor = mix(vec3(cellLuma), cellColor, 1.35) * (0.9 + 0.25 * max(dot(paneNormal, lightDir), 0.0))
                    + vec3(0.9, 0.94, 1.0) * spec * 0.55;

    // Dark lead came borders separating each glass pane
    float leadLine = 1.0 - smoothstep(0.025, 0.08, secondDist - minDist);
    vec3 leadColor = vec3(0.015, 0.016, 0.02);

    vec3 stainedGlass = mix(jewelColor, leadColor, leadLine * 0.92);
    vec3 finalColor = mix(lit, stainedGlass, mask * clamp(uIntensity, 0.0, 1.0));

    gl_FragColor = vec4(finalColor, tex.a);
    #include <colorspace_fragment>
  }
`;

/**
 * Cathedral stained-glass Voronoi mosaic shader with dark lead borders and jewel speculars.
 */
export const stainedGlassShader: HoloShaderConfig = {
  id: "stained-glass",
  name: "Stained Glass",
  description:
    "Cathedral mosaic Voronoi panes with dark lead borders and jewel-toned glass speculars.",
  defaultMask: "art-only",
  defaultIntensity: 0.9,
  vertexShader: CARD_VERTEX_SHADER,
  fragmentShader: STAINED_GLASS_FRAGMENT_SHADER,
};
