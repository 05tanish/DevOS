import { useEffect, useRef } from 'react';
import { cn } from '../../lib/utils';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
}

interface AtmosphericFieldCanvasProps {
  className?: string;
  density?: number;
  showConnections?: boolean;
}

/**
 * Lightweight HTML Canvas 2D atmospheric layer complementing the 3D emblem.
 * Features subtle coordinate grid ticks, calm drifting motes, and pointer-reactive
 * hairline connections using DevOS zinc (#939397) and cobalt (#2563eb) hues.
 *
 * Strictly non-blocking (pointer-events-none), DPR-scaled, IntersectionObserver-paused,
 * and respects prefers-reduced-motion.
 */
export function AtmosphericFieldCanvas({
  className,
  density = 34,
  showConnections = true,
}: AtmosphericFieldCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionMq.matches;
    const isMobile = window.innerWidth < 768;
    const particleCount = isMobile ? Math.min(16, Math.round(density * 0.5)) : density;

    let width = Math.max(canvas.clientWidth, 1);
    let height = Math.max(canvas.clientHeight, 1);
    let dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);

    const resize = () => {
      if (!canvas) return;
      width = Math.max(canvas.clientWidth, 1);
      height = Math.max(canvas.clientHeight, 1);
      dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);

    const particles: Particle[] = Array.from({ length: particleCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.24,
      vy: (Math.random() - 0.5) * 0.22 - 0.04,
      radius: 0.9 + Math.random() * 1.1,
      alpha: 0.14 + Math.random() * 0.24,
    }));

    const pointer = { x: -9999, y: -9999, active: false };

    const handlePointerMove = (e: PointerEvent) => {
      if (reducedMotion || isMobile) return;
      const rect = canvas.getBoundingClientRect();
      if (
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom
      ) {
        pointer.x = e.clientX - rect.left;
        pointer.y = e.clientY - rect.top;
        pointer.active = true;
      } else {
        pointer.active = false;
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    let isVisible = true;
    let isTabVisible = !document.hidden;
    let rafId = 0;

    const drawStaticFrame = () => {
      ctx.clearRect(0, 0, width, height);

      // Subtle architectural coordinate crosshairs on 80px spacing
      const step = 80;
      ctx.fillStyle = 'rgba(147, 147, 151, 0.14)';
      for (let gx = step / 2; gx < width; gx += step) {
        for (let gy = step / 2; gy < height; gy += step) {
          ctx.fillRect(gx - 0.5, gy - 0.5, 1, 1);
        }
      }

      for (const p of particles) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(147, 147, 151, ${p.alpha})`;
        ctx.fill();
      }
    };

    const renderFrame = () => {
      rafId = window.requestAnimationFrame(renderFrame);
      if (!isVisible || !isTabVisible || reducedMotion) return;

      ctx.clearRect(0, 0, width, height);

      // Subtle architectural grid dots
      const step = 80;
      ctx.fillStyle = 'rgba(147, 147, 151, 0.12)';
      for (let gx = step / 2; gx < width; gx += step) {
        for (let gy = step / 2; gy < height; gy += step) {
          ctx.fillRect(gx - 0.5, gy - 0.5, 1, 1);
        }
      }

      // Advance particles
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;

        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;
        if (p.y < -10) p.y = height + 10;
        if (p.y > height + 10) p.y = -10;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(203, 213, 225, ${p.alpha})`;
        ctx.fill();
      }

      // Subtle hairline network connections near cursor or neighboring points
      if (showConnections) {
        const maxDist = 115;
        ctx.lineWidth = 0.7;

        for (let i = 0; i < particles.length; i += 1) {
          const a = particles[i];

          if (pointer.active) {
            const dx = pointer.x - a.x;
            const dy = pointer.y - a.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < 155 * 155) {
              const dist = Math.sqrt(distSq);
              const opacity = (1 - dist / 155) * 0.24;
              ctx.strokeStyle = `rgba(37, 99, 235, ${opacity.toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(pointer.x, pointer.y);
              ctx.stroke();
            }
          }

          for (let j = i + 1; j < particles.length; j += 1) {
            const b = particles[j];
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < maxDist * maxDist) {
              const dist = Math.sqrt(distSq);
              const opacity = (1 - dist / maxDist) * 0.1;
              ctx.strokeStyle = `rgba(147, 147, 151, ${opacity.toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
          }
        }
      }
    };

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries.some((entry) => entry.isIntersecting);
      },
      { threshold: 0.02 }
    );
    intersectionObserver.observe(canvas);

    const handleVisibility = () => {
      isTabVisible = !document.hidden;
    };
    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion) {
        drawStaticFrame();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    motionMq.addEventListener('change', handleMotionChange);

    drawStaticFrame();
    if (!reducedMotion) {
      rafId = window.requestAnimationFrame(renderFrame);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('visibilitychange', handleVisibility);
      motionMq.removeEventListener('change', handleMotionChange);
    };
  }, [density, showConnections]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn('pointer-events-none block w-full h-full', className)}
    />
  );
}
