import * as CONFIG from './config.ts';
import * as THREE from 'three/webgpu';
import type { MovementMode, Player } from './player.ts';
import type { RenderEngine } from './render.ts';
import type { MapManager } from './map.ts';
import type { GizmoHelper } from './gizmo.ts';

// temp vars
const _camPos = new THREE.Vector3();
const _camDir = new THREE.Vector3();

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  );
}

export class Controller {
  readonly #renderEngine: RenderEngine;
  readonly #mapManager: MapManager;
  readonly #gizmo: GizmoHelper;
  readonly #player: Player;
  readonly options: CONFIG.ControlOptions;
  #keybinds: CONFIG.Keybindings;
  
  readonly #inputs = new Set<string>();

  #pointerLocked = false;
  #lookX = 0;
  #lookY = 0;

  #raycaster = new THREE.Raycaster();
  #ndc = new THREE.Vector2();

  #movementMode: MovementMode = 'editor';

  get keybinds(): CONFIG.Keybindings {
    return this.#keybinds;
  }

  constructor(
    renderEngine: RenderEngine,
    mapManager: MapManager,
    gizmo: GizmoHelper,
    player: Player, options: Partial<CONFIG.ControlOptions> = {}, 
    customKeybinds: CONFIG.Keybindings = new Map()
  ) {
    this.#renderEngine = renderEngine;
    this.#mapManager = mapManager;
    this.#gizmo = gizmo;
    this.#player = player;
    this.options = {...CONFIG.DefaultControlOptions, ...options};
    this.#keybinds = new Map([...CONFIG.DefaultKeybinds, ...customKeybinds]);
    
    window.addEventListener('keydown', this.#onKeyDown);
    window.addEventListener('keyup', this.#onKeyUp);
    window.addEventListener('blur', this.#onBlur);

    renderEngine.addFrameHandler('controls', this.#update);

    const canvas = renderEngine.renderer.domElement;
    canvas.addEventListener('mousedown', this.#onMouseDown);
    canvas.addEventListener('contextmenu', this.#onContextMenu);
    window.addEventListener('mouseup', this.#onMouseUp);
    document.addEventListener('mousemove', this.#onMouseMove);
    document.addEventListener('pointerlockchange', this.#onLockChange);
  }

  #getAction(code: string): CONFIG.Action | undefined {
    for (const [action, codes] of this.#keybinds) {
      if (codes.includes(code)) return action;
    }
    return undefined;
  }

  #onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat || isTyping(e.target)) return;

    const action = this.#getAction(e.code);

    switch (action) {
      case 'place':
        const camera = this.#renderEngine.camera;

        camera.getWorldPosition(_camPos);
        camera.getWorldDirection(_camDir);

        const pos = _camPos.addScaledVector(_camDir, 50).toArray();
        const obj = this.#mapManager.addObject('cube', 'default', 0, { pos, scale: [10, 10, 10], opacity: 1 });
        this.#gizmo.selectObject(obj);
        break;
      case 'translate':
      case 'rotate':
      case 'scale':
        this.#gizmo.setMode(action);
        break;
      case 'delete':
        this.#mapManager.deleteObject();
        this.#gizmo.deselect();
        break;
      default:
        this.#inputs.add(e.code);
    }
  }

  #onKeyUp = (e: KeyboardEvent): void => {
    this.#inputs.delete(e.code);
  }

  #onBlur = (): void => {
    this.#inputs.clear();
    this.#releasePointerLock();
  }

  #isDown(action: CONFIG.Action): boolean {
    return this.#keybinds.get(action)?.some((c) => this.#inputs.has(c)) ?? false;
  }

  #activeActions(): CONFIG.Action[] {
    return [...this.#keybinds.keys()].filter((action) => this.#isDown(action));
  }

  #onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  }

  #onMouseDown = (e: MouseEvent): void => {
    const canvas = this.#renderEngine.renderer.domElement;

    if (e.button === 0 && !this.#pointerLocked) {
      if (this.#gizmo.isActive) return;
      
      const rect = canvas.getBoundingClientRect();
      this.#ndc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );

      this.#raycaster.setFromCamera(this.#ndc, this.#renderEngine.camera);

      const object = this.#mapManager.raycast(this.#raycaster);
      if (object) this.#gizmo.selectObject(object);
      else this.#gizmo.deselect();
    } else if (e.button === 2) {
      this.#pointerLocked = true;
      Promise.resolve(canvas.requestPointerLock()).catch(() => {});
    }
  };

  #onMouseUp = (e: MouseEvent): void => {
    if (e.button === 2) this.#releasePointerLock();
  }

  #onMouseMove = (e: MouseEvent): void => {
    if (!this.#isLocked()) return;
    this.#lookX += e.movementX;
    this.#lookY += e.movementY;
  }

  #onLockChange = (): void => {
    if (this.#isLocked() && !this.#pointerLocked) document.exitPointerLock();
    if (!this.#isLocked()) this.#pointerLocked = false;
  }

  #isLocked(): boolean {
    return document.pointerLockElement === this.#renderEngine.renderer.domElement;
  }

  #releasePointerLock(): void {
    this.#pointerLocked = false;
    this.#lookX = this.#lookY = 0;
    if (this.#isLocked()) document.exitPointerLock();
  }

  #update = (delta: number): void => {
    if (this.#lookX !== 0 || this.#lookY !== 0) {
      const s = this.options.lookSensitivity;
      this.#player.look(-this.#lookX * s, -this.#lookY * s);
      this.#lookX = this.#lookY = 0; // consumed
    }

    this.#player.processActions(this.#movementMode, this.#activeActions(), delta);
  };

  dispose(): void {
    window.removeEventListener('keydown', this.#onKeyDown);
    window.removeEventListener('keyup', this.#onKeyUp);
    window.removeEventListener('blur', this.#onBlur);
    this.#renderEngine.removeFrameHandler('controls');
    this.#inputs.clear();

    const canvas = this.#renderEngine.renderer.domElement;
    canvas.removeEventListener('mousedown', this.#onMouseDown);
    canvas.removeEventListener('contextmenu', this.#onContextMenu);
    window.removeEventListener('mouseup', this.#onMouseUp);
    document.removeEventListener('mousemove', this.#onMouseMove);
    document.removeEventListener('pointerlockchange', this.#onLockChange);
    this.#releasePointerLock();
  }
}