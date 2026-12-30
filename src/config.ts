import * as THREE from 'three';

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



export const DefaultObjectProperties = {
  pos: [0, 0, 0],
  rot: [0, 0, 0],
  scale: [10, 10, 10],
  color: '#fff',
  opacity: 1,
} 
export type ObjectProperties = typeof DefaultObjectProperties;