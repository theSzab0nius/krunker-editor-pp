import { BufferGeometry, Float32BufferAttribute, BoxGeometry, SphereGeometry, CylinderGeometry, EdgesGeometry } from 'three';

export type ShapeType = 'cube' | 'sphere' | 'cylinder' | 'ramp' | 'ramp-solid';

type Vec3 = [number, number, number];
type Vec2 = [number, number];
interface Face { normal: Vec3; verts: Vec3[]; uvs: Vec2[] }

const H = 0.5;
const S = Math.SQRT1_2;

function geosFromFaces(faces: Face[]): BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];

  for (const face of faces) {
    const start = pos.length / 3;
    face.verts.forEach((v, i) => {
      pos.push(...v);
      nrm.push(...face.normal);
      uv.push(...face.uvs[i]);
    });
    for (let i = 1; i < face.verts.length - 1; i++) idx.push(start, start + i, start + i + 1);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(nrm, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(idx);
  return geometry;
}

function rampGeometry(solid: boolean): BufferGeometry {
  const faces: Face[] = [{
    normal: [0, S, S], // slope
    verts: [[-H, -H, H], [H, -H, H], [H, H, -H], [-H, H, -H]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
  }];

  if (solid) {
    faces.push(
      {
        normal: [0, -1, 0], // base
        verts: [[-H, -H, H], [-H, -H, -H], [H, -H, -H], [H, -H, H]],
        uvs: [[0, 0], [0, 1], [1, 1], [1, 0]],
      },
      {
        normal: [0, 0, -1], // back wall
        verts: [[H, -H, -H], [-H, -H, -H], [-H, H, -H], [H, H, -H]],
        uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
      },
      {
        normal: [1, 0, 0], // right side
        verts: [[H, -H, H], [H, -H, -H], [H, H, -H]],
        uvs: [[0, 0], [1, 0], [1, 1]],
      },
      {
        normal: [-1, 0, 0], // left side
        verts: [[-H, -H, H], [-H, H, -H], [-H, -H, -H]],
        uvs: [[1, 0], [0, 1], [0, 0]],
      },
    );
  }

  return geosFromFaces(faces);
}

/**
 * Returns a map of geometries to be added to batches
 */
export function getShapes(): Map<string, BufferGeometry> {
  return new Map<string, BufferGeometry>([
    ['cube', new BoxGeometry(1, 1, 1)],
    ['sphere', new SphereGeometry(0.5, 24, 16)],
    ['cylinder', new CylinderGeometry(0.5, 0.5, 1, 24)],
    ['ramp', rampGeometry(false)],
    ['ramp-solid', rampGeometry(true)],
  ]);
}

/**
 * converts geometry to match krunkers wireframe visuals. removes the middle edge on certain faces
 */
export function edgeGeometry(shape: BufferGeometry, thresholdAngle = 1): BufferGeometry {
  const edges = new EdgesGeometry(shape, thresholdAngle);
  const position = edges.getAttribute('position');

  const index: number[] = [];
  for (let i = 0; i < position.count; i += 2) index.push(i, i + 1, i + 1);

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setIndex(index);
  edges.dispose();
  return geometry;
}