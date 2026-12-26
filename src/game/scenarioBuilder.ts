import * as THREE from 'three';
import type { MissionConfig } from '../types/game';
import { createCrateTexture, createGroundTexture } from './textures';

export interface ScenarioBuildResult {
  group: THREE.Group;
  occluders: THREE.Object3D[];
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

export function buildMissionScenario(
  mission: MissionConfig,
  maxAnisotropy: number
): ScenarioBuildResult {
  const group = new THREE.Group();
  const occluders: THREE.Object3D[] = [];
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
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    t.anisotropy = maxAnisotropy;
    textures.push(t);
    return t;
  };

  // Animated environment objects
  const radarDishes: THREE.Object3D[] = [];
  const flags: THREE.Mesh[] = [];
  const flickeringLights: { light: THREE.PointLight; baseIntensity: number; offset: number }[] = [];
  const beaconMeshes: THREE.Mesh[] = [];

  // Ground plane extending to horizon
  const groundTex = trackTex(
    createGroundTexture(
      mission.groundColor,
      mission.biome === 'facility' ? '#3d4247' : '#574a38',
      mission.biome === 'facility'
    )
  );
  const groundMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const groundGeo = trackGeo(new THREE.PlaneGeometry(340, 340));
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  group.add(ground);
  occluders.push(ground);

