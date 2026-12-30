import * as THREE from 'three/webgpu';
import type { MovementMode, Player } from './player.ts';
import type { RenderEngine } from './render.ts';
import type { MapManager } from './map.ts';
import type { GizmoHelper } from './gizmo.ts';
import { Settings, type Schema } from './settings.ts';

const controlSchema = {
  lookSensitivity: { type: 'number', label: 'Sensitivity', default: 0.002, min: 0.0001, max: 0.02, step: 0.0001 },
} as const satisfies Schema;

const keybindSchema = {
  forward: { type: 'keybind', label: 'Forward', default: ['KeyW'] },
  back: { type: 'keybind', label: 'Back', default: ['KeyS'] },
  left: { type: 'keybind', label: 'Left', default: ['KeyA'] },
  right: { type: 'keybind', label: 'Right', default: ['KeyD'] },
  up: { type: 'keybind', label: 'Up', default: ['KeyE'] },
  down: { type: 'keybind', label: 'Down', default: ['KeyQ'] },
  speed: { type: 'keybind', label: 'Move Faster', default: ['ShiftLeft'] },
  slow: { type: 'keybind', label: 'Move Slower', default: ['Space'] },
  place: { type: 'keybind', label: 'Place Object', default: ['KeyC'] },
  translate: { type: 'keybind', label: 'Translate Mode', default: ['Digit1'] },
  rotate: { type: 'keybind', label: 'Rotate Mode', default: ['Digit2'] },
  scale: { type: 'keybind', label: 'Scale Mode', default: ['Digit3'] },
  delete: { type: 'keybind', label: 'Delete Object', default: ['Delete'] },
} as const satisfies Schema;

export type Action = keyof typeof keybindSchema;
const actions = Object.keys(keybindSchema) as Action[];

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

export class Controls {
  readonly settings: Settings<typeof controlSchema>;
  readonly keybinds: Settings<typeof keybindSchema>;

  readonly #pressHandlers: Partial<Record<Action, () => void>> = {
    place: () => this.#placeObject(),
    delete: () => this.#deleteObject(),
    translate: () => this.#gizmo.setMode('translate'),
    rotate: () => this.#gizmo.setMode('rotate'),
    scale: () => this.#gizmo.setMode('scale'),
  }

  readonly #renderEngine: RenderEngine;
  readonly #mapManager: MapManager;
  readonly #gizmo: GizmoHelper;
  readonly #player: Player;
  
  readonly #inputs = new Set<string>();

  #pointerLocked = false;
  #lookX = 0;
  #lookY = 0;

  #raycaster = new THREE.Raycaster();
  #ndc = new THREE.Vector2();

  #movementMode: MovementMode = 'editor';

  constructor(renderEngine: RenderEngine, mapManager: MapManager, gizmo: GizmoHelper, player: Player) {
    // settings and keybinds
    this.settings = new Settings('settings.controls', controlSchema);
    this.keybinds = new Settings('settings.keybinds', keybindSchema);

    this.#renderEngine = renderEngine;
    this.#mapManager = mapManager;
    this.#gizmo = gizmo;
    this.#player = player;

    // key listeners
    window.addEventListener('keydown', this.#onKeyDown);
    window.addEventListener('keyup', this.#onKeyUp);
    window.addEventListener('blur', this.#onBlur);

    // mouse listeners
    const canvas = renderEngine.renderer.domElement;
    canvas.addEventListener('mousedown', this.#onMouseDown);
    canvas.addEventListener('contextmenu', this.#onContextMenu);
    window.addEventListener('mouseup', this.#onMouseUp);
    document.addEventListener('mousemove', this.#onMouseMove);
    document.addEventListener('pointerlockchange', this.#onLockChange);

    renderEngine.addFrameHandler('controls', this.#update);
  }

  rebind(action: Action, code: string): void {
    for (const other of actions) {
      const codes = this.keybinds.get(other);
      if (other !== action && codes.includes(code)) {
        this.keybinds.set(other, codes.filter((c) => c !== code));
      }
    }
    this.keybinds.set(action, [code]);
  }

  // actions
  #placeObject(): void {
    const camera = this.#renderEngine.camera;
    camera.getWorldPosition(_camPos);
    camera.getWorldDirection(_camDir);

    const pos = _camPos.addScaledVector(_camDir, 50).toArray();
    const obj = this.#mapManager.addObject('cube', 'default', 0, { pos, scale: [10, 10, 10], opacity: 1 });
    this.#gizmo.selectObject(obj);
  }

  #deleteObject(): void {
    const selected = this.#gizmo.selectedObject;
    if (selected === null) return;

    this.#mapManager.deleteObject(selected);
    this.#gizmo.deselect();
  }

  // checks
  #getAction(code: string): Action | undefined {
    return actions.find((action) => this.keybinds.get(action).includes(code));
  }

  #isDown(action: Action): boolean {
    return this.keybinds.get(action).some((code) => this.#inputs.has(code));
  }

  #activeActions(): Action[] {
    return actions.filter((action) => this.#isDown(action));
  }

  #isLocked(): boolean {
    return document.pointerLockElement === this.#renderEngine.renderer.domElement;
  }

  // keys
  #onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat || isTyping(e.target)) return;

    const action = this.#getAction(e.code);
    const handler = action && this.#pressHandlers[action];

    if (handler) handler();
    else this.#inputs.add(e.code);
  }

  #onKeyUp = (e: KeyboardEvent): void => {
    this.#inputs.delete(e.code);
  }

  // mouse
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
  }

  #onMouseUp = (e: MouseEvent): void => {
    if (e.button === 2) this.#releasePointerLock();
  }

  #onMouseMove = (e: MouseEvent): void => {
    if (!this.#isLocked()) return;
    this.#lookX += e.movementX;
    this.#lookY += e.movementY;
  }

  #onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  }

  #onLockChange = (): void => {
    if (this.#isLocked() && !this.#pointerLocked) document.exitPointerLock();
    if (!this.#isLocked()) this.#pointerLocked = false;
  }

  #releasePointerLock(): void {
    this.#pointerLocked = false;
    this.#lookX = this.#lookY = 0;
    if (this.#isLocked()) document.exitPointerLock();
  }

  #onBlur = (): void => {
    this.#inputs.clear();
    this.#releasePointerLock();
  }

  #update = (delta: number): void => {
    if (this.#lookX !== 0 || this.#lookY !== 0) {
      const s = this.settings.get('lookSensitivity');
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