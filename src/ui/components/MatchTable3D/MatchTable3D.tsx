import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { BaseCollectibleCard } from "../../../types/card";
import { useOptionalTcgUi } from "../../context/TcgUiContext";
import { TabletopAnimationRunner } from "../../tabletop/animationRunner";
import { TableCameraController } from "../../tabletop/cameraController";
import {
  CardSceneAssets,
  createCard3D,
  createCardPileMesh,
  createEmptySlotOutline,
  tagHitTarget,
} from "../../tabletop/cardMeshFactory";
import type {
  MatchTable3DProps,
  TabletopAnimationState,
  TabletopSurfaceConfig,
  Transform3D,
} from "../../tabletop/types";
import "./MatchTable3D.css";

const DEFAULT_SURFACE_CONFIG: TabletopSurfaceConfig = {
  width: 28,
  depth: 30,
  thickness: 0.24,
  surfaceColor: 0x16161a,
  borderColor: 0x3f3f46,
  fogColor: 0x0d0d10,
  fogDensity: 0.014,
};

/** Disposes non-shared geometries and materials inside a group before clearing it. */
function clearTransientGroup(group: THREE.Group): void {
  group.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.Line ||
      obj instanceof THREE.Sprite
    ) {
      const geom = "geometry" in obj ? obj.geometry : undefined;
      if (geom && !geom.userData?.shared) {
        geom.dispose();
      }
      const mat = obj.material;
      if (Array.isArray(mat)) {
        for (const m of mat) {
          if (!m.userData?.shared) m.dispose();
        }
      } else if (mat && !mat.userData?.shared) {
        mat.dispose();
      }
    }
  });
  group.clear();
}

/** Ensures shared card front materials and badge textures cached by CardSceneAssets stay protected. */
function protectSharedMaterials<TCard extends BaseCollectibleCard>(
  root: THREE.Object3D,
  assets: CardSceneAssets<TCard>,
): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !Array.isArray(obj.material)) {
      if (
        obj.material !== assets.backMaterial &&
        obj.material !== assets.edgeMaterial &&
        obj.geometry === assets.faceGeometry
      ) {
        obj.material.userData.shared = true;
      }
    } else if (obj instanceof THREE.Sprite) {
      if (obj.material.map) {
        obj.material.map.userData.shared = true;
      }
    }
  });
}

interface SceneContext<TCard extends BaseCollectibleCard> {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  assets: CardSceneAssets<TCard>;
  cameraController: TableCameraController;
  animationRunner: TabletopAnimationRunner<TCard>;
  boardGroup: THREE.Group;
  handGroup: THREE.Group;
  handHitGroup: THREE.Group;
  animGroup: THREE.Group;
  raycaster: THREE.Raycaster;
}

/**
 * Game-agnostic, full-bleed Three.js 3D tabletop battlefield renderer.
 * Manages WebGL lifecycle, studio lighting, orbit/pan/zoom camera, cached card textures &
 * holo shaders, split board/hand reconciliation, raycasting, and sequential visual animations.
 */
export function MatchTable3D<
  TCard extends BaseCollectibleCard = BaseCollectibleCard,
  THitTarget = unknown,
