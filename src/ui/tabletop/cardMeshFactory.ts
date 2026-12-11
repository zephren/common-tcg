import * as THREE from "three";
import {
  HOLO_SHADERS,
  createHoloLayoutUniforms,
  getHoloMaskUniformValue,
} from "../../shaders";
import type { BaseCollectibleCard, CardVariant } from "../../types/card";
import {
  CARD_CORNER_RADIUS,
  CARD_HEIGHT,
  CARD_THICKNESS,
  CARD_WIDTH,
  createCardEdgeGeometry,
  createCardFaceGeometry,
} from "../lib/cardGeometry";
import { renderCardFaceTexture } from "../lib/cardTextureRenderer";
import type { CardRendererAdapter } from "../types/cardRenderer";
import {
  normalizeMaskForVariant,
  type HoloMaskMode,
  type HoloShaderId,
} from "../types/cardViewer";
import type { CardHighlightState, CardSceneAssetsHandle } from "./types";

/** Creates a closed rounded-rectangle line loop matching the physical card perimeter. */
function createRoundedOutlineGeometry(
  width: number,
  height: number,
  radius: number,
): THREE.BufferGeometry {
  const halfW = width / 2;
  const halfH = height / 2;
  const shape = new THREE.Shape();

  shape.moveTo(-halfW + radius, -halfH);
  shape.lineTo(halfW - radius, -halfH);
  shape.quadraticCurveTo(halfW, -halfH, halfW, -halfH + radius);
  shape.lineTo(halfW, halfH - radius);
  shape.quadraticCurveTo(halfW, halfH, halfW - radius, halfH);
  shape.lineTo(-halfW + radius, halfH);
  shape.quadraticCurveTo(-halfW, halfH, -halfW, halfH - radius);
  shape.lineTo(-halfW, -halfH + radius);
  shape.quadraticCurveTo(-halfW, -halfH, -halfW + radius, -halfH);

  const points = shape.getPoints(48);
  return new THREE.BufferGeometry().setFromPoints(points);
}

/** Shared GPU geometries, materials, and texture caches scoped to one WebGL tabletop canvas. */
export class CardSceneAssets<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> implements CardSceneAssetsHandle<TCard>
{
  readonly faceGeometry: THREE.ShapeGeometry;
  readonly edgeGeometry: THREE.ExtrudeGeometry;
  readonly slotOutlineGeometry: THREE.BufferGeometry;
  readonly hitPlaneGeometry: THREE.PlaneGeometry;
  readonly ringOutlineGeometry: THREE.BufferGeometry;
  readonly edgeMaterial: THREE.MeshStandardMaterial;
  readonly backTexture: THREE.Texture;
  readonly backMaterial: THREE.MeshStandardMaterial;
  readonly placeholderFrontMaterial: THREE.MeshStandardMaterial;
  readonly invisibleHitMaterial: THREE.MeshBasicMaterial;
  readonly maxAnisotropy: number;
  private readonly cardRenderer: CardRendererAdapter<TCard>;

  private badgeTextures = new Map<string, THREE.CanvasTexture>();
  private frontMaterials = new Map<string, THREE.Material>();
  private holoMaterials = new Set<THREE.ShaderMaterial>();
  private loadingFrontPromises = new Map<string, Promise<void>>();
  private loadedFrontKeys = new Set<string>();
  private fallbackTexture: THREE.DataTexture;

