import * as THREE from 'three';
import * as CONFIG from './config.ts'
import { TransformControls, type TransformControlsMode } from 'three/addons/controls/TransformControls.js';
import type { RenderEngine } from './render.ts';
import type { MapManager, MapObject } from './map.ts';
import { Settings, type Schema } from './settings.ts';

const gizmoSchema = {
  translateSnap: { type: 'number', label: 'Translation Snapping', default: 1, min: 0.001, max: 25, step: 0.001 },
  rotateSnap: { type: 'number', label: 'Rotation Snapping', default: 15, min: 1, max: 45, step: 1 },
  scaleSnap: { type: 'number', label: 'Scaling Snapping', default: 1, min: 0.001, max: 25, step: 0.001 },
} as const satisfies Schema;

const _toBase = new THREE.Matrix4().makeTranslation(0, -0.5, 0);
const _fromBase = new THREE.Matrix4().makeTranslation(0, 0.5, 0);

export class GizmoHelper {
  readonly settings: Settings<typeof gizmoSchema>;
  readonly #settingUnbinders: (() => void)[] = [];

  readonly #renderEngine: RenderEngine;
  readonly #mapManager: MapManager;

  #controls: TransformControls;
  #selectedObject: MapObject | null = null;
  readonly #holder = new THREE.Object3D();
  readonly #matrix = new THREE.Matrix4();

  get isActive(): boolean {
    return this.#controls.axis !== null || this.#controls.dragging;
  }

  get selectedObject(): MapObject | null {
    return this.#selectedObject;
  }

  constructor(renderEngine: RenderEngine, mapManager: MapManager) {
    this.settings = new Settings('settings.gizmo', gizmoSchema);

    this.#renderEngine = renderEngine;
    this.#mapManager = mapManager;

    this.#controls = new TransformControls(this.#renderEngine.camera, this.#renderEngine.renderer.domElement);
    this.#renderEngine.scene.add(this.#controls.getHelper());
    this.#renderEngine.scene.add(this.#holder);
    this.#controls.setMode('translate');
    
    this.#settingUnbinders.push(
      this.settings.bind('translateSnap', (v) => this.#setSnapping('translate', v)),
      this.settings.bind('rotateSnap', (v) => this.#setSnapping('rotate', v)),
      this.settings.bind('scaleSnap', (v) => this.#setSnapping('scale', v)),
    )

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

  #setSnapping(mode: 'translate' | 'rotate' | 'scale', value: number): void {
    switch (mode) {
      case 'translate': return this.#controls.setTranslationSnap(value);
      case 'rotate': return this.#controls.setRotationSnap(THREE.MathUtils.degToRad(value));
      case 'scale': return this.#controls.setScaleSnap(value);
    }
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