>({
  board,
  hands,
  cardRenderer,
  surface,
  camera: cameraConfig,
  visualEvents,
  engineState,
  animationHandlers,
  getCardById,
  isSameHitTarget,
  hoveredTarget: controlledHoveredTarget,
  onHoverChange,
  onHitClick,
  onHitContextMenu,
  className = "",
}: MatchTable3DProps<TCard, THitTarget>): React.ReactElement {
  const uiCtx = useOptionalTcgUi<TCard>();
  const resolvedRenderer = cardRenderer ?? uiCtx?.cardRenderer;
  if (!resolvedRenderer) {
    throw new Error(
      "MatchTable3D requires a `cardRenderer` prop or an enclosing <TcgUiProvider>.",
    );
  }

  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneCtxRef = useRef<SceneContext<TCard> | null>(null);

  const [internalHovered, setInternalHovered] = useState<THitTarget | null>(
    null,
  );
  const [isDragging, setIsDragging] = useState(false);

  const isHoverControlled = controlledHoveredTarget !== undefined;
  const resolvedHoveredTarget = isHoverControlled
    ? controlledHoveredTarget
    : internalHovered;

  // Refs for latest callbacks and props read inside RAF / DOM listeners
  const propsRef = useRef({
    board,
    hands,
    hoveredTarget: resolvedHoveredTarget,
    isSameHitTarget,
    onHoverChange,
    onHitClick,
    onHitContextMenu,
  });
  propsRef.current = {
    board,
    hands,
    hoveredTarget: resolvedHoveredTarget,
    isSameHitTarget,
    onHoverChange,
    onHitClick,
    onHitContextMenu,
  };

  // Capture initial config snapshots for WebGL mount
  const initConfigRef = useRef({
    renderer: resolvedRenderer,
    surface,
    camera: cameraConfig,
  });
  initConfigRef.current = {
    renderer: resolvedRenderer,
    surface,
    camera: cameraConfig,
  };

  // Initialize lastSeenEventId on mount so mid-match reloads don't replay past history
  const lastSeenEventIdRef = useRef<number>(
    visualEvents && visualEvents.length > 0
      ? visualEvents[visualEvents.length - 1].id
      : 0,
  );

  const rebuildBoardRef = useRef<() => void>(() => {});
  const rebuildHandsRef = useRef<() => void>(() => {});

  // Initialize Three.js WebGLRenderer, studio lighting, tabletop mat, and animation loop
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const { renderer: activeCardRenderer, surface: surfaceOverrides, camera: camCfg } =
      initConfigRef.current;
    const surf: TabletopSurfaceConfig = {
      ...DEFAULT_SURFACE_CONFIG,
      ...surfaceOverrides,
    };

    const width = Math.max(1, mount.clientWidth);
    const height = Math.max(1, mount.clientHeight);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(surf.fogColor, surf.fogDensity);

    // Use a 0.5 near plane (min camera radius is ~10+) for 5x better depth
    // buffer precision across the tabletop, preventing z-fighting on distant cards.
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 120);
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    // Grayscale studio lighting
    const ambient = new THREE.AmbientLight(0xffffff, 1.35);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.25);
    keyLight.position.set(6, 20, 12);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 45;
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 16;
    keyLight.shadow.camera.bottom = -16;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd4d4d8, 0.55);
    rimLight.position.set(-10, 12, -14);
    scene.add(rimLight);

    // Grayscale tabletop mat and perimeter border wireframe
    const matGeom = new THREE.BoxGeometry(surf.width, surf.thickness, surf.depth);
    const matMaterial = new THREE.MeshStandardMaterial({
      color: surf.surfaceColor,
      roughness: 0.88,
      metalness: 0.08,
    });
    const tableMesh = new THREE.Mesh(matGeom, matMaterial);
    tableMesh.position.y = -surf.thickness / 2;
    tableMesh.receiveShadow = true;
    scene.add(tableMesh);

    const borderGeom = new THREE.EdgesGeometry(matGeom);
    const borderMat = new THREE.LineBasicMaterial({
      color: surf.borderColor,
      transparent: true,
      opacity: 0.85,
    });
    const borderWire = new THREE.LineSegments(borderGeom, borderMat);
    borderWire.position.y = -surf.thickness / 2;
    scene.add(borderWire);

    let dividerGeom: THREE.BufferGeometry | null = null;
    let dividerMat: THREE.LineDashedMaterial | null = null;
    if (surf.dividerLines && surf.dividerLines.length > 0) {
      const pts: THREE.Vector3[] = [];
      for (const [start, end] of surf.dividerLines) {
        pts.push(start, end);
      }
      dividerGeom = new THREE.BufferGeometry().setFromPoints(pts);
      dividerMat = new THREE.LineDashedMaterial({
        color: surf.borderColor,
        dashSize: 0.35,
        gapSize: 0.25,
      });
      const dividerLines = new THREE.LineSegments(dividerGeom, dividerMat);
      dividerLines.computeLineDistances();
      scene.add(dividerLines);
    }

    const assets = new CardSceneAssets<TCard>(
      renderer.capabilities.getMaxAnisotropy(),
      activeCardRenderer,
    );

    const boardGroup = new THREE.Group();
    const handGroup = new THREE.Group();
    const handHitGroup = new THREE.Group();
    const animGroup = new THREE.Group();
    scene.add(boardGroup);
    scene.add(handGroup);
    scene.add(handHitGroup);
    scene.add(animGroup);

    const cameraController = new TableCameraController(camera, mount, {
      presets: camCfg?.presets,
      initialPreset: camCfg?.initialPreset,
      bounds: camCfg?.bounds,
    });
    const animationRunner = new TabletopAnimationRunner<TCard>(
      animGroup,
      assets,
    );
    const raycaster = new THREE.Raycaster();

    sceneCtxRef.current = {
      renderer,
      scene,
      camera,
      assets,
      cameraController,
      animationRunner,
      boardGroup,
      handGroup,
      handHitGroup,
      animGroup,
      raycaster,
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

    // Register wheel natively with passive: false because React attaches onWheel
    // passively, which causes cameraController.handleWheel's preventDefault() to warn.
    const handleNativeWheel = (e: WheelEvent) => {
      cameraController.handleWheel(e);
    };
    mount.addEventListener("wheel", handleNativeWheel, { passive: false });

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      assets.updateHoloTime(clock.elapsedTime);

      cameraController.update(dt);
      const { needsSync } = animationRunner.update(dt);
      if (needsSync) {
        rebuildBoardRef.current();
        rebuildHandsRef.current();
      }

      // Apply live damage shake offsets and subtle hover lift to board objects
      const { hoveredTarget: hovered, isSameHitTarget: sameTarget } =
        propsRef.current;
      for (const child of boardGroup.children) {
        const basePos = child.userData.basePosition as
          | THREE.Vector3
          | undefined;
        if (!basePos) continue;
        child.position.copy(basePos);

        const zoneKey = child.userData.zoneKey as string | undefined;
        if (zoneKey) {
          const shake = animationRunner.shakeOffsets.get(zoneKey);
          if (shake) {
            child.position.add(shake);
          }
        }

        const target = child.userData.hitTarget as THitTarget | undefined;
        const allowHoverLift = child.userData.hoverLift !== false;
        if (
          allowHoverLift &&
          target !== undefined &&
          sameTarget(target, hovered)
        ) {
          child.position.y += 0.14;
        }
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      mount.removeEventListener("wheel", handleNativeWheel);
      resizeObserver.disconnect();
      clearTransientGroup(boardGroup);
      clearTransientGroup(handGroup);
      clearTransientGroup(handHitGroup);
      clearTransientGroup(animGroup);
      animationRunner.dispose();
      assets.dispose();
      matGeom.dispose();
      matMaterial.dispose();
      borderGeom.dispose();
      borderMat.dispose();
      dividerGeom?.dispose();
      dividerMat?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      sceneCtxRef.current = null;
    };
  }, []);

  // Switch camera preset when signaled by parent HUD controls
  const presetName = cameraConfig?.activePresetSignal?.preset;
  const presetVersion = cameraConfig?.activePresetSignal?.version ?? 0;
  useEffect(() => {
    if (presetVersion > 0 && presetName) {
      sceneCtxRef.current?.cameraController.setPreset(presetName);
    }
  }, [presetName, presetVersion]);

  // Enqueue any newly arrived engine visual events into the 3D animation runner
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx || !visualEvents || !engineState || !animationHandlers) return;
    const newEvents = visualEvents.filter(
      (ev) => ev.id > lastSeenEventIdRef.current,
    );
    if (newEvents.length > 0) {
      lastSeenEventIdRef.current = newEvents[newEvents.length - 1].id;
      ctx.animationRunner.enqueueVisualEvents(
        newEvents,
        engineState,
        animationHandlers,
        getCardById ?? (() => undefined),
      );
    }
  }, [visualEvents, engineState, animationHandlers, getCardById]);

  // Reconcile the 3D board group (slots, piles, custom props) independently from hand hover
  useEffect(() => {
    const syncBoard = () => {
      const ctx = sceneCtxRef.current;
      if (!ctx) return;

      const animState: TabletopAnimationState<TCard> =
        ctx.animationRunner.getAnimationState();
      const boardInput = propsRef.current.board;
      const model =
        typeof boardInput === "function" ? boardInput(animState) : boardInput;

      clearTransientGroup(ctx.boardGroup);

      // 1. Slots
      for (const slot of model.slots) {
        const slotGroup = new THREE.Group();
        slotGroup.position.copy(slot.transform.position);
        slotGroup.userData.basePosition = slot.transform.position.clone();
        if (slot.zoneKey) slotGroup.userData.zoneKey = slot.zoneKey;
        if (slot.hitTarget !== undefined) {
          slotGroup.userData.hitTarget = slot.hitTarget;
        }
        slotGroup.userData.hoverLift = slot.hoverLift ?? true;

        const isZoneHidden = Boolean(
          slot.zoneKey && animState.hiddenZoneKeys.has(slot.zoneKey),
        );
        const visibleCards = isZoneHidden
          ? []
          : slot.cards.filter(
              (c) =>
                !c.instanceId || !animState.hiddenInstanceIds.has(c.instanceId),
            );

        if (visibleCards.length === 0) {
          const outline = createEmptySlotOutline(ctx.assets, {
            label: slot.emptyLabel,
            highlighted: slot.highlighted,
            hitTarget: slot.hitTarget,
          });
          // Match the slot's orientation and scale so angled seats align with placed cards
          outline.rotation.copy(slot.transform.rotation);
          if (slot.transform.scale !== undefined) {
            outline.scale.setScalar(slot.transform.scale);
          }
          slotGroup.add(outline);
        } else {
          for (const visual of visibleCards) {
            const cardMesh = createCard3D(ctx.assets, {
              card: visual.card,
              faceDown: visual.faceDown,
              acted: visual.acted,
              highlight: visual.highlight,
              badgeText: visual.badgeText,
              badgeEmphasized: visual.badgeEmphasized,
              holoShader: visual.holoShader,
              holoMask: visual.holoMask,
              variant: visual.variant,
              hitTarget: slot.hitTarget,
            });
            cardMesh.rotation.copy(
              visual.localRotation ?? slot.transform.rotation,
            );
            if (visual.localOffset) {
              cardMesh.position.copy(visual.localOffset);
            }
            if (visual.scale !== undefined) {
              cardMesh.scale.setScalar(visual.scale);
            } else if (slot.transform.scale !== undefined) {
              cardMesh.scale.setScalar(slot.transform.scale);
            }
            slotGroup.add(cardMesh);
          }
        }

        protectSharedMaterials(slotGroup, ctx.assets);
        ctx.boardGroup.add(slotGroup);
      }

      // 2. Piles (decks, graveyards, etc.)
      for (const pile of model.piles) {
        const pileGroup = createCardPileMesh(ctx.assets, {
          count: pile.count,
          faceDown: pile.faceDown,
          topCard: pile.topCard?.card,
          topHoloShader: pile.topCard?.holoShader,
          topVariant: pile.topCard?.variant,
          topHoloMask: pile.topCard?.holoMask,
          label: pile.label,
          hitTarget: pile.hitTarget,
        });
        pileGroup.position.copy(pile.position);
        pileGroup.userData.basePosition = pile.position.clone();
        if (pile.zoneKey) pileGroup.userData.zoneKey = pile.zoneKey;
        if (pile.hitTarget !== undefined) {
          pileGroup.userData.hitTarget = pile.hitTarget;
        }
        pileGroup.userData.hoverLift = pile.hoverLift ?? false;
        protectSharedMaterials(pileGroup, ctx.assets);
        ctx.boardGroup.add(pileGroup);
      }

      // 3. Custom 3D props (e.g. Stronghold monoliths)
      if (model.props) {
        for (const prop of model.props) {
          const propObj = prop.buildMesh(ctx.assets);
          propObj.position.copy(prop.position);
          if (prop.rotation) propObj.rotation.copy(prop.rotation);
          propObj.userData.basePosition = prop.position.clone();
          if (prop.zoneKey) propObj.userData.zoneKey = prop.zoneKey;
          if (prop.hitTarget !== undefined) {
            tagHitTarget(propObj, prop.hitTarget);
          }
          propObj.userData.hoverLift = prop.hoverLift ?? true;
          protectSharedMaterials(propObj, ctx.assets);
          ctx.boardGroup.add(propObj);
        }
      }
    };

    rebuildBoardRef.current = syncBoard;
    syncBoard();
  }, [board]);

  // Reconcile the 3D hand groups independently so hand hover never rebuilds the board
  useEffect(() => {
    const syncHands = () => {
      const ctx = sceneCtxRef.current;
      if (!ctx) return;

      const animState: TabletopAnimationState<TCard> =
        ctx.animationRunner.getAnimationState();
      const { hands: handsInput, hoveredTarget: curHovered } = propsRef.current;
      const resolvedHands =
        typeof handsInput === "function"
          ? handsInput(curHovered, animState)
          : handsInput;

      clearTransientGroup(ctx.handGroup);
      clearTransientGroup(ctx.handHitGroup);

      const addRestingHandHitPlane = (
        restingTf: Transform3D,
        hitTarget: THitTarget,
      ) => {
        const hitPlane = new THREE.Mesh(
          ctx.assets.hitPlaneGeometry,
          ctx.assets.invisibleHitMaterial,
        );
        hitPlane.position.copy(restingTf.position);
        hitPlane.rotation.copy(restingTf.rotation);
        if (restingTf.scale !== undefined) {
          hitPlane.scale.setScalar(restingTf.scale);
        }
        hitPlane.userData.hitTarget = hitTarget;
        ctx.handHitGroup.add(hitPlane);
      };

      for (const hand of resolvedHands) {
        for (const entry of hand.cards) {
          if (animState.hiddenInstanceIds.has(entry.instanceId)) continue;

          const cardMesh = createCard3D(ctx.assets, {
            card: entry.visual.card,
            faceDown: entry.visual.faceDown,
            acted: entry.visual.acted,
            highlight: entry.visual.highlight,
            badgeText: entry.visual.badgeText,
            badgeEmphasized: entry.visual.badgeEmphasized,
            holoShader: entry.visual.holoShader,
            holoMask: entry.visual.holoMask,
            variant: entry.visual.variant,
            hitTarget: entry.hitTarget,
          });
          cardMesh.position.copy(entry.transform.position);
          cardMesh.rotation.copy(entry.transform.rotation);
          if (entry.transform.scale !== undefined) {
            cardMesh.scale.setScalar(entry.transform.scale);
          }
          protectSharedMaterials(cardMesh, ctx.assets);
          ctx.handGroup.add(cardMesh);

          if (
            entry.isHovered &&
            entry.restingTransform &&
            entry.hitTarget !== undefined
          ) {
            addRestingHandHitPlane(entry.restingTransform, entry.hitTarget);
          }
        }
      }

      // Ensure world matrices are immediately fresh for raycasting before the next render frame
      ctx.handGroup.updateMatrixWorld(true);
      ctx.handHitGroup.updateMatrixWorld(true);
    };

    rebuildHandsRef.current = syncHands;
    syncHands();
  }, [hands, resolvedHoveredTarget]);

  /** Performs raycasting from pointer coordinates against hands first, then resting hit planes, then board. */
  const raycastTableTarget = (
    clientX: number,
    clientY: number,
  ): THitTarget | null => {
    const ctx = sceneCtxRef.current;
    const mount = mountRef.current;
    if (!ctx || !mount) return null;

    const rect = mount.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );

    ctx.raycaster.setFromCamera(ndc, ctx.camera);

    const handHits = ctx.raycaster.intersectObjects(
      ctx.handGroup.children,
      true,
    );
    for (const hit of handHits) {
      const target = hit.object.userData.hitTarget as THitTarget | undefined;
      if (target !== undefined) return target;
    }

    const handRestHits = ctx.raycaster.intersectObjects(
      ctx.handHitGroup.children,
      false,
    );
    for (const hit of handRestHits) {
      const target = hit.object.userData.hitTarget as THitTarget | undefined;
      if (target !== undefined) return target;
    }

    const boardHits = ctx.raycaster.intersectObjects(
      ctx.boardGroup.children,
      true,
    );
    for (const hit of boardHits) {
      const target = hit.object.userData.hitTarget as THitTarget | undefined;
      if (target !== undefined) return target;
    }

    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    ctx.cameraController.handlePointerDown(e.nativeEvent);
    setIsDragging(false);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    ctx.cameraController.handlePointerMove(e.nativeEvent);
    if (ctx.cameraController.wasDragged()) {
      setIsDragging(true);
      return;
    }

    const hit = raycastTableTarget(e.clientX, e.clientY);
    const { hoveredTarget: prev, isSameHitTarget: sameTarget, onHoverChange: notifyHover } =
      propsRef.current;
    if (!sameTarget(prev, hit)) {
      if (!isHoverControlled) {
        setInternalHovered(hit);
      }
      notifyHover?.(hit);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    const wasDrag = ctx.cameraController.wasDragged();
    ctx.cameraController.handlePointerUp(e.nativeEvent);
    setIsDragging(false);

    if (!wasDrag && e.button === 0) {
      const hit = raycastTableTarget(e.clientX, e.clientY);
      if (hit !== null) {
        propsRef.current.onHitClick?.(hit);
      }
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const hit = raycastTableTarget(e.clientX, e.clientY);
    if (hit !== null) {
      propsRef.current.onHitContextMenu?.(hit);
    }
  };

  return (
    <div
      ref={mountRef}
      className={[
        "tcg-table3d-mount",
        isDragging ? "tcg-table3d-mount--dragging" : "",
        !isDragging && resolvedHoveredTarget !== null
          ? "tcg-table3d-mount--pointer"
          : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onContextMenu={handleContextMenu}
    />
  );
}
