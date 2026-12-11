import { describe, expect, it } from "bun:test";
import * as THREE from "three";
import type { ClientEngineState, VisualEvent } from "@zephren/tcg-engine";
import {
  TabletopAnimationRunner,
  createBaseEngineAnimationHandlers,
} from "../src/ui/tabletop/animationRunner";
import {
  getGridSlotTransform,
  getLinearHandCardTransform,
  getPileStackHeight,
  parseEngineZoneId,
} from "../src/ui/tabletop/layoutHelpers";
import type { BaseCollectibleCard } from "../src/types/card";
import type {
  CardSceneAssetsHandle,
  VisualEventAnimationHandler,
} from "../src/ui/tabletop/types";

const MOCK_CARD: BaseCollectibleCard = {
  id: "card_test",
  name: "Test Card",
  faction: "neutral",
  rarity: "common",
};

function createStubAssets(): CardSceneAssetsHandle<BaseCollectibleCard> {
  const geom = new THREE.PlaneGeometry(1, 1);
  const edgeGeom = new THREE.ExtrudeGeometry();
  const mat = new THREE.MeshStandardMaterial();
  const hitMat = new THREE.MeshBasicMaterial();
  const tex = new THREE.CanvasTexture(null as unknown as HTMLCanvasElement);
  return {
    faceGeometry: geom as unknown as THREE.ShapeGeometry,
    edgeGeometry: edgeGeom,
    slotOutlineGeometry: geom,
    ringOutlineGeometry: geom,
    hitPlaneGeometry: geom,
    edgeMaterial: mat,
    backMaterial: mat,
    placeholderFrontMaterial: mat,
    invisibleHitMaterial: hitMat,
    getCardFrontMaterial: () => mat,
    getBadgeTexture: () => tex,
  };
}

const STUB_STATE = {} as ClientEngineState;

describe("tabletop layoutHelpers", () => {
  it("parses per-player and global zone IDs", () => {
    expect(parseEngineZoneId("p1:frontline")).toEqual({
      ownerId: "p1",
      definitionId: "frontline",
    });
    expect(parseEngineZoneId("global:center_structures")).toEqual({
      ownerId: null,
      definitionId: "center_structures",
    });
    expect(parseEngineZoneId("weather_active")).toEqual({
      ownerId: null,
      definitionId: "weather_active",
    });
  });

  it("computes linear hand transforms with hover and selection lifts", () => {
    const rest = getLinearHandCardTransform(1, 3, {
      baseY: 2.45,
      baseZ: 12.6,
      hoverLiftY: 0.85,
      selectedLiftY: 0.65,
      hoverScale: 1.09,
    });
    expect(rest.position.x).toBeCloseTo(0);
    expect(rest.position.y).toBeCloseTo(2.45);
    expect(rest.scale).toBe(1);

    const hovered = getLinearHandCardTransform(1, 3, {
      baseY: 2.45,
      baseZ: 12.6,
      isHovered: true,
      hoverLiftY: 0.85,
      hoverScale: 1.09,
    });
    expect(hovered.position.y).toBeCloseTo(3.3);
    expect(hovered.scale).toBe(1.09);
  });

  it("computes grid slot transforms and pile stack height", () => {
    const tf = getGridSlotTransform(0, 0, {
      columns: 2,
      rows: 2,
      columnSpacing: 4,
      rowSpacing: 6,
    });
    expect(tf.position.x).toBeCloseTo(-2);
    expect(tf.position.z).toBeCloseTo(-3);
    expect(getPileStackHeight(0)).toBe(0);
    expect(getPileStackHeight(100, 40, 0.025)).toBeCloseTo(1);
  });
});