  constructor(
    maxAnisotropy: number,
    cardRenderer: CardRendererAdapter<TCard>,
  ) {
    this.maxAnisotropy = maxAnisotropy;
    this.cardRenderer = cardRenderer;

    this.faceGeometry = createCardFaceGeometry();
    this.edgeGeometry = createCardEdgeGeometry();
    this.slotOutlineGeometry = createRoundedOutlineGeometry(
      CARD_WIDTH,
      CARD_HEIGHT,
      CARD_CORNER_RADIUS,
    );
    this.ringOutlineGeometry = createRoundedOutlineGeometry(
      CARD_WIDTH + 0.16,
      CARD_HEIGHT + 0.16,
      CARD_CORNER_RADIUS + 0.04,
    );
    this.hitPlaneGeometry = new THREE.PlaneGeometry(CARD_WIDTH, CARD_HEIGHT);

    // Push the extruded card core slightly deeper in the depth buffer so its
    // flat front/back caps never z-fight with the overlaid face meshes on
    // distant or scaled-down cards (such as opponent hands).
    this.edgeMaterial = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      metalness: 0.5,
      roughness: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
    });

    const loader = new THREE.TextureLoader();
    this.backTexture = loader.load(cardRenderer.cardBackImage);
    this.backTexture.colorSpace = THREE.SRGBColorSpace;
    this.backTexture.anisotropy = Math.min(maxAnisotropy, 16);

    this.backMaterial = new THREE.MeshStandardMaterial({
      map: this.backTexture,
      roughness: 0.48,
      metalness: 0.18,
    });

    this.placeholderFrontMaterial = new THREE.MeshStandardMaterial({
      color: 0x202024,
      roughness: 0.55,
      metalness: 0.15,
    });

    // Invisible raycast-only material for stationary hand card hit planes
    this.invisibleHitMaterial = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // 1x1 neutral charcoal fallback texture for holo ShaderMaterials before rasterization finishes
    this.fallbackTexture = new THREE.DataTexture(
      new Uint8Array([32, 32, 36, 255]),
      1,
      1,
    );
    this.fallbackTexture.needsUpdate = true;

    // Mark shared geometries and materials so transient group clears never dispose them
    this.faceGeometry.userData.shared = true;
    this.edgeGeometry.userData.shared = true;
    this.slotOutlineGeometry.userData.shared = true;
    this.ringOutlineGeometry.userData.shared = true;
    this.hitPlaneGeometry.userData.shared = true;
    this.edgeMaterial.userData.shared = true;
    this.backMaterial.userData.shared = true;
    this.placeholderFrontMaterial.userData.shared = true;
    this.invisibleHitMaterial.userData.shared = true;
  }

  /**
   * Advances time & gentle shimmer tilt on all active holo card ShaderMaterials on the table.
   */
  updateHoloTime(elapsedSeconds: number): void {
    const tiltX = Math.sin(elapsedSeconds * 0.85) * 0.28;
    const tiltY = Math.cos(elapsedSeconds * 0.65) * 0.18;
    for (const mat of this.holoMaterials) {
      mat.uniforms.uTime.value = elapsedSeconds;
      mat.uniforms.uTilt.value.set(tiltX, tiltY);
    }
  }

  private resolveFrontMaterialMeta(
    card: TCard,
    acted = false,
    holoShader: HoloShaderId = "none",
    variant?: CardVariant,
    holoMask?: HoloMaskMode,
  ): {
    key: string;
    resolvedVariant: CardVariant;
    resolvedMask: HoloMaskMode;
  } {
    const resolvedVariant = variant ?? "standard";
    const resolvedMask =
      holoShader !== "none"
        ? normalizeMaskForVariant(
            holoMask ?? HOLO_SHADERS[holoShader].defaultMask,
            resolvedVariant,
          )
        : "full-face";
    const key = `${card.id}::${resolvedVariant}::${acted ? "acted" : "ready"}::${holoShader}::${resolvedMask}`;
    return { key, resolvedVariant, resolvedMask };
  }

  /**
   * Ensures rasterization has started for a card's front material.
   * Returns `null` when the texture is already ready on the GPU, or a Promise that
   * settles once rasterization finishes so animations can avoid flashing an unready face.
   */
  preloadCardFrontMaterial(
    card: TCard,
    acted = false,
    holoShader: HoloShaderId = "none",
    variant?: CardVariant,
    holoMask?: HoloMaskMode,
  ): Promise<void> | null {
    const { key } = this.resolveFrontMaterialMeta(
      card,
      acted,
      holoShader,
      variant,
      holoMask,
    );
    if (this.loadedFrontKeys.has(key)) {
      return null;
    }
    this.getCardFrontMaterial(card, acted, holoShader, variant, holoMask);
    return this.loadingFrontPromises.get(key) ?? null;
  }

  /**
   * Returns a cached Material for a card face (MeshStandardMaterial for matte,
   * or a GLSL holo ShaderMaterial when holoShader !== "none") and asynchronously
   * populates its rasterized HTML+CSS CanvasTexture via cardTextureRenderer.
   */
  getCardFrontMaterial(
    card: TCard,
    acted = false,
    holoShader: HoloShaderId = "none",
    variant?: CardVariant,
    holoMask?: HoloMaskMode,
  ): THREE.Material {
    const { key, resolvedVariant, resolvedMask } = this.resolveFrontMaterialMeta(
      card,
      acted,
      holoShader,
      variant,
      holoMask,
    );
    const existing = this.frontMaterials.get(key);
    if (existing) {
      return existing;
    }

    if (holoShader !== "none") {
      const shaderConfig = HOLO_SHADERS[holoShader];
      const material = new THREE.ShaderMaterial({
        vertexShader: shaderConfig.vertexShader,
        fragmentShader: shaderConfig.fragmentShader,
        uniforms: {
          uBaseTexture: { value: this.fallbackTexture },
          uTime: { value: 0 },
          uIntensity: {
            value: acted
              ? shaderConfig.defaultIntensity * 0.65
              : shaderConfig.defaultIntensity,
          },
          uMaskMode: {
            value: getHoloMaskUniformValue(resolvedMask),
          },
          uTilt: { value: new THREE.Vector2(0, 0) },
          ...createHoloLayoutUniforms(this.cardRenderer.layoutRects),
        },
      });
      material.userData.shared = true;
      this.frontMaterials.set(key, material);
      this.holoMaterials.add(material);

      if (!this.loadingFrontPromises.has(key)) {
        const readyPromise = renderCardFaceTexture(
          card,
          resolvedVariant,
          this.maxAnisotropy,
          this.cardRenderer,
        )
          .then((texture) => {
            material.uniforms.uBaseTexture.value = texture;
            material.needsUpdate = true;
            this.loadedFrontKeys.add(key);
          })
          .catch((err) => {
            console.error(
              `[CardSceneAssets] Failed to rasterize holo card face for ${card.id}:`,
              err,
            );
            this.loadedFrontKeys.add(key);
          })
          .finally(() => {
            this.loadingFrontPromises.delete(key);
          });
        this.loadingFrontPromises.set(key, readyPromise);
      }

      return material;
    }

    // Use the neutral charcoal fallback texture until async rasterization completes
    // so cards never flash solid white while their CanvasTexture is still loading.
    const material = new THREE.MeshStandardMaterial({
      color: acted ? 0x9ca3af : 0xffffff,
      map: this.fallbackTexture,
      roughness: 0.45,
      metalness: 0.12,
    });
    material.userData.shared = true;
    this.frontMaterials.set(key, material);

    if (!this.loadingFrontPromises.has(key)) {
      const readyPromise = renderCardFaceTexture(
        card,
        resolvedVariant,
        this.maxAnisotropy,
        this.cardRenderer,
      )
        .then((texture) => {
          material.map = texture;
          material.needsUpdate = true;
          this.loadedFrontKeys.add(key);
        })
        .catch((err) => {
          console.error(
            `[CardSceneAssets] Failed to rasterize card face for ${card.id}:`,
            err,
          );
          this.loadedFrontKeys.add(key);
        })
        .finally(() => {
          this.loadingFrontPromises.delete(key);
        });
      this.loadingFrontPromises.set(key, readyPromise);
    }

    return material;
  }

  /** Creates or retrieves a crisp grayscale CanvasTexture for floating 3D stat/count pills. */
  getBadgeTexture(text: string, emphasized = false): THREE.CanvasTexture {
    const key = `${text}::${emphasized ? "1" : "0"}`;
    const cached = this.badgeTextures.get(key);
    if (cached) return cached;

    const canvas = document.createElement("canvas");
    const width = 320;
    const height = 72;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");

    if (ctx) {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = emphasized
        ? "rgba(244, 244, 245, 0.96)"
        : "rgba(20, 20, 23, 0.92)";
      ctx.strokeStyle = emphasized
        ? "rgba(255, 255, 255, 1)"
        : "rgba(161, 161, 170, 0.85)";
      ctx.lineWidth = 3;

      ctx.beginPath();
      ctx.roundRect(6, 6, width - 12, height - 12, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = emphasized ? "#111114" : "#f4f4f5";
      ctx.font = "700 26px Inter, system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, width / 2, height / 2 + 1, width - 32);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    this.badgeTextures.set(key, texture);
    return texture;
  }

  dispose(): void {
    this.faceGeometry.dispose();
    this.edgeGeometry.dispose();
    this.slotOutlineGeometry.dispose();
    this.ringOutlineGeometry.dispose();
    this.hitPlaneGeometry.dispose();
    this.edgeMaterial.dispose();
    this.backTexture.dispose();
    this.backMaterial.dispose();
    this.placeholderFrontMaterial.dispose();
    this.invisibleHitMaterial.dispose();
    this.fallbackTexture.dispose();

    for (const mat of this.frontMaterials.values()) {
      mat.dispose();
    }
    this.frontMaterials.clear();
    this.holoMaterials.clear();
    this.loadingFrontPromises.clear();
    this.loadedFrontKeys.clear();

    for (const tex of this.badgeTextures.values()) {
      tex.dispose();
    }
    this.badgeTextures.clear();
  }
}

/** Attaches a hitTarget payload to every mesh inside a group for raycast identification. */
export function tagHitTarget<THitTarget>(
  root: THREE.Object3D,
  target: THitTarget,
): void {
  root.userData.hitTarget = target;
  root.traverse((child) => {
    child.userData.hitTarget = target;
  });
}

/**
 * Builds a card-shaped dotted outline slot on the tabletop with an invisible raycast hit plane.
 */
export function createEmptySlotOutline<
  TCard extends BaseCollectibleCard,
  THitTarget = unknown,
>(
  assets: CardSceneAssetsHandle<TCard>,
  options: {
    label?: string;
    highlighted?: boolean;
    hitTarget?: THitTarget;
  },
): THREE.Group {
  const group = new THREE.Group();

  const lineGeom = assets.slotOutlineGeometry.clone();
  const lineMat = new THREE.LineDashedMaterial({
    color: options.highlighted ? 0xf4f4f5 : 0x71717a,
    dashSize: 0.22,
    gapSize: 0.16,
    transparent: true,
    opacity: options.highlighted ? 1 : 0.72,
  });
  const outline = new THREE.Line(lineGeom, lineMat);
  outline.computeLineDistances();
  outline.position.z = 0.01;
  group.add(outline);

  // Subtle translucent fill when highlighted as a legal placement/move slot
  const hitMat = new THREE.MeshBasicMaterial({
    color: options.highlighted ? 0xe4e4e7 : 0x18181b,
    transparent: true,
    opacity: options.highlighted ? 0.16 : 0.01,
    depthWrite: false,
  });
  const hitPlane = new THREE.Mesh(assets.hitPlaneGeometry, hitMat);
  group.add(hitPlane);

  if (options.label) {
    const labelSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: assets.getBadgeTexture(options.label, options.highlighted),
        transparent: true,
        opacity: options.highlighted ? 0.95 : 0.65,
        depthWrite: false,
      }),
    );
    labelSprite.scale.set(2.0, 0.45, 1);
    labelSprite.position.set(0, 0, 0.05);
    group.add(labelSprite);
  }

  group.rotation.x = -Math.PI / 2;
  if (options.hitTarget !== undefined) {
    tagHitTarget(group, options.hitTarget);
  }
  return group;
}

