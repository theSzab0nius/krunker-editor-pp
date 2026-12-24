import './utils/color-setup.ts';
import { Controller } from './controls.ts';
import { RenderEngine } from './render.ts';
import { Player } from './player.ts';
import { MapManager } from './map.ts';
import { GizmoHelper } from './gizmo.ts';
import type { ShapeType } from './shapes.ts';

const renderer = new RenderEngine();

const player = new Player(renderer);
player.setPosition(0, 0, 200);

const map = await MapManager.create(renderer);
const gizmo = new GizmoHelper(renderer, map);

const controls = new Controller(renderer, map, gizmo, player);

// temp
let xOff = 0;
let yOff = 0;
['cube', 'sphere', 'cylinder', 'ramp', 'ramp-solid'].forEach((shape: string) => {
  for (let j = 70; j > 0; j--) {
    map.addObject(shape as ShapeType, 'default', j - 1, { pos: [xOff, yOff, 0], scale: [100, 100, 100], opacity: 1 });
    xOff += 150;
  }
  xOff = 0;
  yOff += 150;
});