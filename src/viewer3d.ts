// Minimal three.js viewer for the generated relief mesh.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { MeshData } from './model';

export class Viewer3D {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(35, 1, 0.1, 5000);
  private controls: OrbitControls;
  private group = new THREE.Group();
  private el: HTMLElement;

  constructor(el: HTMLElement) {
    this.el = el;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    el.appendChild(this.renderer.domElement);
    this.scene.background = new THREE.Color('#1d2a22');
    this.camera.up.set(0, 0, 1);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#445544', 1.2));
    const sun = new THREE.DirectionalLight('#ffffff', 1.5);
    sun.position.set(-1, -2, 3);
    this.scene.add(sun);
    const below = new THREE.DirectionalLight('#ffffff', 1.5);
    below.position.set(1, -2, -3);
    this.scene.add(below);
    this.scene.add(this.group);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.addEventListener('change', () => this.render());
    new ResizeObserver(() => this.resize()).observe(el);
    this.resize();
  }

  private resize() {
    const w = this.el.clientWidth;
    const h = Math.round(w * 0.65);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.render();
  }

  private render() {
    this.renderer.render(this.scene, this.camera);
  }

  /** Show parts side by side along X, in print orientation; a part is one or more coloured bodies. */
  show(parts: { mesh: MeshData; color?: string }[][], keepView = false) {
    for (const c of [...this.group.children] as THREE.Mesh[]) {
      this.group.remove(c);
      c.geometry.dispose();
      (c.material as THREE.Material).dispose();
    }
    let x = 0;
    for (const bodies of parts) {
      const part = new THREE.Box3();
      const placed: THREE.Mesh[] = [];
      for (const { mesh: data, color } of bodies) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
        geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
        // Flat shading: duplicate vertices so each face has its own normal.
        const flat = geo.toNonIndexed();
        geo.dispose();
        flat.computeVertexNormals();
        flat.computeBoundingBox();
        part.union(flat.boundingBox!);
        const mesh = new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ color: color ?? '#d9a066', roughness: 0.6, metalness: 0.1 }));
        placed.push(mesh);
        this.group.add(mesh);
      }
      for (const mesh of placed) mesh.position.x = x - part.min.x;
      x += part.max.x - part.min.x + 5; // 5 mm gap between parts
    }
    if (keepView) return this.render();
    const box = new THREE.Box3().setFromObject(this.group);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length();
    this.controls.target.copy(center);
    this.camera.position.set(center.x + size * 0.3, center.y - size * 0.9, center.z + size * 0.8);
    this.camera.near = size / 100;
    this.camera.far = size * 10;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.render();
  }

  /** Turn the camera to the other side of the board; true when now looking from below. */
  flip(): boolean {
    const { y, z } = this.controls.target;
    // Half a turn about X, so the legend underneath reads upright.
    this.camera.position.y = 2 * y - this.camera.position.y;
    this.camera.position.z = 2 * z - this.camera.position.z;
    this.controls.update();
    this.render();
    return this.camera.position.z < z;
  }
}
