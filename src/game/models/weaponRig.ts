import * as THREE from 'three';
import { WeaponId } from '../../types/game';
import {
  createBrushedSteelBumpMap,
  createGloveFabricBumpMap,
  createGripStipplingBumpMap,
  createRealisticSkinTextures,
  createWalnutGrainTexture,
} from '../textures';
import { WEAPONS } from '../weapons';

export interface WeaponRigController {
  root: THREE.Group;
  setWeapon: (id: WeaponId) => void;
  triggerFire: (weaponId: WeaponId) => void;
  triggerReload: (weaponId: WeaponId) => void;
  update: (
    dt: number,
    moveSpeedRatio: number,
    lookDeltaX: number,
    lookDeltaY: number,
    elapsed: number,
    isAds: boolean,
    reloadProgress: number,
    isReloading: boolean,
  ) => void;
  dispose: () => void;
}

/**
 * Generates a continuous, smooth, parallel-transported organic lofted mesh
 * (zero blocky boxes, zero cylinder/sphere seams).
 */
function buildLoftedGeometry(
  curve: THREE.CatmullRomCurve3,
  slices: number,
  radialSegs: number,
  profileFn: (
    t: number,
    theta: number,
  ) => { rx: number; ry: number; offsetX?: number; offsetY?: number },
  tStart = 0,
  tEnd = 1,
  capEnds = true,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const upHint = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const prevTangent = new THREE.Vector3();
  const rotQuat = new THREE.Quaternion();

  // Initialize parallel transport frame
  curve.getTangent(tStart, tangent).normalize();
  if (Math.abs(tangent.dot(upHint)) > 0.92) {
    upHint.set(1, 0, 0);
  }
  binormal.crossVectors(tangent, upHint).normalize();
  normal.crossVectors(binormal, tangent).normalize();
  prevTangent.copy(tangent);

  const ringCols = radialSegs + 1;
  const centerPt = new THREE.Vector3();
  const vertexPt = new THREE.Vector3();

  for (let i = 0; i <= slices; i++) {
    const u = i / slices;
    const t = THREE.MathUtils.lerp(tStart, tEnd, u);
    curve.getPoint(t, centerPt);
    curve.getTangent(t, tangent).normalize();

    rotQuat.setFromUnitVectors(prevTangent, tangent);
    normal.applyQuaternion(rotQuat).normalize();
    binormal.crossVectors(tangent, normal).normalize();
    prevTangent.copy(tangent);

    for (let j = 0; j <= radialSegs; j++) {
      const v = j / radialSegs;
      const theta = v * Math.PI * 2;
      const prof = profileFn(u, theta);
      const localX = Math.cos(theta) * prof.rx + (prof.offsetX ?? 0);
      const localY = Math.sin(theta) * prof.ry + (prof.offsetY ?? 0);

      vertexPt
        .copy(centerPt)
        .addScaledVector(binormal, localX)
        .addScaledVector(normal, localY);

      positions.push(vertexPt.x, vertexPt.y, vertexPt.z);
      uvs.push(v, u);
    }
  }

  for (let i = 0; i < slices; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * ringCols + j;
      const b = (i + 1) * ringCols + j;
      const c = (i + 1) * ringCols + (j + 1);
      const d = i * ringCols + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  if (capEnds) {
    const startCenterIdx = positions.length / 3;
    const p0 = curve.getPoint(tStart);
    positions.push(p0.x, p0.y, p0.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(startCenterIdx, j + 1, j);
    }

    const endCenterIdx = positions.length / 3;
    const p1 = curve.getPoint(tEnd);
    positions.push(p1.x, p1.y, p1.z);
    uvs.push(0.5, 1);
    const lastRing = slices * ringCols;
    for (let j = 0; j < radialSegs; j++) {
      indices.push(endCenterIdx, lastRing + j, lastRing + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a seamless organic finger with anatomical joint swells,
 * fleshy fingertip pad, and dorsal fingernail.
 */
function buildOrganicFinger(
  points: [number, number, number][],
  baseRadius: number,
  skinMat: THREE.Material,
  nailMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const vecs = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(vecs);

  const fingerGeo = trackGeo(
    buildLoftedGeometry(curve, 24, 16, (u, theta) => {
      // Anatomical taper + knuckle/phalanx swells + rounded organic tip
      let scale = 1.0 - 0.24 * u;
      // Slight flare at MCP web (u=0)
      scale += 0.14 * Math.exp(-u * 12);
      // PIP & DIP knuckle creases
      scale += 0.08 * Math.exp(-Math.pow((u - 0.36) * 10, 2));
      scale += 0.06 * Math.exp(-Math.pow((u - 0.68) * 11, 2));
      // Fleshy fingertip pad on underside (sin(theta) < 0)
      const padBulge =
        Math.sin(theta) < 0 ? 0.12 * Math.exp(-Math.pow((u - 0.86) * 10, 2)) : 0;
      // Smooth dome closure at tip
      if (u > 0.91) {
        const tipU = (u - 0.91) / 0.09;
        scale *= Math.sqrt(Math.max(0.02, 1 - tipU * tipU));
      }

      const r = baseRadius * (scale + padBulge);
      return { rx: r * 1.04, ry: r * 0.92 };
    }),
  );

  const fingerMesh = new THREE.Mesh(fingerGeo, skinMat);
  fingerMesh.castShadow = true;
  group.add(fingerMesh);

  // Subtle curved fingernail at the distal dorsal tip
  const tipPos = curve.getPoint(0.89);
  const tipTan = curve.getTangent(0.89).normalize();
  const nailGeo = trackGeo(
    new THREE.SphereGeometry(baseRadius * 0.68, 10, 8, 0, Math.PI, 0, Math.PI * 0.55),
  );
  nailGeo.scale(0.85, 0.35, 1.3);
  const nail = new THREE.Mesh(nailGeo, nailMat);
  nail.position.copy(tipPos);
  nail.position.y += baseRadius * 0.58;
  nail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tipTan);
  group.add(nail);

  return group;
}

/**
 * Builds an anatomical forearm -> wrist -> palm -> knuckle arch as ONE seamless mesh,
 * plus a fitted second-skin tactical sleeve/fingerless glove wrap.
 */
function buildAnatomicalArmAndHand(
  spinePoints: [number, number, number][],
  sideSign: 1 | -1, // 1 = right hand, -1 = left hand
  skinMat: THREE.Material,
  sleeveMat: THREE.Material,
  gloveMat: THREE.Material,
  knuckleCarbonMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(
    spinePoints.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
  );

  // 1. Continuous Anatomical Skin Mesh (wrist -> palm -> knuckle arch)
  const handSkinGeo = trackGeo(
    buildLoftedGeometry(
      curve,
      28,
      26,
      (u, theta) => {
        // u=0..0.28: distal forearm/wrist, u=0.28..0.88: palm, u=0.88..1.0: knuckle arch cap
        let rx = THREE.MathUtils.lerp(0.032, 0.044, THREE.MathUtils.smoothstep(u, 0.1, 0.72));
        let ry = THREE.MathUtils.lerp(0.025, 0.019, THREE.MathUtils.smoothstep(u, 0.05, 0.8));

        // Thumb-side thenar eminence bulge (towards inner side)
        const innerFactor = Math.max(0, -sideSign * Math.cos(theta));
        const thenar =
          innerFactor * 0.011 * Math.exp(-Math.pow((u - 0.54) * 4.5, 2));

        // Dorsal arch & slight palmar hollowing
        const dorsalWave =
          Math.sin(theta) > 0
            ? 0.0025 * Math.sin(4 * theta) * THREE.MathUtils.smoothstep(u, 0.65, 0.95)
            : -0.0025 * Math.exp(-Math.pow((u - 0.62) * 4.0, 2));

        // Smooth rounded closure at the finger-web knuckle ridge
        if (u > 0.88) {
          const cap = (u - 0.88) / 0.12;
          const mult = Math.sqrt(Math.max(0.04, 1 - cap * cap));
          rx *= mult;
          ry *= mult;
        }

        return {
          rx: rx + thenar,
          ry: Math.max(0.004, ry + dorsalWave),
          offsetX: sideSign * -0.002 * Math.exp(-Math.pow((u - 0.55) * 4, 2)),
        };
      },
      0.34,
      1.0,
    ),
  );
  const handMesh = new THREE.Mesh(handSkinGeo, skinMat);
  handMesh.castShadow = true;
  group.add(handMesh);

  // 2. Muscular Tapered Tactical Sleeve (upper forearm -> wrist cuff)
  const sleeveGeo = trackGeo(
    buildLoftedGeometry(
      curve,
      22,
      24,
      (u, theta) => {
        const rx = THREE.MathUtils.lerp(0.058, 0.036, THREE.MathUtils.smoothstep(u, 0.0, 1.0));
        const ry = THREE.MathUtils.lerp(0.052, 0.029, THREE.MathUtils.smoothstep(u, 0.0, 1.0));
        // Subtle fabric fold ripple near cuff
        const fold = 0.0014 * Math.sin(u * 26 + Math.cos(theta) * 2);
        return { rx: rx + fold, ry: ry + fold };
      },
      0.0,
      0.43,
    ),
  );
  const sleeveMesh = new THREE.Mesh(sleeveGeo, sleeveMat);
  sleeveMesh.castShadow = true;
  group.add(sleeveMesh);

  // 3. Second-Skin Fingerless Tactical Glove Wrap (wrist cuff -> palm -> knuckles)
  const gloveWrapGeo = trackGeo(
    buildLoftedGeometry(
      curve,
      20,
      24,
      (u, theta) => {
        let rx =
          THREE.MathUtils.lerp(0.035, 0.047, THREE.MathUtils.smoothstep(u, 0.05, 0.85)) +
          0.0022;
        let ry =
          THREE.MathUtils.lerp(0.028, 0.0215, THREE.MathUtils.smoothstep(u, 0.05, 0.85)) +
          0.0022;
        const innerFactor = Math.max(0, -sideSign * Math.cos(theta));
        rx += innerFactor * 0.009 * Math.exp(-Math.pow((u - 0.55) * 3.5, 2));

        // Molded knuckle armor swell on the dorsal side near u=0.88
        const dorsalArmor =
          Math.sin(theta) > 0.2
            ? 0.0055 * Math.exp(-Math.pow((u - 0.88) * 9, 2))
            : 0;
        return { rx, ry: ry + dorsalArmor };
      },
      0.41,
      0.86,
    ),
  );
  const gloveWrap = new THREE.Mesh(gloveWrapGeo, gloveMat);
  gloveWrap.castShadow = true;
  group.add(gloveWrap);

  // Molded Carbon Knuckle Guard contoured across the dorsal knuckle crest
  const knucklePt = curve.getPoint(0.84);
  const knuckleTan = curve.getTangent(0.84).normalize();
  const guardGeo = trackGeo(new THREE.CapsuleGeometry(0.011, 0.052, 8, 14));
  guardGeo.scale(1, 1, 0.62);
  const guard = new THREE.Mesh(guardGeo, knuckleCarbonMat);
  guard.position.copy(knucklePt);
  guard.position.y += 0.018;
  guard.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), knuckleTan);
  guard.rotateZ(Math.PI / 2);
  guard.rotateX(0.35);
  group.add(guard);

  return group;
}

function makeDetailedMagazine(
  height: number,
  width: number,
  depth: number,
  curvedAngle: number,
  bodyMat: THREE.Material,
  padMat: THREE.Material,
  brassMat: THREE.Material,
  copperMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.Group {
  const mag = new THREE.Group();

  const bodyShape = new THREE.Shape();
  const hw = depth / 2;
  bodyShape.moveTo(-hw, 0);
  bodyShape.lineTo(hw, 0);
  bodyShape.lineTo(hw - 0.002, height);
  bodyShape.lineTo(-hw + 0.002, height);
  bodyShape.closePath();

  const bodyGeo = trackGeo(
    new THREE.ExtrudeGeometry(bodyShape, {
      depth: width,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.0018,
      bevelSegments: 2,
    }),
  );
  bodyGeo.translate(0, 0, -width / 2);
  bodyGeo.rotateY(Math.PI / 2);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.rotation.x = curvedAngle;
  mag.add(bodyMesh);

  const padGeo = trackGeo(new THREE.BoxGeometry(width + 0.006, 0.014, depth + 0.008));
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.set(0, -0.005, 0);
  mag.add(pad);

  const caseGeo = trackGeo(new THREE.CylinderGeometry(0.0044, 0.0044, 0.018, 12));
  caseGeo.rotateX(Math.PI / 2);
  const shell = new THREE.Mesh(caseGeo, brassMat);
  shell.position.set(0, height + 0.004, -0.002);
  mag.add(shell);

  const bulletGeo = trackGeo(new THREE.SphereGeometry(0.0043, 10, 10));
  bulletGeo.scale(1, 1, 1.55);
  const bullet = new THREE.Mesh(bulletGeo, copperMat);
  bullet.position.set(0, height + 0.004, -0.013);
  mag.add(bullet);

  return mag;
}

export function buildWeaponRig(): WeaponRigController {
  const root = new THREE.Group();
  const weaponPivot = new THREE.Group();
  root.add(weaponPivot);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // --- Procedural Realistic Textures ---
  const stippleBump = createGripStipplingBumpMap();
  const brushedBump = createBrushedSteelBumpMap();
  const gloveBump = createGloveFabricBumpMap();
  const walnutTex = createWalnutGrainTexture();
  const skinTextures = createRealisticSkinTextures();
  textures.push(
    stippleBump,
    brushedBump,
    gloveBump,
    walnutTex,
    skinTextures.map,
    skinTextures.bumpMap,
  );

  // --- Organic & Weapon PBR Materials ---
  const sleeveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2c3440,
      bumpMap: gloveBump,
      bumpScale: 0.0045,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const gloveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b2028,
      bumpMap: gloveBump,
      bumpScale: 0.0035,
      roughness: 0.72,
      metalness: 0.08,
    }),
  );
  const knuckleArmorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x11151c,
      roughness: 0.34,
      metalness: 0.5,
    }),
  );
  const skinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: skinTextures.map,
      bumpMap: skinTextures.bumpMap,
      bumpScale: 0.0028,
      roughness: 0.56,
      metalness: 0.0,
      sheen: 0.35,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0xffb899),
    }),
  );
  const nailMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe6c3b3,
      roughness: 0.25,
      clearcoat: 0.65,
      clearcoatRoughness: 0.2,
    }),
  );
  const polymerStippleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e232b,
      bumpMap: stippleBump,
      bumpScale: 0.0045,
      roughness: 0.72,
      metalness: 0.08,
    }),
  );
  const polymerSmoothMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x252b35,
      roughness: 0.52,
      metalness: 0.14,
    }),
  );
  const gunmetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x323946,
      bumpMap: brushedBump,
      bumpScale: 0.0018,
      roughness: 0.26,
      metalness: 0.88,
    }),
  );
  const brushedChromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd0d7e2,
      bumpMap: brushedBump,
      bumpScale: 0.0012,
      roughness: 0.17,
      metalness: 0.94,
    }),
  );
  const walnutMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: walnutTex,
      roughness: 0.62,
      metalness: 0.04,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4a942,
      roughness: 0.24,
      metalness: 0.9,
    }),
  );
  const copperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb86b35,
      roughness: 0.28,
      metalness: 0.85,
    }),
  );
  const opticGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
    }),
  );
  const sightGreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    }),
  );
  const sightRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 2.0,
      roughness: 0.15,
    }),
  );

  const hipPos = new THREE.Vector3(0.20, -0.21, -0.43);
  const adsPos = new THREE.Vector3(0.0, -0.105, -0.34);
  weaponPivot.position.copy(hipPos);

  // =========================================================================
  // SEAMLESS ORGANIC FIRST-PERSON ARMS & ANATOMICAL HANDS
  // =========================================================================
  const handsGroup = new THREE.Group();
  weaponPivot.add(handsGroup);

  // --- RIGHT HAND & FOREARM (Trigger Hand) ---
  const rightArmHand = buildAnatomicalArmAndHand(
    [
      [0.145, -0.27, 0.36],
      [0.092, -0.175, 0.22],
      [0.048, -0.095, 0.10],
      [0.029, -0.056, 0.044],
      [0.025, -0.044, -0.002],
    ],
    1,
    skinMat,
    sleeveMat,
    gloveMat,
    knuckleArmorMat,
    trackGeo,
  );
  handsGroup.add(rightArmHand);

  // Right Organic Fingers wrapping snugly around the grip
  handsGroup.add(
    buildOrganicFinger(
      [
        [0.026, -0.042, 0.002],
        [0.028, -0.044, -0.024],
        [0.006, -0.046, -0.034],
        [-0.015, -0.046, -0.022],
      ],
      0.0085,
      skinMat,
      nailMat,
      trackGeo,
    ),
  );
  handsGroup.add(
    buildOrganicFinger(
      [
        [0.025, -0.062, 0.006],
        [0.026, -0.064, -0.018],
        [0.005, -0.066, -0.028],
        [-0.014, -0.066, -0.016],
      ],
      0.008,
      skinMat,
      nailMat,
      trackGeo,
    ),
  );
  handsGroup.add(
    buildOrganicFinger(
      [
        [0.023, -0.08, 0.01],
        [0.023, -0.082, -0.012],
        [0.004, -0.084, -0.021],
        [-0.012, -0.084, -0.01],
      ],
      0.0074,
      skinMat,
      nailMat,
      trackGeo,
    ),
  );

  // Right Trigger Index Finger (articulated smoothly into trigger guard)
  const triggerFingerPivot = new THREE.Group();
  triggerFingerPivot.position.set(0.027, -0.024, 0.012);
  handsGroup.add(triggerFingerPivot);

  triggerFingerPivot.add(
    buildOrganicFinger(
      [
        [0, 0, 0],
        [0.005, -0.001, -0.024],
        [-0.013, -0.002, -0.042],
        [-0.027, -0.003, -0.034],
      ],
      0.0078,
      skinMat,
      nailMat,
      trackGeo,
    ),
  );

  // Right Thumb curving organically along left side of frame
  handsGroup.add(
    buildOrganicFinger(
      [
        [0.002, -0.034, 0.044],
        [-0.021, -0.024, 0.032],
        [-0.024, -0.017, 0.006],
      ],
      0.0094,
      skinMat,
      nailMat,
      trackGeo,
    ),
  );

  // --- LEFT SUPPORT HAND & FOREARM ---
  const leftHandGroup = new THREE.Group();
  handsGroup.add(leftHandGroup);

  const leftArmHand = buildAnatomicalArmAndHand(
    [
      [-0.24, -0.29, 0.31],
      [-0.145, -0.185, 0.19],
      [-0.064, -0.10, 0.085],
      [-0.036, -0.068, 0.035],
      [-0.032, -0.056, -0.004],
    ],
    -1,
    skinMat,
    sleeveMat,
    gloveMat,
    knuckleArmorMat,
    trackGeo,
  );
  leftHandGroup.add(leftArmHand);

  // Left Support Fingers cupping under/over the right hand
  leftHandGroup.add(
    buildOrganicFinger(
      [
        [-0.034, -0.05, 0.004],
        [-0.027, -0.05, -0.024],
        [-0.003, -0.052, -0.037],
        [0.018, -0.052, -0.026],
      ],
      0.0082,
      skinMat,
      nailMat,
      trackGeo,
    ),
  );
  leftHandGroup.add(
    buildOrganicFinger(
      [
        [-0.034, -0.07, 0.008],
        [-0.025, -0.07, -0.018],
        [-0.001, -0.072, -0.03],
        [0.018, -0.072, -0.018],
      ],
      0.0078,
      skinMat,
      nailMat,
      trackGeo,
    ),
  );
  leftHandGroup.add(
    buildOrganicFinger(
      [
        [-0.03, -0.088, 0.012],
        [-0.019, -0.088, -0.01],
        [0.001, -0.09, -0.021],
        [0.015, -0.09, -0.01],
      ],
      0.0072,
      skinMat,
      nailMat,
      trackGeo,
    ),
  );
  leftHandGroup.add(
    buildOrganicFinger(
      [
        [-0.026, -0.04, 0.022],
        [-0.024, -0.028, -0.002],
        [-0.02, -0.022, -0.028],
      ],
      0.009,
      skinMat,
      nailMat,
      trackGeo,
    ),
  );

  // =========================================================================
  // WEAPON 1: PISTOLA TÁCTICA P-09 (Sculpted Frame, Serrated Slide & Removable Mag)
  // =========================================================================
  const pistolGroup = new THREE.Group();
  weaponPivot.add(pistolGroup);

  const pFrameShape = new THREE.Shape();
  pFrameShape.moveTo(-0.044, 0.01);
  pFrameShape.bezierCurveTo(-0.02, 0.014, 0.08, 0.014, 0.146, 0.012);
  pFrameShape.lineTo(0.146, -0.012);
  pFrameShape.lineTo(0.056, -0.012);
  pFrameShape.lineTo(0.054, -0.036);
  pFrameShape.bezierCurveTo(0.04, -0.038, 0.018, -0.038, 0.008, -0.028);
  pFrameShape.bezierCurveTo(0.01, -0.055, 0.002, -0.075, -0.006, -0.104);
  pFrameShape.lineTo(-0.05, -0.108);
  pFrameShape.bezierCurveTo(-0.044, -0.065, -0.032, -0.025, -0.044, 0.01);

  const pFrameGeo = trackGeo(
    new THREE.ExtrudeGeometry(pFrameShape, {
      depth: 0.026,
      bevelEnabled: true,
      bevelThickness: 0.0035,
      bevelSize: 0.003,
      bevelSegments: 3,
      curveSegments: 20,
    }),
  );
  pFrameGeo.translate(0, 0, -0.013);
  pFrameGeo.rotateY(-Math.PI / 2);
  const pFrame = new THREE.Mesh(pFrameGeo, polymerStippleMat);
  pFrame.position.set(0, 0.0, -0.03);
  pFrame.castShadow = true;
  pistolGroup.add(pFrame);

  const railSlotGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.004, 0.007));
  for (let rz = -0.115; rz >= -0.165; rz -= 0.014) {
    const slot = new THREE.Mesh(railSlotGeo, polymerSmoothMat);
    slot.position.set(0, -0.014, rz);
    pistolGroup.add(slot);
  }

  const pistolMagGroup = makeDetailedMagazine(
    0.105,
    0.021,
    0.032,
    0.2,
    gunmetalMat,
    polymerSmoothMat,
    brassMat,
    copperMat,
    trackGeo,
  );
  pistolMagGroup.position.set(0, -0.105, 0.004);
  pistolGroup.add(pistolMagGroup);

  const pistolSlideGroup = new THREE.Group();
  pistolSlideGroup.position.set(0, 0.025, -0.056);
  pistolGroup.add(pistolSlideGroup);

  const slideCross = new THREE.Shape();
  slideCross.moveTo(-0.0155, -0.014);
  slideCross.lineTo(0.0155, -0.014);
  slideCross.lineTo(0.0155, 0.008);
  slideCross.lineTo(0.011, 0.017);
  slideCross.lineTo(-0.011, 0.017);
  slideCross.lineTo(-0.0155, 0.008);
  slideCross.closePath();

  const slideExtrude = trackGeo(
    new THREE.ExtrudeGeometry(slideCross, {
      depth: 0.214,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.0015,
      bevelSegments: 2,
    }),
  );
  slideExtrude.translate(0, 0, -0.107);
  const slideMesh = new THREE.Mesh(slideExtrude, gunmetalMat);
  slideMesh.castShadow = true;
  pistolSlideGroup.add(slideMesh);

  const serrationGeo = trackGeo(new THREE.BoxGeometry(0.0335, 0.018, 0.0032));
  for (let i = 0; i < 6; i++) {
    const rearSer = new THREE.Mesh(serrationGeo, polymerSmoothMat);
    rearSer.position.set(0, 0.001, 0.068 + i * 0.0065);
    rearSer.rotation.x = 0.2;
    pistolSlideGroup.add(rearSer);
  }
  for (let i = 0; i < 4; i++) {
    const frontSer = new THREE.Mesh(serrationGeo, polymerSmoothMat);
    frontSer.position.set(0, 0.001, -0.072 - i * 0.0065);
    frontSer.rotation.x = 0.2;
    pistolSlideGroup.add(frontSer);
  }

  const chamberHood = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.022, 0.013, 0.04)),
    brushedChromeMat,
  );
  chamberHood.position.set(0.006, 0.01, -0.012);
  pistolSlideGroup.add(chamberHood);

  const rearSightBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.022, 0.008, 0.011)),
    polymerSmoothMat,
  );
  rearSightBase.position.set(0, 0.02, 0.095);
  pistolSlideGroup.add(rearSightBase);

  [-0.007, 0.007].forEach((sx) => {
    const post = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.006, 0.007, 0.01)),
      polymerSmoothMat,
    );
    post.position.set(sx, 0.025, 0.095);
    pistolSlideGroup.add(post);

    const vial = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.0018, 8, 8)),
      sightGreenMat,
    );
    vial.position.set(sx, 0.026, 0.101);
    pistolSlideGroup.add(vial);
  });

  const frontPost = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.0042, 0.009, 0.012)),
    polymerSmoothMat,
  );
  frontPost.position.set(0, 0.022, -0.097);
  pistolSlideGroup.add(frontPost);

  const frontVial = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.0021, 8, 8)),
    sightRedMat,
  );
  frontVial.position.set(0, 0.024, -0.091);
  pistolSlideGroup.add(frontVial);

  const barrelCrownProfile = [
    new THREE.Vector2(0.0048, 0.0),
    new THREE.Vector2(0.0076, 0.002),
    new THREE.Vector2(0.0076, 0.19),
  ];
  const pBarrelGeo = trackGeo(new THREE.LatheGeometry(barrelCrownProfile, 20));
  pBarrelGeo.rotateX(Math.PI / 2);
  const pBarrel = new THREE.Mesh(pBarrelGeo, brushedChromeMat);
  pBarrel.position.set(0, 0.023, -0.17);
  pistolGroup.add(pBarrel);

  const pTrigger = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.011, 0.0025, 8, 12, Math.PI * 0.65)),
    brushedChromeMat,
  );
  pTrigger.rotation.y = Math.PI / 2;
  pTrigger.rotation.z = -0.5;
  pTrigger.position.set(0, -0.013, -0.022);
  pistolGroup.add(pTrigger);

  // =========================================================================
  // WEAPON 2: REVÓLVER .357 TITAN
  // =========================================================================
  const revolverGroup = new THREE.Group();
  revolverGroup.visible = false;
  weaponPivot.add(revolverGroup);

  const revGripShape = new THREE.Shape();
  revGripShape.moveTo(-0.012, 0.008);
  revGripShape.lineTo(0.018, 0.004);
  revGripShape.bezierCurveTo(0.022, -0.035, 0.014, -0.075, 0.004, -0.105);
  revGripShape.lineTo(-0.044, -0.102);
  revGripShape.bezierCurveTo(-0.032, -0.06, -0.024, -0.02, -0.012, 0.008);

  const revGripGeo = trackGeo(
    new THREE.ExtrudeGeometry(revGripShape, {
      depth: 0.026,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.004,
      bevelSegments: 4,
      curveSegments: 18,
    }),
  );
  revGripGeo.translate(0, 0, -0.013);
  revGripGeo.rotateY(-Math.PI / 2);
  const revGrip = new THREE.Mesh(revGripGeo, walnutMat);
  revGrip.position.set(0, -0.008, 0.015);
  revolverGroup.add(revGrip);

  const revFrameShape = new THREE.Shape();
  revFrameShape.moveTo(-0.025, 0.032);
  revFrameShape.lineTo(0.075, 0.032);
  revFrameShape.lineTo(0.075, -0.018);
  revFrameShape.lineTo(0.01, -0.026);
  revFrameShape.lineTo(-0.025, -0.012);
  revFrameShape.closePath();

  const revFrameGeo = trackGeo(
    new THREE.ExtrudeGeometry(revFrameShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.0025,
      bevelSegments: 3,
    }),
  );
  revFrameGeo.translate(0, 0, -0.012);
  revFrameGeo.rotateY(-Math.PI / 2);
  const revFrame = new THREE.Mesh(revFrameGeo, brushedChromeMat);
  revFrame.position.set(0, 0.008, -0.01);
  revolverGroup.add(revFrame);

  const cylinderSwingPivot = new THREE.Group();
  cylinderSwingPivot.position.set(-0.016, -0.006, -0.044);
  revolverGroup.add(cylinderSwingPivot);

  const cylinderGroup = new THREE.Group();
  cylinderGroup.position.set(0.016, 0.022, 0);
  cylinderSwingPivot.add(cylinderGroup);

  const cylCore = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0235, 0.0235, 0.049, 24)),
    gunmetalMat,
  );
  cylCore.rotation.x = Math.PI / 2;
  cylinderGroup.add(cylCore);

  const cartridgeGeo = trackGeo(new THREE.CylinderGeometry(0.0046, 0.0048, 0.051, 10));
  cartridgeGeo.rotateX(Math.PI / 2);
  const rimGeo = trackGeo(new THREE.CylinderGeometry(0.0056, 0.0056, 0.003, 10));
  rimGeo.rotateX(Math.PI / 2);
  const fluteCutGeo = trackGeo(new THREE.CylinderGeometry(0.0052, 0.0052, 0.036, 10));
  fluteCutGeo.rotateX(Math.PI / 2);

  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const cx = Math.cos(ang) * 0.0145;
    const cy = Math.sin(ang) * 0.0145;

    const cart = new THREE.Mesh(cartridgeGeo, brassMat);
    cart.position.set(cx, cy, 0.001);
    cylinderGroup.add(cart);

    const rim = new THREE.Mesh(rimGeo, brassMat);
    rim.position.set(cx, cy, 0.025);
    cylinderGroup.add(rim);

    const fluteAng = ang + Math.PI / 6;
    const flute = new THREE.Mesh(fluteCutGeo, brushedChromeMat);
    flute.position.set(Math.cos(fluteAng) * 0.021, Math.sin(fluteAng) * 0.021, -0.002);
    cylinderGroup.add(flute);
  }

  const revBarrel = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.195, 20)),
    brushedChromeMat,
  );
  revBarrel.rotation.x = Math.PI / 2;
  revBarrel.position.set(0, 0.024, -0.172);
  revolverGroup.add(revBarrel);

  const revUnderlug = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.016, 0.019, 0.188)),
    brushedChromeMat,
  );
  revUnderlug.position.set(0, 0.009, -0.17);
  revolverGroup.add(revUnderlug);

  const revTopRib = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.012, 0.005, 0.192)),
    brushedChromeMat,
  );
  revTopRib.position.set(0, 0.04, -0.172);
  revolverGroup.add(revTopRib);

  for (let rz = -0.105; rz >= -0.235; rz -= 0.032) {
    const ribPost = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.009, 0.007, 0.012)),
      gunmetalMat,
    );
    ribPost.position.set(0, 0.035, rz);
    revolverGroup.add(ribPost);
  }

  const revFrontSight = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.004, 0.009, 0.014)),
    sightRedMat,
  );
  revFrontSight.position.set(0, 0.046, -0.258);
  revolverGroup.add(revFrontSight);

  const hammerPivot = new THREE.Group();
  hammerPivot.position.set(0, 0.024, 0.025);
  revolverGroup.add(hammerPivot);
  const revHammer = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.007, 0.022, 0.016)),
    gunmetalMat,
  );
  revHammer.position.set(0, 0.01, 0.006);
  revHammer.rotation.x = -0.4;
  hammerPivot.add(revHammer);

  // =========================================================================
  // WEAPON 3: SUBFUSIL COMPACTO VX-9
  // =========================================================================
  const smgGroup = new THREE.Group();
  smgGroup.visible = false;
  weaponPivot.add(smgGroup);

  const smgRecGeo = trackGeo(
    new THREE.ExtrudeGeometry(
      (() => {
        const s = new THREE.Shape();
        s.moveTo(-0.02, -0.024);
        s.lineTo(0.02, -0.024);
        s.lineTo(0.022, 0.015);
        s.lineTo(0.016, 0.034);
        s.lineTo(-0.016, 0.034);
        s.lineTo(-0.022, 0.015);
        s.closePath();
        return s;
      })(),
      {
        depth: 0.28,
        bevelEnabled: true,
        bevelThickness: 0.0025,
        bevelSize: 0.002,
        bevelSegments: 3,
      },
    ),
  );
  smgRecGeo.translate(0, 0, -0.25);
  const smgReceiver = new THREE.Mesh(smgRecGeo, polymerSmoothMat);
  smgGroup.add(smgReceiver);

  const smgGrip = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.017, 0.02, 0.1, 16)),
    polymerStippleMat,
  );
  smgGrip.position.set(0, -0.058, 0.0);
  smgGrip.rotation.x = -0.22;
  smgGroup.add(smgGrip);

  const smgForegrip = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.014, 0.017, 0.088, 16)),
    polymerStippleMat,
  );
  smgForegrip.position.set(0, -0.052, -0.175);
  smgForegrip.rotation.x = 0.12;
  smgGroup.add(smgForegrip);

  const smgMagGroup = makeDetailedMagazine(
    0.155,
    0.022,
    0.034,
    0.12,
    polymerSmoothMat,
    knuckleArmorMat,
    brassMat,
    copperMat,
    trackGeo,
  );
  smgMagGroup.position.set(0, -0.155, -0.092);
  smgGroup.add(smgMagGroup);

  const smgBolt = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.044, 0.01, 0.024)),
    brushedChromeMat,
  );
  smgBolt.position.set(-0.004, 0.022, -0.075);
  smgGroup.add(smgBolt);

  for (let pz = -0.01; pz >= -0.23; pz -= 0.014) {
    const slot = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.024, 0.006, 0.008)),
      gunmetalMat,
    );
    slot.position.set(0, 0.039, pz);
    smgGroup.add(slot);
  }

  const supProfile = [
    new THREE.Vector2(0.008, 0.0),
    new THREE.Vector2(0.019, 0.005),
    new THREE.Vector2(0.019, 0.05),
    new THREE.Vector2(0.0175, 0.055),
    new THREE.Vector2(0.019, 0.06),
    new THREE.Vector2(0.019, 0.145),
    new THREE.Vector2(0.011, 0.155),
    new THREE.Vector2(0.006, 0.155),
  ];
  const supGeo = trackGeo(new THREE.LatheGeometry(supProfile, 24));
  supGeo.rotateX(-Math.PI / 2);
  const smgSuppressor = new THREE.Mesh(supGeo, gunmetalMat);
  smgSuppressor.position.set(0, 0.012, -0.25);
  smgGroup.add(smgSuppressor);

  const opticMount = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.032, 0.01, 0.055)),
    gunmetalMat,
  );
  opticMount.position.set(0, 0.045, -0.065);
  smgGroup.add(opticMount);

  const opticHood = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.016, 0.0035, 8, 18, Math.PI)),
    gunmetalMat,
  );
  opticHood.position.set(0, 0.055, -0.065);
  smgGroup.add(opticHood);

  const opticLens = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.026, 0.02)),
    opticGlassMat,
  );
  opticLens.position.set(0, 0.06, -0.065);
  smgGroup.add(opticLens);

  const opticReticle = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.0016, 8, 8)),
    sightRedMat,
  );
  opticReticle.position.set(0, 0.06, -0.065);
  smgGroup.add(opticReticle);

  // =========================================================================
  // MUZZLE FLASH & DYNAMIC FLASH LIGHT
  // =========================================================================
  const flashMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const flashGroup = new THREE.Group();
  weaponPivot.add(flashGroup);

  const flashCone = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.034, 0.105, 8)),
    flashMat,
  );
  flashCone.rotation.x = -Math.PI / 2;
  flashCone.position.z = -0.04;
  flashGroup.add(flashCone);

  const flashCore = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.025, 0)),
    flashMat,
  );
  flashGroup.add(flashCore);

  const muzzleLight = new THREE.PointLight(0xffaa44, 0, 3.2, 2);
  flashGroup.add(muzzleLight);

  // =========================================================================
  // KINEMATICS, ADS, RECOIL & RELOAD ANIMATION STATE
  // =========================================================================
  let currentWeapon: WeaponId = 'pistol';
  let recoilZ = 0;
  let recoilY = 0;
  let recoilPitch = 0;
  let recoilRoll = 0;
  let slideOffset = 0;
  let triggerPull = 0;
  let flashTimer = 0;
  let swayX = 0;
  let swayY = 0;
  let adsBlend = 0;
  let targetCylinderAngle = 0;
  let cylinderAngle = 0;
  let hammerAngle = 0;

  const setWeapon = (id: WeaponId): void => {
    currentWeapon = id;
    pistolGroup.visible = id === 'pistol';
    revolverGroup.visible = id === 'revolver';
    smgGroup.visible = id === 'smg';

    if (id === 'smg') {
      leftHandGroup.position.set(0.012, 0.014, -0.16);
      flashGroup.position.set(0, 0.012, -0.41);
    } else if (id === 'revolver') {
      leftHandGroup.position.set(0, 0, 0);
      flashGroup.position.set(0, 0.024, -0.275);
    } else {
      leftHandGroup.position.set(0, 0, 0);
      flashGroup.position.set(0, 0.024, -0.18);
    }

    recoilY = -0.06;
    recoilPitch = -0.15;
  };

  setWeapon('pistol');

  const triggerFire = (weaponId: WeaponId): void => {
    const spec = WEAPONS[weaponId];
    const adsScale = 1 - adsBlend * 0.35;
    recoilZ = Math.min(recoilZ + spec.recoilKickZ * adsScale, spec.recoilKickZ * 1.8);
    recoilY = Math.min(recoilY + spec.recoilKickY * adsScale, spec.recoilKickY * 1.8);
    recoilPitch = Math.min(
      recoilPitch + spec.recoilPitch * adsScale,
      spec.recoilPitch * 1.9,
    );
    recoilRoll = (Math.random() - 0.5) * 2 * spec.recoilRollJitter * adsScale;
    slideOffset = spec.slideTravel;
    triggerPull = 0.44;
    flashTimer = 0.048;
    flashGroup.rotation.z = Math.random() * Math.PI * 2;
    if (weaponId === 'revolver') {
      targetCylinderAngle += Math.PI / 3;
      hammerAngle = 0.65;
    }
  };

  const triggerReload = (weaponId: WeaponId): void => {
    recoilPitch = 0.12;
    if (weaponId === 'pistol' || weaponId === 'smg') {
      slideOffset = WEAPONS[weaponId].slideTravel * 0.85;
    }
  };

  const update = (
    dt: number,
    moveSpeedRatio: number,
    lookDeltaX: number,
    lookDeltaY: number,
    elapsed: number,
    isAds: boolean,
    reloadProgress: number,
    isReloading: boolean,
  ): void => {
    const spec = WEAPONS[currentWeapon];
    const k = spec.recoverySpeed;

    adsBlend = THREE.MathUtils.damp(adsBlend, isAds && !isReloading ? 1 : 0, 14, dt);

    recoilZ = THREE.MathUtils.damp(recoilZ, 0, k, dt);
    recoilY = THREE.MathUtils.damp(recoilY, 0, k, dt);
    recoilPitch = THREE.MathUtils.damp(recoilPitch, 0, k * 0.9, dt);
    recoilRoll = THREE.MathUtils.damp(recoilRoll, 0, k * 1.1, dt);
    slideOffset = THREE.MathUtils.damp(slideOffset, 0, 26, dt);
    triggerPull = THREE.MathUtils.damp(triggerPull, 0, 24, dt);
    cylinderAngle = THREE.MathUtils.damp(cylinderAngle, targetCylinderAngle, 22, dt);
    hammerAngle = THREE.MathUtils.damp(hammerAngle, 0, 18, dt);

    const swayScale = 1 - adsBlend * 0.68;
    swayX = THREE.MathUtils.damp(
      swayX,
      THREE.MathUtils.clamp(-lookDeltaX * 0.0022 * swayScale, -0.025, 0.025),
      14,
      dt,
    );
    swayY = THREE.MathUtils.damp(
      swayY,
      THREE.MathUtils.clamp(lookDeltaY * 0.0022 * swayScale, -0.025, 0.025),
      14,
      dt,
    );

    const breathY = Math.sin(elapsed * 2.1) * 0.002 * swayScale;
    const breathX = Math.cos(elapsed * 1.05) * 0.0013 * swayScale;
    const bobAmp = moveSpeedRatio * 0.01 * swayScale;
    const bobX = Math.cos(elapsed * 8.5) * bobAmp;
    const bobY = Math.abs(Math.sin(elapsed * 8.5)) * bobAmp * 0.85;

    let reloadWeaponPitch = 0;
    let reloadWeaponRoll = 0;
    let reloadWeaponY = 0;
    let magDrop = 0;
    let leftHandDropY = 0;
    let cylinderSwing = 0;

    if (isReloading) {
      const p = reloadProgress;
      const tiltEnv = Math.sin(Math.min(1, p) * Math.PI);
      reloadWeaponPitch = tiltEnv * 0.24;
      reloadWeaponRoll = tiltEnv * 0.42;
      reloadWeaponY = -tiltEnv * 0.035;

      if (currentWeapon === 'revolver') {
        const swingEnv =
          p < 0.15
            ? p / 0.15
            : p > 0.82
              ? Math.max(0, (1 - p) / 0.18)
              : 1;
        cylinderSwing = swingEnv * -0.95;
        leftHandDropY = -Math.sin(p * Math.PI) * 0.1;
      } else {
        if (p < 0.45) {
          magDrop = Math.min(1, p / 0.35);
        } else if (p < 0.85) {
          magDrop = 1 - (p - 0.45) / 0.4;
        } else {
          magDrop = 0;
        }
        leftHandDropY = -magDrop * 0.18;

        if (p >= 0.84 && p <= 0.96) {
          const rackPhase = Math.sin(((p - 0.84) / 0.12) * Math.PI);
          slideOffset = Math.max(slideOffset, spec.slideTravel * rackPhase);
        }
      }
    }

    const baseX = THREE.MathUtils.lerp(hipPos.x, adsPos.x, adsBlend);
    const baseY = THREE.MathUtils.lerp(hipPos.y, adsPos.y, adsBlend);
    const baseZ = THREE.MathUtils.lerp(hipPos.z, adsPos.z, adsBlend);

    weaponPivot.position.set(
      baseX + swayX + breathX + bobX,
      baseY + swayY + breathY - bobY + recoilY + reloadWeaponY,
      baseZ + recoilZ,
    );
    weaponPivot.rotation.set(
      recoilPitch + swayY * 1.3 + reloadWeaponPitch,
      swayX * 1.1,
      recoilRoll + reloadWeaponRoll,
    );

    pistolSlideGroup.position.z = -0.056 + slideOffset;
    pistolMagGroup.position.y = -0.105 - magDrop * 0.24;
    pistolMagGroup.rotation.x = magDrop * 0.22;

    smgMagGroup.position.y = -0.155 - magDrop * 0.26;
    smgBolt.position.z = -0.075 + slideOffset;

    leftHandGroup.position.y = leftHandDropY;
    if (currentWeapon === 'smg') {
      leftHandGroup.position.z = -0.16 + magDrop * 0.07;
    }

    pTrigger.rotation.z = -0.5 - triggerPull * 0.6;
    triggerFingerPivot.rotation.x = -triggerPull * 0.65;

    cylinderSwingPivot.rotation.z = cylinderSwing;
    cylinderGroup.rotation.z = cylinderAngle;
    hammerPivot.rotation.x = -hammerAngle;

    if (flashTimer > 0) {
      flashTimer = Math.max(0, flashTimer - dt);
      const alpha = flashTimer / 0.048;
      flashMat.opacity = alpha * (currentWeapon === 'smg' ? 0.4 : 0.9);
      muzzleLight.intensity = alpha * (currentWeapon === 'revolver' ? 3.2 : 2.0);
    } else {
      flashMat.opacity = 0;
      muzzleLight.intensity = 0;
    }
  };

  return {
    root,
    setWeapon,
    triggerFire,
    triggerReload,
    update,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
