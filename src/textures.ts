import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import * as CONFIG from './config.ts';
import type { MapObject } from './map.ts';

export type TextureType = 'default' | 'custom';

const texSize = CONFIG.textureSize;
const textureUrls = import.meta.glob<string>('../textures/*.{png,PNG}', {
  eager: true,
  query: '?url',
  import: 'default',
});


/**
 * Creates a THREE.DataArrayTexture of all the default textures. We do it all at once because its relatively 
 * inexpensive and is worth the simplicity later on.
 * 
 * TODO: custom textures and better image size handling 
 */
export async function createDefaultTextures(): Promise<THREE.DataArrayTexture> {
  const urls = Object.keys(textureUrls).sort().map(key => textureUrls[key]);
  if (urls.length === 0) throw new Error('No default textures found');

  const bitmaps = await Promise.all(urls.map(async url => {
    const blob = await (await fetch(url)).blob();
    return createImageBitmap(blob, {
      imageOrientation: 'flipY',
      resizeWidth: texSize,
      resizeHeight: texSize,
      resizeQuality: 'high',
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'premultiply',
    });
  }));

  const layerBytes = texSize * texSize * 4;
  const data = new Uint8Array(layerBytes * urls.length);

  const ctx = new OffscreenCanvas(texSize, texSize).getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('OffscreenCanvas 2D context unavailable');

  bitmaps.forEach((bitmap, i) => {
    ctx.clearRect(0, 0, texSize, texSize);
    ctx.drawImage(bitmap, 0, 0);
    data.set(ctx.getImageData(0, 0, texSize, texSize).data, i * layerBytes);
    bitmap.close();

    for (let p = i * layerBytes; p < (i + 1) * layerBytes; p += 4) {
      data[p + 3] = data[p + 3] >= 128 ? 255 : 0;
      const a = data[p + 3] / 255;
      data[p] *= a; data[p + 1] *= a; data[p + 2] *= a;
    }
  });

  const array = new THREE.DataArrayTexture(data, texSize, texSize, urls.length);
  array.colorSpace = THREE.NoColorSpace;
  array.magFilter = THREE.LinearFilter;
  array.minFilter = THREE.LinearMipmapLinearFilter;
  array.generateMipmaps = true;
  array.wrapS = array.wrapT = THREE.RepeatWrapping;
  array.needsUpdate = true;
  return array;
}

/**
 * Generates a LUT the GPU can read to map instances to layerLUT of the DataArrayTexture
 */
export function createLayerLUT(maxInstances: number): THREE.DataTexture {
  const size = Math.ceil(Math.sqrt(maxInstances));
  const texture = new THREE.DataTexture(new Float32Array(size * size), size, size, THREE.RedFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Edits the layer for an instance in the LUT for the GPU
 */
export function setTextureLayer(object: MapObject, layer: number): void {
  (object.layerLUT.image.data as Float32Array)[object.instanceId] = layer;
  object.layerLUT.needsUpdate = true;
  object.textureLayer = layer;
}

/**
 * Creates a node for the GPU to read this instance's scale
 */
export function getInstanceScaleNode(mesh: THREE.BatchedMesh): THREE.Node<'vec3'> {
  const matrices = TSL.textureLoad((mesh as any)._matricesTexture).onObjectUpdate(({ object }: any) => object._matricesTexture);

  const size = TSL.int(TSL.textureSize(matrices, 0).x);
  const i = TSL.int(TSL.batchIndirectIndex).mul(4);
  const x = i.mod(size);
  const y = i.div(size);

  const column = (c: number) => TSL.textureLoad(matrices, TSL.ivec2(x.add(c), y)).xyz;
  return TSL.vec3(column(0).length(), column(1).length(), column(2).length());
}

/**
 * Creates a node for the GPU to read this instance's layer
 */
export function getInstanceLayerNode(layerLUT: THREE.DataTexture): THREE.Node<'float'> {
  const size = layerLUT.image.width;
  const id = TSL.int(TSL.batchIndirectIndex);
  return TSL.textureLoad(layerLUT, TSL.ivec2(id.mod(size), id.div(size))).r;
}