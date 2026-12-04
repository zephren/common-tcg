import * as THREE from "three";
import type { BoosterPackConfig } from "../../../types/pack";
import type { CardRendererAdapter } from "../../types/cardRenderer";

// Physical dimensions (world units) sized to snugly wrap the 2.5 x 3.5 3D cards
export const PACK_WIDTH = 2.74;
export const PACK_BOTTOM_Y = -2.08;
export const PACK_SEAM_Y = 1.54;
export const PACK_TOP_Y = 2.08;
export const PACK_TOTAL_HEIGHT = PACK_TOP_Y - PACK_BOTTOM_Y;
export const PACK_CRIMP_HEIGHT = 0.3;

const BODY_SEG_X = 28;
const BODY_SEG_Y = 28;
const STRIP_SEG_X = 32;
const STRIP_SEG_Y = 8;

export type DrawPackEmblemFn = NonNullable<
  CardRendererAdapter["drawPackEmblem"]
>;

export interface BoosterPackRig {
  rootGroup: THREE.Group;
  bodyGroup: THREE.Group;
  stripGroup: THREE.Group;
  seamGlowMesh: THREE.Mesh;
  seamHitMesh: THREE.Mesh;
  bodyHitMesh: THREE.Mesh;
  /** Updates the detachable top strip vertices for an interactive or animated tear. */
  setTearProgress: (progress: number, direction: 1 | -1) => void;
  /** Updates hover highlight intensity along the tear seam (0 to 1). */
  setSeamHighlight: (intensity: number) => void;
  /** Disposes all geometries, materials, and textures owned by the pack rig. */
  dispose: () => void;
}

/**
 * Computes the Z half-thickness of the puffed foil pouch at local (x, y).
 * Flattens into crimped seals at the top and bottom edges and bulges smoothly over the cards.
 */
function samplePouchHalfDepth(x: number, y: number): number {
  const nx = Math.max(-1, Math.min(1, x / (PACK_WIDTH / 2)));
  const xProfile = Math.pow(Math.max(0, 1 - nx * nx), 0.55);

  const bottomCrimpTop = PACK_BOTTOM_Y + PACK_CRIMP_HEIGHT;
  const topCrimpBottom = PACK_TOP_Y - PACK_CRIMP_HEIGHT;

  // Vertical crimp ridges along top and bottom sealed bands
  const crimpRipple = 0.008 * Math.sin(x * 36);

  if (y <= bottomCrimpTop) {
    const t = Math.max(0, (y - PACK_BOTTOM_Y) / PACK_CRIMP_HEIGHT);
    return 0.016 + crimpRipple * (1 - t * 0.4) + 0.02 * t * t * xProfile;
  }

  if (y >= topCrimpBottom) {
    const t = Math.max(0, (PACK_TOP_Y - y) / PACK_CRIMP_HEIGHT);
    return 0.016 + crimpRipple * (1 - t * 0.4) + 0.02 * t * t * xProfile;
  }

  // Smooth pillow bulge across the main card chamber
  const bodySpan = topCrimpBottom - bottomCrimpTop;
  const ny = ((y - bottomCrimpTop) / bodySpan) * 2 - 1;
  const yProfile = Math.pow(Math.max(0, 1 - ny * ny * 0.85), 0.65);

  return 0.022 + 0.165 * xProfile * yProfile;
}

/**
 * Builds one face (front or back) of a puffed foil pouch slice spanning [yMin, yMax].
 * UVs map continuously across the full pack height so front/back artwork aligns across the seam.
 */
