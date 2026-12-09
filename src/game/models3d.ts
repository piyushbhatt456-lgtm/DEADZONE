import * as THREE from "three";
import { OPERATORS, SKINS, WEAPONS } from "./catalog";
import type { SurfaceMaterial } from "./maps";

interface SurfaceTextureSet {
  color: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

const textureCache = new Map<string, SurfaceTextureSet>();
const materialCache = new Map<string, THREE.MeshStandardMaterial>();

function getProceduralTexture(kind: SurfaceMaterial): SurfaceTextureSet {
  const cached = textureCache.get(kind);
  if (cached) return cached;

  // High-resolution procedural fallback surfaces keep the game self-contained
  // while authored GLB/PBR assets are being prepared.
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  if (kind === "concrete") {
    ctx.fillStyle = "#555A60";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 6200; i++) {
      const v = 66 + Math.floor(Math.random() * 44);
      ctx.fillStyle = `rgba(${v},${v + 2},${v + 4},${0.18 + Math.random() * 0.32})`;
      const grain = 1 + Math.random() * 3;
      ctx.fillRect(Math.random() * size, Math.random() * size, grain, grain);
    }
    ctx.strokeStyle = "rgba(20,24,28,0.22)";
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, size - 8, size - 8);
    ctx.strokeStyle = "rgba(18,22,26,0.18)";
    ctx.lineWidth = 1;
    for (let y = 96; y < size; y += 160) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y + 3);
      ctx.stroke();
    }
  } else if (
    kind === "container_red" ||
    kind === "container_blue" ||
    kind === "container_rust"
  ) {
    const base =
      kind === "container_red"
        ? "#74302D"
        : kind === "container_blue"
          ? "#29445D"
          : "#63452F";
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 24) {
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.fillRect(x, 0, 7, size);
      ctx.fillStyle = "rgba(255,255,255,0.09)";
      ctx.fillRect(x + 7, 0, 3, size);
    }
    for (let i = 0; i < 700; i++) {
      ctx.strokeStyle = Math.random() > 0.5
        ? "rgba(22,18,15,0.24)"
        : "rgba(220,205,180,0.10)";
      ctx.lineWidth = 1 + Math.random() * 2;
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 3 + Math.random() * 22, y - 1 + Math.random() * 3);
      ctx.stroke();
    }
  } else if (kind === "metal" || kind === "steel_grate") {
    ctx.fillStyle = "#343A40";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(125,137,148,0.28)";
    ctx.lineWidth = 2;
    for (let i = -size; i < size; i += 28) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
      if (kind === "steel_grate") {
        ctx.beginPath();
        ctx.moveTo(i + size, 0);
        ctx.lineTo(i, size);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 360; i++) {
      ctx.fillStyle = "rgba(8,12,16,0.18)";
      ctx.fillRect(Math.random() * size, Math.random() * size, 2 + Math.random() * 8, 1);
    }
  } else if (kind === "sand" || kind === "sandstone") {
    ctx.fillStyle = kind === "sand" ? "#B99A70" : "#927553";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 5200; i++) {
      const alpha = 0.08 + Math.random() * 0.2;
      ctx.fillStyle = Math.random() > 0.5
        ? `rgba(245,224,190,${alpha})`
        : `rgba(75,54,35,${alpha})`;
      ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
  } else if (kind === "wood_crate") {
    ctx.fillStyle = "#795B3E";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "#463523";
    ctx.lineWidth = 7;
    for (let y = 0; y < size; y += 76) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y + 2);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(28,22,16,0.55)";
    ctx.lineWidth = 18;
    ctx.strokeRect(18, 18, size - 36, size - 36);
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(24, 24);
    ctx.lineTo(size - 24, size - 24);
    ctx.moveTo(size - 24, 24);
    ctx.lineTo(24, size - 24);
    ctx.stroke();
  } else if (kind === "hazard_barrel") {
    ctx.fillStyle = "#8D2925";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#D3AE39";
    ctx.fillRect(0, 184, size, 136);
    ctx.fillStyle = "#222326";
    for (let x = -128; x < size; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 184);
      ctx.lineTo(x + 48, 184);
      ctx.lineTo(x + 96, 320);
      ctx.lineTo(x + 48, 320);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.fillStyle = kind === "neon_asphalt" ? "#171B24" : "#202632";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle =
      kind === "neon_magenta"
        ? "rgba(195,74,132,0.38)"
        : "rgba(64,158,177,0.32)";
    ctx.lineWidth = 2;
    for (let i = 0; i <= size; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  }

  // Subtle grain and weathering break up large flat surfaces.
  for (let i = 0; i < 4200; i++) {
    ctx.fillStyle = Math.random() > 0.5
      ? "rgba(235,238,240,0.045)"
      : "rgba(8,10,12,0.055)";
    const grain = 1 + Math.random() * 2;
    ctx.fillRect(Math.random() * size, Math.random() * size, grain, grain);
  }

  const color = new THREE.CanvasTexture(canvas);
  color.wrapS = THREE.RepeatWrapping;
  color.wrapT = THREE.RepeatWrapping;
  color.colorSpace = THREE.SRGBColorSpace;

  // Grayscale fallback maps add surface-response variation without external files.
  const source = ctx.getImageData(0, 0, size, size);
  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext("2d")!;
  const roughImage = roughCtx.createImageData(size, size);
  for (let i = 0; i < source.data.length; i += 4) {
    const luminance =
      source.data[i] * 0.2126 +
      source.data[i + 1] * 0.7152 +
      source.data[i + 2] * 0.0722;
    const value = Math.max(
      0,
      Math.min(255, luminance + (Math.random() - 0.5) * 28)
    );
    roughImage.data[i] = value;
    roughImage.data[i + 1] = value;
    roughImage.data[i + 2] = value;
    roughImage.data[i + 3] = 255;
  }
  roughCtx.putImageData(roughImage, 0, 0);
  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  const bump = roughness.clone();

  const maps = { color, roughness, bump };
  textureCache.set(kind, maps);
  return maps;
}

