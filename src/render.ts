import * as THREE from 'three/webgpu';
import * as CONFIG from './config.ts';

type FrameHandler = (delta: number, time: number) => void

export class RenderEngine {
  readonly options: CONFIG.RenderEngineOptions;
  readonly container: HTMLElement; 

  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGPURenderer;

  
  readonly #frameHandlers = new Map<string, FrameHandler>();
  #lastTime: number | null = null;

  constructor(options: Partial<CONFIG.RenderEngineOptions> = {}, container: HTMLElement = document.body) {
    this.options = {...CONFIG.DefaultRenderEngineOptions, ...options};
    this.container = container;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      this.options.fov, 
      window.innerWidth / window.innerHeight, 
      this.options.near, 
      this.options.far,
    );

    this.renderer = new THREE.WebGPURenderer({ 
      reversedDepthBuffer: this.options.reversedDepthBuffer,
      forceWebGL: this.options.forceWebGL, 
      antialias: this.options.antialias,
    });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    
    this.#resize();
    container.appendChild(this.renderer.domElement);
    window.addEventListener('resize', this.#resize);

    this.renderer.setAnimationLoop(this.#update);
  }

  addFrameHandler(label: string, handler: FrameHandler): void {
    this.#frameHandlers.set(label, handler);
  }

  removeFrameHandler(label: string): void {
    this.#frameHandlers.delete(label);
  }

  #update = (timeMs: number): void => {
    const time = timeMs / 1000;
    const delta = this.#lastTime === null ? 0 : time - this.#lastTime;
    this.#lastTime = time;

    for (const [_, fn] of this.#frameHandlers) {
      fn(delta, time);
    }
    
    this.renderer.render(this.scene, this.camera);
  };

  #resize = (): void => {
    let width = this.container.clientWidth;
    let height = this.container.clientHeight;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
  };

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    window.removeEventListener('resize', this.#resize);
    this.renderer.domElement.remove();
    this.renderer.dispose();
    this.#frameHandlers.clear();
  }
}
