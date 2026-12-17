import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RotateCcw, RotateCw } from "lucide-react";
import { Badge, Button } from "@zephren/common/ui";
import {
  HOLO_SHADERS,
  createHoloLayoutUniforms,
  getHoloMaskUniformValue,
} from "../../../shaders";
import type { BaseCollectibleCard } from "../../../types/card";
import { useOptionalTcgUi } from "../../context/TcgUiContext";
import {
  CARD_THICKNESS,
  createCardEdgeGeometry,
  createCardFaceGeometry,
} from "../../lib/cardGeometry";
import { renderCardFaceTexture } from "../../lib/cardTextureRenderer";
import type { CardRendererAdapter } from "../../types/cardRenderer";
import {
  DEFAULT_FLOAT_MOTION_CONFIG,
  getCardDefaultState,
  type EffectiveCardState,
  type FloatMotionConfig,
} from "../../types/cardViewer";
import "./CardViewer3D.css";

export interface CardViewer3DProps<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
> {
  card: TCard;
  effectiveState?: EffectiveCardState;
  autoFloat?: boolean;
  floatMotion?: FloatMotionConfig;
  showHud?: boolean;
  /** Optional renderer override when not using an enclosing <TcgUiProvider>. */
  cardRenderer?: CardRendererAdapter<TCard>;
  className?: string;
}

interface SceneHandles {
  renderer: THREE.WebGLRenderer;
  frontMesh: THREE.Mesh;
  cardGroup: THREE.Group;
  frontMaterial: THREE.ShaderMaterial | null;
  currentTexture: THREE.Texture;
}

/**
 * Interactive Three.js hero card stage.
 * - Drag rotates the card freely in 3D space.
 * - Double-click or the Flip button smoothly flips between front and back faces.
 */