export function getMapBlockMaterial(
  kind: SurfaceMaterial,
  emissiveHex?: string,
  emissiveIntensity = 0
): THREE.MeshStandardMaterial {
  const key = `${kind}_${emissiveHex ?? ""}_${emissiveIntensity}`;
  const existing = materialCache.get(key);
  if (existing) return existing;

  const textures = getProceduralTexture(kind);
  let roughness = 0.82;
  let metalness = 0.08;
  let bumpScale = 0.022;

  if (kind === "metal" || kind === "steel_grate") {
    roughness = 0.62;
    metalness = 0.72;
    bumpScale = 0.012;
  } else if (kind.startsWith("container_")) {
    roughness = 0.7;
    metalness = 0.55;
    bumpScale = 0.018;
  } else if (kind === "sand" || kind === "sandstone") {
    roughness = 0.96;
    metalness = 0.01;
    bumpScale = 0.035;
  } else if (kind === "wood_crate") {
    roughness = 0.88;
    metalness = 0.02;
    bumpScale = 0.028;
  } else if (kind === "neon_asphalt" || kind === "glass_tech") {
    roughness = 0.48;
    metalness = 0.38;
    bumpScale = 0.01;
  }

  const mat = new THREE.MeshStandardMaterial({
    map: textures.color,
    roughnessMap: textures.roughness,
    bumpMap: textures.bump,
    bumpScale,
    roughness,
    metalness,
    emissive: emissiveHex ? new THREE.Color(emissiveHex) : new THREE.Color(0x000000),
    emissiveIntensity,
  });
  materialCache.set(key, mat);
  return mat;
}

export interface WeaponRig3D {
  root: THREE.Group;
  magazine: THREE.Group;
  bolt: THREE.Group;
  muzzle: THREE.Object3D;
  adsAnchor: THREE.Vector3;
}

