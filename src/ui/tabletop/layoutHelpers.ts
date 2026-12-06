import * as THREE from "three";
import type { PlayerId, ZoneId } from "@zephren/tcg-engine";
import { CARD_HEIGHT, CARD_WIDTH } from "../lib/cardGeometry";
import type { Transform3D } from "./types";

/** Options for laying out a linear row of cards in a player's 3D hand. */
export interface LinearHandTransformOptions {
  /** Maximum spacing between adjacent card centers before compressing to fit `maxSpan`. */
  cardSpacing?: number;
  /** Maximum horizontal span across the hand row. */
  maxSpan?: number;
  /** Base Y elevation above the tabletop surface. */
  baseY: number;
  /** Base Z position (positive = near viewer, negative = far side). */
  baseZ: number;
  /** Resting X tilt in radians (negative tilts card face toward the viewer camera). */
  tiltX?: number;
  /** Y rotation in radians (`0` faces viewer, `Math.PI` faces away). */
  yawY?: number;
  /** Resting uniform card scale. */
  scale?: number;
  isHovered?: boolean;
  isSelected?: boolean;
  /** Extra Y lift when hovered. */
  hoverLiftY?: number;
  /** Extra Z shift when hovered (negative pulls toward center from viewer side). */
  hoverShiftZ?: number;
  /** X tilt override when hovered. */
  hoverTiltX?: number;
  /** Uniform scale when hovered. */
  hoverScale?: number;
  /** Extra Y lift when selected. */
  selectedLiftY?: number;
  /** Extra Z shift when selected. */
  selectedShiftZ?: number;
  /** Uniform scale when selected. */
  selectedScale?: number;
}

/**
 * Computes a straight-line 3D transform for a card in a player's hand row.
 * Works for viewer hands, face-down opponent hands, or revealed spectator hands.
 */
export function getLinearHandCardTransform(
  index: number,
  total: number,
  options: LinearHandTransformOptions,
): Transform3D {
  const safeTotal = Math.max(1, total);
  const centerIdx = (safeTotal - 1) / 2;
  const offset = index - centerIdx;
  const cardSpacing = options.cardSpacing ?? CARD_WIDTH + 0.3;
  const maxSpan = options.maxSpan ?? 23;
  const spacing =
    safeTotal <= 1 ? 0 : Math.min(cardSpacing, maxSpan / (safeTotal - 1));

  const isHovered = Boolean(options.isHovered);
  const isSelected = Boolean(options.isSelected);

  const x = offset * spacing;
  const y =
    options.baseY +
    (isSelected ? (options.selectedLiftY ?? 0) : 0) +
    (isHovered ? (options.hoverLiftY ?? 0) : 0);
  const z =
    options.baseZ +
    (isSelected ? (options.selectedShiftZ ?? 0) : 0) +
    (isHovered ? (options.hoverShiftZ ?? 0) : 0);

  const tiltX = isHovered
    ? (options.hoverTiltX ?? options.tiltX ?? -0.58)
    : (options.tiltX ?? -0.58);
  const yawY = options.yawY ?? 0;

  const scale = isHovered
    ? (options.hoverScale ?? options.scale ?? 1)
    : isSelected
      ? (options.selectedScale ?? options.scale ?? 1)
      : (options.scale ?? 1);

  return {
    position: new THREE.Vector3(x, y, z),
    rotation: new THREE.Euler(tiltX, yawY, 0, "YXZ"),
    scale,
  };
}

/** Computes physical stack height for a 3D card pile (deck, graveyard, etc.). */
export function getPileStackHeight(
  cardCount: number,
  maxVisualCards = 40,
  cardThicknessStep = 0.025,
): number {
  return Math.min(Math.max(0, cardCount), maxVisualCards) * cardThicknessStep;
}

/** Options for computing symmetric N×M grid slot transforms on the tabletop. */
export interface GridSlotLayoutOptions {
  columns: number;
  rows: number;
  columnSpacing?: number;
  rowSpacing?: number;
  surfaceY?: number;
  centerX?: number;
  centerZ?: number;
}

/**
 * Computes a flat tabletop `Transform3D` for a cell in a centered rectangular card grid.
 */
export function getGridSlotTransform(
  rowIndex: number,
  colIndex: number,
  options: GridSlotLayoutOptions,
): Transform3D {
  const colSpacing = options.columnSpacing ?? CARD_WIDTH + 0.6;
  const rowSpacing = options.rowSpacing ?? CARD_HEIGHT + 0.6;
  const x =
    (options.centerX ?? 0) + (colIndex - (options.columns - 1) / 2) * colSpacing;
  const z =
    (options.centerZ ?? 0) + (rowIndex - (options.rows - 1) / 2) * rowSpacing;

  return {
    position: new THREE.Vector3(x, options.surfaceY ?? 0.04, z),
    rotation: new THREE.Euler(-Math.PI / 2, 0, 0),
  };
}

/**
 * Parses an `@zephren/tcg-engine` ZoneId into its `ownerId` (null for global zones)
 * and `definitionId`.
 */
export function parseEngineZoneId(zoneId: ZoneId): {
  ownerId: PlayerId | null;
  definitionId: string;
} {
  const sep = zoneId.indexOf(":");
  if (sep === -1) {
    return { ownerId: null, definitionId: zoneId };
  }
  const prefix = zoneId.slice(0, sep);
  return {
    ownerId: prefix === "global" ? null : prefix,
    definitionId: zoneId.slice(sep + 1),
  };
}