function createPouchSurfaceGeometry(
  yMin: number,
  yMax: number,
  segX: number,
  segY: number,
  side: 1 | -1,
): THREE.BufferGeometry {
  const cols = segX + 1;
  const rows = segY + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  let ptr = 0;
  let uvPtr = 0;

  for (let iy = 0; iy <= segY; iy += 1) {
    const ty = iy / segY;
    const y = yMin + (yMax - yMin) * ty;
    const vFull = (y - PACK_BOTTOM_Y) / PACK_TOTAL_HEIGHT;

    for (let ix = 0; ix <= segX; ix += 1) {
      const tx = ix / segX;
      const x = -PACK_WIDTH / 2 + PACK_WIDTH * tx;
      const halfDepth = samplePouchHalfDepth(x, y);

      // Subtle center fin ridge on the back face for foil-pack realism
      const backFin =
        side === -1 && Math.abs(x) < 0.09
          ? 0.028 * (1 - Math.abs(x) / 0.09)
          : 0;

      const z = side * (halfDepth + backFin);

      positions[ptr++] = x;
      positions[ptr++] = y;
      positions[ptr++] = z;

      // Mirror U on the back face so text reads left-to-right when flipped around Y
      uvs[uvPtr++] = side === 1 ? tx : 1 - tx;
      uvs[uvPtr++] = vFull;
    }
  }

  for (let iy = 0; iy < segY; iy += 1) {
    for (let ix = 0; ix < segX; ix += 1) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;

      if (side === 1) {
        indices.push(a, b, d, a, d, c);
      } else {
        indices.push(a, d, b, a, c, d);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Generic geometric monochrome medallion fallback used when a game's CardRendererAdapter
 * does not supply a custom `drawPackEmblem` painter.
 */
function drawDefaultPackEmblem(
  ctx: CanvasRenderingContext2D,
  _pack: BoosterPackConfig<string, string, string>,
  cx: number,
  cy: number,
  radius: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = "#f4f4f5";
  ctx.fillStyle = "rgba(244, 244, 245, 0.14)";
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Outer medallion ring
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.84, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.32)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Stacked cards silhouette
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 4.5;
  const w = radius * 0.52;
  const h = radius * 0.7;
  ctx.strokeRect(-w / 2 - 7, -h / 2 - 5, w, h);
  ctx.fillStyle = "#18181b";
  ctx.fillRect(-w / 2 + 7, -h / 2 + 5, w, h);
  ctx.strokeRect(-w / 2 + 7, -h / 2 + 5, w, h);

  ctx.restore();
}

/**
 * Draws wrapped centered text onto the 2D canvas and returns the ending Y coordinate.
 */
function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
): number {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) {
    lines.push(current);
  }

  let y = startY;
  for (const line of lines) {
    ctx.fillText(line, centerX, y);
    y += lineHeight;
  }
  return y;
}

/**
 * Draws the metallic vertical crimp grooves used at the top and bottom of the foil wrapper.
 */
function drawCrimpBand(
  ctx: CanvasRenderingContext2D,
  width: number,
  yStart: number,
  bandHeight: number,
): void {
  const grad = ctx.createLinearGradient(0, yStart, 0, yStart + bandHeight);
  grad.addColorStop(0, "#3f3f46");
  grad.addColorStop(0.5, "#71717a");
  grad.addColorStop(1, "#27272a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, yStart, width, bandHeight);

  // Repeating vertical crimp teeth
  const toothSpacing = 12;
  for (let x = 0; x < width; x += toothSpacing) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    ctx.fillRect(x, yStart, 4, bandHeight);
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.fillRect(x + 4, yStart, 4, bandHeight);
  }
}

/**
 * Renders the procedural grayscale metallic front wrapper texture for a specific booster pack.
 */