export function buildWeaponModel3D(
  weaponId: string,
  skinId = "obsidian"
): WeaponRig3D {
  const spec = WEAPONS[weaponId] ?? WEAPONS.ar_vanguard;
  const skin = SKINS.find((s) => s.id === skinId) ?? SKINS[0];

  const primaryMat = new THREE.MeshStandardMaterial({
    color: skin.primaryHex,
    metalness: skin.metallic,
    roughness: skin.roughness,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: skin.secondaryHex,
    metalness: 0.78,
    roughness: 0.34,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: skin.accentHex,
    emissive: skin.accentHex,
    emissiveIntensity: 0.35,
    metalness: 0.85,
    roughness: 0.22,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: "#94A3B8",
    metalness: 0.9,
    roughness: 0.2,
  });

  const root = new THREE.Group();
  const magazine = new THREE.Group();
  const bolt = new THREE.Group();
  const muzzle = new THREE.Object3D();
  let adsAnchor = new THREE.Vector3(0, -0.068, -0.18);

  root.add(magazine);
  root.add(bolt);
  root.add(muzzle);

  if (spec.category === "melee") {
    if (spec.meleeStyle === "katana") {
      // Curved futuristic Kuro-Blade Katana
      const tsuka = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.018, 0.24, 12),
        darkMetalMat
      );
      tsuka.position.set(0, -0.08, 0.05);
      tsuka.rotation.x = 0.25;
      root.add(tsuka);

      const tsuba = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.048, 0.01, 18),
        accentMat
      );
      tsuba.position.set(0, 0.035, 0.02);
      tsuba.rotation.x = 0.25;
      root.add(tsuba);

      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.009, 0.68, 0.034),
        steelMat
      );
      blade.position.set(0, 0.37, -0.065);
      blade.rotation.x = 0.25;
      root.add(blade);

      const edgeGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.011, 0.67, 0.005),
        accentMat
      );
      edgeGlow.position.set(0, 0.37, -0.082);
      edgeGlow.rotation.x = 0.25;
      root.add(edgeGlow);
      muzzle.position.set(0, 0.65, -0.15);
    } else if (spec.meleeStyle === "sledge") {
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.02, 0.68, 12),
        darkMetalMat
      );
      shaft.position.set(0, 0.16, -0.04);
      shaft.rotation.x = 0.2;
      root.add(shaft);

      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.11, 0.24),
        primaryMat
      );
      head.position.set(0, 0.48, -0.1);
      head.rotation.x = 0.2;
      root.add(head);

      const core = new THREE.Mesh(
        new THREE.BoxGeometry(0.19, 0.03, 0.12),
        accentMat
      );
      core.position.copy(head.position);
      core.rotation.x = 0.2;
      root.add(core);
      muzzle.position.set(0, 0.5, -0.2);
    } else if (spec.meleeStyle === "axe") {
      // Breaching tomahawk: haft + bearded axe head + rear spike
      const haft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.017, 0.5, 12),
        darkMetalMat
      );
      haft.position.set(0, 0.12, -0.02);
      haft.rotation.x = 0.18;
      root.add(haft);

      const gripWrap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.019, 0.019, 0.14, 12),
        primaryMat
      );
      gripWrap.position.set(0, -0.1, 0.02);
      gripWrap.rotation.x = 0.18;
      root.add(gripWrap);

      const axeHead = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.13, 0.16),
        steelMat
      );
      axeHead.position.set(0, 0.36, -0.06);
      axeHead.rotation.x = 0.18;
      root.add(axeHead);

      const axeEdge = new THREE.Mesh(
        new THREE.BoxGeometry(0.052, 0.11, 0.02),
        accentMat
      );
      axeEdge.position.set(0, 0.36, -0.145);
      axeEdge.rotation.x = 0.18;
      root.add(axeEdge);

      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.016, 0.09, 4),
        steelMat
      );
      spike.position.set(0, 0.36, 0.045);
      spike.rotation.x = -Math.PI / 2 + 0.18;
      root.add(spike);
      muzzle.position.set(0, 0.42, -0.16);
    } else if (spec.meleeStyle === "karambit") {
      // Curved karambit: short handle + talon claw blade + finger ring
      const handle = new THREE.Mesh(
        new THREE.BoxGeometry(0.02, 0.11, 0.03),
        darkMetalMat
      );
      handle.position.set(0, -0.04, 0.02);
      handle.rotation.x = -0.15;
      root.add(handle);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.02, 0.005, 8, 16),
        accentMat
      );
      ring.position.set(0, -0.105, 0.028);
      ring.rotation.y = Math.PI / 2;
      root.add(ring);

      const claw = new THREE.Mesh(
        new THREE.ConeGeometry(0.02, 0.17, 4),
        steelMat
      );
      claw.scale.set(0.4, 1, 1.2);
      claw.position.set(0, 0.09, -0.01);
      claw.rotation.x = -0.5;
      root.add(claw);

      const clawGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.008, 0.15, 0.006),
        accentMat
      );
      clawGlow.position.set(0, 0.09, -0.045);
      clawGlow.rotation.x = -0.5;
      root.add(clawGlow);
      muzzle.position.set(0, 0.17, -0.06);
    } else if (spec.meleeStyle === "baton") {
      const grip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.02, 0.18, 12),
        darkMetalMat
      );
      grip.position.set(0, -0.05, 0.02);
      root.add(grip);

      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.013, 0.016, 0.38, 12),
        primaryMat
      );
      rod.position.set(0, 0.22, -0.03);
      rod.rotation.x = 0.18;
      root.add(rod);

      const arcTip = new THREE.Mesh(
        new THREE.SphereGeometry(0.026, 12, 12),
        accentMat
      );
      arcTip.position.set(0, 0.41, -0.065);
      root.add(arcTip);
      muzzle.position.copy(arcTip.position);
    } else {
      // Tactical Combat Knife
      const handle = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.13, 0.034),
        darkMetalMat
      );
      handle.position.set(0, -0.03, 0.02);
      root.add(handle);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.018, 0.005, 8, 16),
        accentMat
      );
      ring.position.set(0, -0.105, 0.02);
      ring.rotation.y = Math.PI / 2;
      root.add(ring);

      const guard = new THREE.Mesh(
        new THREE.BoxGeometry(0.028, 0.012, 0.058),
        primaryMat
      );
      guard.position.set(0, 0.038, 0.02);
      root.add(guard);

      const blade = new THREE.Mesh(
        new THREE.ConeGeometry(0.022, 0.24, 4),
        steelMat
      );
      blade.scale.set(0.35, 1, 1.1);
      blade.position.set(0, 0.16, 0.02);
      root.add(blade);
      muzzle.position.set(0, 0.28, 0.02);
    }
    return { root, magazine, bolt, muzzle, adsAnchor };
  }

  if (spec.category === "throwable") {
    const bodyGeo =
      spec.throwableEffect === "frag"
        ? new THREE.DodecahedronGeometry(0.058, 1)
        : new THREE.CylinderGeometry(0.042, 0.042, 0.13, 16);
    const body = new THREE.Mesh(bodyGeo, primaryMat);
    root.add(body);

    const stripeColor =
      weaponId === "nade_incendiary"
        ? "#FB923C"
        : weaponId === "nade_concussion"
          ? "#E0F2FE"
          : spec.throwableEffect === "frag"
            ? "#EF4444"
            : spec.throwableEffect === "flash"
              ? "#38BDF8"
              : spec.throwableEffect === "smoke"
                ? "#94A3B8"
                : "#A855F7";
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.024, 16),
      new THREE.MeshStandardMaterial({
        color: stripeColor,
        emissive: stripeColor,
        emissiveIntensity: 0.4,
      })
    );
    band.position.y = 0.015;
    root.add(band);

    const fuseHead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.026, 0.035, 12),
      steelMat
    );
    fuseHead.position.y = 0.072;
    root.add(fuseHead);

    const pinRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.018, 0.003, 8, 16),
      accentMat
    );
    pinRing.position.set(0.024, 0.076, 0);
    root.add(pinRing);
    muzzle.position.set(0, 0.05, -0.05);
    return { root, magazine, bolt, muzzle, adsAnchor };
  }

  if (spec.category === "pistol") {
    // Detailed sidearm / revolver
    const grip = new THREE.Mesh(
      new THREE.BoxGeometry(0.034, 0.125, 0.052),
      darkMetalMat
    );
    grip.position.set(0, -0.065, 0.045);
    grip.rotation.x = 0.24;
    root.add(grip);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.032, 0.22),
      primaryMat
    );
    frame.position.set(0, 0.005, -0.03);
    root.add(frame);

    const slide = new THREE.Mesh(
      new THREE.BoxGeometry(0.038, 0.038, 0.23),
      weaponId === "pi_judge" ? steelMat : primaryMat
    );
    slide.position.set(0, 0.036, -0.035);
    bolt.add(slide);

    if (weaponId === "pi_judge") {
      const cylinder = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.058, 12),
        accentMat
      );
      cylinder.rotation.x = Math.PI / 2;
      cylinder.position.set(0, 0.026, -0.01);
      magazine.add(cylinder);
    } else {
      const magMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.026, 0.115, 0.04),
        steelMat
      );
      magMesh.position.set(0, -0.072, 0.046);
      magMesh.rotation.x = 0.24;
      magazine.add(magMesh);
    }

    const frontDot = new THREE.Mesh(
      new THREE.BoxGeometry(0.006, 0.01, 0.008),
      accentMat
    );
    frontDot.position.set(0, 0.06, -0.14);
    bolt.add(frontDot);

    const rearNotchL = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.01, 0.008),
      darkMetalMat
    );
    rearNotchL.position.set(-0.01, 0.06, 0.065);
    const rearNotchR = rearNotchL.clone();
    rearNotchR.position.x = 0.01;
    bolt.add(rearNotchL, rearNotchR);

    muzzle.position.set(0, 0.036, -0.165);
    adsAnchor = new THREE.Vector3(0, -0.062, -0.15);
    return { root, magazine, bolt, muzzle, adsAnchor };
  }

  // Long Guns: AR, SMG, Sniper, Shotgun, LMG
  const isSniper = spec.category === "sniper";
  const isSmg = spec.category === "smg";
  const isShotgun = spec.category === "shotgun";
  const isLmg = spec.category === "lmg";

  const receiverLen = isSmg ? 0.26 : isSniper ? 0.36 : isLmg ? 0.38 : 0.32;
  const barrelLen = isSniper
    ? 0.56
    : isSmg
      ? 0.18
      : isShotgun
        ? 0.42
        : isLmg
          ? 0.46
          : 0.34;

  // Upper & lower receiver
  const upper = new THREE.Mesh(
    new THREE.BoxGeometry(0.054, 0.065, receiverLen),
    primaryMat
  );
  upper.position.set(0, 0.025, 0);
  root.add(upper);

  const lower = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.048, receiverLen * 0.78),
    darkMetalMat
  );
  lower.position.set(0, -0.026, 0.02);
  root.add(lower);

  // Accent tactical trim strip
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(0.057, 0.01, receiverLen * 0.85),
    accentMat
  );
  trim.position.set(0, 0.035, 0);
  root.add(trim);

  // Ergonomic Pistol Grip
  const pistolGrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.038, 0.125, 0.052),
    darkMetalMat
  );
  pistolGrip.position.set(0, -0.095, 0.095);
  pistolGrip.rotation.x = 0.28;
  root.add(pistolGrip);

  // Tactical Buttstock
  const stockLen = isSmg ? 0.18 : 0.24;
  const stock = new THREE.Mesh(
    new THREE.BoxGeometry(0.044, 0.095, stockLen),
    primaryMat
  );
  stock.position.set(0, 0.005, receiverLen / 2 + stockLen / 2 - 0.01);
  root.add(stock);

  const buttpad = new THREE.Mesh(
    new THREE.BoxGeometry(0.048, 0.115, 0.022),
    darkMetalMat
  );
  buttpad.position.set(0, -0.005, receiverLen / 2 + stockLen);
  root.add(buttpad);

  // Handguard & Barrel
  const handguardLen = barrelLen * 0.68;
  const handguard = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.056, handguardLen),
    darkMetalMat
  );
  handguard.position.set(0, 0.022, -receiverLen / 2 - handguardLen / 2 + 0.01);
  root.add(handguard);

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.015, barrelLen, 14),
    steelMat
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.026, -receiverLen / 2 - barrelLen / 2);
  root.add(barrel);

  // Muzzle Brake or Suppressor
  const isSuppressed = weaponId === "ar_phantom" || weaponId === "smg_vector";
  const muzzleMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(
      isSuppressed ? 0.022 : 0.019,
      isSuppressed ? 0.022 : 0.017,
      isSuppressed ? 0.14 : 0.065,
      14
    ),
    isSuppressed ? darkMetalMat : accentMat
  );
  muzzleMesh.rotation.x = Math.PI / 2;
  muzzleMesh.position.set(
    0,
    0.026,
    -receiverLen / 2 - barrelLen - (isSuppressed ? 0.05 : 0.02)
  );
  root.add(muzzleMesh);
  muzzle.position.set(
    0,
    0.026,
    -receiverLen / 2 - barrelLen - (isSuppressed ? 0.12 : 0.06)
  );

  // Shotgun under-tube + pump OR SMG vertical grip
  if (isShotgun) {
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, barrelLen * 0.9, 12),
      darkMetalMat
    );
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, -0.005, -receiverLen / 2 - barrelLen * 0.44);
    root.add(tube);

    const pump = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.18, 12),
      primaryMat
    );
    pump.rotation.x = Math.PI / 2;
    pump.position.set(0, -0.006, -receiverLen / 2 - 0.16);
    bolt.add(pump);

    if (weaponId === "sg_auto") {
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.075, 0.065, 18),
        primaryMat
      );
      drum.rotation.x = Math.PI / 2;
      drum.position.set(0, -0.095, -0.05);
      magazine.add(drum);
    }
  } else if (isLmg) {
    const ammoBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.14, 0.12),
      primaryMat
    );
    ammoBox.position.set(0, -0.105, -0.03);
    magazine.add(ammoBox);

    const beltStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.05, 0.03),
      new THREE.MeshStandardMaterial({
        color: "#F59E0B",
        metalness: 0.85,
        roughness: 0.25,
      })
    );
    beltStrip.position.set(0.035, -0.02, -0.03);
    magazine.add(beltStrip);
  } else {
    // Detachable Magazine inside magazine pivot
    const magLen = isSmg ? 0.19 : isSniper ? 0.11 : 0.165;
    const magDepth = isSmg ? 0.032 : 0.062;
    const magMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, magLen, magDepth),
      darkMetalMat
    );
    magMesh.position.set(0, -0.095, -0.045);
    magMesh.rotation.x = isSmg ? -0.18 : 0.16;
    magazine.add(magMesh);
  }

  // Bolt / Charging Handle inside bolt pivot
  const boltCarrier = new THREE.Mesh(
    new THREE.BoxGeometry(0.018, 0.022, 0.09),
    steelMat
  );
  boltCarrier.position.set(0.024, 0.032, 0.01);
  bolt.add(boltCarrier);

  const boltKnob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.007, 0.007, 0.028, 8),
    accentMat
  );
  boltKnob.rotation.z = Math.PI / 2;
  boltKnob.position.set(0.04, 0.032, 0.02);
  bolt.add(boltKnob);

  // Optics: High-power Scope for Snipers, Holographic/Reflex Sight for Rifles/SMGs/LMG
  if (isSniper) {
    const mount = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.024, 0.14),
      darkMetalMat
    );
    mount.position.set(0, 0.068, -0.01);
    root.add(mount);

    const scopeTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.026, 0.26, 16),
      primaryMat
    );
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.092, -0.01);
    root.add(scopeTube);

    const lensMat = new THREE.MeshBasicMaterial({
      color: "#00E5FF",
      transparent: true,
      opacity: 0.45,
    });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.02, 16), lensMat);
    lens.position.set(0, 0.092, 0.121);
    root.add(lens);
    adsAnchor = new THREE.Vector3(0, -0.092, -0.14);
  } else {
    // Tactical Reflex / Holo Housing
    const sightBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, 0.016, 0.085),
      darkMetalMat
    );
    sightBase.position.set(0, 0.064, 0.01);
    root.add(sightBase);

    const frameL = new THREE.Mesh(
      new THREE.BoxGeometry(0.006, 0.034, 0.065),
      primaryMat
    );
    frameL.position.set(-0.018, 0.086, 0.01);
    const frameR = frameL.clone();
    frameR.position.x = 0.018;
    const frameTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, 0.006, 0.065),
      primaryMat
    );
    frameTop.position.set(0, 0.104, 0.01);
    root.add(frameL, frameR, frameTop);

    const reticleDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.0028, 8, 8),
      new THREE.MeshBasicMaterial({ color: "#00F5D4" })
    );
    reticleDot.position.set(0, 0.086, 0.01);
    root.add(reticleDot);
    adsAnchor = new THREE.Vector3(0, -0.086, -0.16);
  }

  return { root, magazine, bolt, muzzle, adsAnchor };
}