export interface CreateCard3DOptions<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
  THitTarget = unknown,
> {
  card?: TCard;
  faceDown?: boolean;
  acted?: boolean;
  highlight?: CardHighlightState;
  badgeText?: string;
  badgeEmphasized?: boolean;
  holoShader?: HoloShaderId;
  holoMask?: HoloMaskMode;
  variant?: CardVariant;
  hitTarget?: THitTarget;
}

/**
 * Builds a physical 3D card mesh (front face, metallic charcoal rim, card back)
 * with optional grayscale selection/target halo and floating stat badge.
 */
export function createCard3D<
  TCard extends BaseCollectibleCard,
  THitTarget = unknown,
>(
  assets: CardSceneAssetsHandle<TCard>,
  options: CreateCard3DOptions<TCard, THitTarget>,
): THREE.Group {
  const group = new THREE.Group();

  const edgeMesh = new THREE.Mesh(assets.edgeGeometry, assets.edgeMaterial);
  edgeMesh.castShadow = true;
  edgeMesh.receiveShadow = true;
  group.add(edgeMesh);

  const frontMat =
    options.card && !options.faceDown
      ? assets.getCardFrontMaterial(
          options.card,
          options.acted,
          options.holoShader ?? "none",
          options.variant,
          options.holoMask,
        )
      : assets.backMaterial;

  const frontMesh = new THREE.Mesh(assets.faceGeometry, frontMat);
  frontMesh.position.z = CARD_THICKNESS / 2 + 0.002;
  group.add(frontMesh);

  const backMesh = new THREE.Mesh(assets.faceGeometry, assets.backMaterial);
  backMesh.position.z = -(CARD_THICKNESS / 2 + 0.002);
  backMesh.rotation.y = Math.PI;
  group.add(backMesh);

  if (options.highlight && options.highlight !== "none") {
    const color =
      options.highlight === "selected"
        ? 0xffffff
        : options.highlight === "target"
          ? 0xf4f4f5
          : 0xa1a1aa;
    const ringMat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: options.highlight === "hover" ? 0.8 : 1,
    });
    const ring = new THREE.Line(assets.ringOutlineGeometry, ringMat);
    ring.position.z = CARD_THICKNESS / 2 + 0.015;
    group.add(ring);
  }

  if (options.badgeText) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: assets.getBadgeTexture(options.badgeText, options.badgeEmphasized),
        transparent: true,
        depthWrite: false,
      }),
    );
    sprite.scale.set(2.35, 0.53, 1);
    sprite.position.set(0, -CARD_HEIGHT / 2 - 0.18, 0.25);
    group.add(sprite);
  }

  if (options.hitTarget !== undefined) {
    tagHitTarget(group, options.hitTarget);
  }

  return group;
}