  // Sniper vantage ridge / sandbag parapet at player spawn
  const ridgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: mission.biome === 'forest' ? '#4a543c' : mission.biome === 'facility' ? '#52575c' : '#8e775a',
      roughness: 0.9,
      metalness: 0.03,
    })
  );
  const ridgeGeo = trackGeo(new THREE.BoxGeometry(52, mission.playerSpawn.y - 1.5, 18));
  const ridge = new THREE.Mesh(ridgeGeo, ridgeMat);
  ridge.position.set(0, (mission.playerSpawn.y - 1.5) / 2, mission.playerSpawn.z + 1.5);
  ridge.receiveShadow = true;
  group.add(ridge);

  // Low sandbag / parapet rail along front of vantage point
  const sandbagMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#a38f6d',
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const sandbagGeo = trackGeo(new THREE.BoxGeometry(1.4, 0.45, 0.7));
  const bagCount = 28;
  const sandbags = new THREE.InstancedMesh(sandbagGeo, sandbagMat, bagCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < bagCount; i++) {
    dummy.position.set(-19.5 + i * 1.45, mission.playerSpawn.y - 1.35, mission.playerSpawn.z - 6.8);
    dummy.rotation.set(0, (i % 2 === 0 ? 1 : -1) * 0.05, 0);
    dummy.scale.set(1, 0.9 + (i % 3) * 0.08, 1);
    dummy.updateMatrix();
    sandbags.setMatrixAt(i, dummy.matrix);
  }
  sandbags.instanceMatrix.needsUpdate = true;
  sandbags.computeBoundingSphere();
  group.add(sandbags);

  // Physical cover barriers & flanking shields at each sniper coverSpot
  const coverWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color:
        mission.biome === 'forest'
          ? '#5e6357'
          : mission.biome === 'desert'
            ? '#b58458'
            : mission.biome === 'facility'
              ? '#646a70'
              : '#7d735c',
      roughness: 0.88,
      metalness: 0.05,
    })
  );
  mission.coverSpots.forEach((spot) => {
    const floorY = spot.y - 1.5;
    // Front waist-high bunker/wall (player aims cleanly over it, shields lower body)
    const frontWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 1.05, 0.55)), coverWallMat);
    frontWall.position.set(spot.x, floorY + 0.525, spot.z - 2.3);
    frontWall.castShadow = true;
    frontWall.receiveShadow = true;
    group.add(frontWall);
    occluders.push(frontWall);

    // Tall flank pillar/boulder on shieldSide that physically blocks enemy LOS from diagonal angles
    const sideX = spot.x + (spot.shieldSide === 'left' ? -1.85 : 1.85);
    const flankGeo =
      mission.biome === 'forest' || mission.biome === 'desert'
        ? trackGeo(new THREE.DodecahedronGeometry(1.15, 0))
        : trackGeo(new THREE.BoxGeometry(1.1, 2.35, 1.4));
    const flankShield = new THREE.Mesh(flankGeo, coverWallMat);
    flankShield.position.set(sideX, floorY + 1.15, spot.z - 1.85);
    flankShield.castShadow = true;
    flankShield.receiveShadow = true;
    group.add(flankShield);
    occluders.push(flankShield);
  });

  // Distant mountain / hill ring around perimeter
  const hillMat = trackMat(
    new THREE.MeshStandardMaterial({
      color:
        mission.biome === 'forest'
          ? '#43593d'
          : mission.biome === 'desert'
            ? '#b87f52'
            : mission.biome === 'camp'
              ? '#3f4157'
              : '#7d7a72',
      roughness: 0.95,
      metalness: 0.02,
      flatShading: true,
    })
  );
  const hillGeo = trackGeo(new THREE.ConeGeometry(18, 16, 6));
  const hillCount = 28;
  const hills = new THREE.InstancedMesh(hillGeo, hillMat, hillCount);
  for (let i = 0; i < hillCount; i++) {
    const angle = (i / hillCount) * Math.PI * 2;
    const dist = 95 + (i % 3) * 18;
    dummy.position.set(Math.cos(angle) * dist, 6, Math.sin(angle) * dist - 10);
    dummy.rotation.set(0, angle * 1.7, 0);
    const s = 0.8 + (i % 4) * 0.35;
    dummy.scale.set(s * 1.45, s * (0.85 + (i % 2) * 0.45), s * 1.3);
    dummy.updateMatrix();
    hills.setMatrixAt(i, dummy.matrix);
  }
  hills.instanceMatrix.needsUpdate = true;
  hills.computeBoundingSphere();
  group.add(hills);

  // Shared materials
  const crateTex = trackTex(createCrateTexture('#8f6f46'));
  const crateMat = trackMat(new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.82 }));
  const concreteMat = trackMat(new THREE.MeshStandardMaterial({ color: '#9a9a94', roughness: 0.88 }));
  const darkConcreteMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6b7075', roughness: 0.86 }));
  const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6e5239', roughness: 0.85 }));
  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: mission.biome === 'desert' ? '#b3754a' : '#73767a',
      roughness: 0.92,
      flatShading: true,
    })
  );
  const roofMat = trackMat(new THREE.MeshStandardMaterial({ color: '#465442', roughness: 0.72, metalness: 0.15 }));
  const tentMat = trackMat(new THREE.MeshStandardMaterial({ color: '#8a8267', roughness: 0.86 }));
  const redContainerMat = trackMat(new THREE.MeshStandardMaterial({ color: '#8c3a32', roughness: 0.65, metalness: 0.25 }));
  const blueContainerMat = trackMat(new THREE.MeshStandardMaterial({ color: '#325a7a', roughness: 0.65, metalness: 0.25 }));
  const vehicleMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4a593d', roughness: 0.6, metalness: 0.2 }));
  const barrelMat = trackMat(new THREE.MeshStandardMaterial({ color: '#8e3b2e', roughness: 0.55, metalness: 0.35 }));
  const greenBarrelMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4c633b', roughness: 0.55, metalness: 0.35 }));
  const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: '#5c646d', roughness: 0.4, metalness: 0.7 }));
  const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.9 }));

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    occlude = true,
    rotY = 0
  ) => {
    const geo = trackGeo(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + h / 2, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (occlude) occluders.push(mesh);
    return mesh;
  };

  const addRocks = (coords: [number, number, number][]) => {
    const rGeo = trackGeo(new THREE.DodecahedronGeometry(1, 0));
    const rocks = new THREE.InstancedMesh(rGeo, rockMat, coords.length);
    coords.forEach(([rx, rz, scale], idx) => {
      dummy.position.set(rx, scale * 0.4, rz);
      dummy.rotation.set(idx * 0.6, idx * 1.1, idx * 0.3);
      dummy.scale.set(scale * 1.25, scale * 0.75, scale);
      dummy.updateMatrix();
      rocks.setMatrixAt(idx, dummy.matrix);
    });
    rocks.instanceMatrix.needsUpdate = true;
    rocks.computeBoundingSphere();
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    group.add(rocks);
  };

  const addBarrelCluster = (x: number, z: number) => {
    const bGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 10));
    [
      [0, 0, barrelMat],
      [0.95, 0.2, greenBarrelMat],
      [0.45, -0.82, barrelMat],
    ].forEach(([dx, dz, mat]) => {
      const m = new THREE.Mesh(bGeo, mat as THREE.Material);
      m.position.set(x + (dx as number), 0.55, z + (dz as number));
      m.castShadow = true;
      group.add(m);
      occluders.push(m);
    });
  };

  const addRadarTower = (x: number, y: number, z: number) => {
    const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.22, 3.2, 8)), steelMat);
    mast.position.set(x, y + 1.6, z);
    group.add(mast);

    const dishPivot = new THREE.Group();
    dishPivot.position.set(x, y + 3.2, z);
    const dish = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.95, 0.25, 0.4, 12)), concreteMat);
    dish.rotation.x = Math.PI / 3;
    dishPivot.add(dish);
    group.add(dishPivot);
    radarDishes.push(dishPivot);
  };

  const addFlag = (x: number, y: number, z: number, colorHex: string) => {
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.06, 3.4, 8)), steelMat);
    pole.position.set(x, y + 1.7, z);
    group.add(pole);
    const flagMat = trackMat(
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.7, side: THREE.DoubleSide })
    );
    const flag = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.4, 0.85, 6, 1)), flagMat);
    flag.position.set(x + 0.72, y + 2.95, z);
    group.add(flag);
    flags.push(flag);
  };

  const addWatchtower = (x: number, z: number, deckY = 4.8) => {
    const legGeo = trackGeo(new THREE.BoxGeometry(0.28, deckY, 0.28));
    [
      [-1.1, -1.1],
      [1.1, -1.1],
      [-1.1, 1.1],
      [1.1, 1.1],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, woodMat);
      leg.position.set(x + lx, deckY / 2, z + lz);
      leg.castShadow = true;
      group.add(leg);
    });
    addBox(2.9, 0.25, 2.9, x, deckY - 0.25, z, woodMat, true);
    addBox(2.9, 0.75, 0.14, x, deckY, z + 1.38, woodMat, true);
    addBox(0.14, 0.75, 2.9, x - 1.38, deckY, z, woodMat, true);
    addBox(0.14, 0.75, 2.9, x + 1.38, deckY, z, woodMat, true);

    const postGeo = trackGeo(new THREE.BoxGeometry(0.18, 2.5, 0.18));
    [
      [-1.25, -1.25],
      [1.25, -1.25],
      [-1.25, 1.25],
      [1.25, 1.25],
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(postGeo, woodMat);
      p.position.set(x + px, deckY + 1.25, z + pz);
      group.add(p);
    });
    const capGeo = trackGeo(new THREE.ConeGeometry(2.3, 1.2, 4));
    const cap = new THREE.Mesh(capGeo, roofMat);
    cap.position.set(x, deckY + 3.0, z);
    cap.rotation.y = Math.PI / 4;
    cap.castShadow = true;
    group.add(cap);
  };

  const addVehicle = (x: number, z: number, rotY: number) => {
    const vGroup = new THREE.Group();
    vGroup.position.set(x, 0, z);
    vGroup.rotation.y = rotY;
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 1.1, 4.3)), vehicleMat);
    body.position.y = 0.95;
    body.castShadow = true;
    vGroup.add(body);
    const cab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 0.85, 2.0)), vehicleMat);
    cab.position.set(0, 1.85, -0.3);
    cab.castShadow = true;
    vGroup.add(cab);
    const windshield = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.65, 0.5, 0.08)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#1b2631', roughness: 0.15, metalness: 0.7 }))
    );
    windshield.position.set(0, 1.9, 0.71);
    vGroup.add(windshield);
    const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 0.35, 12));
    wheelGeo.rotateZ(Math.PI / 2);
    [
      [-1.05, 1.3],
      [1.05, 1.3],
      [-1.05, -1.3],
      [1.05, -1.3],
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(wx, 0.45, wz);
      vGroup.add(w);
    });
    group.add(vGroup);
    occluders.push(body, cab);
  };

  const addTent = (x: number, z: number, rotY = 0) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(x, 0, z);
    tGroup.rotation.y = rotY;
    const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 2.1, 6.8)), tentMat);
    base.position.y = 1.05;
    base.castShadow = true;
    base.receiveShadow = true;
    tGroup.add(base);
    const ridgeTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0, 3.8, 1.4, 4)), roofMat);
    ridgeTop.position.y = 2.8;
    ridgeTop.rotation.y = Math.PI / 4;
    ridgeTop.scale.set(1.0, 1.0, 1.28);
    ridgeTop.castShadow = true;
    tGroup.add(ridgeTop);
    group.add(tGroup);
    occluders.push(base);
  };

  // Ambient floating particles (dust, forest leaves, desert sand, campfire embers)
  const particleCount = 110;
  const pPositions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    pPositions[i * 3] = (Math.random() - 0.5) * 68;
    pPositions[i * 3 + 1] = 1 + Math.random() * 14;
    pPositions[i * 3 + 2] = -36 + Math.random() * 78;
  }
  const particleGeo = trackGeo(new THREE.BufferGeometry());
  particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
  const particleColor =
    mission.biome === 'forest'
      ? 0xbce38d
      : mission.biome === 'camp'
        ? 0xff9a3c
        : mission.biome === 'desert'
          ? 0xf3d19c
          : 0xe2e8f0;
  const particleMat = trackMat(
    new THREE.PointsMaterial({
      color: particleColor,
      size: mission.biome === 'camp' ? 0.24 : 0.18,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    })
  );
  const ambientParticles = new THREE.Points(particleGeo, particleMat);
  group.add(ambientParticles);

  // Biome-specific rich architecture
  if (mission.biome === 'base') {
    addBox(56, 2.8, 0.8, 0, 0, 6, concreteMat, true);
    addBox(56, 2.8, 0.8, 0, 0, -34, concreteMat, true);
    addBox(0.8, 2.8, 40, -28, 0, -14, concreteMat, true);
    addBox(0.8, 2.8, 40, 28, 0, -14, concreteMat, true);

    addWatchtower(-16, -8, 4.8);
    addWatchtower(23, -24, 4.8);

    // Central command building + radar + flag
    addBox(12, 4.1, 9, 7.5, 0, -18.5, concreteMat, true);
    addBox(12.2, 0.4, 0.25, 7.5, 4.1, -14.1, darkConcreteMat, false);
    addRadarTower(12.2, 4.1, -21.5);
    addFlag(2.5, 4.1, -21.5, '#dc2626');

    addTent(-16, -22, 0.15);
    addTent(-5, -24, -0.1);
    addBox(2.5, 2.5, 6.2, -9, 0, -12, redContainerMat, true, 0.2);
    addBox(2.5, 2.5, 6.2, 19, 0, -6, blueContainerMat, true, -0.15);

    addBox(1.4, 1.4, 1.4, -3, 0, -6, crateMat, true);
    addBox(1.4, 1.4, 1.4, -1.5, 0, -6.4, crateMat, true);
    addBox(1.2, 1.2, 1.2, 14, 0, -10, crateMat, true);
    addBarrelCluster(-21, -2);
    addBarrelCluster(11, -2);
    addVehicle(20, 2, 0.4);
    addVehicle(-21, 1, -0.35);
    addVehicle(mission.escapePoint.x, mission.escapePoint.z, -0.6);
    addRocks([
      [-36, 12, 2.4],
      [35, 8, 2.8],
      [-34, -26, 3.2],
      [38, -14, 2.2],
    ]);
  } else if (mission.biome === 'forest') {
    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.34, 2.5, 7));
    const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4f3826', roughness: 0.9 }));
    const foliageGeo = trackGeo(new THREE.ConeGeometry(1.85, 5.6, 7));
    const foliageMat = trackMat(new THREE.MeshStandardMaterial({ color: '#2f5932', roughness: 0.85 }));
    const bushGeo = trackGeo(new THREE.DodecahedronGeometry(0.75, 0));
    const bushMat = trackMat(new THREE.MeshStandardMaterial({ color: '#406e35', roughness: 0.88 }));

    const treePositions: [number, number][] = [];
    for (let i = 0; i < 78; i++) {
      const angle = (i / 78) * Math.PI * 2 + (i % 3) * 0.12;
      const radius = 20 + (i % 5) * 9.5;
      const tx = Math.cos(angle) * radius;
      const tz = Math.sin(angle) * radius - 12;
      if (tz > 18 && Math.abs(tx) < 16) continue;
      treePositions.push([tx, tz]);
    }
    treePositions.push([-8, -10], [6, -11], [-18, -19], [11, -19], [-2, -26]);

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    const canopies = new THREE.InstancedMesh(foliageGeo, foliageMat, treePositions.length);
    const tint = new THREE.Color();

    treePositions.forEach(([tx, tz], idx) => {
      const s = 0.85 + (idx % 5) * 0.14;
      dummy.position.set(tx, 1.25 * s, tz);
      dummy.rotation.set(0, idx * 0.7, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tx, 4.4 * s, tz);
      dummy.updateMatrix();
      canopies.setMatrixAt(idx, dummy.matrix);
      tint.setHSL(0.32 + (idx % 4) * 0.015, 0.38, 0.25 + (idx % 3) * 0.04);
      canopies.setColorAt(idx, tint);
    });
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    trunks.castShadow = true;
    canopies.castShadow = true;
    group.add(trunks, canopies);

    // Forest shrubs
    const bushCount = 36;
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
    for (let i = 0; i < bushCount; i++) {
      dummy.position.set(-28 + (i % 9) * 7 + (i % 3), 0.4, -28 + Math.floor(i / 9) * 9);
      dummy.rotation.set(0, i * 0.9, 0);
      const bs = 0.7 + (i % 4) * 0.22;
      dummy.scale.set(bs * 1.2, bs * 0.8, bs);
      dummy.updateMatrix();
      bushes.setMatrixAt(i, dummy.matrix);
    }
    bushes.instanceMatrix.needsUpdate = true;
    bushes.computeBoundingSphere();
    group.add(bushes);

    // Ranger wooden cabin + lookout platform + log piles
    addBox(7.5, 3.2, 6, -18, 0, -18, woodMat, true);
    addBox(4.5, 2.5, 4.5, 16, 0, -22, woodMat, true);
    addFlag(-18, 3.2, -18, '#16a34a');
    addBox(1.4, 1.4, 1.4, 2, 0, -7, crateMat, true);
    addBox(1.6, 1.4, 1.6, -5, 0, -15, crateMat, true);
    addVehicle(mission.escapePoint.x, mission.escapePoint.z, 0.5);
    addRocks([
      [-15, -2, 1.8],
      [14, -1, 2.0],
      [-23, -27, 2.5],
      [24, -18, 2.3],
    ]);
  } else if (mission.biome === 'facility') {
    addBox(16, 4.3, 11, -5, 0, -21.5, darkConcreteMat, true);
    addBox(5.5, 5.2, 5.5, 14, 0, -14, concreteMat, true);
    addRadarTower(-10, 4.3, -24);

    // Industrial silos + overhead pipe bridge
    const siloGeo = trackGeo(new THREE.CylinderGeometry(2.6, 2.6, 8.5, 16));
    const siloMat = trackMat(new THREE.MeshStandardMaterial({ color: '#7c6556', roughness: 0.65, metalness: 0.35 }));
    [
      [-21, -18],
      [-21, -11],
      [23, -22],
    ].forEach(([sx, sz]) => {
      const silo = new THREE.Mesh(siloGeo, siloMat);
      silo.position.set(sx, 4.25, sz);
      silo.castShadow = true;
      silo.receiveShadow = true;
      group.add(silo);
      occluders.push(silo);
    });

    // Overhead steel pipe spanning yard
    const pipe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 22, 10)), steelMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(-10, 5.5, -18);
    group.add(pipe);

    // Blinking industrial warning beacon
    const beaconMat = trackMat(new THREE.MeshBasicMaterial({ color: '#f59e0b' }));
    const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 10, 10)), beaconMat);
    beacon.position.set(14, 5.55, -14);
    group.add(beacon);
    beaconMeshes.push(beacon);

    addBox(2.5, 2.5, 6.5, -12, 0, -7, redContainerMat, true, 0.1);
    addBox(2.5, 2.5, 6.5, 4, 0, -8, blueContainerMat, true, -0.2);
    addBox(5, 1.2, 0.8, 12, 0, -3, concreteMat, true);
    addBox(5, 1.2, 0.8, -10, 0, 1, concreteMat, true);
    addBarrelCluster(8, -19);
    addVehicle(mission.escapePoint.x, mission.escapePoint.z, -0.4);
    addRocks([
      [-28, 4, 2.2],
      [27, 2, 2.5],
      [0, -34, 3.0],
    ]);
  } else if (mission.biome === 'desert') {
    const adobeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#c49666', roughness: 0.9 }));
    const mesaMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#a86942', roughness: 0.92, flatShading: true })
    );
    const cactusMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4e733b', roughness: 0.85 }));

    [
      [-32, -16, 14, 12],
      [32, -18, 14, 11],
      [-28, -32, 16, 14],
      [26, -34, 18, 13],
    ].forEach(([mx, mz, mw, mh]) => {
      const mesa = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(mw * 0.65, mw, mh, 7)), mesaMat);
      mesa.position.set(mx, mh / 2, mz);
      mesa.castShadow = true;
      mesa.receiveShadow = true;
      group.add(mesa);
      occluders.push(mesa);
    });

    // Desert cacti / dry scrub
    const cactusGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 2.2, 7));
    const cactusCount = 24;
    const cacti = new THREE.InstancedMesh(cactusGeo, cactusMat, cactusCount);
    for (let i = 0; i < cactusCount; i++) {
      const cx = (i % 2 === 0 ? -1 : 1) * (14 + (i % 6) * 4);
      const cz = -28 + i * 2.1;
      dummy.position.set(cx, 1.1, cz);
      dummy.rotation.set(0, i * 0.8, 0);
      const s = 0.75 + (i % 3) * 0.25;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      cacti.setMatrixAt(i, dummy.matrix);
    }
    cacti.instanceMatrix.needsUpdate = true;
    cacti.computeBoundingSphere();
    group.add(cacti);

    addWatchtower(-19, -12, 4.8);
    addWatchtower(19, -14, 4.8);

    addBox(9, 3.4, 7, 0, 0, -22, adobeMat, true);
    addFlag(0, 3.4, -22, '#ea580c');
    addBox(4, 1.2, 1.2, -6, 0, -8, sandbagMat, true);
    addBox(4, 1.2, 1.2, 8, 0, -9, sandbagMat, true);
    addBox(1.5, 1.5, 1.5, 12, 0, -18, crateMat, true);
    addBarrelCluster(-10, -20);
    addVehicle(mission.escapePoint.x, mission.escapePoint.z, 0.7);
    addRocks([
      [-15, 2, 1.6],
      [15, 1, 1.9],
      [2, -10, 1.2],
    ]);
  } else {
    // Mission 5: Dusk Campamento
    addWatchtower(-20, -10, 4.8);
    addWatchtower(20, -10, 4.8);

    addTent(-14, -20, 0.2);
    addTent(14, -20, -0.2);
    addTent(0, -28, 0);
    addRadarTower(0, 0, -33);
    addFlag(-14, 3.4, -20, '#e11d48');

    addBox(2.4, 2.4, 6, -6, 0, -11, redContainerMat, true, 0.15);
    addBox(1.5, 1.5, 1.5, 5, 0, -12, crateMat, true);
    addBox(1.5, 1.5, 1.5, 6.7, 0, -12.3, crateMat, true);
    addBox(4.5, 1.1, 0.9, 0, 0, -3, sandbagMat, true);
    addBarrelCluster(16, -8);
    addVehicle(mission.escapePoint.x, mission.escapePoint.z, -0.5);
    addRocks([
      [-28, 0, 2.5],
      [28, -2, 2.4],
      [-26, -26, 2.8],
    ]);

    const fireMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ff8c24' }));
    [
      [-7, -17],
      [7, -17],
      [0, -9],
    ].forEach(([fx, fz], idx) => {
      const ember = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.34, 0.7, 6)), fireMat);
      ember.position.set(fx, 0.35, fz);
      group.add(ember);
      const fireLight = new THREE.PointLight(0xff8a33, 4.5, 18, 1.6);
      fireLight.position.set(fx, 1.2, fz);
      group.add(fireLight);
      flickeringLights.push({ light: fireLight, baseIntensity: 4.5, offset: idx * 2.1 });
    });
  }

  const update = (dt: number, elapsed: number) => {
    radarDishes.forEach((d) => {
      d.rotation.y += dt * 0.9;
    });
    flags.forEach((f, idx) => {
      f.rotation.y = Math.sin(elapsed * 3.8 + idx) * 0.18;
    });
    flickeringLights.forEach((fl) => {
      fl.light.intensity =
        fl.baseIntensity +
        Math.sin(elapsed * 11 + fl.offset) * 0.8 +
        Math.cos(elapsed * 17 + fl.offset) * 0.4;
    });
    beaconMeshes.forEach((b) => {
      b.visible = Math.sin(elapsed * 4.5) > 0;
    });

    // Drift ambient particles gently
    const posAttr = particleGeo.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const windX = mission.biome === 'desert' ? 3.8 : mission.biome === 'forest' ? 0.6 : 1.1;
    const riseY = mission.biome === 'camp' ? 1.2 : -0.25;
    for (let i = 0; i < particleCount; i++) {
      arr[i * 3] += windX * dt;
      arr[i * 3 + 1] += riseY * dt;
      if (arr[i * 3] > 34) arr[i * 3] = -34;
      if (arr[i * 3 + 1] > 15) arr[i * 3 + 1] = 0.8;
      if (arr[i * 3 + 1] < 0.6) arr[i * 3 + 1] = 14;
    }
    posAttr.needsUpdate = true;
  };

  return {
    group,
    occluders,
    update,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
