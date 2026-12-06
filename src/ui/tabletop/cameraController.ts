import * as THREE from "three";
import type { CameraBounds, CameraPreset } from "./types";

const DRAG_THRESHOLD_PX = 5;

/** Default seated perspective and overhead top-down presets for a 2-player tabletop. */
export const DEFAULT_CAMERA_PRESETS: Record<"default" | "topDown", CameraPreset> =
  {
    default: {
      target: new THREE.Vector3(0, 0.2, 1.8),
      radius: 26.0,
      polar: 0.72,
      azimuth: 0,
    },
    topDown: {
      target: new THREE.Vector3(0, 0, 0),
      radius: 34.0,
      // Slight non-zero polar angle avoids lookAt gimbal lock while keeping player's side at the bottom
      polar: 0.02,
      azimuth: 0,
    },
  };

/** Default pan, zoom, and polar clamp limits for the 3D tabletop camera. */
export const DEFAULT_CAMERA_BOUNDS: CameraBounds = {
  minRadius: 10,
  maxRadius: 38,
  minPolar: 0.02,
  maxPolar: 1.36,
  minPanX: -10,
  maxPanX: 10,
  minPanZ: -10,
  maxPanZ: 12,
};

export interface TableCameraControllerOptions {
  presets?: Record<string, CameraPreset>;
  initialPreset?: string;
  bounds?: Partial<CameraBounds>;
}

/**
 * Spherical orbit, pan, and zoom camera controller for the 3D tabletop.
 * Left-drag past a small click threshold orbits; right-drag or Shift+drag pans;
 * scroll zooms; `setPreset()` / `reset()` smoothly tween to named camera poses.
 */