export interface FirstPersonRig {
  container: THREE.Group;
  swayGroup: THREE.Group;
  weaponRig: WeaponRig3D;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
}

export function buildFirstPersonViewModel(
  weaponId: string,
  operatorId: string,
  skinId: string
): FirstPersonRig {
  const container = new THREE.Group();
  const swayGroup = new THREE.Group();
  container.add(swayGroup);

  const weaponRig = buildWeaponModel3D(weaponId, skinId);
  const op = OPERATORS.find((o) => o.id === operatorId) ?? OPERATORS[0];
  const skin = SKINS.find((s) => s.id === skinId) ?? SKINS[0];

  const sleeveMat = new THREE.MeshStandardMaterial({
    color: skin.secondaryHex,
    roughness: 0.65,
    metalness: 0.25,
  });
  const armorPlateMat = new THREE.MeshStandardMaterial({
    color: skin.primaryHex,
    roughness: 0.35,
    metalness: 0.65,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: "#14171F",
    roughness: 0.75,
    metalness: 0.15,
  });
  const watchGlowMat = new THREE.MeshBasicMaterial({ color: op.visorColor });

  // Right tactical arm + glove on grip
  const rightArm = new THREE.Group();
  const rForearm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.042, 0.28, 8, 12),
    sleeveMat
  );
  rForearm.rotation.x = 1.25;
  rForearm.rotation.z = -0.18;
  rForearm.position.set(0.075, -0.14, 0.24);
  rightArm.add(rForearm);

  const rGuard = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, 0.03, 0.18),
    armorPlateMat
  );
  rGuard.position.set(0.082, -0.12, 0.22);
  rGuard.rotation.x = -0.32;
  rightArm.add(rGuard);

  const rHand = new THREE.Mesh(
    new THREE.SphereGeometry(0.038, 12, 12),
    gloveMat
  );
  rHand.scale.set(0.9, 1.0, 1.25);
  rHand.position.set(0.012, -0.075, 0.085);
  rightArm.add(rHand);

  // Left support arm + tactical wrist telemetry watch + hand on handguard
  const leftArm = new THREE.Group();
  const lForearm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.04, 0.3, 8, 12),
    sleeveMat
  );
  lForearm.rotation.x = 1.32;
  lForearm.rotation.z = 0.38;
  lForearm.position.set(-0.11, -0.13, 0.08);
  leftArm.add(lForearm);

  const wristWatch = new THREE.Mesh(
    new THREE.BoxGeometry(0.032, 0.015, 0.026),
    watchGlowMat
  );
  wristWatch.position.set(-0.048, -0.052, -0.04);
  leftArm.add(wristWatch);

  const lHand = new THREE.Mesh(
    new THREE.SphereGeometry(0.036, 12, 12),
    gloveMat
  );
  lHand.scale.set(0.95, 0.9, 1.25);
  lHand.position.set(-0.015, -0.025, -0.14);
  leftArm.add(lHand);

  swayGroup.add(weaponRig.root);
  swayGroup.add(rightArm);
  swayGroup.add(leftArm);

  // Default hip-fire offset
  swayGroup.position.set(0.22, -0.2, -0.38);

  return { container, swayGroup, weaponRig, leftArm, rightArm };
}

