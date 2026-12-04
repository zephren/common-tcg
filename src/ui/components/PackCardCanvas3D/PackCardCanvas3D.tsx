import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  HOLO_SHADERS,
  createHoloLayoutUniforms,
  getHoloMaskUniformValue,
} from "../../../shaders";
import type { BaseCollectibleCard, RevealDramaTier } from "../../../types/card";
import type { BoosterPackConfig } from "../../../types/pack";
import { useOptionalTcgUi } from "../../context/TcgUiContext";
import {
  CARD_THICKNESS,
  createCardEdgeGeometry,
  createCardFaceGeometry,
} from "../../lib/cardGeometry";
import { renderCardFaceTexture } from "../../lib/cardTextureRenderer";
import type { CardRendererAdapter } from "../../types/cardRenderer";
import type { EffectiveCardState } from "../../types/cardViewer";
import {
  createBoosterPackRig,
  type BoosterPackRig,
} from "./boosterPackMesh";
import "./PackCardCanvas3D.css";

export type PackRevealPhase =
  | "sealed"
  | "tearing"
  | "intro"
  | "dealing"
  | "facedown"
  | "flipping"
  | "revealed"
  | "exiting";

export interface PackCardCanvas3DProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  pack: BoosterPackConfig<string, string, string>;
  card?: TCard;
  effectiveState?: EffectiveCardState;
  phase: PackRevealPhase;
  dramaTier: RevealDramaTier;
  remainingStackCount: number;
  /** True once pulled cards are loaded so the tearing phase can transition into the card rise. */
  cardsReady?: boolean;
  /** Optional CardRendererAdapter override; defaults to `<TcgUiProvider>`. */
  cardRenderer?: CardRendererAdapter<TCard>;
  onPhaseComplete?: (completedPhase: PackRevealPhase) => void;
  onCardClick?: () => void;
  onTearCommitted?: () => void;
}

interface SceneHandles {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  frontMesh: THREE.Mesh;
  cardGroup: THREE.Group;
  stackGroup: THREE.Group;
  stackMeshes: THREE.Mesh[];
  keyLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  frontMaterial: THREE.ShaderMaterial | null;
  currentTexture: THREE.Texture;
  packRig: BoosterPackRig | null;
}

const MAX_STACK_CARDS = 5;
const TEAR_COMMIT_THRESHOLD = 0.65;
const STRIP_FLYOFF_DURATION = 0.42;

// Animation durations (seconds) for each timed phase
const PHASE_DURATIONS = {
  intro: 0.88,
  dealing: 0.42,
  exiting: 0.34,
  flipping: {
    standard: 0.68,
    elevated: 1.05,
    mythic: 1.28,
  },
} as const;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutBack(t: number, overshoot = 1.15): number {
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + overshoot * Math.pow(t - 1, 2);
}

type SealedDragMode = "none" | "tear" | "inspect";

/**
 * Single-canvas Three.js stage that renders and animates the complete 3D booster pack opening:
 * sealed foil pouch inspection + interactive top-seam tear, pouch-to-cards emergence,
 * remaining face-down stack, tiered 3D flip choreography, and live drag inspection.
 */