describe("TabletopAnimationRunner", () => {
  it("groups consecutive events with the same parallelKey and tracks holdbacks", () => {
    const layer = new THREE.Group();
    const runner = new TabletopAnimationRunner(layer, createStubAssets());

    const tfA = {
      position: new THREE.Vector3(0, 0, 0),
      rotation: new THREE.Euler(-Math.PI / 2, 0, 0),
    };
    const tfB = {
      position: new THREE.Vector3(5, 0, 0),
      rotation: new THREE.Euler(-Math.PI / 2, 0, 0),
    };

    const handlers: Record<
      string,
      VisualEventAnimationHandler<BaseCollectibleCard>
    > = {
      ...createBaseEngineAnimationHandlers({
        resolveZoneTransform: () => tfA,
      }),
      "test:attack": () => ({
        kind: "lunge",
        duration: 0.2,
        from: tfA,
        to: tfB,
        card: MOCK_CARD,
        hideInstanceId: "u1",
        hideZoneKey: "slot:p1:0",
      }),
      "test:death": (ev) => {
        const id = (ev.payload as { id: string }).id;
        return {
          parallelKey: "death",
          specs: [
            {
              kind: "spin_to_pile",
              duration: 0.2,
              from: tfB,
              to: tfA,
              card: MOCK_CARD,
              suppressPileCardId: id,
              ghostOrigin: {
                instanceId: id,
                card: MOCK_CARD,
                zoneKey: "slot:p2:0",
              },
            },
          ],
        };
      },
    };

    const events: VisualEvent[] = [
      { id: 1, type: "test:attack", payload: {} },
      { id: 2, type: "test:death", payload: { id: "d1" } },
      { id: 3, type: "test:death", payload: { id: "d2" } },
    ];

    runner.enqueueVisualEvents(events, STUB_STATE, handlers, () => MOCK_CARD);

    // Before first update, both death animations are queued so both ghost cards & pile suppressions are active
    expect(runner.getPendingGhostCardsByZone().get("slot:p2:0")?.length).toBe(2);
    expect(runner.getSuppressedPileCardIds().has("d1")).toBe(true);
    expect(runner.getSuppressedPileCardIds().has("d2")).toBe(true);

    // Step 1: starts the lunge beat
    const step1 = runner.update(0.05);
    expect(step1.needsSync).toBe(true);
    expect(runner.hiddenInstanceIds.has("u1")).toBe(true);
    expect(runner.hiddenZoneKeys.has("slot:p1:0")).toBe(true);
    // Ghost cards remain visible on board while attack lunge is playing
    expect(runner.getPendingGhostCardsByZone().get("slot:p2:0")?.length).toBe(2);

    // Finish lunge beat
    const step2 = runner.update(0.2);
    expect(step2.needsSync).toBe(true);
    expect(runner.hiddenInstanceIds.has("u1")).toBe(false);
    expect(runner.hiddenZoneKeys.has("slot:p1:0")).toBe(false);

    // Start parallel death beat (both d1 and d2 fly together)
    const step3 = runner.update(0.05);
    expect(step3.needsSync).toBe(true);
    // Now flying, so no longer ghosted on board, but still suppressed from graveyard pile
    expect(runner.getPendingGhostCardsByZone().size).toBe(0);
    expect(runner.getSuppressedPileCardIds().has("d1")).toBe(true);
    expect(runner.getSuppressedPileCardIds().has("d2")).toBe(true);

    // Finish parallel death beat
    const step4 = runner.update(0.2);
    expect(step4.needsSync).toBe(true);
    expect(runner.getSuppressedPileCardIds().size).toBe(0);

    runner.dispose();
  });

  it("waits for drawn card front textures before starting arc_flight while keeping the arriving card hidden", () => {
    const layer = new THREE.Group();
    let textureReady = false;
    let preloadCalls = 0;
    const assets: CardSceneAssetsHandle<BaseCollectibleCard> = {
      ...createStubAssets(),
      preloadCardFrontMaterial: () => {
        preloadCalls += 1;
        return textureReady ? null : new Promise<void>(() => {});
      },
    };
    const runner = new TabletopAnimationRunner(layer, assets);

    const tfDeck = {
      position: new THREE.Vector3(9, 0.2, 8),
      rotation: new THREE.Euler(Math.PI / 2, 0, 0),
    };
    const tfHand = {
      position: new THREE.Vector3(0, 2.4, 12),
      rotation: new THREE.Euler(-0.58, 0, 0),
    };
    const handlers = createBaseEngineAnimationHandlers<BaseCollectibleCard>({
      resolveZoneTransform: (zoneId) =>
        zoneId.endsWith(":deck") ? tfDeck : tfHand,
    });

    runner.enqueueVisualEvents(
      [
        {
          id: 1,
          type: "base:card_drawn",
          payload: { playerId: "p1", entityId: "c1", cardId: MOCK_CARD.id },
        },
      ],
      STUB_STATE,
      handlers,
      () => MOCK_CARD,
    );

    // Preload is triggered immediately on enqueue, and the arriving card is already hidden from hand
    expect(preloadCalls).toBe(1);
    expect(runner.getAnimationState().hiddenInstanceIds.has("c1")).toBe(true);

    // While texture is still loading, flight has not started yet (no mesh in layer)
    const waitingStep = runner.update(0.05);
    expect(waitingStep.needsSync).toBe(false);
    expect(layer.children.length).toBe(0);
    expect(runner.getAnimationState().hiddenInstanceIds.has("c1")).toBe(true);

    // Once texture finishes rasterizing, the next update starts the arc_flight with the rendered card
    textureReady = true;
    const startStep = runner.update(0.05);
    expect(startStep.needsSync).toBe(true);
    expect(layer.children.length).toBe(1);
    expect(runner.getAnimationState().hiddenInstanceIds.has("c1")).toBe(true);

    // Finishing the flight removes the transient mesh and reveals the card in hand
    const finishStep = runner.update(0.4);
    expect(finishStep.needsSync).toBe(true);
    expect(layer.children.length).toBe(0);
    expect(runner.getAnimationState().hiddenInstanceIds.has("c1")).toBe(false);

    runner.dispose();
  });

  it("falls back to starting the animation after the texture wait timeout so a failed asset never stalls the queue", () => {
    const layer = new THREE.Group();
    const assets: CardSceneAssetsHandle<BaseCollectibleCard> = {
      ...createStubAssets(),
      preloadCardFrontMaterial: () => new Promise<void>(() => {}),
    };
    const runner = new TabletopAnimationRunner(layer, assets);

    const tf = {
      position: new THREE.Vector3(0, 0, 0),
      rotation: new THREE.Euler(0, 0, 0),
    };
    runner.enqueueSpecs([
      {
        kind: "arc_flight",
        duration: 0.2,
        from: tf,
        to: tf,
        card: MOCK_CARD,
        hideInstanceId: "c_stuck",
      },
    ]);

    // Still waiting under the 1.5s cap
    expect(runner.update(1.0).needsSync).toBe(false);
    expect(layer.children.length).toBe(0);

    // Exceeding the cap proceeds with the animation
    expect(runner.update(0.6).needsSync).toBe(false);
    expect(runner.update(0.05).needsSync).toBe(true);
    expect(layer.children.length).toBe(1);

    runner.dispose();
  });

  it("forwards entityId, state, events, and event to resolveZoneTransform so drawn cards fly to their destination hand slot", () => {
    const layer = new THREE.Group();
    const runner = new TabletopAnimationRunner(layer, createStubAssets());

    const tfDeck = {
      position: new THREE.Vector3(9, 0.2, 8),
      rotation: new THREE.Euler(Math.PI / 2, 0, 0),
      scale: 1,
    };
    const tfHandSlot4 = {
      position: new THREE.Vector3(5.6, 2.45, 12.6),
      rotation: new THREE.Euler(-0.58, 0, 0),
      scale: 0.86,
    };

    let receivedHandOpts:
      | {
          faceUp?: boolean;
          entityId?: string;
          state?: ClientEngineState;
          events?: VisualEvent[];
          event?: VisualEvent;
        }
      | undefined;

    const handlers = createBaseEngineAnimationHandlers<BaseCollectibleCard>({
      resolveZoneTransform: (zoneId, _slotIndex, opts) => {
        if (zoneId.endsWith(":deck")) return tfDeck;
        receivedHandOpts = opts;
        return tfHandSlot4;
      },
    });

    const drawEvent: VisualEvent = {
      id: 7,
      type: "base:card_drawn",
      payload: { playerId: "p1", entityId: "c5", cardId: MOCK_CARD.id },
    };
    const events = [drawEvent];
    runner.enqueueVisualEvents(events, STUB_STATE, handlers, () => MOCK_CARD);

    expect(receivedHandOpts?.faceUp).toBe(true);
    expect(receivedHandOpts?.entityId).toBe("c5");
    expect(receivedHandOpts?.state).toBe(STUB_STATE);
    expect(receivedHandOpts?.events).toBe(events);
    expect(receivedHandOpts?.event).toBe(drawEvent);

    // Step to end of flight and verify mesh landed at the resolved slot position and scale
    runner.update(0.33);
    const mesh = layer.children[0];
    expect(mesh).toBeDefined();
    expect(mesh.position.x).toBeCloseTo(tfHandSlot4.position.x, 1);
    expect(mesh.position.z).toBeCloseTo(tfHandSlot4.position.z, 1);
    expect(mesh.scale.x).toBeCloseTo(0.86, 2);

    runner.dispose();
  });
});
