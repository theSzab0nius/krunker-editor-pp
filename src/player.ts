import * as THREE from 'three/webgpu';
import * as CONFIG from './config.ts';
import type { RenderEngine } from './render.ts';

const pitchClamp = Math.PI / 2 - 0.001;

export type MovementMode = 'editor' | 'game';

export class Player {
  readonly options: CONFIG.PlayerOptions;
  readonly #camera: THREE.PerspectiveCamera;

  readonly #position = new THREE.Vector3();
  readonly #rotation = new THREE.Euler(0, 0, 0, 'YXZ');
  readonly #tempMove = new THREE.Vector3;

  constructor(renderEngine: RenderEngine, options: Partial<CONFIG.PlayerOptions> = {}) {
    this.options = {...CONFIG.DefaultPlayerOptions, ...options};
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

  #editorMovement(actions: CONFIG.Action[], delta: number): void {
    const axis = (positive: CONFIG.Action, negative: CONFIG.Action): number => {
      return Number(actions.includes(positive)) - Number(actions.includes(negative));
    }

    const move = this.#tempMove.set(
      axis('right', 'left'),
      axis('up', 'down'),
      axis('back', 'forward'),
    )

    if (move.lengthSq() === 0) return;

    let speed = this.options.normalSpeed;
    if (actions.includes('speed')) speed = this.options.fastSpeed;
    if (actions.includes('slow'))  speed = this.options.slowSpeed;

    move.normalize().multiplyScalar(speed * delta);
    move.applyEuler(this.#rotation);

    this.#position.add(move);
    this.#camera.position.copy(this.#position);
  }

  processActions(movementMode: MovementMode, actions: CONFIG.Action[], delta: number): void {
    if (movementMode === 'editor') this.#editorMovement(actions, delta);
    // else if (movementMode === 'game') this.#gameMovement();
  }
}