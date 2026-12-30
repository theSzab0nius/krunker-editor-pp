import * as THREE from 'three/webgpu';
import type { RenderEngine } from './render.ts';
import { Settings, type Schema } from './settings.ts';
import type { Action } from './controls.ts';

const playerSchema = {
  slowSpeed: { type: 'number', label: 'Slow Speed', default: 10, min: 1, max: 10000, step: 1 },
  normalSpeed: { type: 'number', label: 'Normal Speed', default: 70, min: 1, max: 10000, step: 1 },
  fastSpeed: { type: 'number', label: 'Fast Speed', default: 500, min: 0.001, max: 10000, step: 1 },
} as const satisfies Schema;

const pitchClamp = Math.PI / 2 - 0.001;


export type MovementMode = 'editor' | 'game';

export class Player {
  readonly settings: Settings<typeof playerSchema>;
  
  readonly #camera: THREE.PerspectiveCamera;

  readonly #position = new THREE.Vector3();
  readonly #rotation = new THREE.Euler(0, 0, 0, 'YXZ');
  readonly #tempMove = new THREE.Vector3;

  constructor(renderEngine: RenderEngine) {
    this.settings = new Settings('settings.player', playerSchema)
    this.#camera = renderEngine.camera;

    this.#position.copy(this.#camera.position);
    this.#rotation.setFromQuaternion(this.#camera.quaternion);
  }

  setPosition(x: number, y: number, z: number): void {
    this.#position.set(x, y, z);
    this.#camera.position.copy(this.#position);
  }

  look(yaw: number, pitch: number): void {
    this.#rotation.y += yaw;
    this.#rotation.x = THREE.MathUtils.clamp(this.#rotation.x + pitch, -pitchClamp, pitchClamp);
    this.#camera.quaternion.setFromEuler(this.#rotation);
  }

  #editorMovement(actions: Action[], delta: number): void {
    const axis = (positive: Action, negative: Action): number => {
      return Number(actions.includes(positive)) - Number(actions.includes(negative));
    }

    const move = this.#tempMove.set(
      axis('right', 'left'),
      axis('up', 'down'),
      axis('back', 'forward'),
    )

    if (move.lengthSq() === 0) return;

    let speed = this.settings.get('normalSpeed');
    if (actions.includes('speed')) speed = this.settings.get('fastSpeed');
    if (actions.includes('slow'))  speed = this.settings.get('slowSpeed');

    move.normalize().multiplyScalar(speed * delta);
    move.applyEuler(this.#rotation);

    this.#position.add(move);
    this.#camera.position.copy(this.#position);
  }

  processActions(movementMode: MovementMode, actions: Action[], delta: number): void {
    if (movementMode === 'editor') this.#editorMovement(actions, delta);
    // else if (movementMode === 'game') this.#gameMovement();
  }
}