export interface OperatorRig3D {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weaponMount: THREE.Group;
  healthFillMesh: THREE.Mesh;
  equippedWeaponId: string;
  walkPhase: number;
  deathProgress: number;
}

function createCallsignBadge(
  callsign: string,
  team: string,
  isBot: boolean
): { group: THREE.Group; healthFillMesh: THREE.Mesh } {
  const group = new THREE.Group();
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "rgba(7, 10, 18, 0.78)";
  ctx.fillRect(8, 8, 240, 48);
  ctx.strokeStyle =
    team === "alpha" ? "#00E5FF" : team === "bravo" ? "#FF4655" : "#F59E0B";
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, 240, 48);

  ctx.font = "bold 22px monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = "#F8FAFC";
  const label = isBot ? `[BOT] ${callsign}` : callsign;
  ctx.fillText(label.slice(0, 18), 128, 39);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  sprite.scale.set(1.25, 0.31, 1);
  sprite.position.set(0, 0.16, 0);
  group.add(sprite);

  const bgBar = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.08),
    new THREE.MeshBasicMaterial({
      color: "#090D16",
      side: THREE.DoubleSide,
    })
  );
  group.add(bgBar);

  const healthFillMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.88, 0.055),
    new THREE.MeshBasicMaterial({
      color: team === "alpha" ? "#00E5FF" : "#FF4655",
      side: THREE.DoubleSide,
    })
  );
  healthFillMesh.position.z = 0.005;
  group.add(healthFillMesh);

  return { group, healthFillMesh };
}

