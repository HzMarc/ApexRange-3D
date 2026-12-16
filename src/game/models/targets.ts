import * as THREE from 'three';
import { TargetColorId } from '../../types/game';
import { getTargetColorSpec } from '../sensitivity';

export interface SilhouetteTargetRig {
  group: THREE.Group;
  headMesh: THREE.Mesh;
  bodyMesh: THREE.Mesh;
  setHealth: (hp: number, maxHp: number) => void;
  setTargetColor: (colorId: TargetColorId) => void;
  setBodyFlash: (intensity: number) => void;
  dispose: () => void;
}

/**
 * Rounded-cylinder body + spherical head silhouette target with separate hitboxes.
 */
export function createSilhouetteTarget(
  headRadius: number,
  isSoftwareGl: boolean,
  targetColor: TargetColorId = 'orange',
): SilhouetteTargetRig {
  const group = new THREE.Group();
  const colorSpec = getTargetColorSpec(targetColor);

  // Rounded-edge cylinder body via LatheGeometry profile
  const bodyRadius = headRadius * 1.18;
  const bodyHeight = headRadius * 3.15;
  const bevel = Math.min(bodyRadius * 0.32, bodyHeight * 0.22);

  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(bodyRadius - bevel, 0),
    new THREE.Vector2(bodyRadius - bevel * 0.3, bevel * 0.28),
    new THREE.Vector2(bodyRadius, bevel),
    new THREE.Vector2(bodyRadius, bodyHeight - bevel),
    new THREE.Vector2(bodyRadius - bevel * 0.3, bodyHeight - bevel * 0.28),
    new THREE.Vector2(bodyRadius - bevel, bodyHeight),
    new THREE.Vector2(0, bodyHeight),
  ];

  const bodyGeo = new THREE.LatheGeometry(profile, 24);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: 0xf97316,
    emissiveIntensity: 0,
    roughness: 0.56,
    metalness: 0.16,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = !isSoftwareGl;
  bodyMesh.receiveShadow = true;
  bodyMesh.userData = { hitZone: 'body' };
  group.add(bodyMesh);

  // Chest accent band & collar (non-interfering secondary silhouette)
  const chestBandGeo = new THREE.CylinderGeometry(
    bodyRadius * 1.015,
    bodyRadius * 1.015,
    bodyHeight * 0.12,
    24,
  );
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.42,
    metalness: 0.35,
  });
  const chestBand = new THREE.Mesh(chestBandGeo, accentMat);
  chestBand.position.y = bodyHeight * 0.62;
  chestBand.userData = { hitZone: 'body' };
  group.add(chestBand);

  const neckGeo = new THREE.CylinderGeometry(
    headRadius * 0.34,
    headRadius * 0.42,
    headRadius * 0.42,
    16,
  );
  const neckMesh = new THREE.Mesh(neckGeo, accentMat);
  neckMesh.position.y = bodyHeight + headRadius * 0.18;
  neckMesh.userData = { hitZone: 'body' };
  group.add(neckMesh);

  // Spherical Head hitbox on top
  const headGeo = new THREE.SphereGeometry(headRadius, 24, 24);
  const headMat = new THREE.MeshStandardMaterial({
    color: colorSpec.colorNum,
    emissive: colorSpec.emissiveNum,
    emissiveIntensity: 0.28,
    roughness: 0.3,
    metalness: 0.08,
  });
  const headMesh = new THREE.Mesh(headGeo, headMat);
  headMesh.position.y = bodyHeight + headRadius * 0.34 + headRadius * 0.92;
  headMesh.castShadow = !isSoftwareGl;
  headMesh.receiveShadow = true;
  headMesh.userData = { hitZone: 'head' };
  group.add(headMesh);

  // Floating Health Bar (visible only after a body hit; ignored by raycaster)
  const barWidth = Math.max(0.55, headRadius * 3.1);
  const barHeight = Math.max(0.075, headRadius * 0.38);
  const barGroup = new THREE.Group();
  barGroup.position.y = headMesh.position.y + headRadius + barHeight * 2.3;
  barGroup.visible = false;

  const borderGeo = new THREE.PlaneGeometry(barWidth + 0.04, barHeight + 0.04);
  const borderMat = new THREE.MeshBasicMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
  });
  const borderMesh = new THREE.Mesh(borderGeo, borderMat);
  borderMesh.raycast = () => {};
  barGroup.add(borderMesh);

  const trackGeo = new THREE.PlaneGeometry(barWidth, barHeight);
  const trackMat = new THREE.MeshBasicMaterial({
    color: 0x334155,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });
  const trackMesh = new THREE.Mesh(trackGeo, trackMat);
  trackMesh.position.z = 0.004;
  trackMesh.raycast = () => {};
  barGroup.add(trackMesh);

  const fillGeo = new THREE.PlaneGeometry(barWidth, barHeight);
  const fillMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    side: THREE.DoubleSide,
  });
  const fillMesh = new THREE.Mesh(fillGeo, fillMat);
  fillMesh.position.z = 0.008;
  fillMesh.raycast = () => {};
  barGroup.add(fillMesh);

  group.add(barGroup);

  return {
    group,
    headMesh,
    bodyMesh,
    setHealth: (hp: number, maxHp: number) => {
      const ratio = THREE.MathUtils.clamp(hp / Math.max(1, maxHp), 0, 1);
      if (ratio >= 1 || ratio <= 0) {
        barGroup.visible = false;
        return;
      }
      barGroup.visible = true;
      fillMesh.scale.x = ratio;
      fillMesh.position.x = -(barWidth * (1 - ratio)) * 0.5;
      fillMat.color.setHex(ratio <= 0.35 ? 0xef4444 : 0xf59e0b);
    },
    setTargetColor: (colorId: TargetColorId) => {
      const next = getTargetColorSpec(colorId);
      headMat.color.setHex(next.colorNum);
      headMat.emissive.setHex(next.emissiveNum);
    },
    setBodyFlash: (intensity: number) => {
      bodyMat.emissiveIntensity = Math.max(0, intensity);
    },
    dispose: () => {
      bodyGeo.dispose();
      bodyMat.dispose();
      chestBandGeo.dispose();
      neckGeo.dispose();
      accentMat.dispose();
      headGeo.dispose();
      headMat.dispose();
      borderGeo.dispose();
      borderMat.dispose();
      trackGeo.dispose();
      trackMat.dispose();
      fillGeo.dispose();
      fillMat.dispose();
    },
  };
}