export function PackCardCanvas3D<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>({
  pack,
  card,
  effectiveState,
  phase,
  dramaTier,
  remainingStackCount,
  cardsReady = true,
  cardRenderer: cardRendererProp,
  onPhaseComplete,
  onCardClick,
  onTearCommitted,
}: PackCardCanvas3DProps<TCard>): React.ReactElement {
  const uiCtx = useOptionalTcgUi<TCard>();
  const cardRenderer = cardRendererProp ?? uiCtx?.cardRenderer;
  if (!cardRenderer) {
    throw new Error(
      "PackCardCanvas3D requires a `cardRenderer` prop or an enclosing <TcgUiProvider>.",
    );
  }

  const mountRef = useRef<HTMLDivElement | null>(null);
  const handlesRef = useRef<SceneHandles | null>(null);
  const raycasterRef = useRef<THREE.Raycaster>(new THREE.Raycaster());

  const [isHoveringSeam, setIsHoveringSeam] = useState<boolean>(false);

  // Refs synced into the requestAnimationFrame loop without tearing down WebGL
  const phaseRef = useRef<PackRevealPhase>(phase);
  const dramaTierRef = useRef<RevealDramaTier>(dramaTier);
  const remainingStackRef = useRef<number>(remainingStackCount);
  const cardsReadyRef = useRef<boolean>(cardsReady);
  const onPhaseCompleteRef = useRef(onPhaseComplete);
  const onTearCommittedRef = useRef(onTearCommitted);

  // Phase timing & completion guards
  const phaseStartRef = useRef<number>(performance.now());
  const phaseCompletedRef = useRef<boolean>(false);

  // Sealed pack interactive tear & inspection state
  const sealedDragModeRef = useRef<SealedDragMode>("none");
  const isHoveringSeamRef = useRef<boolean>(false);
  const tearProgressRef = useRef<number>(0);
  const tearDirectionRef = useRef<1 | -1>(1);
  const tearStartProgressRef = useRef<number>(0);
  const tearCommittedRef = useRef<boolean>(false);
  const tearDragOriginXRef = useRef<number>(0);
  const tearDirectionLockedRef = useRef<boolean>(false);
  const packInspectOffsetRef = useRef({ x: 0, y: 0 });
  const packSmoothRotRef = useRef({ x: 0, y: 0, z: 0 });

  // Pointer interaction state for hover parallax (facedown) and drag orbit (revealed)
  const isDraggingRef = useRef<boolean>(false);
  const pointerDownPosRef = useRef({ x: 0, y: 0 });
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const hoverTiltRef = useRef({ x: 0, y: 0 });
  const exitStartRotRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    onPhaseCompleteRef.current = onPhaseComplete;
  }, [onPhaseComplete]);

  useEffect(() => {
    onTearCommittedRef.current = onTearCommitted;
  }, [onTearCommitted]);

  useEffect(() => {
    dramaTierRef.current = dramaTier;
  }, [dramaTier]);

  useEffect(() => {
    remainingStackRef.current = remainingStackCount;
  }, [remainingStackCount]);

  useEffect(() => {
    cardsReadyRef.current = cardsReady;
  }, [cardsReady]);

  // Reset phase timer and transition anchors whenever phase changes
  useEffect(() => {
    const prevPhase = phaseRef.current;
    phaseRef.current = phase;
    phaseStartRef.current = performance.now();
    phaseCompletedRef.current = false;

    if (phase === "sealed") {
      sealedDragModeRef.current = "none";
      tearProgressRef.current = 0;
      tearStartProgressRef.current = 0;
      tearDirectionRef.current = 1;
      tearCommittedRef.current = false;
      packInspectOffsetRef.current = { x: 0, y: 0 };
      packSmoothRotRef.current = { x: 0, y: 0, z: 0 };
      const rig = handlesRef.current?.packRig;
      if (rig) {
        rig.setTearProgress(0, 1);
        rig.seamGlowMesh.visible = true;
        rig.stripGroup.visible = true;
        rig.stripGroup.position.set(0, 0, 0);
        rig.stripGroup.rotation.set(0, 0, 0);
        rig.stripGroup.scale.setScalar(1);
        rig.rootGroup.position.set(0, 0, 0);
        rig.rootGroup.rotation.set(0, 0, 0);
        rig.rootGroup.scale.setScalar(1);
      }
    }

    if (phase === "tearing") {
      sealedDragModeRef.current = "none";
      isHoveringSeamRef.current = false;
      setIsHoveringSeam(false);
      // Capture current partial tear progress (0 if triggered by button/keyboard, >=0.65 if dragged)
      tearStartProgressRef.current = tearProgressRef.current;
      tearCommittedRef.current = true;
    }

    if (phase === "exiting" && handlesRef.current) {
      exitStartRotRef.current = {
        x: handlesRef.current.cardGroup.rotation.x,
        y: handlesRef.current.cardGroup.rotation.y,
      };
    }

    if (
      phase === "sealed" ||
      phase === "tearing" ||
      phase === "intro" ||
      phase === "dealing" ||
      phase === "facedown"
    ) {
      dragOffsetRef.current = { x: 0, y: 0 };
    }

    // Set a gentle angled hero pose when arriving at revealed after a flip
    if (phase === "revealed" && prevPhase === "flipping") {
      dragOffsetRef.current = { x: -0.03, y: 0.14 };
    }
  }, [phase]);

  // Initialize Three.js scene, studio lighting, 3D card mesh, and remaining pack stack once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) {
      return;
    }

    const scene = new THREE.Scene();

    const width = mount.clientWidth || 800;
    const height = mount.clientHeight || 520;
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 0, 7.8);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);

    // Grayscale studio lighting; key and rim lights surge during tear & elevated/mythic flips
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.45);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
    keyLight.position.set(3.5, 4.5, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe4e4e7, 0.95);
    rimLight.position.set(-4, -2, -5);
    scene.add(rimLight);

    // Shared card geometries and textures
    const edgeGeometry = createCardEdgeGeometry();
    const faceGeometry = createCardFaceGeometry();

    const edgeMaterial = new THREE.MeshStandardMaterial({
      color: 0x1c1c22,
      metalness: 0.65,
      roughness: 0.35,
    });

    const fallbackTexture = new THREE.DataTexture(
      new Uint8Array([18, 18, 22, 255]),
      1,
      1,
    );
    fallbackTexture.colorSpace = THREE.SRGBColorSpace;
    fallbackTexture.needsUpdate = true;

    const textureLoader = new THREE.TextureLoader();
    const backTexture = textureLoader.load(cardRenderer.cardBackImage);
    backTexture.colorSpace = THREE.SRGBColorSpace;
    backTexture.anisotropy = Math.min(
      renderer.capabilities.getMaxAnisotropy(),
      16,
    );

    const backMaterial = new THREE.MeshStandardMaterial({
      map: backTexture,
      roughness: 0.42,
      metalness: 0.25,
    });

    const stackBackMaterial = new THREE.MeshStandardMaterial({
      map: backTexture,
      color: 0x9ca3af,
      roughness: 0.6,
      metalness: 0.15,
    });

    // Background stack representing unopened cards remaining in the booster pack
    const stackGroup = new THREE.Group();
    scene.add(stackGroup);

    const stackMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < MAX_STACK_CARDS; i += 1) {
      const stackCard = new THREE.Mesh(faceGeometry, stackBackMaterial);
      stackCard.position.set(
        (i + 1) * 0.065,
        -(i + 1) * 0.048,
        -0.28 - i * 0.07,
      );
      stackCard.rotation.z = -(i + 1) * 0.016;
      stackGroup.add(stackCard);
      stackMeshes.push(stackCard);
    }

    // Active 3-layer physical card: metallic edge core + GLSL front face + textured back face
    const cardGroup = new THREE.Group();
    cardGroup.rotation.y = Math.PI;
    scene.add(cardGroup);

    const edgeMesh = new THREE.Mesh(edgeGeometry, edgeMaterial);
    cardGroup.add(edgeMesh);

    const frontMesh = new THREE.Mesh(
      faceGeometry,
      new THREE.MeshBasicMaterial({ color: 0x121216 }),
    );
    frontMesh.position.z = CARD_THICKNESS / 2 + 0.002;
    cardGroup.add(frontMesh);

    const backMesh = new THREE.Mesh(faceGeometry, backMaterial);
    backMesh.position.z = -(CARD_THICKNESS / 2 + 0.002);
    backMesh.rotation.y = Math.PI;
    cardGroup.add(backMesh);

    handlesRef.current = {
      scene,
      camera,
      renderer,
      frontMesh,
      cardGroup,
      stackGroup,
      stackMeshes,
      keyLight,
      rimLight,
      frontMaterial: null,
      currentTexture: fallbackTexture,
      packRig: null,
    };

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextW = Math.max(1, entry.contentRect.width);
      const nextH = Math.max(1, entry.contentRect.height);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
    });
    resizeObserver.observe(mount);

    let animFrameId = 0;
    const clock = new THREE.Clock();
    const smoothRot = { x: 0, y: Math.PI };

    const animate = () => {
      animFrameId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      const now = performance.now();
      const phaseElapsed = (now - phaseStartRef.current) / 1000;
      const activePhase = phaseRef.current;
      const tier = dramaTierRef.current;
      const packRig = handlesRef.current?.packRig ?? null;

      // Toggle visibility of remaining unopened cards in the background stack
      const visibleStack = Math.min(
        MAX_STACK_CARDS,
        Math.max(0, remainingStackRef.current),
      );
      for (let i = 0; i < stackMeshes.length; i += 1) {
        stackMeshes[i].visible = i < visibleStack;
      }

      // Default studio light intensities (overridden during tear and dramatic flip peaks)
      let targetKeyIntensity = 1.45;
      let targetRimIntensity = 0.95;

      if (activePhase === "sealed") {
        cardGroup.visible = false;
        stackGroup.visible = false;

        if (packRig) {
          packRig.rootGroup.visible = true;
          packRig.stripGroup.visible = true;
          packRig.seamGlowMesh.visible = true;

          // Spring tear progress smoothly back to closed when released before threshold
          if (
            sealedDragModeRef.current !== "tear" &&
            tearProgressRef.current > 0
          ) {
            tearProgressRef.current *= 0.82;
            if (tearProgressRef.current < 0.002) {
              tearProgressRef.current = 0;
            }
          }

          packRig.setTearProgress(
            tearProgressRef.current,
            tearDirectionRef.current,
          );

          // Highlight the tear seam when hovering or actively dragging across it
          const highlight =
            sealedDragModeRef.current === "tear"
              ? 0.5 + tearProgressRef.current * 0.5
              : isHoveringSeamRef.current
                ? 0.5 + 0.25 * Math.sin(elapsed * 4.5)
                : 0.08 + 0.06 * Math.sin(elapsed * 2.2);
          packRig.setSeamHighlight(highlight);

          const floatY = Math.sin(elapsed * 1.45) * 0.055;
          let targetX = 0;
          let targetY = 0;
          let targetZ = 0;

          if (sealedDragModeRef.current === "tear") {
            // Pull back toward front-facing and add tactile tilt resistance while tearing
            packInspectOffsetRef.current.x *= 0.85;
            packInspectOffsetRef.current.y *= 0.85;
            targetX = 0.04;
            targetY = tearDirectionRef.current * tearProgressRef.current * 0.14;
            targetZ =
              -tearDirectionRef.current * tearProgressRef.current * 0.085;
          } else if (sealedDragModeRef.current === "inspect") {
            targetX = packInspectOffsetRef.current.x;
            targetY = packInspectOffsetRef.current.y;
          } else {
            // Gentle idle presentation sway + live inspection offset
            targetX =
              packInspectOffsetRef.current.x + Math.sin(elapsed * 0.85) * 0.04;
            targetY =
              packInspectOffsetRef.current.y + Math.cos(elapsed * 0.65) * 0.09;
          }

          packSmoothRotRef.current.x +=
            (targetX - packSmoothRotRef.current.x) * 0.14;
          packSmoothRotRef.current.y +=
            (targetY - packSmoothRotRef.current.y) * 0.14;
          packSmoothRotRef.current.z +=
            (targetZ - packSmoothRotRef.current.z) * 0.14;

          packRig.rootGroup.position.set(0, floatY, 0);
          packRig.rootGroup.rotation.set(
            packSmoothRotRef.current.x,
            packSmoothRotRef.current.y,
            packSmoothRotRef.current.z,
          );
          packRig.rootGroup.scale.setScalar(1);
          packRig.stripGroup.position.set(0, 0, 0);
          packRig.stripGroup.rotation.set(0, 0, 0);
          packRig.stripGroup.scale.setScalar(1);
        }
      } else if (activePhase === "tearing") {
        cardGroup.visible = false;
        stackGroup.visible = false;

        if (packRig) {
          packRig.rootGroup.visible = true;

          const startProgress = tearStartProgressRef.current;
          const ripDuration = 0.2 + (1 - startProgress) * 0.3;
          const totalAnimDuration = ripDuration + STRIP_FLYOFF_DURATION;
          const dir = tearDirectionRef.current;

          if (phaseElapsed < ripDuration) {
            // Rapidly finish zipping the foil tear across the remaining seam
            const t = clamp01(phaseElapsed / ripDuration);
            const eased = easeInOutCubic(t);
            const currentTear = startProgress + (1 - startProgress) * eased;
            tearProgressRef.current = currentTear;

            packRig.setTearProgress(currentTear, dir);
            packRig.setSeamHighlight(0.65 + 0.35 * t);
            packRig.seamGlowMesh.visible = true;
            packRig.stripGroup.visible = true;
            packRig.stripGroup.position.set(0, 0, 0);
            packRig.stripGroup.rotation.set(0, 0, 0);
            packRig.stripGroup.scale.setScalar(1);

            packSmoothRotRef.current.x +=
              (0.03 - packSmoothRotRef.current.x) * 0.18;
            packSmoothRotRef.current.y +=
              (dir * 0.12 * (1 - t) - packSmoothRotRef.current.y) * 0.18;
            packSmoothRotRef.current.z +=
              (-dir * 0.08 * Math.sin(t * Math.PI) -
                packSmoothRotRef.current.z) *
              0.2;

            packRig.rootGroup.position.set(0, 0.04 * t, 0.18 * t);
            packRig.rootGroup.rotation.set(
              packSmoothRotRef.current.x,
              packSmoothRotRef.current.y,
              packSmoothRotRef.current.z,
            );
            targetKeyIntensity = 1.45 + 1.3 * t;
            targetRimIntensity = 0.95 + 0.9 * t;
          } else {
            // Detach top strip and fling it away while the open pouch recoils
            const flyT = clamp01(
              (phaseElapsed - ripDuration) / STRIP_FLYOFF_DURATION,
            );
            const flyEase = easeOutCubic(flyT);

            packRig.setTearProgress(1, dir);
            packRig.seamGlowMesh.visible = false;
            packRig.stripGroup.visible = flyT < 0.98;
            packRig.stripGroup.position.set(
              dir * 2.9 * flyEase,
              2.1 * flyEase,
              0.9 * flyEase,
            );
            packRig.stripGroup.rotation.set(
              0.65 * flyEase,
              dir * 0.5 * flyEase,
              -dir * 1.15 * flyEase,
            );
            packRig.stripGroup.scale.setScalar(1 - 0.28 * flyEase);

            const recoilY = -0.14 * Math.sin(flyT * Math.PI);
            packSmoothRotRef.current.x +=
              (0.08 * (1 - flyEase) - packSmoothRotRef.current.x) * 0.18;
            packSmoothRotRef.current.y +=
              (0 - packSmoothRotRef.current.y) * 0.18;
            packSmoothRotRef.current.z +=
              (0 - packSmoothRotRef.current.z) * 0.18;

            // Subtle anticipation pulse if still waiting for backend claim response
            const waitPulse =
              flyT >= 1 ? Math.sin(elapsed * 7) * 0.04 : 0;
            packRig.rootGroup.position.set(
              0,
              recoilY + waitPulse,
              0.12 * (1 - flyEase),
            );
            packRig.rootGroup.rotation.set(
              packSmoothRotRef.current.x,
              packSmoothRotRef.current.y,
              packSmoothRotRef.current.z,
            );

            const flashPeak = Math.exp(-Math.pow((flyT - 0.18) / 0.25, 2));
            targetKeyIntensity = 1.45 + 1.9 * flashPeak;
            targetRimIntensity = 0.95 + 1.2 * flashPeak;
          }

          if (
            phaseElapsed >= totalAnimDuration &&
            cardsReadyRef.current &&
            !phaseCompletedRef.current
          ) {
            phaseCompletedRef.current = true;
            onPhaseCompleteRef.current?.("tearing");
          }
        } else if (cardsReadyRef.current && !phaseCompletedRef.current) {
          phaseCompletedRef.current = true;
          onPhaseCompleteRef.current?.("tearing");
        }
      } else if (activePhase === "intro") {
        // Unified transition: open pouch drops down out of frame while the card stack rises out
        cardGroup.visible = true;
        stackGroup.visible = true;

        const p = clamp01(phaseElapsed / PHASE_DURATIONS.intro);
        const eased = easeOutBack(p, 0.85);
        const rotEase = easeOutCubic(p);

        if (packRig) {
          const dropEase = easeInOutCubic(clamp01(p * 1.15));
          packRig.rootGroup.visible = dropEase < 0.99;
          packRig.stripGroup.visible = false;
          packRig.seamGlowMesh.visible = false;
          packRig.rootGroup.position.set(0, -5.6 * dropEase, -0.75 * dropEase);
          packRig.rootGroup.rotation.set(0.32 * dropEase, 0, 0);
          packRig.rootGroup.scale.setScalar(1 - 0.12 * dropEase);
        }

        cardGroup.position.set(0, -1.65 * (1 - eased), -0.85 * (1 - rotEase));
        cardGroup.rotation.set(
          0.22 * (1 - rotEase),
          Math.PI - 0.24 * (1 - rotEase),
          -0.08 * (1 - rotEase),
        );
        const scale = 0.84 + 0.16 * rotEase;
        cardGroup.scale.setScalar(scale);

        stackGroup.position.set(0, -1.8 * (1 - eased), -1.05 * (1 - rotEase));
        stackGroup.scale.setScalar(scale);

        smoothRot.x = cardGroup.rotation.x;
        smoothRot.y = cardGroup.rotation.y;

        if (p >= 1 && !phaseCompletedRef.current) {
          phaseCompletedRef.current = true;
          if (packRig) {
            packRig.rootGroup.visible = false;
          }
          onPhaseCompleteRef.current?.("intro");
        }
      } else if (activePhase === "dealing") {
        if (packRig) packRig.rootGroup.visible = false;
        cardGroup.visible = true;
        stackGroup.visible = true;

        const p = clamp01(phaseElapsed / PHASE_DURATIONS.dealing);
        const eased = easeOutCubic(p);

        cardGroup.position.set(
          0.16 * (1 - eased),
          -0.24 * (1 - eased),
          -0.48 * (1 - eased),
        );
        cardGroup.rotation.set(0.06 * (1 - eased), Math.PI, -0.05 * (1 - eased));
        cardGroup.scale.setScalar(0.95 + 0.05 * eased);

        stackGroup.position.set(0, 0, 0);
        stackGroup.scale.setScalar(1);

        smoothRot.x = cardGroup.rotation.x;
        smoothRot.y = cardGroup.rotation.y;

        if (p >= 1 && !phaseCompletedRef.current) {
          phaseCompletedRef.current = true;
          onPhaseCompleteRef.current?.("dealing");
        }
      } else if (activePhase === "facedown") {
        if (packRig) packRig.rootGroup.visible = false;
        cardGroup.visible = true;
        stackGroup.visible = true;

        const floatY = Math.sin(elapsed * 1.6) * 0.055;
        const idleRotX = Math.sin(elapsed * 0.9) * 0.03 + hoverTiltRef.current.x;
        const idleRotY =
          Math.PI + Math.cos(elapsed * 0.7) * 0.045 + hoverTiltRef.current.y;

        smoothRot.x += (idleRotX - smoothRot.x) * 0.12;
        smoothRot.y += (idleRotY - smoothRot.y) * 0.12;

        cardGroup.position.x += (0 - cardGroup.position.x) * 0.14;
        cardGroup.position.y += (floatY - cardGroup.position.y) * 0.12;
        cardGroup.position.z += (0 - cardGroup.position.z) * 0.14;
        cardGroup.rotation.set(smoothRot.x, smoothRot.y, 0);
        cardGroup.scale.setScalar(1);

        stackGroup.position.x += (0 - stackGroup.position.x) * 0.1;
        stackGroup.position.y += (floatY * 0.45 - stackGroup.position.y) * 0.1;
        stackGroup.position.z += (0 - stackGroup.position.z) * 0.1;
        stackGroup.scale.setScalar(1);
      } else if (activePhase === "flipping") {
        if (packRig) packRig.rootGroup.visible = false;
        cardGroup.visible = true;
        stackGroup.visible = true;

        const duration = PHASE_DURATIONS.flipping[tier];
        const p = clamp01(phaseElapsed / duration);

        // Two-part flip: brief anticipation wind-up, then spin + settle
        const windupSplit = tier === "standard" ? 0.2 : 0.24;
        const windupAngle =
          tier === "standard" ? 0.18 : tier === "elevated" ? 0.28 : 0.34;
        const liftPeak =
          tier === "standard" ? 0.85 : tier === "elevated" ? 1.2 : 1.45;
        const targetFinalY = tier === "mythic" ? -Math.PI * 2 + 0.14 : 0.14;

        let rotY = Math.PI;
        let rotX = 0;
        let rotZ = 0;
        let posZ = 0;
        let posY = 0;

        if (p < windupSplit) {
          const w = easeInOutCubic(p / windupSplit);
          rotY = Math.PI + windupAngle * w;
          rotX = -0.1 * w;
          posZ = liftPeak * 0.35 * w;
          posY = 0.08 * w;
        } else {
          const u = (p - windupSplit) / (1 - windupSplit);
          const spinEase =
            tier === "standard" ? easeOutQuart(u) : easeOutBack(u, 0.55);
          const startY = Math.PI + windupAngle;
          rotY = startY + (targetFinalY - startY) * spinEase;

          // Arc toward the camera at mid-flip and settle gently into center stage
          const liftArc = Math.sin(u * Math.PI);
          posZ = liftPeak * (0.35 * (1 - u) + 0.65 * liftArc);
          posY = 0.14 * liftArc;
          rotX = -0.1 * (1 - u) - 0.03 * u + 0.08 * liftArc;
          rotZ =
            tier === "standard"
              ? 0.04 * liftArc
              : (tier === "mythic" ? 0.11 : 0.07) * Math.sin(u * Math.PI * 1.5);

          // Crisp monochrome studio light surge right as the card face turns into view
          if (tier !== "standard") {
            const flashPeak = Math.exp(-Math.pow((u - 0.36) / 0.18, 2));
            const boost = tier === "mythic" ? 2.4 : 1.4;
            targetKeyIntensity = 1.45 + boost * flashPeak;
            targetRimIntensity = 0.95 + boost * 0.9 * flashPeak;
          }
        }

        cardGroup.position.set(0, posY, posZ);
        cardGroup.rotation.set(rotX, rotY, rotZ);
        cardGroup.scale.setScalar(1);

        // Recede remaining stack slightly so the flipping hero card stands out
        stackGroup.position.z += (-0.35 - stackGroup.position.z) * 0.1;

        smoothRot.x = rotX;
        smoothRot.y = rotY;

        if (p >= 1 && !phaseCompletedRef.current) {
          phaseCompletedRef.current = true;
          // Normalize full-turn rotations back to [-PI, PI] for smooth drag continuity
          const normalizedY =
            (((rotY + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) -
            Math.PI;
          smoothRot.y = normalizedY;
          cardGroup.rotation.y = normalizedY;
          onPhaseCompleteRef.current?.("flipping");
        }
      } else if (activePhase === "revealed") {
        if (packRig) packRig.rootGroup.visible = false;
        cardGroup.visible = true;
        stackGroup.visible = true;

        const idleRotX = !isDraggingRef.current
          ? Math.sin(elapsed * 0.9) * 0.035
          : 0;
        const idleRotY = !isDraggingRef.current
          ? Math.cos(elapsed * 0.7) * 0.06
          : 0;
        const floatY = Math.sin(elapsed * 1.4) * 0.05;

        const targetRotX = dragOffsetRef.current.x + idleRotX;
        const targetRotY = dragOffsetRef.current.y + idleRotY;

        smoothRot.x += (targetRotX - smoothRot.x) * 0.11;
        smoothRot.y += (targetRotY - smoothRot.y) * 0.11;

        cardGroup.position.x += (0 - cardGroup.position.x) * 0.12;
        cardGroup.position.y += (floatY - cardGroup.position.y) * 0.1;
        cardGroup.position.z += (0 - cardGroup.position.z) * 0.12;
        cardGroup.rotation.x = smoothRot.x;
        cardGroup.rotation.y = smoothRot.y;
        cardGroup.rotation.z += (0 - cardGroup.rotation.z) * 0.12;
        cardGroup.scale.setScalar(1);

        stackGroup.position.z += (-0.42 - stackGroup.position.z) * 0.08;
      } else if (activePhase === "exiting") {
        if (packRig) packRig.rootGroup.visible = false;
        cardGroup.visible = true;
        stackGroup.visible = true;

        const p = clamp01(phaseElapsed / PHASE_DURATIONS.exiting);
        const eased = easeInOutCubic(p);

        cardGroup.position.set(-5.2 * eased, 0.55 * eased, -1.2 * eased);
        cardGroup.rotation.set(
          exitStartRotRef.current.x + 0.12 * eased,
          exitStartRotRef.current.y - 0.6 * eased,
          0.18 * eased,
        );
        cardGroup.scale.setScalar(1 - 0.16 * eased);

        stackGroup.position.z += (0 - stackGroup.position.z) * 0.12;

        if (p >= 1 && !phaseCompletedRef.current) {
          phaseCompletedRef.current = true;
          onPhaseCompleteRef.current?.("exiting");
        }
      }

      keyLight.intensity += (targetKeyIntensity - keyLight.intensity) * 0.25;
      rimLight.intensity += (targetRimIntensity - rimLight.intensity) * 0.25;

      // Feed live time and tilt to the GLSL holo shader
      const activeMaterial = handlesRef.current?.frontMaterial;
      if (activeMaterial) {
        activeMaterial.uniforms.uTime.value = elapsed;
        activeMaterial.uniforms.uTilt.value.set(
          cardGroup.rotation.y,
          cardGroup.rotation.x,
        );
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animFrameId);
      resizeObserver.disconnect();
      edgeGeometry.dispose();
      edgeMaterial.dispose();
      faceGeometry.dispose();
      fallbackTexture.dispose();
      backTexture.dispose();
      backMaterial.dispose();
      stackBackMaterial.dispose();
      handlesRef.current?.frontMaterial?.dispose();
      handlesRef.current?.packRig?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      handlesRef.current = null;
    };
  }, [cardRenderer.cardBackImage]);

  // Build (or rebuild) the 3D booster pack foil pouch whenever the selected pack changes
  useEffect(() => {
    const handles = handlesRef.current;
    if (!handles) {
      return;
    }

    const rig = createBoosterPackRig(
      pack,
      handles.renderer.capabilities.getMaxAnisotropy(),
      cardRenderer.drawPackEmblem,
    );
    rig.rootGroup.visible =
      phaseRef.current === "sealed" ||
      phaseRef.current === "tearing" ||
      phaseRef.current === "intro";
    handles.scene.add(rig.rootGroup);
    handles.packRig = rig;

    return () => {
      handles.scene.remove(rig.rootGroup);
      rig.dispose();
      if (handles.packRig === rig) {
        handles.packRig = null;
      }
    };
  }, [pack, cardRenderer.drawPackEmblem]);

  // Rasterize the active card's HTML+CSS front texture whenever card or variant changes
  useEffect(() => {
    const handles = handlesRef.current;
    if (!handles || !card || !effectiveState) {
      return;
    }

    let cancelled = false;

    renderCardFaceTexture(
      card,
      effectiveState.variant,
      handles.renderer.capabilities.getMaxAnisotropy(),
      cardRenderer,
    )
      .then((texture) => {
        if (cancelled || !handlesRef.current) {
          return;
        }
        handlesRef.current.currentTexture = texture;
        if (handlesRef.current.frontMaterial) {
          handlesRef.current.frontMaterial.uniforms.uBaseTexture.value =
            texture;
          handlesRef.current.frontMaterial.needsUpdate = true;
        }
      })
      .catch((error) => {
        console.error("Failed to rasterize booster card texture:", error);
      });

    return () => {
      cancelled = true;
    };
  }, [card, effectiveState?.variant, cardRenderer]);

  // Swap the GLSL ShaderMaterial whenever the pulled card's holo shader changes
  useEffect(() => {
    const handles = handlesRef.current;
    if (!handles || !effectiveState) {
      return;
    }

    const shaderConfig = HOLO_SHADERS[effectiveState.shaderId];
    const nextMaterial = new THREE.ShaderMaterial({
      vertexShader: shaderConfig.vertexShader,
      fragmentShader: shaderConfig.fragmentShader,
      uniforms: {
        uBaseTexture: { value: handles.currentTexture },
        uTime: { value: 0 },
        uIntensity: { value: effectiveState.intensity },
        uMaskMode: { value: getHoloMaskUniformValue(effectiveState.mask) },
        uTilt: { value: new THREE.Vector2(0, 0) },
        ...createHoloLayoutUniforms(cardRenderer.layoutRects),
      },
    });

    const prevMaterial = handles.frontMaterial;
    handles.frontMesh.material = nextMaterial;
    handles.frontMaterial = nextMaterial;
    prevMaterial?.dispose();
  }, [effectiveState?.shaderId, cardRenderer.layoutRects]);

  // Update holo mask and intensity uniforms in place
  useEffect(() => {
    const mat = handlesRef.current?.frontMaterial;
    if (!mat || !effectiveState) {
      return;
    }
    mat.uniforms.uIntensity.value = effectiveState.intensity;
    mat.uniforms.uMaskMode.value = getHoloMaskUniformValue(effectiveState.mask);
  }, [effectiveState?.intensity, effectiveState?.mask]);

  /**
   * Raycasts against the sealed 3D pack's top seam hit box to distinguish tear gestures from body inspection.
   */
  const hitTestSealedSeam = (
    clientX: number,
    clientY: number,
    element: HTMLDivElement,
  ): { hitSeam: boolean; localX: number } => {
    const handles = handlesRef.current;
    const packRig = handles?.packRig;
    if (!handles || !packRig) {
      return { hitSeam: false, localX: 0 };
    }

    const rect = element.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ndcY = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;

    raycasterRef.current.setFromCamera(
      new THREE.Vector2(ndcX, ndcY),
      handles.camera,
    );
    const hits = raycasterRef.current.intersectObject(
      packRig.seamHitMesh,
      false,
    );
    if (hits.length === 0) {
      return { hitSeam: false, localX: 0 };
    }

    const localPoint = packRig.rootGroup.worldToLocal(hits[0].point.clone());
    return { hitSeam: true, localX: localPoint.x };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
    lastPointerRef.current = { x: e.clientX, y: e.clientY };

    if (phaseRef.current === "sealed") {
      const { hitSeam, localX } = hitTestSealedSeam(
        e.clientX,
        e.clientY,
        e.currentTarget,
      );

      if (hitSeam) {
        sealedDragModeRef.current = "tear";
        tearDragOriginXRef.current = e.clientX;
        // If user grabs near the right edge, allow tearing right-to-left; otherwise decide on first drag
        if (localX > 0.35) {
          tearDirectionRef.current = -1;
          tearDirectionLockedRef.current = true;
        } else if (localX < -0.35) {
          tearDirectionRef.current = 1;
          tearDirectionLockedRef.current = true;
        } else {
          tearDirectionRef.current = 1;
          tearDirectionLockedRef.current = false;
        }
      } else {
        sealedDragModeRef.current = "inspect";
      }

      isDraggingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (phaseRef.current === "revealed") {
      isDraggingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phaseRef.current === "sealed") {
      if (isDraggingRef.current) {
        if (sealedDragModeRef.current === "tear") {
          const dxFromStart = e.clientX - tearDragOriginXRef.current;

          // Lock direction based on initial horizontal swipe when grabbing near center
          if (!tearDirectionLockedRef.current && Math.abs(dxFromStart) > 8) {
            tearDirectionRef.current = dxFromStart >= 0 ? 1 : -1;
            tearDirectionLockedRef.current = true;
          }

          const rect = e.currentTarget.getBoundingClientRect();
          // Scale drag span proportionally to the rendered pack width (~220-280px)
          const tearSpanPx = Math.max(150, Math.min(280, rect.height * 0.56));
          const signedDelta = dxFromStart * tearDirectionRef.current;
          const nextProgress = clamp01(signedDelta / tearSpanPx);
          tearProgressRef.current = nextProgress;

          if (
            nextProgress >= TEAR_COMMIT_THRESHOLD &&
            !tearCommittedRef.current
          ) {
            tearCommittedRef.current = true;
            sealedDragModeRef.current = "none";
            isDraggingRef.current = false;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            onTearCommittedRef.current?.();
          }
          return;
        }

        if (sealedDragModeRef.current === "inspect") {
          const dx = e.clientX - lastPointerRef.current.x;
          const dy = e.clientY - lastPointerRef.current.y;
          lastPointerRef.current = { x: e.clientX, y: e.clientY };

          packInspectOffsetRef.current.y += dx * 0.009;
          packInspectOffsetRef.current.x = Math.max(
            -0.85,
            Math.min(0.85, packInspectOffsetRef.current.x + dy * 0.0085),
          );
          return;
        }
      }

      // Update hover highlight and cursor when moving over the top tear seam
      const { hitSeam } = hitTestSealedSeam(
        e.clientX,
        e.clientY,
        e.currentTarget,
      );
      if (hitSeam !== isHoveringSeamRef.current) {
        isHoveringSeamRef.current = hitSeam;
        setIsHoveringSeam(hitSeam);
      }
      return;
    }

    if (isDraggingRef.current && phaseRef.current === "revealed") {
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };

      dragOffsetRef.current.y += dx * 0.0085;
      dragOffsetRef.current.x = Math.max(
        -1.05,
        Math.min(1.05, dragOffsetRef.current.x + dy * 0.0085),
      );
      return;
    }

    // Subtle hover parallax when waiting to flip the face-down card
    if (phaseRef.current === "facedown") {
      const rect = e.currentTarget.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      hoverTiltRef.current = {
        x: ny * 0.14,
        y: -nx * 0.2,
      };
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const dx = e.clientX - pointerDownPosRef.current.x;
    const dy = e.clientY - pointerDownPosRef.current.y;
    const isClick = Math.hypot(dx, dy) < 6;

    isDraggingRef.current = false;
    sealedDragModeRef.current = "none";
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (isClick && phaseRef.current === "facedown") {
      onCardClick?.();
    }
  };

  const handlePointerLeave = () => {
    hoverTiltRef.current = { x: 0, y: 0 };
    if (isHoveringSeamRef.current) {
      isHoveringSeamRef.current = false;
      setIsHoveringSeam(false);
    }
  };

  const cursorClass =
    phase === "sealed"
      ? isHoveringSeam
        ? "tcg-pack-canvas--tear"
        : "tcg-pack-canvas--grabbable"
      : phase === "facedown"
        ? "tcg-pack-canvas--clickable"
        : phase === "revealed"
          ? "tcg-pack-canvas--grabbable"
          : "";

  return (
    <div
      ref={mountRef}
      className={`tcg-pack-canvas ${cursorClass}`.trim()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerLeave}
    />
  );
}
