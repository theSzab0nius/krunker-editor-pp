import * as THREE from 'three/webgpu';
import * as CONFIG from './config.ts';
import type { RenderEngine } from './render.ts';
import * as TSL from 'three/tsl';
import { getShapes, edgeGeometry, type ShapeType } from './shapes.ts';
import { createDefaultTextures, createLayerLUT, getInstanceLayerNode, getInstanceScaleNode, setTextureLayer, type TextureType } from './textures.ts';

interface Batch {
  mesh: THREE.BatchedMesh;
  geometryIds: Map<string, number>;
  layerLUT: THREE.DataTexture | null;
}

export interface MapObject {
  mesh: THREE.BatchedMesh;
  layerLUT: THREE.DataTexture;
  instanceId: number;
  wireInstanceId: number;
  shape: string;
  textureLayer: number;
  properties: CONFIG.ObjectProperties;
}

const texSize = CONFIG.textureSize;

const _pos = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _matrix = new THREE.Matrix4();
const _color = new THREE.Color();
const _rgba = new THREE.Vector4();

const _fromBase = new THREE.Matrix4().makeTranslation(0, 0.5, 0);
const _toBase = new THREE.Matrix4().makeTranslation(0, -0.5, 0);

function sortByGeometry(mesh: THREE.BatchedMesh): void {
  mesh.sortObjects = true;
  mesh.setCustomSort(list => { list.sort((a, b) => a.start - b.start); });
}

export class MapManager {
  readonly #renderEngine: RenderEngine;

  #needBoundsCompute = false;

  // batch stuff
  #wireBatch: Batch | null = null;
  readonly #batches: Map<string, Batch> = new Map();
  readonly #textureArrays: Map<TextureType, THREE.DataArrayTexture> = new Map();
  readonly #shapes: Map<string, THREE.BufferGeometry> = getShapes();

  // map objects
  readonly #objects = new Map<string, MapObject>();
  #selectedObject: MapObject | null = null;

  // environment
  #ambientLight = new THREE.AmbientLight(CONFIG.defaultAmbLightColor, CONFIG.defaultAmbLightIntensity * Math.PI);
  #lightPivot = new THREE.Object3D();
  #directLight = new THREE.DirectionalLight(CONFIG.defaultDirLightColor, CONFIG.defaultDirLightIntensity * Math.PI);

  constructor(renderEngine: RenderEngine) {
    this.#renderEngine = renderEngine;

    // environment setup
    this.#lightPivot.position.set(0, 0, 0);
    this.#directLight.position.set(CONFIG.defaultDirLightDistance, 0, 0);
    this.#lightPivot.add(this.#directLight);
    this.#lightPivot.rotateX(THREE.MathUtils.degToRad(CONFIG.defaultDirLightAngY));
    this.#lightPivot.rotateY(THREE.MathUtils.degToRad(CONFIG.defaultDirLightAngX));

    this.#renderEngine.renderer.setClearColor(new THREE.Color(CONFIG.defaultSkyCol));
    this.#renderEngine.scene.add(this.#ambientLight, this.#lightPivot);
  }

  static async create(renderEngine: RenderEngine): Promise<MapManager> {
    const manager = new MapManager(renderEngine);

    manager.#textureArrays.set('default', await createDefaultTextures());

    return manager;
  }