export function buildOperatorCharacter3D(
  operatorId: string,
  skinId: string,
  weaponId: string,
  callsign: string,
  team: string,
  isBot: boolean
): OperatorRig3D {
  const op = OPERATORS.find((o) => o.id === operatorId) ?? OPERATORS[0];
  const skin = SKINS.find((s) => s.id === skinId) ?? SKINS[0];

  const armorMat = new THREE.MeshStandardMaterial({
    color: skin.primaryHex,
    metalness: skin.metallic,
    roughness: skin.roughness,
  });
  const undersuitMat = new THREE.MeshStandardMaterial({
    color: skin.secondaryHex,
    metalness: 0.22,
    roughness: 0.72,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: op.visorColor,
    emissive: op.visorColor,
    emissiveIntensity: 0.9,
    metalness: 0.9,
    roughness: 0.15,
  });
  const teamTrimColor =
    team === "alpha" ? "#00E5FF" : team === "bravo" ? "#FF4655" : skin.accentHex;
  const teamMat = new THREE.MeshStandardMaterial({
    color: teamTrimColor,
    emissive: teamTrimColor,
    emissiveIntensity: 0.4,
    metalness: 0.6,
    roughness: 0.3,
  });

  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 0.94;
  root.add(hips);

  // Pelvis belt + tactical pouches
  const pelvis = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.16, 0.12, 8, 12),
    undersuitMat
  );
  pelvis.rotation.z = Math.PI / 2;
  hips.add(pelvis);

  const torso = new THREE.Group();
  torso.position.y = 0.08;
  hips.add(torso);

  // Chest Plate Carrier + Spine
  const chestWidth = op.armorBuild === "heavy" ? 0.22 : 0.19;
  const chest = new THREE.Mesh(
    new THREE.CapsuleGeometry(chestWidth, 0.3, 10, 14),
    undersuitMat
  );
  chest.position.y = 0.25;
  torso.add(chest);

  const vest = new THREE.Mesh(
    new THREE.BoxGeometry(chestWidth * 2.05, 0.36, 0.26),
    armorMat
  );
  vest.position.y = 0.26;
  vest.castShadow = true;
  torso.add(vest);

  // Tactical Mag Pouches & Team Beacon Strip
  for (let i = -1; i <= 1; i++) {
    const pouch = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.11, 0.05),
      undersuitMat
    );
    pouch.position.set(i * 0.095, 0.18, -0.145);
    torso.add(pouch);
  }
  const chestBeacon = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.025, 0.28),
    teamMat
  );
  chestBeacon.position.set(0, 0.38, 0);
  torso.add(chestBeacon);

  // Backpack / Tactical Power Rig
  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.3, 0.13),
    armorMat
  );
  pack.position.set(0, 0.27, 0.17);
  torso.add(pack);

  // Head + Helmet + Operator Visor
  const head = new THREE.Group();
  head.position.y = 0.54;
  torso.add(head);

  const cranium = new THREE.Mesh(
    new THREE.SphereGeometry(0.135, 16, 16),
    armorMat
  );
  cranium.position.y = 0.11;
  cranium.castShadow = true;
  head.add(cranium);

  if (op.id === "specter") {
    // Quad-tube NVG visor
    for (const ox of [-0.055, -0.018, 0.018, 0.055]) {
      const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.06, 10),
        visorMat
      );
      tube.rotation.x = Math.PI / 2;
      tube.position.set(ox, 0.125, -0.135);
      head.add(tube);
    }
  } else {
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.21, 0.065, 0.06),
      visorMat
    );
    visor.position.set(0, 0.12, -0.115);
    head.add(visor);
  }

  // Arms
  const buildArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (chestWidth + 0.075), 0.42, 0);

    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(
        op.armorBuild === "heavy" ? 0.1 : 0.078,
        12,
        12
      ),
      armorMat
    );
    pivot.add(pauldron);

    const upperArm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.055, 0.22, 8, 10),
      undersuitMat
    );
    upperArm.position.y = -0.14;
    pivot.add(upperArm);

    const foreArm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.048, 0.22, 8, 10),
      armorMat
    );
    foreArm.position.set(0, -0.34, -0.08);
    foreArm.rotation.x = 0.55;
    pivot.add(foreArm);

    return pivot;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  torso.add(leftArm, rightArm);

  // Equipped 3D Weapon in Right Hand
  const weaponMount = new THREE.Group();
  weaponMount.position.set(-0.04, -0.36, -0.22);
  rightArm.add(weaponMount);

  const wpn = buildWeaponModel3D(weaponId, skinId);
  wpn.root.scale.setScalar(1.08);
  weaponMount.add(wpn.root);

  // Legs
  const buildLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.115, -0.04, 0);

    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.075, 0.34, 8, 12),
      undersuitMat
    );
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    pivot.add(thigh);

    const kneePad = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.1, 0.08),
      armorMat
    );
    kneePad.position.set(0, -0.42, -0.055);
    pivot.add(kneePad);

    const shin = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.062, 0.34, 8, 12),
      armorMat
    );
    shin.position.y = -0.62;
    shin.castShadow = true;
    pivot.add(shin);

    const boot = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.1, 0.24),
      undersuitMat
    );
    boot.position.set(0, -0.84, -0.04);
    pivot.add(boot);

    return pivot;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  hips.add(leftLeg, rightLeg);

  // Overhead Name & Health Bar
  const badge = createCallsignBadge(callsign, team, isBot);
  badge.group.position.set(0, 2.08, 0);
  root.add(badge.group);

  return {
    root,
    hips,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponMount,
    healthFillMesh: badge.healthFillMesh,
    equippedWeaponId: weaponId,
    walkPhase: Math.random() * Math.PI * 2,
    deathProgress: 0,
  };
}

