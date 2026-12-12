import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { cn } from '../../lib/utils';
import { loadEmblemTextureSet } from './emblemTextures';

interface MysticBladeEmblem3DProps {
  className?: string;
  interactive?: boolean;
  onWebglError?: () => void;
}

/**
 * Compact 3D relief sculpture of the real Mystic Hooded Blade Emblem (`/logo.png`)
 * designed for auth headers and the desktop Dashboard title lockup.
 */
export default function MysticBladeEmblem3D({
  className,
  interactive = true,
  onWebglError,
}: MysticBladeEmblem3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      onWebglError?.();
      return;
    }

    const isMobile = window.innerWidth < 768;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const w0 = Math.max(container.clientWidth, 40);
    const h0 = Math.max(container.clientHeight, 40);
    renderer.setSize(w0, h0, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, w0 / h0, 0.1, 30);
    camera.position.set(0, 0, 4.4);
    camera.lookAt(0, 0, 0);

    const ambient = new THREE.AmbientLight(0xdbeafe, 1.0);
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(2.4, 2.8, 3.6);
    const cobaltRim = new THREE.DirectionalLight(0x3b82f6, 1.8);
    cobaltRim.position.set(-2.6, -1.0, 2.2);
    scene.add(ambient, keyLight, cobaltRim);

    const disposables: Array<{ dispose: () => void }> = [];
    const group = new THREE.Group();
    scene.add(group);

    let disposed = false;

    void loadEmblemTextureSet(renderer.capabilities.getMaxAnisotropy())
      .then((textures) => {
        if (disposed) {
          textures.colorMap.dispose();
          textures.alphaMap.dispose();
          textures.depthMap.dispose();
          return;
        }
        disposables.push(textures.colorMap, textures.alphaMap, textures.depthMap);

        // Chiseled front metal relief
        const geo = new THREE.PlaneGeometry(2.15, 2.15, 48, 48);
        disposables.push(geo);

        const mat = new THREE.MeshPhysicalMaterial({
          map: textures.colorMap,
          alphaMap: textures.alphaMap,
          bumpMap: textures.depthMap,
          bumpScale: 0.06,
          displacementMap: textures.depthMap,
          displacementScale: 0.16,
          metalness: 0.88,
          roughness: 0.24,
          clearcoat: 0.65,
          clearcoatRoughness: 0.16,
          transparent: true,
          side: THREE.DoubleSide,
        });
        disposables.push(mat);

        const reliefMesh = new THREE.Mesh(geo, mat);
        group.add(reliefMesh);

        // Subtle dark metallic shadow backing for clean 3D silhouette thickness
        const backGeo = new THREE.PlaneGeometry(2.15, 2.15, 1, 1);
        const backMat = new THREE.MeshStandardMaterial({
          alphaMap: textures.alphaMap,
          color: 0x090b10,
          metalness: 0.4,
          roughness: 0.7,
          transparent: true,
          opacity: 0.92,
        });
        disposables.push(backGeo, backMat);
        const backMesh = new THREE.Mesh(backGeo, backMat);
        backMesh.position.set(0, 0, -0.09);
        group.add(backMesh);

        renderer.render(scene, camera);
      })
      .catch(() => {
        if (!disposed) onWebglError?.();
      });

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 32);
      const h = Math.max(entry.contentRect.height, 32);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    let pointerX = 0;
    let pointerY = 0;
    const handlePointerMove = (e: PointerEvent) => {
      if (!interactive || isMobile) return;
      const rect = container.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      pointerX = Math.max(-1, Math.min(1, (e.clientX - cx) / Math.max(window.innerWidth * 0.4, 200)));
      pointerY = Math.max(-1, Math.min(1, (e.clientY - cy) / Math.max(window.innerHeight * 0.4, 200)));
    };
    if (interactive && !isMobile) {
      window.addEventListener('pointermove', handlePointerMove, { passive: true });
    }

    let isVisible = true;
    let isTabVisible = !document.hidden;
    let rafId = 0;
    const start = performance.now();

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries.some((entry) => entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(container);

    const handleVisibility = () => {
      isTabVisible = !document.hidden;
    };
    document.addEventListener('visibilitychange', handleVisibility);

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      if (!isVisible || !isTabVisible) return;

      const t = (now - start) * 0.001;
      const targetYaw = Math.sin(t * 0.6) * 0.14 + pointerX * 0.34;
      const targetPitch = Math.cos(t * 0.45) * 0.05 + pointerY * 0.22;

      group.rotation.y += (targetYaw - group.rotation.y) * 0.07;
      group.rotation.x += (targetPitch - group.rotation.x) * 0.07;
      keyLight.position.x = 2.0 + pointerX * 2.2;
      keyLight.position.y = 2.4 - pointerY * 1.8;

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      if (interactive && !isMobile) {
        window.removeEventListener('pointermove', handlePointerMove);
      }
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
    };
  }, [interactive, onWebglError]);

  return <div ref={containerRef} className={cn('w-full h-full pointer-events-none', className)} aria-hidden="true" />;
}
