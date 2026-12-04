import * as THREE from "three";

export const CARD_WIDTH = 2.5;
export const CARD_HEIGHT = 3.5;
export const CARD_CORNER_RADIUS = 0.115;
export const CARD_THICKNESS = 0.026;

/**
 * Builds a centered 2D rounded-rectangle THREE.Shape matching the 5:7 TCG card aspect ratio.
 */
function createRoundedCardShape(
  width: number,
  height: number,
  radius: number,
): THREE.Shape {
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

  return shape;
}

/**
 * Creates a rounded-rectangle ShapeGeometry with UVs normalized cleanly to [0, 1] x [0, 1]
 * so both the HTML+CSS front texture and the card-back image map edge-to-edge without distortion.
 */
export function createCardFaceGeometry(): THREE.ShapeGeometry {
  const shape = createRoundedCardShape(CARD_WIDTH, CARD_HEIGHT, CARD_CORNER_RADIUS);
  const geometry = new THREE.ShapeGeometry(shape, 16);

  const posAttr = geometry.attributes.position;
  const uvAttr = geometry.attributes.uv;

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const u = (x + CARD_WIDTH / 2) / CARD_WIDTH;
    const v = (y + CARD_HEIGHT / 2) / CARD_HEIGHT;
    uvAttr.setXY(i, u, v);
  }

  uvAttr.needsUpdate = true;
  return geometry;
}

/**
 * Creates the thin physical card core/edge rim connecting front and back faces.
 */
export function createCardEdgeGeometry(): THREE.ExtrudeGeometry {
  const shape = createRoundedCardShape(CARD_WIDTH, CARD_HEIGHT, CARD_CORNER_RADIUS);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: CARD_THICKNESS,
    bevelEnabled: false,
    curveSegments: 16,
  });

  // Center the extruded rim around z = 0 so front sits at +thickness/2 and back at -thickness/2
  geometry.translate(0, 0, -CARD_THICKNESS / 2);
  return geometry;
}