export function animateOperatorCharacter(
  rig: OperatorRig3D,
  params: {
    speed: number;
    stance: string;
    pitch: number;
    health: number;
    dt: number;
    cameraPos: THREE.Vector3;
  }
) {
  const { speed, stance, pitch, health, dt } = params;
  const isDead = health <= 0 || stance === "dead";

  // Update health bar scale smoothly
  const hpFrac = Math.max(0.001, Math.min(1, health / 100));
  rig.healthFillMesh.scale.x = hpFrac;
  rig.healthFillMesh.position.x = -(1 - hpFrac) * 0.44;
  rig.healthFillMesh.parent!.visible = !isDead;

  if (isDead) {
    // Physics-inspired ragdoll collapse animation
    rig.deathProgress = Math.min(1, rig.deathProgress + dt * 3.8);
    const p = 1 - Math.pow(1 - rig.deathProgress, 3);
    rig.hips.position.y = THREE.MathUtils.lerp(0.94, 0.22, p);
    rig.hips.rotation.x = THREE.MathUtils.lerp(0, -Math.PI * 0.46, p);
    rig.hips.rotation.z = THREE.MathUtils.lerp(0, 0.28, p);
    rig.leftArm.rotation.z = THREE.MathUtils.lerp(0, 0.85, p);
    rig.rightArm.rotation.z = THREE.MathUtils.lerp(0, -0.75, p);
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(0, 0.35, p);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(0, -0.25, p);
    return;
  }

  rig.deathProgress = 0;
  rig.hips.rotation.z = THREE.MathUtils.lerp(rig.hips.rotation.z, 0, dt * 10);

  const isCrouch = stance === "crouch";
  const isSlide = stance === "slide";
  const targetHipY = isSlide ? 0.52 : isCrouch ? 0.66 : 0.94;
  rig.hips.position.y = THREE.MathUtils.lerp(
    rig.hips.position.y,
    targetHipY,
    dt * 12
  );

  // Natural stride cycle + idle breathing
  if (speed > 0.25 && !isSlide) {
    const cadence = stance === "sprint" ? 13.5 : 9.2;
    rig.walkPhase += dt * cadence;
    const stride = Math.min(0.68, speed * 0.085);
    rig.leftLeg.rotation.x = Math.sin(rig.walkPhase) * stride;
    rig.rightLeg.rotation.x = -Math.sin(rig.walkPhase) * stride;
    rig.hips.position.y += Math.abs(Math.cos(rig.walkPhase)) * 0.035;
  } else if (isSlide) {
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(
      rig.leftLeg.rotation.x,
      -0.85,
      dt * 12
    );
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(
      rig.rightLeg.rotation.x,
      0.45,
      dt * 12
    );
  } else {
    rig.walkPhase += dt * 2.1;
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(
      rig.leftLeg.rotation.x,
      isCrouch ? -0.45 : 0,
      dt * 10
    );
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(
      rig.rightLeg.rotation.x,
      isCrouch ? 0.45 : 0,
      dt * 10
    );
  }

  // Upper body lean + weapon ready posture
  const leanX = isSlide ? -0.35 : stance === "sprint" ? 0.18 : 0.05;
  rig.hips.rotation.x = THREE.MathUtils.lerp(rig.hips.rotation.x, leanX, dt * 10);

  const clampedPitch = Math.max(-0.85, Math.min(0.85, pitch));
  rig.head.rotation.x = THREE.MathUtils.lerp(
    rig.head.rotation.x,
    -clampedPitch * 0.7,
    dt * 14
  );

  // Arms aiming weapon forward smoothly
  const armAimX =
    stance === "sprint"
      ? 0.45 + Math.sin(rig.walkPhase) * 0.15
      : 0.92 - clampedPitch * 0.65;
  rig.rightArm.rotation.x = THREE.MathUtils.lerp(
    rig.rightArm.rotation.x,
    armAimX,
    dt * 14
  );
  rig.rightArm.rotation.z = THREE.MathUtils.lerp(
    rig.rightArm.rotation.z,
    0.08,
    dt * 10
  );
  rig.leftArm.rotation.x = THREE.MathUtils.lerp(
    rig.leftArm.rotation.x,
    armAimX + 0.12,
    dt * 14
  );
  rig.leftArm.rotation.y = THREE.MathUtils.lerp(
    rig.leftArm.rotation.y,
    -0.42,
    dt * 10
  );
  rig.leftArm.rotation.z = THREE.MathUtils.lerp(
    rig.leftArm.rotation.z,
    0,
    dt * 10
  );

  // Billboard health bar toward camera horizontally
  const badgeParent = rig.healthFillMesh.parent;
  if (badgeParent) {
    badgeParent.lookAt(
      params.cameraPos.x,
      badgeParent.getWorldPosition(new THREE.Vector3()).y,
      params.cameraPos.z
    );
  }
}

// ============================================================================
// 3D INTERACTIVE PRACTICE RANGE TARGETS (Bullseye Plates, Silhouettes, Armor)
// ============================================================================

let cachedBullseyeTex: THREE.CanvasTexture | null = null;
let cachedSilhouetteTex: THREE.CanvasTexture | null = null;
let cachedArmorTex: THREE.CanvasTexture | null = null;