/**
 * Renders a 3D deck or graveyard pile whose physical stack height reflects card count.
 */
export function createCardPileMesh<
  TCard extends BaseCollectibleCard,
  THitTarget = unknown,
>(
  assets: CardSceneAssetsHandle<TCard>,
  options: {
    count: number;
    faceDown: boolean;
    topCard?: TCard;
    topHoloShader?: HoloShaderId;
    topVariant?: CardVariant;
    topHoloMask?: HoloMaskMode;
    label: string;
    hitTarget?: THitTarget;
  },
): THREE.Group {
  const group = new THREE.Group();

  if (options.count <= 0) {
    const emptyOutline = createEmptySlotOutline(assets, {
      label: options.label,
      hitTarget: options.hitTarget,
    });
    group.add(emptyOutline);
    return group;
  }

  const stackDepth = Math.max(0.06, Math.min(options.count, 40) * 0.025);
  const blockGeom = new THREE.BoxGeometry(CARD_WIDTH, stackDepth, CARD_HEIGHT);
  const blockMat = new THREE.MeshStandardMaterial({
    color: 0x27272a,
    roughness: 0.7,
    metalness: 0.15,
  });
  const blockMesh = new THREE.Mesh(blockGeom, blockMat);
  blockMesh.position.y = stackDepth / 2;
  blockMesh.castShadow = true;
  blockMesh.receiveShadow = true;
  group.add(blockMesh);

  const topMat =
    !options.faceDown && options.topCard
      ? assets.getCardFrontMaterial(
          options.topCard,
          false,
          options.topHoloShader ?? "none",
          options.topVariant,
          options.topHoloMask,
        )
      : assets.backMaterial;
  const topCardMesh = new THREE.Mesh(assets.faceGeometry, topMat);
  topCardMesh.rotation.x = -Math.PI / 2;
  topCardMesh.position.y = stackDepth + 0.005;
  group.add(topCardMesh);

  const badge = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: assets.getBadgeTexture(options.label, false),
      transparent: true,
      depthWrite: false,
    }),
  );
  badge.scale.set(2.2, 0.5, 1);
  badge.position.set(0, stackDepth + 0.45, CARD_HEIGHT / 2 + 0.35);
  group.add(badge);

  if (options.hitTarget !== undefined) {
    tagHitTarget(group, options.hitTarget);
  }
  return group;
}

