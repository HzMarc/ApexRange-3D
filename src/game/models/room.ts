import * as THREE from 'three';
import { MapThemeId } from '../../types/game';
import { createFloorTileTexture, createWallPanelTexture } from '../textures';

export interface RoomThemeAtmosphere {
  bgHex: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyIntensity: number;
  rimIntensity: number;
}

export interface RoomBuildResult {
  group: THREE.Group;
  applyTheme: (theme: MapThemeId) => RoomThemeAtmosphere;
  dispose: () => void;
}

export const ROOM_BOUNDS = {
  minX: -7.1,
  maxX: 7.1,
  minZ: -3.2,
  maxZ: 5.4,
};

export function getThemeAtmosphere(theme: MapThemeId): RoomThemeAtmosphere {
  if (theme === 'tactical_dark') {
    return {
      bgHex: 0x0f172a,
      hemiSky: 0x94a3b8,
      hemiGround: 0x1e293b,
      hemiIntensity: 0.58,
      keyIntensity: 0.95,
      rimIntensity: 0.72,
    };
  }
  if (theme === 'grid_blueprint') {
    return {
      bgHex: 0x1e293b,
      hemiSky: 0xcbd5e1,
      hemiGround: 0x1e293b,
      hemiIntensity: 0.68,
      keyIntensity: 1.05,
      rimIntensity: 0.65,
    };
  }
  return {
    bgHex: 0xdce1e8,
    hemiSky: 0xf8fafc,
    hemiGround: 0x94a3b8,
    hemiIntensity: 0.9,
    keyIntensity: 1.35,
    rimIntensity: 0.55,
  };
}