export class TableCameraController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly presets: Record<string, CameraPreset>;
  private readonly defaultPresetName: string;
  private readonly bounds: CameraBounds;

  private currentRadius: number;
  private targetRadius: number;
  private currentPolar: number;
  private targetPolar: number;
  private currentAzimuth: number;
  private targetAzimuth: number;

  private currentTarget: THREE.Vector3;
  private desiredTarget: THREE.Vector3;

  private activeMode: "none" | "pending_orbit" | "orbit" | "pan" = "none";
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointerPos = { x: 0, y: 0 };
  private draggedThisGesture = false;

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    options?: TableCameraControllerOptions,
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.presets = {
      ...DEFAULT_CAMERA_PRESETS,
      ...(options?.presets ?? {}),
    };
    this.defaultPresetName = options?.initialPreset ?? "default";
    this.bounds = {
      ...DEFAULT_CAMERA_BOUNDS,
      ...(options?.bounds ?? {}),
    };

    const initial =
      this.presets[this.defaultPresetName] ?? DEFAULT_CAMERA_PRESETS.default;
    this.currentRadius = initial.radius;
    this.targetRadius = initial.radius;
    this.currentPolar = initial.polar;
    this.targetPolar = initial.polar;
    this.currentAzimuth = initial.azimuth;
    this.targetAzimuth = initial.azimuth;
    this.currentTarget = initial.target.clone();
    this.desiredTarget = initial.target.clone();

    this.applyCameraTransform();
  }

  /** Smoothly animates the camera back to its initial default preset. */
  reset(): void {
    this.setPreset(this.defaultPresetName);
  }

  /** Smoothly animates the camera to a named preset (no-op if unknown). */
  setPreset(name: string): void {
    const preset = this.presets[name];
    if (preset) {
      this.moveTo(preset);
    }
  }

  /** Sets spherical camera targets from a CameraPreset. */
  moveTo(preset: CameraPreset): void {
    this.targetRadius = preset.radius;
    this.targetPolar = preset.polar;
    this.targetAzimuth = preset.azimuth;
    this.desiredTarget.copy(preset.target);
  }

  /** Returns true if the most recent pointer interaction moved past the click threshold. */
  wasDragged(): boolean {
    return this.draggedThisGesture;
  }

  handlePointerDown(e: PointerEvent): void {
    this.draggedThisGesture = false;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.lastPointerPos = { x: e.clientX, y: e.clientY };

    if (e.button === 2 || (e.button === 0 && e.shiftKey)) {
      this.activeMode = "pan";
      this.domElement.setPointerCapture(e.pointerId);
    } else if (e.button === 0) {
      this.activeMode = "pending_orbit";
    }
  }

  handlePointerMove(e: PointerEvent): void {
    if (this.activeMode === "none") return;

    const dx = e.clientX - this.lastPointerPos.x;
    const dy = e.clientY - this.lastPointerPos.y;
    const totalDx = e.clientX - this.pointerDownPos.x;
    const totalDy = e.clientY - this.pointerDownPos.y;
    const dist = Math.hypot(totalDx, totalDy);

    if (this.activeMode === "pending_orbit") {
      if (dist < DRAG_THRESHOLD_PX) return;
      this.activeMode = "orbit";
      this.draggedThisGesture = true;
      this.domElement.setPointerCapture(e.pointerId);
    } else if (dist >= DRAG_THRESHOLD_PX) {
      this.draggedThisGesture = true;
    }

    this.lastPointerPos = { x: e.clientX, y: e.clientY };

    if (this.activeMode === "orbit") {
      this.targetAzimuth -= dx * 0.0065;
      this.targetPolar = Math.max(
        this.bounds.minPolar,
        Math.min(this.bounds.maxPolar, this.targetPolar - dy * 0.0065),
      );
    } else if (this.activeMode === "pan") {
      const panScale = this.currentRadius * 0.0012;
      const forward = new THREE.Vector3(
        -Math.sin(this.currentAzimuth),
        0,
        -Math.cos(this.currentAzimuth),
      );
      const right = new THREE.Vector3(
        Math.cos(this.currentAzimuth),
        0,
        -Math.sin(this.currentAzimuth),
      );

      this.desiredTarget.addScaledVector(right, -dx * panScale);
      this.desiredTarget.addScaledVector(forward, dy * panScale);
      this.desiredTarget.x = Math.max(
        this.bounds.minPanX,
        Math.min(this.bounds.maxPanX, this.desiredTarget.x),
      );
      this.desiredTarget.z = Math.max(
        this.bounds.minPanZ,
        Math.min(this.bounds.maxPanZ, this.desiredTarget.z),
      );
    }
  }

  handlePointerUp(e: PointerEvent): void {
    this.activeMode = "none";
    if (this.domElement.hasPointerCapture(e.pointerId)) {
      this.domElement.releasePointerCapture(e.pointerId);
    }
  }

  handleWheel(e: WheelEvent): void {
    e.preventDefault();
    this.targetRadius = Math.max(
      this.bounds.minRadius,
      Math.min(this.bounds.maxRadius, this.targetRadius + e.deltaY * 0.015),
    );
  }

  /** Advances smooth camera damping on each animation frame. */
  update(dt: number): void {
    const lerpFactor = 1 - Math.exp(-Math.min(dt, 0.1) * 10);
    this.currentRadius += (this.targetRadius - this.currentRadius) * lerpFactor;
    this.currentPolar += (this.targetPolar - this.currentPolar) * lerpFactor;
    this.currentAzimuth +=
      (this.targetAzimuth - this.currentAzimuth) * lerpFactor;
    this.currentTarget.lerp(this.desiredTarget, lerpFactor);

    this.applyCameraTransform();
  }

  private applyCameraTransform(): void {
    const sinPolar = Math.sin(this.currentPolar);
    const cosPolar = Math.cos(this.currentPolar);
    const x =
      this.currentTarget.x +
      this.currentRadius * sinPolar * Math.sin(this.currentAzimuth);
    const y = this.currentTarget.y + this.currentRadius * cosPolar;
    const z =
      this.currentTarget.z +
      this.currentRadius * sinPolar * Math.cos(this.currentAzimuth);

    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.currentTarget);
  }
}
