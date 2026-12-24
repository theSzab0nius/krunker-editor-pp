import * as THREE from 'three';

export const DefaultRenderEngineOptions = {
  fov: 90,
  near: 0.1,
  far: 20000,
  reversedDepthBuffer: true,
  forceWebGL: false,
  antialias: true,
}
export type RenderEngineOptions = typeof DefaultRenderEngineOptions;

export type Action = 'forward' | 'back' | 'left' | 'right' | 'up' | 'down' | 'speed' | 'slow' | 'place' | 'translate' | 'rotate' | 'scale' | 'delete';
export type Keybindings = Map<Action, string[]>;
export const DefaultKeybinds: Keybindings = new Map<Action, string[]>([
  ['forward', ['KeyW']],
  ['back', ['KeyS']],
  ['left', ['KeyA']],
  ['right', ['KeyD']],
  ['up', ['KeyE']],
  ['down', ['KeyQ']],
  ['speed', ['ShiftLeft']],
  ['slow', ['Space']],
  ['place', ['KeyC']],
  ['translate', ['Digit1']],
  ['rotate', ['Digit2']],
  ['scale', ['Digit3']],
  ['delete', ['Delete']],
]);
export const DefaultControlOptions = {
  lookSensitivity: 0.002,
};
export type ControlOptions = typeof DefaultControlOptions;

export const DefaultPlayerOptions = {
  slowSpeed: 10,
  normalSpeed: 70,
  fastSpeed: 2000,
}
export type PlayerOptions = typeof DefaultPlayerOptions;

export const textureSize = 512;
export const textureTileSize = 60;
export const textureOffset = new THREE.Vector2(30, 50);
export const maxObjs = 6000;

export const defaultSkyCol = '#DCE8ED';

export const defaultAmbLightColor = '#97A0A8';
export const defaultAmbLightIntensity = 1;

export const defaultDirLightColor = '#F2F8FC';
export const defaultDirLightDistance = 500;
export const defaultDirLightIntensity = 1.3;
export const defaultDirLightAngX = 90;
export const defaultDirLightAngY = 54;

export const DefaultMapManagerOptions = {
  maxObjectRendering: 4500,
  maxVertices: 4096,
  maxIndicies: 8192,
};
export type MapManagerOptions = typeof DefaultMapManagerOptions;

export const DefaultObjectProperties = {
  pos: [0, 0, 0],
  rot: [0, 0, 0],
  scale: [10, 10, 10],
  color: '#fff',
  opacity: 1,
} 
export type ObjectProperties = typeof DefaultObjectProperties;

export const DefaultGizmoOptions = {
  translateSnap: 1,
  rotateSnap: 15,
  scaleSnap: 1,
}
export type GizmoOptions = typeof DefaultGizmoOptions;