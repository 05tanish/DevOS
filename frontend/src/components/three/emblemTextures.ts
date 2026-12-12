import * as THREE from 'three';

export interface EmblemTextureSet {
  colorMap: THREE.CanvasTexture;
  alphaMap: THREE.CanvasTexture;
  depthMap: THREE.CanvasTexture;
}

/**
 * Converts `/logo.png` (Mystic Hooded Blade Emblem) into synchronized Three.js
 * metallic albedo, alpha cutout mask, and blurred chiseled relief depth textures.
 */
export function loadEmblemTextureSet(maxAnisotropy: number): Promise<EmblemTextureSet> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const size = 512;

      const colorCanvas = document.createElement('canvas');
      colorCanvas.width = size;
      colorCanvas.height = size;
      const colorCtx = colorCanvas.getContext('2d');

      const alphaCanvas = document.createElement('canvas');
      alphaCanvas.width = size;
      alphaCanvas.height = size;
      const alphaCtx = alphaCanvas.getContext('2d');

      const depthCanvas = document.createElement('canvas');
      depthCanvas.width = size;
      depthCanvas.height = size;
      const depthCtx = depthCanvas.getContext('2d');

      if (!colorCtx || !alphaCtx || !depthCtx) {
        reject(new Error('Canvas 2D unavailable'));
        return;
      }

      // Draw crisp monochrome metal color source
      colorCtx.drawImage(img, 0, 0, size, size);
      const srcData = colorCtx.getImageData(0, 0, size, size);
      const pixels = srcData.data;

      // Build alpha cutout + relief height pixels from luminance
      const alphaImg = alphaCtx.createImageData(size, size);
      const depthImg = depthCtx.createImageData(size, size);

      for (let i = 0; i < pixels.length; i += 4) {
        const lum = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];

        // Smoothstep threshold to remove the pure black backdrop cleanly
        const t = Math.max(0, Math.min(1, (lum - 10) / 36));
        const alphaVal = Math.round(t * t * (3 - 2 * t) * 255);

        // Enhance silver highlights slightly for PBR metal response
        const boost = Math.min(255, Math.round(lum * 1.18 + 18));
        pixels[i] = boost;
        pixels[i + 1] = boost;
        pixels[i + 2] = Math.min(255, Math.round(boost * 1.03));

        alphaImg.data[i] = alphaVal;
        alphaImg.data[i + 1] = alphaVal;
        alphaImg.data[i + 2] = alphaVal;
        alphaImg.data[i + 3] = 255;

        const depthVal = Math.min(255, Math.round(Math.pow(lum / 255, 0.72) * 255));
        depthImg.data[i] = depthVal;
        depthImg.data[i + 1] = depthVal;
        depthImg.data[i + 2] = depthVal;
        depthImg.data[i + 3] = 255;
      }

      colorCtx.putImageData(srcData, 0, 0);
      alphaCtx.putImageData(alphaImg, 0, 0);
      depthCtx.putImageData(depthImg, 0, 0);

      // Soften depth map slightly for smooth chiseled displacement slopes
      const smoothDepthCanvas = document.createElement('canvas');
      smoothDepthCanvas.width = size;
      smoothDepthCanvas.height = size;
      const smoothCtx = smoothDepthCanvas.getContext('2d');
      if (smoothCtx) {
        smoothCtx.filter = 'blur(2.5px)';
        smoothCtx.drawImage(depthCanvas, 0, 0);
      }

      const colorMap = new THREE.CanvasTexture(colorCanvas);
      colorMap.colorSpace = THREE.SRGBColorSpace;
      colorMap.anisotropy = Math.min(8, maxAnisotropy);
      colorMap.needsUpdate = true;

      const alphaMap = new THREE.CanvasTexture(alphaCanvas);
      alphaMap.anisotropy = Math.min(8, maxAnisotropy);
      alphaMap.needsUpdate = true;

      const depthMap = new THREE.CanvasTexture(smoothCtx ? smoothDepthCanvas : depthCanvas);
      depthMap.anisotropy = Math.min(4, maxAnisotropy);
      depthMap.needsUpdate = true;

      resolve({ colorMap, alphaMap, depthMap });
    };
    img.onerror = () => reject(new Error('Failed to load /logo.png'));
    img.src = '/logo.png';
  });
}
