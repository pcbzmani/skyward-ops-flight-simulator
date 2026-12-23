import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { AircraftSpec } from '../data/aircraft';
import { buildAirliner } from '../three/buildAirliner';
import { soundEngine } from '../audio/soundEngine';

interface Aircraft3DPreviewProps {
  spec: AircraftSpec;
}

export const Aircraft3DPreview: React.FC<Aircraft3DPreviewProps> = ({ spec }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [gearDown, setGearDown] = useState(true);
  const [flapsOut, setFlapsOut] = useState(false);

  const stateRef = useRef({
    gearDown: true,
    flapsOut: false,
    yaw: 0.65,
    pitch: 0.24,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => { stateRef.current.gearDown = gearDown; }, [gearDown]);
  useEffect(() => { stateRef.current.flapsOut = flapsOut; }, [flapsOut]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, container.clientWidth / Math.max(1, container.clientHeight), 0.1, 120);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 1.3);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
    keyLight.position.set(10, 14, 12);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.0);
    rimLight.position.set(-10, 6, -12);
    scene.add(rimLight);

    // Hangar grid floor ring
    const ringGeo = new THREE.RingGeometry(4.8, 5.1, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: spec.manufacturer === 'Airbus' ? 0x38bdf8 : 0x34d399,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = -1.65;
    scene.add(ring);

    const airliner = buildAirliner({
      manufacturer: spec.manufacturer,
      engineCount: spec.engineCount,
      decks: spec.decks,
      isWidebody: spec.aisles === 2,
    });
    scene.add(airliner.root);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let animId = 0;
    let lastTime = 0;

    const tick = (now: number) => {
      if (!lastTime) lastTime = now;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = stateRef.current;
      if (!s.dragging) {
        s.yaw += dt * 0.38;
      }

      const dist = spec.decks === 2 ? 16.5 : spec.aisles === 2 ? 14.2 : 12.2;
      camera.position.set(
        Math.sin(s.yaw) * Math.cos(s.pitch) * dist,
        Math.sin(s.pitch) * dist + 0.6,
        Math.cos(s.yaw) * Math.cos(s.pitch) * dist
      );
      camera.lookAt(0, 0, 0);

      airliner.update({
        dt,
        timeSec: now * 0.001,
        throttle01: 0.35,
        gearDown: s.gearDown,
        flapsDeg: s.flapsOut ? 30 : 0,
        spoilersUp: false,
      });

      renderer.render(scene, camera);
      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      airliner.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
    };
  }, [spec]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div
        className="canvas-frame"
        style={{
          height: 225,
          background: 'radial-gradient(circle at 50% 40%, #132544 0%, #050a15 100%)',
          cursor: 'grab',
        }}
        onPointerDown={(e) => {
          stateRef.current.dragging = true;
          stateRef.current.lastX = e.clientX;
          stateRef.current.lastY = e.clientY;
        }}
        onPointerMove={(e) => {
          if (!stateRef.current.dragging) return;
          const dx = e.clientX - stateRef.current.lastX;
          const dy = e.clientY - stateRef.current.lastY;
          stateRef.current.lastX = e.clientX;
          stateRef.current.lastY = e.clientY;
          stateRef.current.yaw -= dx * 0.01;
          stateRef.current.pitch = Math.max(-0.2, Math.min(0.85, stateRef.current.pitch + dy * 0.008));
        }}
        onPointerUp={() => { stateRef.current.dragging = false; }}
        onPointerLeave={() => { stateRef.current.dragging = false; }}
      >
        <div ref={mountRef} style={{ width: '100%', height: '100%' }} />
        <div
          className="mono"
          style={{
            position: 'absolute',
            top: 8,
            left: 10,
            fontSize: '0.68rem',
            color: 'var(--cyan)',
            background: 'rgba(6, 11, 22, 0.72)',
            padding: '3px 8px',
            borderRadius: 6,
            pointerEvents: 'none',
          }}
        >
          3D INTERACTIVE MODEL • DRAG TO ROTATE
        </div>
        <div style={{ position: 'absolute', bottom: 8, right: 10, display: 'flex', gap: 6 }}>
          <button
            className="icon-btn"
            style={{ height: 28, fontSize: '0.7rem' }}
            onClick={() => {
              soundEngine.playClick();
              setGearDown((g) => !g);
            }}
          >
            Gear: {gearDown ? 'DOWN' : 'UP'}
          </button>
          <button
            className="icon-btn"
            style={{ height: 28, fontSize: '0.7rem' }}
            onClick={() => {
              soundEngine.playClick();
              setFlapsOut((f) => !f);
            }}
          >
            Flaps: {flapsOut ? '30°' : '0°'}
          </button>
        </div>
      </div>
    </div>
  );
};