function createPackFrontTexture(
  pack: BoosterPackConfig<string, string, string>,
  maxAnisotropy: number,
  drawPackEmblem?: DrawPackEmblemFn,
): THREE.CanvasTexture {
  const width = 512;
  const height = 768;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    const fallback = new THREE.CanvasTexture(canvas);
    fallback.colorSpace = THREE.SRGBColorSpace;
    return fallback;
  }

  // Base dark brushed metallic grayscale gradient
  const baseGrad = ctx.createLinearGradient(0, 0, width, height);
  baseGrad.addColorStop(0, "#1f1f23");
  baseGrad.addColorStop(0.28, "#34343a");
  baseGrad.addColorStop(0.52, "#18181c");
  baseGrad.addColorStop(0.76, "#2e2e34");
  baseGrad.addColorStop(1, "#141418");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle diagonal foil sheen bands
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  const sheenGrad = ctx.createLinearGradient(0, 120, width, 620);
  sheenGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
  sheenGrad.addColorStop(0.35, "rgba(255, 255, 255, 0.08)");
  sheenGrad.addColorStop(0.5, "rgba(255, 255, 255, 0.18)");
  sheenGrad.addColorStop(0.65, "rgba(255, 255, 255, 0.06)");
  sheenGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // Top & bottom crimped seal bands mapped to the 3D crimp geometry
  const crimpPx = Math.round((PACK_CRIMP_HEIGHT / PACK_TOTAL_HEIGHT) * height);
  const seamPx = Math.round(
    ((PACK_TOP_Y - PACK_SEAM_Y) / PACK_TOTAL_HEIGHT) * height,
  );

  drawCrimpBand(ctx, width, 0, crimpPx);
  drawCrimpBand(ctx, width, height - crimpPx, crimpPx);

  // Tear-strip collar between top crimp and tear seam
  ctx.fillStyle = "#27272a";
  ctx.fillRect(0, crimpPx, width, seamPx - crimpPx);

  // Subtle tear-strip chevrons and label above the seam
  ctx.fillStyle = "rgba(244, 244, 245, 0.65)";
  ctx.font = "600 13px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("TEAR ACROSS TO OPEN", width / 2, (crimpPx + seamPx) / 2);

  // Dashed metallic tear perforation line right at seamPx
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(18, seamPx);
  ctx.lineTo(width - 18, seamPx);
  ctx.stroke();
  ctx.restore();

  // Small V-shaped tear notches on left and right edges at the seam
  ctx.fillStyle = "#09090b";
  ctx.beginPath();
  ctx.moveTo(0, seamPx - 9);
  ctx.lineTo(16, seamPx);
  ctx.lineTo(0, seamPx + 9);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(width, seamPx - 9);
  ctx.lineTo(width - 16, seamPx);
  ctx.lineTo(width, seamPx + 9);
  ctx.closePath();
  ctx.fill();

  // Inner architectural foil frame below the tear seam
  const frameTop = seamPx + 24;
  const frameBottom = height - crimpPx - 24;
  const frameLeft = 30;
  const frameWidth = width - frameLeft * 2;
  const frameHeight = frameBottom - frameTop;

  ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
  ctx.lineWidth = 2;
  ctx.strokeRect(frameLeft, frameTop, frameWidth, frameHeight);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
  ctx.lineWidth = 1;
  ctx.strokeRect(
    frameLeft + 10,
    frameTop + 10,
    frameWidth - 20,
    frameHeight - 20,
  );

  // Top series kicker
  ctx.fillStyle = "rgba(212, 212, 216, 0.72)";
  ctx.font = "600 14px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const categoryLabel =
    pack.category === "special" ? "SPECIAL EDITION" : "FACTION BOOSTER";
  ctx.fillText(categoryLabel, width / 2, frameTop + 26);

  // Center emblem (delegated to game's CardRendererAdapter or generic geometric fallback)
  const paintEmblem = drawPackEmblem ?? drawDefaultPackEmblem;
  paintEmblem(ctx, pack, width / 2, frameTop + 178, 86);

  // Pack name
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 32px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const afterTitleY = drawWrappedText(
    ctx,
    pack.name.toUpperCase(),
    width / 2,
    frameTop + 296,
    frameWidth - 48,
    38,
  );

  // Subtitle
  ctx.fillStyle = "rgba(212, 212, 216, 0.8)";
  ctx.font = "500 16px system-ui, -apple-system, sans-serif";
  drawWrappedText(
    ctx,
    pack.subtitle,
    width / 2,
    afterTitleY + 12,
    frameWidth - 56,
    22,
  );

  // Horizontal divider above footer spec bar
  const footerY = frameBottom - 62;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(frameLeft + 26, footerY);
  ctx.lineTo(frameLeft + frameWidth - 26, footerY);
  ctx.stroke();

  // Footer spec label
  ctx.fillStyle = "#e4e4e7";
  ctx.font = "600 15px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    `${pack.slots.length} COLLECTIBLE CARDS  •  DAILY PACK`,
    width / 2,
    footerY + 30,
  );

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(maxAnisotropy, 16);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Renders the procedural grayscale metallic back wrapper texture with a center fin seal.
 */
