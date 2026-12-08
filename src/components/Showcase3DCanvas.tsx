"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import {
  animateOperatorCharacter,
  buildOperatorCharacter3D,
  buildWeaponModel3D,
} from "@/game/models3d";

interface Showcase3DCanvasProps {
  mode: "operator" | "weapon";
  operatorId: string;
  skinId: string;
  weaponId: string;
  callsign: string;
}

export default function Showcase3DCanvas({
  mode,
  operatorId,
  skinId,
  weaponId,
  callsign,
}: Showcase3DCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      40,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      30
    );

    const hemi = new THREE.HemisphereLight("#E2E8F0", "#090D16", 1.35);
    const keyLight = new THREE.DirectionalLight("#FFFFFF", 2.4);
    keyLight.position.set(3, 5, 4);
    const rimCyan = new THREE.PointLight("#00E5FF", 8, 9);
    rimCyan.position.set(-2.5, 2.4, -2);
    const rimRed = new THREE.PointLight("#FF4655", 7, 9);
    rimRed.position.set(2.5, 1.6, -2);
    scene.add(hemi, keyLight, rimCyan, rimRed);

    // Tactical holographic pedestal
    const pedestalGroup = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.18, 0.08, 36),
      new THREE.MeshStandardMaterial({
        color: "#0F172A",
        metalness: 0.85,
        roughness: 0.2,
      })
    );
    disc.position.y = -0.04;
    pedestalGroup.add(disc);

    const glowRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.02, 48),
      new THREE.MeshBasicMaterial({
        color: "#00E5FF",
        side: THREE.DoubleSide,
      })
    );
    glowRing.rotation.x = -Math.PI / 2;
    glowRing.position.y = 0.005;
    pedestalGroup.add(glowRing);

    const subjectPivot = new THREE.Group();
    scene.add(subjectPivot);

    let opRig: ReturnType<typeof buildOperatorCharacter3D> | null = null;

    if (mode === "operator") {
      scene.add(pedestalGroup);
      opRig = buildOperatorCharacter3D(
        operatorId,
        skinId,
        weaponId,
        callsign,
        "alpha",
        false
      );
      opRig.healthFillMesh.parent!.visible = false;
      subjectPivot.add(opRig.root);
      camera.position.set(0, 1.28, 3.35);
      camera.lookAt(0, 1.02, 0);
    } else {
      const wRig = buildWeaponModel3D(weaponId, skinId);
      wRig.root.scale.setScalar(2.65);
      subjectPivot.add(wRig.root);
      camera.position.set(0, 0.12, 1.75);
      camera.lookAt(0, 0, 0);
    }

    let dragging = false;
    let lastX = 0;
    let userYaw = mode === "operator" ? 0.35 : 1.15;

    const onDown = (e: MouseEvent) => {
      dragging = true;
      lastX = e.clientX;
    };
    const onMove = (e: MouseEvent) => {
      if (!dragging) return;
      userYaw += (e.clientX - lastX) * 0.01;
      lastX = e.clientX;
    };
    const onUp = () => {
      dragging = false;
    };

    container.addEventListener("mousedown", onDown);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);

    const resize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    resize();
    window.addEventListener("resize", resize);

    let raf = 0;
    let prev = performance.now();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const now = performance.now();
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;

      if (!dragging) {
        userYaw += dt * (mode === "operator" ? 0.35 : 0.55);
      }
      subjectPivot.rotation.y = userYaw;

      if (opRig) {
        animateOperatorCharacter(opRig, {
          speed: 0,
          stance: "stand",
          pitch: 0,
          health: 100,
          dt,
          cameraPos: camera.position,
        });
      } else {
        subjectPivot.position.y = Math.sin(now * 0.0022) * 0.035;
      }

      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      container.removeEventListener("mousedown", onDown);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("resize", resize);
      renderer.dispose();
    };
  }, [mode, operatorId, skinId, weaponId, callsign]);

  return (
    <div
      ref={mountRef}
      className="relative h-full w-full cursor-grab active:cursor-grabbing select-none"
      title="Drag horizontally to rotate 3D model"
    />
  );
}
