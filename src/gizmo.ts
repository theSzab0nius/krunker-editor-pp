import * as THREE from 'three';
import * as CONFIG from './config.ts'
import { TransformControls, type TransformControlsMode } from 'three/addons/controls/TransformControls.js';
import type { RenderEngine } from './render.ts';
import type { MapManager, MapObject } from './map.ts';

const _toBase = new THREE.Matrix4().makeTranslation(0, -0.5, 0);
const _fromBase = new THREE.Matrix4().makeTranslation(0, 0.5, 0);

export class GizmoHelper {
  readonly #renderEngine: RenderEngine;
  readonly #mapManager: MapManager;

  #controls: TransformControls;
  #selectedObject: MapObject | null = null;
  readonly #holder = new THREE.Object3D();
  readonly #matrix = new THREE.Matrix4();

  get isActive(): boolean {
    return this.#controls.axis !== null || this.#controls.dragging;
  }

  constructor(renderEngine: RenderEngine, mapManager: MapManager, options: Partial<CONFIG.GizmoOptions> = {}) {
    this.#renderEngine = renderEngine;
    this.#mapManager = mapManager;

    this.#controls = new TransformControls(this.#renderEngine.camera, this.#renderEngine.renderer.domElement);
    this.#renderEngine.scene.add(this.#controls.getHelper());
    this.#renderEngine.scene.add(this.#holder);
    this.#controls.setMode('translate');

    this.setSnapping({...CONFIG.DefaultGizmoOptions, ...options });

    this.#controls.addEventListener('objectChange', () => {
      const obj = this.#controls.object;
      if (this.#selectedObject === null || !obj) return;
      
      const minScale = 0.01;
      obj.scale.x = Math.max(minScale, obj.scale.x);
      obj.scale.y = Math.max(minScale, obj.scale.y);
      obj.scale.z = Math.max(minScale, obj.scale.z);
      
      this.#holder.updateMatrix();
      this.#matrix.copy(this.#holder.matrix).multiply(_fromBase);
      this.#mapManager.transformObject(this.#selectedObject, this.#matrix);
    });
  }

  setSnapping(options: CONFIG.GizmoOptions): void {
    this.#controls.setTranslationSnap(options.translateSnap); 
    this.#controls.setRotationSnap(THREE.MathUtils.degToRad(options.rotateSnap));
    this.#controls.setScaleSnap(options.scaleSnap);
  }

  setMode(mode: TransformControlsMode): void {
    this.#controls.setMode(mode);
  }
    
  selectObject(object: MapObject): void {
    this.#selectedObject = object;

    object.mesh.getMatrixAt(object.instanceId, this.#matrix).multiply(_toBase);
    this.#matrix.decompose(this.#holder.position, this.#holder.quaternion, this.#holder.scale);
    this.#holder.updateMatrixWorld(true);

    this.#controls.attach(this.#holder);
  }

  deselect(): void {
    this.#selectedObject = null;
    this.#controls.detach();
  }
}