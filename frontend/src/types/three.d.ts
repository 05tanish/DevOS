declare module 'three' {
  export const ACESFilmicToneMapping: number;
  export const SRGBColorSpace: string;
  export const DoubleSide: number;
  export const AdditiveBlending: number;
  export const LinearFilter: number;
  export const LinearMipmapLinearFilter: number;

  export class Color {
    constructor(color?: string | number);
  }

  export class Scene {
    background: Color | null;
    add(...objects: Object3D[]): this;
  }

  export class Object3D {
    position: Vector3;
    rotation: Euler;
    scale: Vector3;
    add(...objects: Object3D[]): this;
    traverse(callback: (object: Object3D) => void): void;
  }

  export class Group extends Object3D {}

  export interface Vector3 {
    x: number;
    y: number;
    z: number;
    set(x: number, y: number, z: number): this;
  }

  export interface Euler {
    x: number;
    y: number;
    z: number;
    set(x: number, y: number, z: number): this;
  }

  export class PerspectiveCamera extends Object3D {
    aspect: number;
    constructor(fov?: number, aspect?: number, near?: number, far?: number);
    updateProjectionMatrix(): void;
    lookAt(x: number, y: number, z: number): void;
  }

  export class BufferAttribute {
    constructor(array: ArrayLike<number>, itemSize: number);
  }

  export class BufferGeometry {
    setAttribute(name: string, attribute: BufferAttribute): this;
    center(): void;
    computeVertexNormals(): void;
    dispose(): void;
  }

  export class PlaneGeometry extends BufferGeometry {
    constructor(width?: number, height?: number, widthSegments?: number, heightSegments?: number);
  }

  export class TorusGeometry extends BufferGeometry {
    constructor(
      radius?: number,
      tube?: number,
      radialSegments?: number,
      tubularSegments?: number,
      arc?: number
    );
  }

  export class RingGeometry extends BufferGeometry {
    constructor(
      innerRadius?: number,
      outerRadius?: number,
      thetaSegments?: number,
      phiSegments?: number
    );
  }

  export class Texture {
    colorSpace: string;
    needsUpdate: boolean;
    minFilter: number;
    magFilter: number;
    anisotropy: number;
    dispose(): void;
  }

  export class CanvasTexture extends Texture {
    constructor(canvas: HTMLCanvasElement);
  }

  export class Material {
    dispose(): void;
  }

  export interface MeshStandardMaterialParameters {
    color?: number | string;
    map?: Texture | null;
    alphaMap?: Texture | null;
    bumpMap?: Texture | null;
    bumpScale?: number;
    displacementMap?: Texture | null;
    displacementScale?: number;
    displacementBias?: number;
    emissive?: number | string;
    emissiveMap?: Texture | null;
    emissiveIntensity?: number;
    metalness?: number;
    roughness?: number;
    side?: number;
    transparent?: boolean;
    opacity?: number;
    depthWrite?: boolean;
  }

  export class MeshStandardMaterial extends Material {
    constructor(parameters?: MeshStandardMaterialParameters);
  }

  export interface MeshPhysicalMaterialParameters extends MeshStandardMaterialParameters {
    clearcoat?: number;
    clearcoatRoughness?: number;
    reflectivity?: number;
  }

  export class MeshPhysicalMaterial extends Material {
    constructor(parameters?: MeshPhysicalMaterialParameters);
  }

  export class PointsMaterial extends Material {
    constructor(parameters?: {
      color?: number | string;
      size?: number;
      transparent?: boolean;
      opacity?: number;
      blending?: number;
      depthWrite?: boolean;
      sizeAttenuation?: boolean;
    });
  }

  export class Points extends Object3D {
    geometry: BufferGeometry;
    material: Material;
    constructor(geometry?: BufferGeometry, material?: Material);
  }

  export class Mesh extends Object3D {
    geometry: BufferGeometry;
    material: Material | Material[];
    constructor(geometry?: BufferGeometry, material?: Material | Material[]);
  }

  export class Light extends Object3D {
    intensity: number;
  }

  export class AmbientLight extends Light {
    constructor(color?: number | string, intensity?: number);
  }

  export class DirectionalLight extends Light {
    constructor(color?: number | string, intensity?: number);
  }

  export class PointLight extends Light {
    constructor(color?: number | string, intensity?: number, distance?: number, decay?: number);
  }

  export interface WebGLRendererParameters {
    canvas?: HTMLCanvasElement;
    alpha?: boolean;
    antialias?: boolean;
    powerPreference?: 'default' | 'high-performance' | 'low-power';
  }

  export class WebGLRenderer {
    domElement: HTMLCanvasElement;
    toneMapping: number;
    toneMappingExposure: number;
    outputColorSpace: string;
    capabilities: { getMaxAnisotropy(): number };
    constructor(parameters?: WebGLRendererParameters);
    setPixelRatio(value: number): void;
    setSize(width: number, height: number, updateStyle?: boolean): void;
    setClearColor(color: number | string, alpha?: number): void;
    render(scene: Scene, camera: PerspectiveCamera): void;
    dispose(): void;
  }
}