export interface WalkingPersonRig {
  group: THREE.Group;
  headMesh: THREE.Mesh;
  headMat: THREE.MeshStandardMaterial;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  bodyPivot: THREE.Group;
  setHeadHighlight: (active: boolean) => void;
  setTargetColor: (colorId: TargetColorId) => void;
  animateWalk: (walkPhase: number, walkSpeedBlend: number, dt: number) => void;
  dispose: () => void;
}

/**
 * Grounded (y=0) articulated humanoid figure for Person Head-Tracking mode.
 * Walking gait swings legs and opposite arms; head is the active tracking hitbox.
 */
export function createWalkingPersonTarget(
  headRadiusScale: number,
  isSoftwareGl: boolean,
  targetColor: TargetColorId = 'orange',
): WalkingPersonRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);
  let activeColorSpec = getTargetColorSpec(targetColor);

  const scale = THREE.MathUtils.clamp(headRadiusScale / 0.24, 0.72, 1.32);

  const clothMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.8,
    metalness: 0.05,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.75,
    metalness: 0.06,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.62,
    metalness: 0.18,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.48,
    metalness: 0.22,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd6a686,
    roughness: 0.58,
    metalness: 0.02,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: activeColorSpec.colorNum,
    emissive: activeColorSpec.emissiveNum,
    emissiveIntensity: 0.28,
    roughness: 0.28,
    metalness: 0.1,
  });

  // Dimensions grounded at y = 0
  const hipHeight = 0.86 * scale;
  const legLen = 0.78 * scale;
  const torsoHeight = 0.56 * scale;
  const shoulderY = hipHeight + torsoHeight - 0.06 * scale;

  // Pelvis / Belt
  const pelvisGeo = new THREE.CylinderGeometry(0.16 * scale, 0.15 * scale, 0.14 * scale, 16);
  const pelvis = new THREE.Mesh(pelvisGeo, bootMat);
  pelvis.position.y = hipHeight;
  pelvis.castShadow = !isSoftwareGl;
  pelvis.userData = { hitZone: 'body' };
  bodyPivot.add(pelvis);

  // Torso (rounded capsule-like silhouette)
  const torsoGeo = new THREE.CapsuleGeometry(0.175 * scale, torsoHeight * 0.55, 8, 16);
  const torso = new THREE.Mesh(torsoGeo, clothMat);
  torso.position.y = hipHeight + torsoHeight * 0.52;
  torso.scale.set(1.12, 1.0, 0.72);
  torso.castShadow = !isSoftwareGl;
  torso.userData = { hitZone: 'body' };
  bodyPivot.add(torso);

  // Tactical Vest plate
  const vestGeo = new THREE.BoxGeometry(0.32 * scale, 0.34 * scale, 0.22 * scale);
  const vest = new THREE.Mesh(vestGeo, vestMat);
  vest.position.y = hipHeight + torsoHeight * 0.58;
  vest.castShadow = !isSoftwareGl;
  vest.userData = { hitZone: 'body' };
  bodyPivot.add(vest);

  // Neck
  const neckGeo = new THREE.CylinderGeometry(0.055 * scale, 0.065 * scale, 0.1 * scale, 12);
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.y = hipHeight + torsoHeight + 0.04 * scale;
  neck.userData = { hitZone: 'body' };
  bodyPivot.add(neck);

  // Head (Tracking hitbox sphere)
  const headRadius = 0.145 * scale;
  const headGeo = new THREE.SphereGeometry(headRadius, 24, 24);
  const headMesh = new THREE.Mesh(headGeo, headMat);
  headMesh.position.y = hipHeight + torsoHeight + 0.08 * scale + headRadius;
  headMesh.castShadow = !isSoftwareGl;
  headMesh.userData = { hitZone: 'head' };
  bodyPivot.add(headMesh);

  // Subtle visor rim on front (+Z) of head so walking direction reads clearly
  const visorGeo = new THREE.BoxGeometry(headRadius * 1.25, headRadius * 0.32, headRadius * 0.45);
  const visor = new THREE.Mesh(visorGeo, bootMat);
  visor.position.set(0, headRadius * 0.1, headRadius * 0.78);
  visor.userData = { hitZone: 'head' };
  headMesh.add(visor);

  // Legs
  const legGeo = new THREE.CapsuleGeometry(0.072 * scale, legLen * 0.72, 6, 12);
  const bootGeo = new THREE.BoxGeometry(0.11 * scale, 0.09 * scale, 0.21 * scale);

  const createLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.105 * scale, hipHeight, 0);

    const legMesh = new THREE.Mesh(legGeo, pantsMat);
    legMesh.position.y = -legLen * 0.5;
    legMesh.castShadow = !isSoftwareGl;
    legMesh.userData = { hitZone: 'body' };
    pivot.add(legMesh);

    const boot = new THREE.Mesh(bootGeo, bootMat);
    boot.position.set(0, -hipHeight + 0.045 * scale, 0.04 * scale);
    boot.castShadow = !isSoftwareGl;
    boot.userData = { hitZone: 'body' };
    pivot.add(boot);

    bodyPivot.add(pivot);
    return pivot;
  };

  const leftLegPivot = createLeg(-1);
  const rightLegPivot = createLeg(1);

  // Arms
  const armLen = 0.48 * scale;
  const armGeo = new THREE.CapsuleGeometry(0.052 * scale, armLen * 0.72, 6, 12);
  const handGeo = new THREE.SphereGeometry(0.052 * scale, 10, 10);

  const createArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.245 * scale, shoulderY, 0);

    const armMesh = new THREE.Mesh(armGeo, clothMat);
    armMesh.position.y = -armLen * 0.48;
    armMesh.castShadow = !isSoftwareGl;
    armMesh.userData = { hitZone: 'body' };
    pivot.add(armMesh);

    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -armLen * 0.96;
    hand.userData = { hitZone: 'body' };
    pivot.add(hand);

    bodyPivot.add(pivot);
    return pivot;
  };

  const leftArmPivot = createArm(-1);
  const rightArmPivot = createArm(1);

  return {
    group,
    headMesh,
    headMat,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    bodyPivot,
    setHeadHighlight: (active: boolean) => {
      headMat.emissive.setHex(
        active ? activeColorSpec.activeEmissiveNum : activeColorSpec.emissiveNum,
      );
      headMat.emissiveIntensity = active ? 0.92 : 0.28;
      headMat.color.setHex(
        active ? activeColorSpec.activeHexNum : activeColorSpec.colorNum,
      );
    },
    setTargetColor: (colorId: TargetColorId) => {
      activeColorSpec = getTargetColorSpec(colorId);
      headMat.color.setHex(activeColorSpec.colorNum);
      headMat.emissive.setHex(activeColorSpec.emissiveNum);
    },
    animateWalk: (walkPhase: number, walkSpeedBlend: number, dt: number) => {
      const swing = Math.sin(walkPhase) * 0.56 * walkSpeedBlend;
      const bob = Math.abs(Math.sin(walkPhase)) * 0.032 * walkSpeedBlend;

      leftLegPivot.rotation.x = THREE.MathUtils.damp(leftLegPivot.rotation.x, swing, 14, dt);
      rightLegPivot.rotation.x = THREE.MathUtils.damp(rightLegPivot.rotation.x, -swing, 14, dt);

      leftArmPivot.rotation.x = THREE.MathUtils.damp(leftArmPivot.rotation.x, -swing * 0.85, 14, dt);
      rightArmPivot.rotation.x = THREE.MathUtils.damp(rightArmPivot.rotation.x, swing * 0.85, 14, dt);

      bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, bob, 16, dt);
    },
    dispose: () => {
      pelvisGeo.dispose();
      torsoGeo.dispose();
      vestGeo.dispose();
      neckGeo.dispose();
      headGeo.dispose();
      visorGeo.dispose();
      legGeo.dispose();
      bootGeo.dispose();
      armGeo.dispose();
      handGeo.dispose();
      clothMat.dispose();
      pantsMat.dispose();
      vestMat.dispose();
      bootMat.dispose();
      skinMat.dispose();
      headMat.dispose();
    },
  };
}
