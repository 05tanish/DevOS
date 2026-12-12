import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { cn } from '../../lib/utils';

interface HeroBladeSceneProps {
  className?: string;
  onWebglError?: () => void;
}

/**
 * Full cinematic Three.js hero environment around the DevOS Mystic Hooded Blade Emblem:
 * - Precision faceted cowl & brushed-titanium central blade centerpiece
 * - Flanking architectural obsidian monolith planes for layered spatial depth
 * - Controlled cobalt rim + key + underfill lighting (zero neon/bloom clutter)
 * - Scroll-depth camera drift + damped pointer parallax
 * - Full resource disposal & IntersectionObserver pause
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
    renderer.toneMappingExposure = 1.2;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const w0 = Math.max(container.clientWidth, 120);
    const h0 = Math.max(container.clientHeight, 120);
    renderer.setSize(w0, h0, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, w0 / h0, 0.1, 60);
    camera.position.set(0, 0.12, 6.2);
    camera.lookAt(0, 0, 0);

    // Three-point studio rig + subtle rim light aligned to DevOS primary cobalt (#2563eb)
    const ambient = new THREE.AmbientLight(0x7c8aa5, 0.85);
    const keyLight = new THREE.DirectionalLight(0xe2e8f0, 2.35);
    keyLight.position.set(3.2, 4.0, 4.8);

    const cobaltRim = new THREE.DirectionalLight(0x2563eb, 2.4);
    cobaltRim.position.set(-3.6, 1.4, -2.8);

    const steelUnderfill = new THREE.PointLight(0x94a3b8, 1.35, 16, 2);
    steelUnderfill.position.set(0.8, -2.8, 2.6);

    scene.add(ambient, keyLight, cobaltRim, steelUnderfill);

    const disposables: Array<{ dispose: () => void }> = [];
    const rootGroup = new THREE.Group();
    const emblemGroup = new THREE.Group();
    rootGroup.add(emblemGroup);
    scene.add(rootGroup);

    // 1. Sculpted Outer Hood Silhouette
    const hoodShape = new THREE.Shape();
    hoodShape.moveTo(0, 1.36);
    hoodShape.bezierCurveTo(0.52, 1.06, 0.9, 0.52, 1.02, -0.52);
    hoodShape.lineTo(0.56, -0.94);
    hoodShape.lineTo(0.38, -0.48);
    hoodShape.bezierCurveTo(0.44, 0.1, 0.32, 0.6, 0, 0.85);
    hoodShape.bezierCurveTo(-0.32, 0.6, -0.44, 0.1, -0.38, -0.48);
    hoodShape.lineTo(-0.56, -0.94);
    hoodShape.lineTo(-1.02, -0.52);
    hoodShape.bezierCurveTo(-0.9, 0.52, -0.52, 1.06, 0, 1.36);
    hoodShape.closePath();

    const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
      depth: 0.38,
      bevelEnabled: true,
      bevelSegments: 3,
      bevelSize: 0.055,
      bevelThickness: 0.06,
      curveSegments: 18,
    });
    hoodGeo.center();
    disposables.push(hoodGeo);

    const hoodMat = new THREE.MeshStandardMaterial({
      color: 0x1c1e26,
      metalness: 0.62,
      roughness: 0.42,
    });
    disposables.push(hoodMat);

    const hoodMesh = new THREE.Mesh(hoodGeo, hoodMat);
    hoodMesh.position.set(0, 0.08, -0.06);
    emblemGroup.add(hoodMesh);

    // 2. Deep Shadow Recess Core
    const coreShape = new THREE.Shape();
    coreShape.moveTo(0, 0.78);
    coreShape.lineTo(0.4, 0.14);
    coreShape.lineTo(0.28, -0.66);
    coreShape.lineTo(0, -0.82);
    coreShape.lineTo(-0.28, -0.66);
    coreShape.lineTo(-0.4, 0.14);
    coreShape.closePath();

    const coreGeo = new THREE.ExtrudeGeometry(coreShape, { depth: 0.16, bevelEnabled: false });
    coreGeo.center();
    disposables.push(coreGeo);

    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x08090c,
      metalness: 0.15,
      roughness: 0.94,
    });
    disposables.push(coreMat);

    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.set(0, 0.0, -0.14);
    emblemGroup.add(coreMesh);

    // 3. Double-Edged Titanium Central Blade
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 1.06);
    bladeShape.lineTo(0.21, 0.34);
    bladeShape.lineTo(0.13, -0.94);
    bladeShape.lineTo(0, -1.44);
    bladeShape.lineTo(-0.13, -0.94);
    bladeShape.lineTo(-0.21, 0.34);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.062,
      bevelThickness: 0.085,
    });
    bladeGeo.center();
    disposables.push(bladeGeo);

    const bladeMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbe4f0,
      metalness: 0.94,
      roughness: 0.18,
      clearcoat: 0.6,
      clearcoatRoughness: 0.15,
    });
    disposables.push(bladeMat);

    const bladeMesh = new THREE.Mesh(bladeGeo, bladeMat);
    bladeMesh.position.set(0, -0.06, 0.22);
    emblemGroup.add(bladeMesh);

    // 4. Cobalt Guard Hilt
    const guardShape = new THREE.Shape();
    guardShape.moveTo(0, 0.12);
    guardShape.lineTo(0.42, 0.26);
    guardShape.lineTo(0.36, 0.08);
    guardShape.lineTo(0, -0.05);
    guardShape.lineTo(-0.36, 0.08);
    guardShape.lineTo(-0.42, 0.26);
    guardShape.closePath();

    const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.02,
      bevelThickness: 0.025,
    });
    guardGeo.center();
    disposables.push(guardGeo);

    const guardMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      metalness: 0.74,
      roughness: 0.24,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.22,
    });
    disposables.push(guardMat);

    const guardMesh = new THREE.Mesh(guardGeo, guardMat);
    guardMesh.position.set(0, 0.22, 0.18);
    emblemGroup.add(guardMesh);

    // 5. Concentric Architectural Framing Rings
    const outerRingGeo = new THREE.TorusGeometry(1.62, 0.014, 12, 72);
    const innerRingGeo = new THREE.TorusGeometry(1.36, 0.01, 10, 64);
    disposables.push(outerRingGeo, innerRingGeo);

    const outerRingMat = new THREE.MeshStandardMaterial({
      color: 0x333847,
      metalness: 0.85,
      roughness: 0.28,
    });
    const innerRingMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      metalness: 0.7,
      roughness: 0.3,
      transparent: true,
      opacity: 0.45,
    });
    disposables.push(outerRingMat, innerRingMat);

    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.position.set(0, 0, -0.35);
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.position.set(0, 0, -0.24);
    innerRing.rotation.x = 0.22;
    rootGroup.add(outerRing, innerRing);

    // 6. Subtle Flanking Architectural Monolith Shards (depth framing, low poly)
    const shardShape = new THREE.Shape();
    shardShape.moveTo(0, 0.5);
    shardShape.lineTo(0.14, 0);
    shardShape.lineTo(0, -0.5);
    shardShape.lineTo(-0.14, 0);
    shardShape.closePath();

    const shardGeo = new THREE.ExtrudeGeometry(shardShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelSegments: 1,
      bevelSize: 0.015,
      bevelThickness: 0.015,
    });
    shardGeo.center();
    disposables.push(shardGeo);

    const shardMat = new THREE.MeshStandardMaterial({
      color: 0x22252e,
      metalness: 0.78,
      roughness: 0.34,
    });
    disposables.push(shardMat);

    const leftShard = new THREE.Mesh(shardGeo, shardMat);
    leftShard.position.set(-1.95, 0.38, -0.75);
    leftShard.rotation.set(0.18, 0.4, 0.14);

    const rightShard = new THREE.Mesh(shardGeo, shardMat);
    rightShard.position.set(1.92, -0.32, -0.68);
    rightShard.rotation.set(-0.14, -0.38, -0.12);

    const topApexGeo = new THREE.OctahedronGeometry(0.11, 0);
    disposables.push(topApexGeo);
    const topApex = new THREE.Mesh(topApexGeo, bladeMat);
    topApex.position.set(0, 1.72, -0.1);

    rootGroup.add(leftShard, rightShard, topApex);

    // ResizeObserver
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

    // Pointer parallax & subtle scroll depth
    let pointerX = 0;
    let pointerY = 0;
    let scrollFactor = 0;

    const handlePointerMove = (e: PointerEvent) => {
      if (isMobile) return;
      const rect = container.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      pointerX = Math.max(-1, Math.min(1, (e.clientX - cx) / Math.max(window.innerWidth * 0.45, 220)));
      pointerY = Math.max(-1, Math.min(1, (e.clientY - cy) / Math.max(window.innerHeight * 0.45, 220)));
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
    const startTime = performance.now();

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

      const t = (now - startTime) * 0.001;

      // Controlled ceremonial hover + damped pointer + scroll parallax
      const idleYaw = Math.sin(t * 0.55) * 0.14;
      const idlePitch = Math.cos(t * 0.42) * 0.045;
      const floatY = Math.sin(t * 1.05) * 0.045;

      const targetYaw = idleYaw + pointerX * 0.38;
      const targetPitch = idlePitch + pointerY * 0.2 + scrollFactor * 0.16;

      emblemGroup.rotation.y += (targetYaw - emblemGroup.rotation.y) * 0.055;
      emblemGroup.rotation.x += (targetPitch - emblemGroup.rotation.x) * 0.055;
      emblemGroup.position.y += (floatY - emblemGroup.position.y) * 0.08;

      outerRing.rotation.z = t * 0.06;
      innerRing.rotation.z = -t * 0.09;
      innerRing.rotation.y = Math.sin(t * 0.35) * 0.18 + pointerX * 0.15;

      leftShard.position.y = 0.38 + Math.sin(t * 0.9) * 0.07;
      rightShard.position.y = -0.32 + Math.cos(t * 0.85) * 0.07;
      topApex.rotation.y = t * 0.45;

      camera.position.z = 6.2 + scrollFactor * 0.65;

      renderer.render(scene, camera);
    };

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(animate);

    return () => {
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