  #getBatchKey(mesh: THREE.BatchedMesh, instanceId: number): string {
    return `${mesh.id}:${instanceId}`;
  }

  /**
   * Builds the shader for a batch's material. Sets important settings in the material for correct sorting/depth.
   */
  #setupMaterial(mesh: THREE.BatchedMesh, textureArray: THREE.DataArrayTexture, layerLUT: THREE.DataTexture, transparent: boolean): void {
    // get material
    const material = mesh.material as THREE.MeshStandardNodeMaterial;

    // pixel position on the object
    const objectPos = TSL.positionGeometry.mul(getInstanceScaleNode(mesh)).div(CONFIG.textureTileSize);
    const absNormal = TSL.abs(TSL.normalGeometry);

    // get uv
    const facesX = absNormal.x.greaterThan(absNormal.y).and(absNormal.x.greaterThan(absNormal.z));
    const facesY = absNormal.y.greaterThan(absNormal.z);
    const offset = TSL.uniform(CONFIG.textureOffset).div(CONFIG.textureTileSize);
    const tiledUV = TSL.select(facesX, objectPos.zy, TSL.select(facesY, objectPos.xz, objectPos.xy)).add(offset);

    // sharp bilinear
    const texel = tiledUV.mul(texSize);
    const seam = texel.add(0.5).floor();
    const sharpUV = seam
      .add(texel.sub(seam).div(TSL.fwidth(texel)).clamp(-0.5, 0.5))
      .div(texSize);

    // sample
    const tex = TSL.texture(textureArray, sharpUV)
      .grad(TSL.dFdx(tiledUV), TSL.dFdy(tiledUV))
      .depth(getInstanceLayerNode(layerLUT));

    // remove premultiplication
    const rgb = tex.rgb.div(tex.a.max(1 / 255));

    // boosts alpha with distance for opaque batches. this is because of STUPID ASS DEFAULT WIRE HORRID TEXTURES
    let alpha = tex.a;
    if (!transparent) {
      const mip = TSL.log2(TSL.max(TSL.length(TSL.dFdx(texel)), TSL.length(TSL.dFdy(texel)))).max(0);
      alpha = alpha.mul(mip.mul(0.25).add(1));
    }

    // config material
    material.colorNode = TSL.vec4(rgb, alpha);
    material.transparent = transparent;
    material.depthWrite = !transparent;
    material.alphaTest = transparent ? 0 : 0.4;
    material.alphaToCoverage = !transparent;
  }

  /**
   * We need to create a batch for each type of opacity. This is mostly due to transparency sorting stuff.
   *
   * example: 'default:trans' is the batch with the default texture data array material with its properties
   * set for transparent objects.
   */
  #getBatch(textureType: TextureType, opacity: number): Batch {
    // create the id
    const transparent = opacity < 1;
    const id = `${textureType}:${transparent ? 'trans' : 'opaque'}`;

    // if we have it just return it
    const existingBatch = this.#batches.get(id);
    if (existingBatch) return existingBatch;

    // else make it and add it to the map
    // check we have the required DataArrayTexture
    const textureArray = this.#textureArrays.get(textureType);
    if (textureArray === undefined) throw new Error(`Missing texture array: ${textureType}`);

    // vertex and index
    let vertexCount = 0, indexCount = 0;
    for (const shape of this.#shapes.values()) {
      vertexCount += shape.getAttribute('position').count;
      indexCount += shape.index?.count ?? 0;
    }

    // create the batch
    const mesh = new THREE.BatchedMesh(CONFIG.maxObjs, vertexCount, indexCount, new THREE.MeshStandardNodeMaterial());
    mesh.frustumCulled = false; // this is the entire batch being frustumCulled (which we dont want). instance based is still present.
    if (!transparent) sortByGeometry(mesh); // cheaper sorting for non critical instances (opaque).

    // creates a lut the gpu can read for instance to layer
    const layerLUT = createLayerLUT(CONFIG.maxObjs);
    this.#setupMaterial(mesh, textureArray, layerLUT, transparent);

    // geometry
    const geometryIds = new Map<string, number>();
    for (const [name, shape] of this.#shapes) geometryIds.set(name, mesh.addGeometry(shape));

    // finally add
    this.#renderEngine.scene.add(mesh);

    const batch = { mesh, geometryIds, layerLUT };
    this.#batches.set(id, batch);
    return batch;
  }

  /**
  * Helper to convert human values into our matrix for instance transform.
  */
  #getMatrix(pos: number[], rot: number[], scale: number[]): THREE.Matrix4 {
    _quat.setFromEuler(_euler.set(rot[0], rot[1], rot[2], 'XYZ'));
    return _matrix.compose(_pos.fromArray(pos), _quat, _scale.fromArray(scale)).multiply(_fromBase);
  }

  /**
   * Used to get correct instance when user clicks on map objects.
   */
  raycast(raycaster: THREE.Raycaster): MapObject | null {
    const meshes = [...this.#batches.values().map(batch => batch.mesh)];

    if (this.#needBoundsCompute) {
      for (const mesh of meshes) mesh.computeBoundingSphere();
      this.#needBoundsCompute = false;
    }

    const hit = raycaster.intersectObjects(meshes, false)[0];
    if (hit === undefined) return null;

    const object = this.#objects.get(this.#getBatchKey(hit.object as THREE.BatchedMesh, hit.batchId!)) ?? null;
    this.#selectedObject = object;
    return object;
  }

  /**
   * Creates the wireframe for any given instance
   */
  #addWireframe(shape: string, matrix: THREE.Matrix4): number {
    if (this.#wireBatch === null) {
      const wireShapes = new Map<string, THREE.BufferGeometry>();
      for (const [name, geo] of this.#shapes) wireShapes.set(name, edgeGeometry(geo));

      let vertexCount = 0, indexCount = 0;
      for (const shape of wireShapes.values()) {
        vertexCount += shape.getAttribute('position').count;
        indexCount += shape.index?.count ?? 0;
      }

      const material = new THREE.MeshBasicNodeMaterial({ color: 0x00ff00, wireframe: true });
      const mesh = new THREE.BatchedMesh(CONFIG.maxObjs, vertexCount, indexCount, material);
      mesh.frustumCulled = false;
      mesh.perObjectFrustumCulled = false;
      sortByGeometry(mesh);

      const geometryIds = new Map<string, number>();
      for (const [name, geo] of wireShapes) {
        geometryIds.set(name, mesh.addGeometry(geo));
      }

      this.#renderEngine.scene.add(mesh);
      this.#wireBatch = { mesh, geometryIds, layerLUT: null };
    }

    const wireInstanceId = this.#wireBatch.mesh.addInstance(this.#wireBatch.geometryIds.get(shape)!);
    this.#wireBatch.mesh.setMatrixAt(wireInstanceId, matrix);

    return wireInstanceId;
  }

  /**
   * Adds a map object.
   */
  addObject(
    shape: ShapeType,
    textureType: TextureType = 'default',
    textureLayer: number = 0,
    props: Partial<CONFIG.ObjectProperties> = {}
  ): MapObject {
    const properties: CONFIG.ObjectProperties = {
      ...CONFIG.DefaultObjectProperties,
      ...props,
      pos: [...(props.pos ?? CONFIG.DefaultObjectProperties.pos)],
      rot: [...(props.rot ?? CONFIG.DefaultObjectProperties.rot)],
      scale: [...(props.scale ?? CONFIG.DefaultObjectProperties.scale)],
    };

    // get the correct batch, geos and textures for the instance to be added
    const { mesh, geometryIds, layerLUT } = this.#getBatch(textureType, properties.opacity);

    const geometryId = geometryIds.get(shape);
    if (geometryId === undefined) throw new Error(`Missing geometry data for shape: ${shape}`);

    const instanceId = mesh.addInstance(geometryId);

    // create the matrix from the object props
    const { pos, rot, scale } = properties;
    const matrix = this.#getMatrix(pos, rot, scale)
    mesh.setMatrixAt(instanceId, matrix);

    // add wireframe
    const wireInstanceId = this.#addWireframe(shape, matrix)

    // colors
    _color.set(properties.color);
    _rgba.set(_color.r, _color.g, _color.b, properties.opacity);
    mesh.setColorAt(instanceId, _rgba);

    // for raycasting later
    this.#needBoundsCompute = true;

    const object: MapObject = { mesh, layerLUT: layerLUT!, instanceId, wireInstanceId, shape, textureLayer, properties };

    // set texture
    setTextureLayer(object, textureLayer);

    this.#objects.set(this.#getBatchKey(mesh, instanceId), object);
    this.#selectedObject = object;
    return object;
  }

  /**
   * Transforms a map object.
   */
  transformObject(object: MapObject, matrix: THREE.Matrix4): void {
    const { mesh, instanceId, wireInstanceId } = object;

    mesh.setMatrixAt(instanceId, matrix);
    this.#wireBatch?.mesh.setMatrixAt(wireInstanceId, matrix);

    _matrix.copy(matrix).multiply(_toBase).decompose(_pos, _quat, _scale);
    _euler.setFromQuaternion(_quat, 'XYZ');
    object.properties.pos = _pos.toArray();
    object.properties.rot = [_euler.x, _euler.y, _euler.z];
    object.properties.scale = _scale.toArray();

    // for raycasting later
    this.#needBoundsCompute = true;
  }

  /**
   * Removes a map object.
   */
  deleteObject(object: MapObject | null = this.#selectedObject): void {
    if (object === null) return;
    object.mesh.deleteInstance(object.instanceId);
    this.#wireBatch?.mesh.deleteInstance(object.wireInstanceId);
    this.#objects.delete(this.#getBatchKey(object.mesh, object.instanceId));
    if (this.#selectedObject === object) this.#selectedObject = null;
    this.#needBoundsCompute = true;
  }

  setAmbientLight(color: string | THREE.Color, intensity: number): void {
    this.#ambientLight.color.set(color);
    this.#ambientLight.intensity = intensity;
  }

  toggleWireframes(): void {
    if (this.#wireBatch === null) return;
    this.#wireBatch.mesh.visible = !this.#wireBatch.mesh.visible;
  }
}