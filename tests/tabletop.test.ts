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
});