function createPackBackTexture(
  pack: BoosterPackConfig<string, string, string>,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const width = 512;
  const height = 768;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    const fallback = new THREE.CanvasTexture(canvas);
    fallback.colorSpace = THREE.SRGBColorSpace;
    return fallback;
  }

  const baseGrad = ctx.createLinearGradient(0, 0, width, height);
  baseGrad.addColorStop(0, "#1c1c20");
  baseGrad.addColorStop(0.5, "#2b2b31");
  baseGrad.addColorStop(1, "#16161a");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  const crimpPx = Math.round((PACK_CRIMP_HEIGHT / PACK_TOTAL_HEIGHT) * height);
  const seamPx = Math.round(
    ((PACK_TOP_Y - PACK_SEAM_Y) / PACK_TOTAL_HEIGHT) * height,
  );
  drawCrimpBand(ctx, width, 0, crimpPx);
  drawCrimpBand(ctx, width, height - crimpPx, crimpPx);

  // Vertical center fin-seal shading
  const finGrad = ctx.createLinearGradient(
    width / 2 - 22,
    0,
    width / 2 + 22,
    0,
  );
  finGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
  finGrad.addColorStop(0.42, "rgba(0, 0, 0, 0.45)");
  finGrad.addColorStop(0.5, "rgba(255, 255, 255, 0.24)");
  finGrad.addColorStop(0.58, "rgba(0, 0, 0, 0.45)");
  finGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = finGrad;
  ctx.fillRect(width / 2 - 22, crimpPx, 44, height - crimpPx * 2);

  // Subtle dashed tear line on the back too
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(18, seamPx);
  ctx.lineTo(width - 18, seamPx);
  ctx.stroke();
  ctx.restore();

  // Minimal back info panel
  ctx.fillStyle = "rgba(24, 24, 27, 0.72)";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(68, 260, width - 136, 210);
  ctx.strokeRect(68, 260, width - 136, 210);

  ctx.fillStyle = "#f4f4f5";
  ctx.font = "700 18px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(pack.name.toUpperCase(), width / 2, 290);

  ctx.fillStyle = "rgba(212, 212, 216, 0.78)";
  ctx.font = "500 14px system-ui, -apple-system, sans-serif";
  drawWrappedText(
    ctx,
    `Contains ${pack.slots.length} randomized cards with a chance at Holo finishes and Full-Art variants.`,
    width / 2,
    330,
    width - 180,
    22,
  );

  // Stylized monochrome barcode accent near bottom
  const barY = height - crimpPx - 78;
  const barXStart = width / 2 - 72;
  ctx.fillStyle = "rgba(244, 244, 245, 0.55)";
  const barWidths = [3, 6, 2, 4, 7, 2, 3, 5, 2, 6, 3, 2, 5, 4, 2, 6, 3, 4];
  let cursorX = barXStart;
  for (let i = 0; i < barWidths.length; i += 1) {
    const bw = barWidths[i];
    ctx.fillRect(cursorX, barY, bw, 36);
    cursorX += bw + (i % 2 === 0 ? 4 : 3);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(maxAnisotropy, 16);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Builds the complete interactive 3D grayscale foil booster pack rig:
 * puffed pouch body, deformable tear-off top strip, seam highlight, and raycast hit volumes.
 */
export function createBoosterPackRig(
  pack: BoosterPackConfig<string, string, string>,
  maxAnisotropy: number,
  drawPackEmblem?: DrawPackEmblemFn,
): BoosterPackRig {
  const rootGroup = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const stripGroup = new THREE.Group();
  rootGroup.add(bodyGroup);
  rootGroup.add(stripGroup);

  const frontTexture = createPackFrontTexture(
    pack,
    maxAnisotropy,
    drawPackEmblem,
  );
  const backTexture = createPackBackTexture(pack, maxAnisotropy);

  const frontMaterial = new THREE.MeshStandardMaterial({
    map: frontTexture,
    metalness: 0.62,
    roughness: 0.3,
    side: THREE.FrontSide,
  });

  const backMaterial = new THREE.MeshStandardMaterial({
    map: backTexture,
    metalness: 0.62,
    roughness: 0.34,
    side: THREE.FrontSide,
  });

  // Dark metallic silver-charcoal interior visible once the top strip peels away
  const interiorMaterial = new THREE.MeshStandardMaterial({
    color: 0x27272a,
    metalness: 0.85,
    roughness: 0.25,
    side: THREE.BackSide,
  });

  // Pouch body (below the tear seam)
  const bodyFrontGeo = createPouchSurfaceGeometry(
    PACK_BOTTOM_Y,
    PACK_SEAM_Y,
    BODY_SEG_X,
    BODY_SEG_Y,
    1,
  );
  const bodyBackGeo = createPouchSurfaceGeometry(
    PACK_BOTTOM_Y,
    PACK_SEAM_Y,
    BODY_SEG_X,
    BODY_SEG_Y,
    -1,
  );

  bodyGroup.add(new THREE.Mesh(bodyFrontGeo, frontMaterial));
  bodyGroup.add(new THREE.Mesh(bodyBackGeo, backMaterial));
  // Interior liner meshes using BackSide so looking into the open top shows foil interior
  bodyGroup.add(new THREE.Mesh(bodyFrontGeo, interiorMaterial));
  bodyGroup.add(new THREE.Mesh(bodyBackGeo, interiorMaterial));

  // Detachable top tear strip (above the tear seam)
  const stripFrontGeo = createPouchSurfaceGeometry(
    PACK_SEAM_Y,
    PACK_TOP_Y,
    STRIP_SEG_X,
    STRIP_SEG_Y,
    1,
  );
  const stripBackGeo = createPouchSurfaceGeometry(
    PACK_SEAM_Y,
    PACK_TOP_Y,
    STRIP_SEG_X,
    STRIP_SEG_Y,
    -1,
  );

  const stripFrontRest = new Float32Array(
    (stripFrontGeo.attributes.position as THREE.BufferAttribute).array,
  );
  const stripBackRest = new Float32Array(
    (stripBackGeo.attributes.position as THREE.BufferAttribute).array,
  );

  stripGroup.add(new THREE.Mesh(stripFrontGeo, frontMaterial));
  stripGroup.add(new THREE.Mesh(stripBackGeo, backMaterial));
  stripGroup.add(new THREE.Mesh(stripFrontGeo, interiorMaterial));
  stripGroup.add(new THREE.Mesh(stripBackGeo, interiorMaterial));

  // Subtle luminous silver guide bar along the tear seam that brightens on hover or drag
  const seamGlowGeo = new THREE.PlaneGeometry(PACK_WIDTH * 0.96, 0.042);
  const seamGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const seamGlowMesh = new THREE.Mesh(seamGlowGeo, seamGlowMat);
  seamGlowMesh.position.set(0, PACK_SEAM_Y, 0.115);
  bodyGroup.add(seamGlowMesh);

  // Invisible raycast hit boxes: generous top tear-seam zone vs. pack body
  const invisibleHitMat = new THREE.MeshBasicMaterial({
    visible: false,
  });

  const seamHitGeo = new THREE.BoxGeometry(PACK_WIDTH + 0.45, 0.95, 0.6);
  const seamHitMesh = new THREE.Mesh(seamHitGeo, invisibleHitMat);
  seamHitMesh.position.set(0, PACK_SEAM_Y + 0.16, 0);
  rootGroup.add(seamHitMesh);

  const bodyHitGeo = new THREE.BoxGeometry(
    PACK_WIDTH + 0.15,
    PACK_SEAM_Y - PACK_BOTTOM_Y,
    0.55,
  );
  const bodyHitMesh = new THREE.Mesh(bodyHitGeo, invisibleHitMat);
  bodyHitMesh.position.set(0, (PACK_BOTTOM_Y + PACK_SEAM_Y) / 2 - 0.12, 0);
  rootGroup.add(bodyHitMesh);

  /**
   * Deforms a single strip surface's vertices so the torn side lifts, peels, and curls away
   * cleanly behind the moving tear front while the untorn side remains sealed.
   */
  const deformStripGeometry = (
    geo: THREE.BufferGeometry,
    restPositions: Float32Array,
    progress: number,
    direction: 1 | -1,
  ) => {
    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const clampedProgress = Math.max(0, Math.min(1, progress));

    for (let i = 0; i < arr.length; i += 3) {
      const rx = restPositions[i];
      const ry = restPositions[i + 1];
      const rz = restPositions[i + 2];

      // Normalized coordinate u in [0, 1] along the active tear direction
      const u =
        direction === 1
          ? (rx + PACK_WIDTH / 2) / PACK_WIDTH
          : (PACK_WIDTH / 2 - rx) / PACK_WIDTH;

      if (clampedProgress <= 0.0001 || u >= clampedProgress) {
        arr[i] = rx;
        arr[i + 1] = ry;
        arr[i + 2] = rz;
        continue;
      }

      // Distance behind the active tear front (0 at tear tip, increasing toward torn edge)
      const behind = clampedProgress - u;
      const peel = Math.min(1, behind * 1.45);
      const peelSq = peel * peel;

      // Lift upward, bend slightly in the pull direction, and curl forward toward the camera
      const liftY = peel * 0.42 + peelSq * 0.48;
      const curlZ = Math.sin(peel * Math.PI * 0.65) * 0.52 + peelSq * 0.25;
      const shiftX = direction * peelSq * 0.22;

      // Upper vertices of the strip swing slightly further than the seam edge for natural foil curl
      const stripHeightFactor = (ry - PACK_SEAM_Y) / (PACK_TOP_Y - PACK_SEAM_Y);
      const curlPitch = stripHeightFactor * peel * 0.18;

      arr[i] = rx + shiftX;
      arr[i + 1] = ry + liftY - curlPitch * 0.25;
      arr[i + 2] = rz + curlZ + curlPitch;
    }

    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
  };

  let lastProgress = -1;
  let lastDirection: 1 | -1 = 1;

  const setTearProgress = (progress: number, direction: 1 | -1) => {
    const clamped = Math.max(0, Math.min(1, progress));
    if (
      Math.abs(clamped - lastProgress) < 0.0005 &&
      direction === lastDirection
    ) {
      return;
    }
    lastProgress = clamped;
    lastDirection = direction;

    deformStripGeometry(stripFrontGeo, stripFrontRest, clamped, direction);
    deformStripGeometry(stripBackGeo, stripBackRest, clamped, direction);
  };

  const setSeamHighlight = (intensity: number) => {
    const clamped = Math.max(0, Math.min(1, intensity));
    seamGlowMat.opacity = 0.12 + clamped * 0.58;
    seamGlowMesh.scale.y = 1 + clamped * 0.7;
  };

  const dispose = () => {
    bodyFrontGeo.dispose();
    bodyBackGeo.dispose();
    stripFrontGeo.dispose();
    stripBackGeo.dispose();
    seamGlowGeo.dispose();
    seamHitGeo.dispose();
    bodyHitGeo.dispose();

    frontMaterial.dispose();
    backMaterial.dispose();
    interiorMaterial.dispose();
    seamGlowMat.dispose();
    invisibleHitMat.dispose();

    frontTexture.dispose();
    backTexture.dispose();
  };

  return {
    rootGroup,
    bodyGroup,
    stripGroup,
    seamGlowMesh,
    seamHitMesh,
    bodyHitMesh,
    setTearProgress,
    setSeamHighlight,
    dispose,
  };
}