function getBullseyeCanvasTexture(): THREE.CanvasTexture {
  if (cachedBullseyeTex) return cachedBullseyeTex;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = "#0F172A";
  ctx.fillRect(0, 0, 256, 256);

  const rings: Array<[number, string]> = [
    [122, "#E2E8F0"],
    [98, "#1E293B"],
    [74, "#00E5FF"],
    [48, "#0F172A"],
    [26, "#FF4655"],
    [10, "#FEF08A"],
  ];
  for (const [r, col] of rings) {
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  }

  // Crosshair ticks
  ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(128, 6);
  ctx.lineTo(128, 250);
  ctx.moveTo(6, 128);
  ctx.lineTo(250, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedBullseyeTex = tex;
  return tex;
}

function getTorsoTargetTexture(armored: boolean): THREE.CanvasTexture {
  if (armored && cachedArmorTex) return cachedArmorTex;
  if (!armored && cachedSilhouetteTex) return cachedSilhouetteTex;

  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = armored ? "#292524" : "#111827";
  ctx.fillRect(0, 0, 256, 320);

  // High-visibility tactical border
  ctx.strokeStyle = armored ? "#F59E0B" : "#00E5FF";
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 304);

  if (armored) {
    // Diagonal hazard armor chevrons
    ctx.fillStyle = "rgba(245, 158, 11, 0.22)";
    for (let y = -120; y < 320; y += 44) {
      ctx.beginPath();
      ctx.moveTo(12, y);
      ctx.lineTo(244, y + 80);
      ctx.lineTo(244, y + 100);
      ctx.lineTo(12, y + 20);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Scoring Zone Rings on Chest
  const cx = 128;
  const cy = 148;
  const zones: Array<[number, string]> = [
    [82, "rgba(226, 232, 240, 0.22)"],
    [56, armored ? "rgba(245, 158, 11, 0.55)" : "rgba(0, 229, 255, 0.45)"],
    [30, "#FF4655"],
    [11, "#FEF08A"],
  ];
  for (const [r, col] of zones) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (armored) cachedArmorTex = tex;
  else cachedSilhouetteTex = tex;
  return tex;
}

export interface PracticeTargetRig3D {
  root: THREE.Group;
  hinge: THREE.Group;
  badgeGroup: THREE.Group;
  healthFillMesh: THREE.Mesh;
  kind: "bullseye_disc" | "tactical_silhouette" | "armored_heavy";
  bullseyeY: number;
  bullseyeRadius: number;
  hingeAngle: number;
  recoilOsc: number;
}

export function buildPracticeTarget3D(
  kind: "bullseye_disc" | "tactical_silhouette" | "armored_heavy",
  label: string
): PracticeTargetRig3D {
  const root = new THREE.Group();

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: "#1E293B",
    metalness: 0.82,
    roughness: 0.3,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: "#94A3B8",
    metalness: 0.9,
    roughness: 0.2,
  });
  const glowColor =
    kind === "armored_heavy"
      ? "#F59E0B"
      : kind === "bullseye_disc"
        ? "#FF4655"
        : "#00E5FF";
  const ledMat = new THREE.MeshBasicMaterial({ color: glowColor });

  // Motorized Floor Rail Base
  const basePlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.1, 0.58),
    darkSteelMat
  );
  basePlate.position.y = 0.05;
  basePlate.castShadow = true;
  basePlate.receiveShadow = true;
  root.add(basePlate);

  const ledFront = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.03, 0.6),
    ledMat
  );
  ledFront.position.y = 0.08;
  root.add(ledFront);

  // Mechanical Knockdown Hinge
  const hinge = new THREE.Group();
  hinge.position.y = 0.11;
  root.add(hinge);

  const axle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.62, 12),
    chromeMat
  );
  axle.rotation.z = Math.PI / 2;
  hinge.add(axle);

  let bullseyeY = 1.26;
  let bullseyeRadius = 0.24;

  if (kind === "bullseye_disc") {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.96, 0.07),
      darkSteelMat
    );
    post.position.y = 0.48;
    post.castShadow = true;
    hinge.add(post);

    const bullMat = new THREE.MeshStandardMaterial({
      map: getBullseyeCanvasTexture(),
      roughness: 0.35,
      metalness: 0.25,
    });
    // Cylinder facing along Z axis
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.06, 28),
      [chromeMat, bullMat, bullMat]
    );
    disc.rotation.x = Math.PI / 2;
    disc.position.y = 1.15;
    disc.castShadow = true;
    hinge.add(disc);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.022, 10, 28),
      ledMat
    );
    rim.position.y = 1.15;
    hinge.add(rim);

    bullseyeY = 1.26; // 0.11 hinge + 1.15 disc
    bullseyeRadius = 0.21;
  } else {
    const isArmored = kind === "armored_heavy";
    // Dual Steel Uprights
    for (const sx of [-0.22, 0.22]) {
      const strut = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.78, 0.06),
        darkSteelMat
      );
      strut.position.set(sx, 0.36, 0);
      hinge.add(strut);
    }

    const torsoFaceMat = new THREE.MeshStandardMaterial({
      map: getTorsoTargetTexture(isArmored),
      roughness: isArmored ? 0.28 : 0.42,
      metalness: isArmored ? 0.72 : 0.3,
    });

    const torsoPlate = new THREE.Mesh(
      new THREE.BoxGeometry(
        isArmored ? 0.74 : 0.64,
        0.78,
        isArmored ? 0.11 : 0.065
      ),
      [
        darkSteelMat,
        darkSteelMat,
        darkSteelMat,
        darkSteelMat,
        torsoFaceMat,
        torsoFaceMat,
      ]
    );
    torsoPlate.position.y = 0.92;
    torsoPlate.castShadow = true;
    hinge.add(torsoPlate);

    if (isArmored) {
      // Shoulder Pauldron Plates on Heavy Armored Target
      for (const sx of [-0.41, 0.41]) {
        const pauldron = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.34, 0.14),
          new THREE.MeshStandardMaterial({
            color: "#D97706",
            metalness: 0.85,
            roughness: 0.22,
          })
        );
        pauldron.position.set(sx, 1.08, 0);
        hinge.add(pauldron);
      }
    }

    // Neck Stem + Circular Headshot Bullseye Plate
    const neck = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.16, 0.05),
      chromeMat
    );
    neck.position.y = 1.36;
    hinge.add(neck);

    const headBullMat = new THREE.MeshStandardMaterial({
      map: getBullseyeCanvasTexture(),
      roughness: 0.32,
      metalness: 0.25,
    });
    const headDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.055, 24),
      [chromeMat, headBullMat, headBullMat]
    );
    headDisc.rotation.x = Math.PI / 2;
    headDisc.position.y = 1.56;
    headDisc.castShadow = true;
    hinge.add(headDisc);

    const headRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.215, 0.015, 8, 24),
      ledMat
    );
    headRim.position.y = 1.56;
    hinge.add(headRim);

    bullseyeY = 1.67; // 0.11 hinge + 1.56 head disc
    bullseyeRadius = 0.22;
  }

  // Overhead Range Label & HP Bar
  const badge = createCallsignBadge(
    label,
    kind === "armored_heavy" ? "solo" : "bravo",
    false
  );
  badge.group.position.set(0, kind === "bullseye_disc" ? 1.92 : 2.15, 0);
  root.add(badge.group);

  return {
    root,
    hinge,
    badgeGroup: badge.group,
    healthFillMesh: badge.healthFillMesh,
    kind,
    bullseyeY,
    bullseyeRadius,
    hingeAngle: 0,
    recoilOsc: 0,
  };
}

export function animatePracticeTarget3D(
  rig: PracticeTargetRig3D,
  params: {
    hp: number;
    maxHp: number;
    knockedDown: boolean;
    dt: number;
    cameraPos: THREE.Vector3;
  }
) {
  const { hp, maxHp, knockedDown, dt, cameraPos } = params;
  const frac = Math.max(0.001, Math.min(1, hp / Math.max(1, maxHp)));
  rig.healthFillMesh.scale.x = frac;
  rig.healthFillMesh.position.x = -(1 - frac) * 0.44;
  rig.badgeGroup.visible = !knockedDown;

  // Hinge knockdown (-86 deg backward) vs upright pop-up with hit shudder
  const targetAngle = knockedDown ? -Math.PI * 0.48 : 0;
  rig.hingeAngle = THREE.MathUtils.lerp(
    rig.hingeAngle,
    targetAngle,
    Math.min(1, dt * (knockedDown ? 16 : 11))
  );

  rig.recoilOsc = THREE.MathUtils.lerp(rig.recoilOsc, 0, Math.min(1, dt * 14));
  rig.hinge.rotation.x = rig.hingeAngle - rig.recoilOsc;

  rig.badgeGroup.lookAt(
    cameraPos.x,
    rig.badgeGroup.getWorldPosition(new THREE.Vector3()).y,
    cameraPos.z
  );
}
