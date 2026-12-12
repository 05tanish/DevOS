import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { cn } from '../../lib/utils';
import { loadEmblemTextureSet } from './emblemTextures';

interface HeroBladeSceneProps {
  className?: string;
  onWebglError?: () => void;
}

/**
 * High-craft Three.js Hero Centerpiece sculpted directly from the real
 * Mystic Hooded Blade Emblem artwork (`/logo.png`):
 * - 96x96 high-density displaced chiseled steel relief sculpture
 * - Offset shadow silhouette backing for real-time 3D parallax depth
 * - Precision forged obsidian-steel orbital ring + fine dust motes
 * - Dynamic pointer-swept key & cobalt rim lights across razor steel edges
 */
export default function HeroBladeScene({ className, onWebglError }: HeroBladeSceneProps) {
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
    renderer.toneMappingExposure = 1.28;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const w0 = Math.max(container.clientWidth, 120);
    const h0 = Math.max(container.clientHeight, 120);
    renderer.setSize(w0, h0, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, w0 / h0, 0.1, 60);
    camera.position.set(0, 0, 6.2);
    camera.lookAt(0, 0, 0);

    // Dramatic silver-steel studio lighting + restrained cobalt rim
    const ambient = new THREE.AmbientLight(0xcbd5e1, 0.95);
    const keySpot = new THREE.DirectionalLight(0xf8fafc, 2.8);
    keySpot.position.set(2.8, 3.2, 4.4);

    const rimLeft = new THREE.DirectionalLight(0x2563eb, 2.1);
    rimLeft.position.set(-3.4, 0.8, 2.0);

    const rimBottom = new THREE.PointLight(0x94a3b8, 1.5, 16, 2);
    rimBottom.position.set(0.4, -2.9, 2.5);

    scene.add(ambient, keySpot, rimLeft, rimBottom);

    const disposables: Array<{ dispose: () => void }> = [];
    const heroGroup = new THREE.Group();
    scene.add(heroGroup);

    // Fine outer orbital instrument ring (restrained dark steel)
    const outerRingGeo = new THREE.TorusGeometry(1.78, 0.008, 10, 96);
    const outerRingMat = new THREE.MeshStandardMaterial({
      color: 0x3b4252,
      metalness: 0.9,
      roughness: 0.25,
      transparent: true,
      opacity: 0.72,
    });
    disposables.push(outerRingGeo, outerRingMat);
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.position.set(0, 0, -0.26);
    heroGroup.add(outerRing);

    const accentRingGeo = new THREE.RingGeometry(1.52, 1.532, 96);
    const accentRingMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.35,
      metalness: 0.7,
      roughness: 0.3,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    });
    disposables.push(accentRingGeo, accentRingMat);
    const accentRing = new THREE.Mesh(accentRingGeo, accentRingMat);
    accentRing.position.set(0, 0, -0.18);
    heroGroup.add(accentRing);

    // Subtle floating atmospheric dust motes behind emblem
    const dustCount = isMobile ? 28 : 56;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i += 1) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 4.4;
      dustPositions[i * 3 + 1] = (Math.random() - 0.5) * 3.8;
      dustPositions[i * 3 + 2] = -0.3 - Math.random() * 1.8;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0x94a3b8,
      size: 0.022,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    disposables.push(dustGeo, dustMat);
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // Load actual Mystic Hooded Blade Emblem (`/logo.png`) as displaced 3D relief
    let disposed = false;
    const emblemGroup = new THREE.Group();
    heroGroup.add(emblemGroup);

    void loadEmblemTextureSet(renderer.capabilities.getMaxAnisotropy())
      .then((textures) => {
        if (disposed) {
          textures.colorMap.dispose();
          textures.alphaMap.dispose();
          textures.depthMap.dispose();
          return;
        }
        disposables.push(textures.colorMap, textures.alphaMap, textures.depthMap);

        const reliefGeo = new THREE.PlaneGeometry(3.05, 3.05, isMobile ? 56 : 96, isMobile ? 56 : 96);
        disposables.push(reliefGeo);

        const reliefMat = new THREE.MeshPhysicalMaterial({
          map: textures.colorMap,
          alphaMap: textures.alphaMap,
          bumpMap: textures.depthMap,
          bumpScale: 0.09,
          displacementMap: textures.depthMap,
          displacementScale: 0.28,
          emissive: 0x94a3b8,
          emissiveMap: textures.colorMap,
          emissiveIntensity: 0.12,
          metalness: 0.9,
          roughness: 0.22,
          clearcoat: 0.72,
          clearcoatRoughness: 0.14,
          transparent: true,
          side: THREE.DoubleSide,
        });
        disposables.push(reliefMat);

        const reliefMesh = new THREE.Mesh(reliefGeo, reliefMat);
        reliefMesh.position.set(0, 0, 0.08);
        emblemGroup.add(reliefMesh);

        // Shadow offset backing plate for clean dimensional depth on tilt
        const shadowGeo = new THREE.PlaneGeometry(3.05, 3.05, 1, 1);
        const shadowMat = new THREE.MeshStandardMaterial({
          alphaMap: textures.alphaMap,
          color: 0x050608,
          metalness: 0.2,
          roughness: 0.85,
          transparent: true,
          opacity: 0.94,
        });
        disposables.push(shadowGeo, shadowMat);
        const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
        shadowMesh.position.set(0, -0.02, -0.1);
        emblemGroup.add(shadowMesh);

        renderer.render(scene, camera);
      })
      .catch(() => {
        if (!disposed) onWebglError?.();
      });

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 60);
      const h = Math.max(entry.contentRect.height, 60);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    let pointerX = 0;
    let pointerY = 0;
    let scrollFactor = 0;

    const handlePointerMove = (e: PointerEvent) => {
      if (isMobile) return;
      const rect = container.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      pointerX = Math.max(-1, Math.min(1, (e.clientX - cx) / Math.max(window.innerWidth * 0.42, 220)));
      pointerY = Math.max(-1, Math.min(1, (e.clientY - cy) / Math.max(window.innerHeight * 0.42, 220)));
    };

    const handleScroll = () => {
      scrollFactor = Math.min(1, Math.max(0, window.scrollY / Math.max(window.innerHeight, 500)));
    };

    if (!isMobile) {
      window.addEventListener('pointermove', handlePointerMove, { passive: true });
    }
    window.addEventListener('scroll', handleScroll, { passive: true });

    let isVisible = true;
    let isTabVisible = !document.hidden;
    let rafId = 0;
    const start = performance.now();

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries.some((entry) => entry.isIntersecting);
      },
      { threshold: 0.04 }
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

      const targetYaw = Math.sin(t * 0.5) * 0.14 + pointerX * 0.34;
      const targetPitch = Math.cos(t * 0.4) * 0.05 + pointerY * 0.2 + scrollFactor * 0.14;
      const floatY = Math.sin(t * 1.0) * 0.04;

      emblemGroup.rotation.y += (targetYaw - emblemGroup.rotation.y) * 0.06;
      emblemGroup.rotation.x += (targetPitch - emblemGroup.rotation.x) * 0.06;
      emblemGroup.position.y += (floatY - emblemGroup.position.y) * 0.08;

      // Sweeping metallic light response on pointer + subtle idle orbit
      keySpot.position.x = Math.sin(t * 0.45) * 1.4 + pointerX * 2.8;
      keySpot.position.y = 2.6 - pointerY * 1.8;

      outerRing.rotation.y = pointerX * 0.15;
      outerRing.rotation.x = pointerY * 0.1;
      accentRing.rotation.y = -pointerX * 0.18;
      dustPoints.rotation.y = t * 0.025;

      camera.position.z = 6.2 + scrollFactor * 0.55;

      renderer.render(scene, camera);
    };

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('scroll', handleScroll);
      if (!isMobile) {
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
  }, [onWebglError]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={cn('w-full h-full pointer-events-none select-none', className)}
    />
  );
}