/**
 * Renders a grayscale architectural monolith plinth (e.g. Stronghold, Nexus, or Leader monument)
 * with an optional target highlight ring and floating badge.
 */
export function createMonolithMesh<
  TCard extends BaseCollectibleCard,
  THitTarget = unknown,
>(
  assets: CardSceneAssetsHandle<TCard>,
  options: {
    badgeText: string;
    isTargetable?: boolean;
    hitTarget?: THitTarget;
  },
): THREE.Group {
  const group = new THREE.Group();
  const isTargetable = Boolean(options.isTargetable);

  const baseGeom = new THREE.BoxGeometry(2.4, 0.45, 2.8);
  const baseMat = new THREE.MeshStandardMaterial({
    color: isTargetable ? 0x52525b : 0x27272a,
    roughness: 0.45,
    metalness: 0.35,
  });
  const baseMesh = new THREE.Mesh(baseGeom, baseMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  const keepGeom = new THREE.BoxGeometry(1.5, 0.65, 1.7);
  const keepMat = new THREE.MeshStandardMaterial({
    color: isTargetable ? 0xd4d4d8 : 0x3f3f46,
    roughness: 0.38,
    metalness: 0.4,
  });
  const keepMesh = new THREE.Mesh(keepGeom, keepMat);
  keepMesh.position.y = 0.52;
  keepMesh.castShadow = true;
  group.add(keepMesh);

  if (isTargetable) {
    const ringMat = new THREE.LineBasicMaterial({ color: 0xffffff });
    const ring = new THREE.Line(assets.ringOutlineGeometry, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.scale.set(1.0, 0.85, 1);
    ring.position.y = -0.18;
    group.add(ring);
  }

  const badge = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: assets.getBadgeTexture(options.badgeText, isTargetable),
      transparent: true,
      depthWrite: false,
    }),
  );
  badge.scale.set(2.7, 0.6, 1);
  badge.position.set(0, 1.35, 0);
  group.add(badge);

  if (options.hitTarget !== undefined) {
    tagHitTarget(group, options.hitTarget);
  }
  return group;
}
