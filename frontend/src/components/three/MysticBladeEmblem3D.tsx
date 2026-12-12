import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { cn } from '../../lib/utils';

interface MysticBladeEmblem3DProps {
  className?: string;
  interactive?: boolean;
  onWebglError?: () => void;
}

/**
 * Isolated Three.js procedural sculpture of the DevOS Mystic Hooded Blade Emblem:
 * - Faceted architectural cowl silhouette (dark gunmetal-slate)
 * - Recessed inner shadow core
 * - Double-edged beveled metallic blade with cool rim highlights
 * - Smooth damped mouse parallax, auto-pause offscreen/background, full GPU disposal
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

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const initialW = Math.max(container.clientWidth, 40);
    const initialH = Math.max(container.clientHeight, 40);
    renderer.setSize(initialW, initialH, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, initialW / initialH, 0.1, 50);
    camera.position.set(0, 0.05, 5.1);
    camera.lookAt(0, 0, 0);

    // Three-point studio lighting tailored to DevOS dark zinc + cobalt accent
    const ambient = new THREE.AmbientLight(0x8899b5, 0.9);
    const keyLight = new THREE.DirectionalLight(0xe2e8f0, 2.2);
    keyLight.position.set(2.8, 3.6, 4.2);

    const rimCobalt = new THREE.DirectionalLight(0x3b82f6, 2.1);
    rimCobalt.position.set(-3.2, 1.2, -2.5);

    const lowerFill = new THREE.PointLight(0x94a3b8, 1.1, 14, 2);
    lowerFill.position.set(0.6, -2.6, 2.4);

    scene.add(ambient, keyLight, rimCobalt, lowerFill);

    // Track geometries & materials for guaranteed GPU cleanup
    const disposables: Array<{ dispose: () => void }> = [];
    const emblemGroup = new THREE.Group();
    scene.add(emblemGroup);

    // 1. Sculpted Outer Hood Silhouette
    const hoodShape = new THREE.Shape();
    hoodShape.moveTo(0, 1.18);
    hoodShape.bezierCurveTo(0.45, 0.92, 0.78, 0.45, 0.88, -0.45);
    hoodShape.lineTo(0.48, -0.82);
    hoodShape.lineTo(0.32, -0.42);
    hoodShape.bezierCurveTo(0.38, 0.08, 0.28, 0.52, 0, 0.74);
    hoodShape.bezierCurveTo(-0.28, 0.52, -0.38, 0.08, -0.32, -0.42);
    hoodShape.lineTo(-0.48, -0.82);
    hoodShape.lineTo(-0.88, -0.45);
    hoodShape.bezierCurveTo(-0.78, 0.45, -0.45, 0.92, 0, 1.18);
    hoodShape.closePath();

    const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelSegments: 3,
      bevelSize: 0.045,
      bevelThickness: 0.05,
      curveSegments: 16,
    });
    hoodGeo.center();
    disposables.push(hoodGeo);

    const hoodMat = new THREE.MeshStandardMaterial({
      color: 0x20232c,
      metalness: 0.55,
      roughness: 0.46,
    });
    disposables.push(hoodMat);

    const hoodMesh = new THREE.Mesh(hoodGeo, hoodMat);
    hoodMesh.position.set(0, 0.08, -0.05);
    emblemGroup.add(hoodMesh);

    // 2. Inner Shadow Core (gives recessed depth behind the blade)
    const coreShape = new THREE.Shape();
    coreShape.moveTo(0, 0.68);
    coreShape.lineTo(0.35, 0.12);
    coreShape.lineTo(0.24, -0.58);
    coreShape.lineTo(0, -0.7);
    coreShape.lineTo(-0.24, -0.58);
    coreShape.lineTo(-0.35, 0.12);
    coreShape.closePath();

    const coreGeo = new THREE.ExtrudeGeometry(coreShape, {
      depth: 0.14,
      bevelEnabled: false,
    });
    coreGeo.center();
    disposables.push(coreGeo);

    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x090a0d,
      metalness: 0.15,
      roughness: 0.92,
    });
    disposables.push(coreMat);

    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.set(0, 0.0, -0.11);
    emblemGroup.add(coreMesh);

    // 3. Central Faceted Mystic Blade
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0.92);
    bladeShape.lineTo(0.18, 0.28);
    bladeShape.lineTo(0.11, -0.82);
    bladeShape.lineTo(0, -1.24);
    bladeShape.lineTo(-0.11, -0.82);
    bladeShape.lineTo(-0.18, 0.28);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.055,
      bevelThickness: 0.075,
    });
    bladeGeo.center();
    disposables.push(bladeGeo);

    const bladeMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      metalness: 0.92,
      roughness: 0.2,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
    });
    disposables.push(bladeMat);

    const bladeMesh = new THREE.Mesh(bladeGeo, bladeMat);
    bladeMesh.position.set(0, -0.06, 0.18);
    emblemGroup.add(bladeMesh);

    // 4. Precision Cobalt Collar Guard
    const guardShape = new THREE.Shape();
    guardShape.moveTo(0, 0.1);
    guardShape.lineTo(0.36, 0.22);
    guardShape.lineTo(0.31, 0.07);
    guardShape.lineTo(0, -0.04);
    guardShape.lineTo(-0.31, 0.07);
    guardShape.lineTo(-0.36, 0.22);
    guardShape.closePath();

    const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.015,
      bevelThickness: 0.02,
    });
    guardGeo.center();
    disposables.push(guardGeo);

    const guardMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      metalness: 0.72,
      roughness: 0.28,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.18,
    });
    disposables.push(guardMat);

    const guardMesh = new THREE.Mesh(guardGeo, guardMat);
    guardMesh.position.set(0, 0.18, 0.14);
    emblemGroup.add(guardMesh);

    // 5. Minimal Architectural Crest Ring (fine dark-steel framing arc)
    const ringGeo = new THREE.TorusGeometry(1.18, 0.02, 10, 52);
    disposables.push(ringGeo);

    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x3b4254,
      metalness: 0.85,
      roughness: 0.3,
    });
    disposables.push(ringMat);

    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.set(0, 0, -0.22);
    emblemGroup.add(ringMesh);

    // ResizeObserver for crisp layout-preserving rendering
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

    // Pointer parallax state (clamped & subtly damped)
    let pointerX = 0;
    let pointerY = 0;
    const handlePointerMove = (e: PointerEvent) => {
      if (!interactive || isMobile) return;
      const rect = container.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const normX = Math.max(-1, Math.min(1, (e.clientX - cx) / Math.max(window.innerWidth * 0.45, 200)));
      const normY = Math.max(-1, Math.min(1, (e.clientY - cy) / Math.max(window.innerHeight * 0.45, 200)));
      pointerX = normX;
      pointerY = normY;
    };

    if (interactive && !isMobile) {
      window.addEventListener('pointermove', handlePointerMove, { passive: true });
    }

    // Visibility & Intersection pausing so idle offscreen canvases use 0% GPU
    let isVisible = true;
    let isPageVisible = typeof document !== 'undefined' ? !document.hidden : true;
    let rafId = 0;
    let startTime = performance.now();

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries.some((entry) => entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(container);

    const handleVisibilityChange = () => {
      isPageVisible = !document.hidden;
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      if (!isVisible || !isPageVisible) return;

      const t = (now - startTime) * 0.001;
      const idleYaw = Math.sin(t * 0.65) * 0.16;
      const idlePitch = Math.cos(t * 0.48) * 0.05;
      const floatY = Math.sin(t * 1.15) * 0.04;

      const targetYaw = idleYaw + pointerX * 0.34;
      const targetPitch = idlePitch + pointerY * 0.22;

      emblemGroup.rotation.y += (targetYaw - emblemGroup.rotation.y) * 0.06;
      emblemGroup.rotation.x += (targetPitch - emblemGroup.rotation.x) * 0.06;
      emblemGroup.position.y += (floatY - emblemGroup.position.y) * 0.08;

      ringMesh.rotation.z = t * 0.08;

      renderer.render(scene, camera);
    };

    // Initial render + loop
    renderer.render(scene, camera);
    startTime = performance.now();
    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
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