export function buildShootingRoom(
  maxAnisotropy: number,
  initialTheme: MapThemeId = 'studio',
): RoomBuildResult {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  let currentTheme: MapThemeId = initialTheme;
  let floorTex = createFloorTileTexture(maxAnisotropy, initialTheme);
  let wallTex = createWallPanelTexture(maxAnisotropy, initialTheme);

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.72,
      metalness: 0.05,
    }),
  );
  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const targetWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc9cfd8,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );
  const trimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      roughness: 0.55,
      metalness: 0.25,
    }),
  );
  const pilasterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8dde5,
      roughness: 0.6,
      metalness: 0.12,
    }),
  );
  const ceilingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe3e7ed,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const lightPanelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf8fafc,
      emissiveIntensity: 0.75,
      roughness: 0.25,
    }),
  );

  const W = 16;
  const D = 24;
  const H = 5.4;
  const centerZ = -5.5;

  const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(W, D)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, centerZ);
  floor.receiveShadow = true;
  group.add(floor);

  const ceiling = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(W, D)), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, H, centerZ);
  group.add(ceiling);

  const panelGeo = trackGeo(new THREE.BoxGeometry(2.2, 0.06, 3.6));
  for (let ix = -1; ix <= 1; ix++) {
    for (let iz = 0; iz < 3; iz++) {
      const panel = new THREE.Mesh(panelGeo, lightPanelMat);
      panel.position.set(ix * 4.4, H - 0.03, 1.5 - iz * 7.0);
      group.add(panel);
    }
  }

  const frontWall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(W, H)), targetWallMat);
  frontWall.position.set(0, H / 2, centerZ - D / 2);
  frontWall.receiveShadow = true;
  group.add(frontWall);

  const backWall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(W, H)), wallMat);
  backWall.rotation.y = Math.PI;
  backWall.position.set(0, H / 2, centerZ + D / 2);
  backWall.receiveShadow = true;
  group.add(backWall);

  const leftWall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(D, H)), wallMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-W / 2, H / 2, centerZ);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(D, H)), wallMat);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(W / 2, H / 2, centerZ);
  rightWall.receiveShadow = true;
  group.add(rightWall);

  const pilasterGeo = trackGeo(new THREE.BoxGeometry(0.28, H, 0.52));
  for (let iz = -15; iz <= 4; iz += 4.8) {
    const pL = new THREE.Mesh(pilasterGeo, pilasterMat);
    pL.position.set(-W / 2 + 0.14, H / 2, iz);
    pL.receiveShadow = true;
    pL.castShadow = true;
    group.add(pL);

    const pR = new THREE.Mesh(pilasterGeo, pilasterMat);
    pR.position.set(W / 2 - 0.14, H / 2, iz);
    pR.receiveShadow = true;
    pR.castShadow = true;
    group.add(pR);
  }

  const sideBaseGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.22, D));
  const baseL = new THREE.Mesh(sideBaseGeo, trimMat);
  baseL.position.set(-W / 2 + 0.03, 0.11, centerZ);
  group.add(baseL);
  const baseR = new THREE.Mesh(sideBaseGeo, trimMat);
  baseR.position.set(W / 2 - 0.03, 0.11, centerZ);
  group.add(baseR);

  // Subtle architectural firing line marker
  const lineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.45,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const firingLine = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(W - 1.2, 0.08)),
    lineMat,
  );
  firingLine.rotation.x = -Math.PI / 2;
  firingLine.position.set(0, 0.015, -3.7);
  group.add(firingLine);

  const laneMarkerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  [-7.5, -11.5, -15.5].forEach((mz) => {
    const marker = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(W - 2.0, 0.05)),
      laneMarkerMat,
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(0, 0.012, mz);
    group.add(marker);
  });

  // Clean minimalist side safety rails
  const railPostGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.04, 0.88, 16));
  const railBarGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 3.6, 16));
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.85,
      roughness: 0.25,
    }),
  );
  [-6.8, -3.2, 3.2, 6.8].forEach((px) => {
    const post = new THREE.Mesh(railPostGeo, steelMat);
    post.position.set(px, 0.44, -3.7);
    post.castShadow = true;
    group.add(post);
  });
  [-5.0, 5.0].forEach((bx) => {
    const bar = new THREE.Mesh(railBarGeo, steelMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(bx, 0.86, -3.7);
    bar.castShadow = true;
    group.add(bar);
  });

  const applyThemeColors = (theme: MapThemeId) => {
    if (theme === 'tactical_dark') {
      targetWallMat.color.setHex(0x131b29);
      trimMat.color.setHex(0x0f172a);
      pilasterMat.color.setHex(0x1e293b);
      ceilingMat.color.setHex(0x0f172a);
      lightPanelMat.color.setHex(0x94a3b8);
      lightPanelMat.emissive.setHex(0x64748b);
      lightPanelMat.emissiveIntensity = 0.45;
      laneMarkerMat.color.setHex(0x334155);
      frontWall.material = targetWallMat;
    } else if (theme === 'grid_blueprint') {
      targetWallMat.color.setHex(0x1f2d40);
      trimMat.color.setHex(0x1e293b);
      pilasterMat.color.setHex(0x28384f);
      ceilingMat.color.setHex(0x162030);
      lightPanelMat.color.setHex(0xcbd5e1);
      lightPanelMat.emissive.setHex(0x94a3b8);
      lightPanelMat.emissiveIntensity = 0.55;
      laneMarkerMat.color.setHex(0x47658c);
      frontWall.material = wallMat;
    } else {
      targetWallMat.color.setHex(0xc9cfd8);
      trimMat.color.setHex(0x4b5563);
      pilasterMat.color.setHex(0xd8dde5);
      ceilingMat.color.setHex(0xe3e7ed);
      lightPanelMat.color.setHex(0xffffff);
      lightPanelMat.emissive.setHex(0xf8fafc);
      lightPanelMat.emissiveIntensity = 0.75;
      laneMarkerMat.color.setHex(0x94a3b8);
      frontWall.material = targetWallMat;
    }
  };

  applyThemeColors(initialTheme);

  return {
    group,
    applyTheme: (theme: MapThemeId) => {
      if (theme !== currentTheme) {
        currentTheme = theme;
        const oldFloor = floorTex;
        const oldWall = wallTex;
        floorTex = createFloorTileTexture(maxAnisotropy, theme);
        wallTex = createWallPanelTexture(maxAnisotropy, theme);
        floorMat.map = floorTex;
        wallMat.map = wallTex;
        floorMat.needsUpdate = true;
        wallMat.needsUpdate = true;
        oldFloor.dispose();
        oldWall.dispose();
      }
      applyThemeColors(theme);
      return getThemeAtmosphere(theme);
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      floorTex.dispose();
      wallTex.dispose();
    },
  };
}