export function CardViewer3D<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
>({
  card,
  effectiveState,
  autoFloat = false,
  floatMotion = DEFAULT_FLOAT_MOTION_CONFIG,
  showHud = true,
  cardRenderer,
  className = "",
}: CardViewer3DProps<TCard>): React.ReactElement {
  const uiCtx = useOptionalTcgUi<TCard>();
  const resolvedRenderer = cardRenderer ?? uiCtx?.cardRenderer;
  if (!resolvedRenderer) {
    throw new Error(
      "CardViewer3D requires a `cardRenderer` prop or an enclosing <TcgUiProvider>.",
    );
  }

  const resolvedState = useMemo(
    () => effectiveState ?? getCardDefaultState(),
    [effectiveState],
  );

  const mountRef = useRef<HTMLDivElement | null>(null);
  const handlesRef = useRef<SceneHandles | null>(null);

  const [isFlipped, setIsFlipped] = useState(false);
  const [isRenderingTexture, setIsRenderingTexture] = useState(true);

  // Refs read inside the requestAnimationFrame loop without re-creating the WebGL context
  const isFlippedRef = useRef(false);
  const autoFloatRef = useRef(autoFloat);
  const floatMotionRef = useRef<FloatMotionConfig>(floatMotion);
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const isDraggingRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    isFlippedRef.current = isFlipped;
  }, [isFlipped]);

  useEffect(() => {
    autoFloatRef.current = autoFloat;
  }, [autoFloat]);

  useEffect(() => {
    floatMotionRef.current = floatMotion;
  }, [floatMotion]);

  const cardBackImage = resolvedRenderer.cardBackImage;

  // Initialize the Three.js scene, camera, lighting, and 3D card mesh once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) {
      return;
    }

    const scene = new THREE.Scene();

    const width = mount.clientWidth || 800;
    const height = mount.clientHeight || 600;
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 0, 7.2);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);

    // Subtle studio lighting for the physical card edge and card back
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.45);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(3.5, 4.5, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd4d4d8, 0.75);
    rimLight.position.set(-4, -2, -5);
    scene.add(rimLight);

    // Assemble the physical 3-layer card: dark metallic core + front shader face + back face
    const cardGroup = new THREE.Group();
    scene.add(cardGroup);

    const edgeGeometry = createCardEdgeGeometry();
    const edgeMaterial = new THREE.MeshStandardMaterial({
      color: 0x1c1c22,
      metalness: 0.65,
      roughness: 0.35,
    });
    const edgeMesh = new THREE.Mesh(edgeGeometry, edgeMaterial);
    cardGroup.add(edgeMesh);

    const faceGeometry = createCardFaceGeometry();
    // 1x1 dark placeholder texture so the shader's sampler2D is always bound before rasterization finishes
    const fallbackTexture = new THREE.DataTexture(
      new Uint8Array([18, 18, 22, 255]),
      1,
      1,
    );
    fallbackTexture.colorSpace = THREE.SRGBColorSpace;
    fallbackTexture.needsUpdate = true;

    const frontMesh = new THREE.Mesh(
      faceGeometry,
      new THREE.MeshBasicMaterial({ color: 0x121216 }),
    );
    frontMesh.position.z = CARD_THICKNESS / 2 + 0.002;
    cardGroup.add(frontMesh);

    const textureLoader = new THREE.TextureLoader();
    const backTexture = textureLoader.load(cardBackImage);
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
    const backMesh = new THREE.Mesh(faceGeometry, backMaterial);
    backMesh.position.z = -(CARD_THICKNESS / 2 + 0.002);
    backMesh.rotation.y = Math.PI;
    cardGroup.add(backMesh);

    handlesRef.current = {
      renderer,
      frontMesh,
      cardGroup,
      frontMaterial: null,
      currentTexture: fallbackTexture,
    };

    // Keep canvas sharp when container resizes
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

    // Smooth animation loop driving drag orbit, flip, and shader uniforms
    let animFrameId = 0;
    const clock = new THREE.Clock();
    const currentRot = { x: 0, y: 0 };

    const animate = () => {
      animFrameId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      const flipTargetY = isFlippedRef.current ? Math.PI : 0;
      const motion = floatMotionRef.current;
      const idleRotX =
        autoFloatRef.current && !isDraggingRef.current
          ? Math.sin(elapsed * 0.9) * 0.045 * motion.tiltVertical
          : 0;
      const idleRotY =
        autoFloatRef.current && !isDraggingRef.current
          ? Math.cos(elapsed * 0.65) * 0.075 * motion.tiltHorizontal
          : 0;
      const floatY = autoFloatRef.current
        ? Math.sin(elapsed * 1.4) * 0.055 * motion.floatDistance
        : 0;

      const targetRotX = dragOffsetRef.current.x + idleRotX;
      const targetRotY = flipTargetY + dragOffsetRef.current.y + idleRotY;

      currentRot.x += (targetRotX - currentRot.x) * 0.1;
      currentRot.y += (targetRotY - currentRot.y) * 0.1;

      cardGroup.rotation.x = currentRot.x;
      cardGroup.rotation.y = currentRot.y;
      cardGroup.position.y += (floatY - cardGroup.position.y) * 0.08;

      const activeMaterial = handlesRef.current?.frontMaterial;
      if (activeMaterial) {
        activeMaterial.uniforms.uTime.value = elapsed;
        activeMaterial.uniforms.uTilt.value.set(currentRot.y, currentRot.x);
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
      handlesRef.current?.frontMaterial?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      handlesRef.current = null;
    };
  }, [cardBackImage]);

  // Rasterize the HTML+CSS card face whenever card, variant, or renderer changes
  useEffect(() => {
    const handles = handlesRef.current;
    if (!handles) {
      return;
    }

    let cancelled = false;
    setIsRenderingTexture(true);

    renderCardFaceTexture(
      card,
      resolvedState.variant,
      handles.renderer.capabilities.getMaxAnisotropy(),
      resolvedRenderer,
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
        setIsRenderingTexture(false);
      })
      .catch((error) => {
        console.error("Failed to rasterize card face texture:", error);
        if (!cancelled) {
          setIsRenderingTexture(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [card, resolvedState.variant, resolvedRenderer]);

  // Swap the GLSL ShaderMaterial whenever the selected holo shader changes
  useEffect(() => {
    const handles = handlesRef.current;
    if (!handles) {
      return;
    }

    const shaderConfig = HOLO_SHADERS[resolvedState.shaderId];
    const nextMaterial = new THREE.ShaderMaterial({
      vertexShader: shaderConfig.vertexShader,
      fragmentShader: shaderConfig.fragmentShader,
      uniforms: {
        uBaseTexture: { value: handles.currentTexture },
        uTime: { value: 0 },
        uIntensity: { value: resolvedState.intensity },
        uMaskMode: { value: getHoloMaskUniformValue(resolvedState.mask) },
        uTilt: { value: new THREE.Vector2(0, 0) },
        ...createHoloLayoutUniforms(resolvedRenderer.layoutRects),
      },
    });

    const prevMaterial = handles.frontMaterial;
    handles.frontMesh.material = nextMaterial;
    handles.frontMaterial = nextMaterial;
    prevMaterial?.dispose();
  }, [resolvedState.shaderId, resolvedRenderer.layoutRects]);

  // Update mask and intensity uniforms in place without recompiling the shader
  useEffect(() => {
    const mat = handlesRef.current?.frontMaterial;
    if (!mat) {
      return;
    }
    mat.uniforms.uIntensity.value = resolvedState.intensity;
    mat.uniforms.uMaskMode.value = getHoloMaskUniformValue(resolvedState.mask);
  }, [resolvedState.intensity, resolvedState.mask]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) {
      return;
    }

    const dx = e.clientX - lastPointerRef.current.x;
    const dy = e.clientY - lastPointerRef.current.y;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };

    dragOffsetRef.current.y += dx * 0.0085;
    dragOffsetRef.current.x = Math.max(
      -1.15,
      Math.min(1.15, dragOffsetRef.current.x + dy * 0.0085),
    );
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    isDraggingRef.current = true;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    isDraggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleResetOrientation = () => {
    dragOffsetRef.current = { x: 0, y: 0 };
    setIsFlipped(false);
  };

  const activeShader = HOLO_SHADERS[resolvedState.shaderId];

  return (
    <div className={`tcg-viewer-stage ${className}`.trim()}>
      {/* Top status bar displaying active card title and shader metadata */}
      {showHud && (
        <div className="tcg-viewer-hud-top">
          <div className="tcg-viewer-card-meta">
            <h1 className="tcg-viewer-card-name">{card.name}</h1>
            <div className="tcg-viewer-badges">
              <Badge size="sm">
                {resolvedState.variant === "full-art"
                  ? "Full Art"
                  : "Standard"}
              </Badge>
              <Badge size="sm">{activeShader.name}</Badge>
              {resolvedState.shaderId !== "none" && (
                <Badge size="sm">{resolvedState.mask}</Badge>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Interactive WebGL canvas mount */}
      <div
        ref={mountRef}
        className="tcg-viewer-canvas-mount"
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={() => setIsFlipped((prev) => !prev)}
      />

      {isRenderingTexture && (
        <div className="tcg-viewer-loading-pill">Rendering card texture...</div>
      )}

      {/* Bottom stage controls */}
      {showHud && (
        <div className="tcg-viewer-hud-bottom">
          <span className="tcg-viewer-hint">
            Drag to rotate • Double-click to flip
          </span>
          <div className="tcg-viewer-actions">
            <Button
              variant="secondary"
              size="md"
              icon={<RotateCw size={16} />}
              onClick={() => setIsFlipped((prev) => !prev)}
            >
              {isFlipped ? "Show Front" : "Flip Card"}
            </Button>
            <Button
              variant="ghost"
              size="md"
              icon={<RotateCcw size={16} />}
              onClick={handleResetOrientation}
            >
              Reset View
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
