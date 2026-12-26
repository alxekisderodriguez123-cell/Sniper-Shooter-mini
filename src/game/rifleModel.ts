import * as THREE from 'three';
import { createBrushedMetalTexture, createWeaponPolymerTexture } from './textures';

export interface SniperRifleRig {
  root: THREE.Group;
  weaponGroup: THREE.Group;
  boltGroup: THREE.Group;
  magazineGroup: THREE.Group;
  rightArmGroup: THREE.Group;
  leftArmGroup: THREE.Group;
  triggerMesh: THREE.Mesh;
  muzzleFlash: THREE.Mesh;
  muzzleLight: THREE.PointLight;
  dispose: () => void;
}

export function createSniperRifle(
  isSoftwareGl: boolean,
  maxAnisotropy: number
): SniperRifleRig {
  const root = new THREE.Group();
  const weaponGroup = new THREE.Group();
  root.add(weaponGroup);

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

  const polymerTex = trackTex(createWeaponPolymerTexture());
  const metalTex = trackTex(createBrushedMetalTexture());

  // Materials
  const chassisMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: polymerTex,
      color: 0xd9e0d2,
      roughness: 0.68,
      metalness: 0.08,
    })
  );

  const gripRubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x181b1f,
      roughness: 0.88,
      metalness: 0.05,
    })
  );

  const gunmetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: metalTex,
      color: 0xc2c8d1,
      roughness: 0.28,
      metalness: 0.88,
    })
  );

  const brushedSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9aa4b0,
      roughness: 0.2,
      metalness: 0.94,
    })
  );

  const scopeBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b1f25,
      roughness: 0.34,
      metalness: 0.8,
    })
  );

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4a44a,
      roughness: 0.24,
      metalness: 0.92,
    })
  );

  const lensMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x2a6991,
      roughness: 0.04,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transmission: isSoftwareGl ? 0 : 0.45,
      ior: 1.54,
      reflectivity: 0.96,
    })
  );

  const gloveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x16181c,
      roughness: 0.62,
      metalness: 0.08,
    })
  );

  const sleeveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262c27,
      roughness: 0.82,
      metalness: 0.04,
    })
  );

  // 1. Sculpted Call of Duty-style Tactical Chassis / Buttstock (along -Z barrel, +Z buttstock)
  const stockShape = new THREE.Shape();
  stockShape.moveTo(0.36, -0.015); // buttpad top
  stockShape.lineTo(0.17, 0.008);  // cheek rest
  stockShape.lineTo(0.075, -0.015); // grip neck
  stockShape.lineTo(-0.04, -0.02); // receiver bed
  stockShape.lineTo(-0.37, -0.02); // forend tip top
  stockShape.lineTo(-0.37, -0.068); // forend tip bottom
  stockShape.lineTo(-0.14, -0.074); // forend mid
  stockShape.lineTo(-0.04, -0.078); // magwell front
  stockShape.lineTo(0.015, -0.155); // pistol grip front bottom
  stockShape.lineTo(0.072, -0.15);  // pistol grip back bottom
  stockShape.lineTo(0.095, -0.07);  // behind grip
  stockShape.lineTo(0.155, -0.092); // thumbhole lower bridge
  stockShape.lineTo(0.28, -0.088);  // stock lower arch
  stockShape.lineTo(0.36, -0.13);   // buttpad bottom
  stockShape.closePath();

  const stockGeo = trackGeo(
    new THREE.ExtrudeGeometry(stockShape, {
      depth: 0.048,
      bevelEnabled: true,
      bevelThickness: 0.007,
      bevelSize: 0.006,
      bevelSegments: 2,
    })
  );
  stockGeo.translate(0, 0, -0.024);
  stockGeo.rotateY(Math.PI / 2);
  const stockMesh = new THREE.Mesh(stockGeo, chassisMat);
  weaponGroup.add(stockMesh);

  // Buttpad rubber, cheek riser & forend grip panels
  const buttPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.056, 0.122, 0.022)), gripRubberMat);
  buttPad.position.set(0, -0.072, 0.368);
  weaponGroup.add(buttPad);

  const cheekPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.056, 0.026, 0.14)), gripRubberMat);
  cheekPad.position.set(0, 0.012, 0.245);
  weaponGroup.add(cheekPad);

  // Cheek riser adjustment thumbwheel
  const cheekWheel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.06, 12)), gunmetalMat);
  cheekWheel.rotation.z = Math.PI / 2;
  cheekWheel.position.set(0, -0.032, 0.25);
  weaponGroup.add(cheekWheel);

  // Textured forend side rails
  [-0.03, 0.03].forEach((xSide) => {
    const sideRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.022, 0.22)), gripRubberMat);
    sideRail.position.set(xSide, -0.042, -0.24);
    weaponGroup.add(sideRail);
  });

  // 2. Receiver, Ejection Port & Precision Fluted Barrel
  const receiverGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.26, 16));
  receiverGeo.rotateX(Math.PI / 2);
  const receiver = new THREE.Mesh(receiverGeo, gunmetalMat);
  receiver.position.set(0, 0.002, -0.035);
  weaponGroup.add(receiver);

  // Ejection port recess (right side)
  const port = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.022, 0.085)), gripRubberMat);
  port.position.set(0.02, 0.008, -0.045);
  weaponGroup.add(port);

  // Fluted precision barrel (LatheGeometry)
  const barrelPoints = [
    new THREE.Vector2(0.0185, 0),
    new THREE.Vector2(0.0185, 0.13),
    new THREE.Vector2(0.014, 0.165),
    new THREE.Vector2(0.013, 0.59),
    new THREE.Vector2(0.017, 0.605),
    new THREE.Vector2(0.017, 0.665),
    new THREE.Vector2(0.007, 0.665),
  ];
  const barrelGeo = trackGeo(new THREE.LatheGeometry(barrelPoints, 16));
  barrelGeo.rotateX(-Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, gunmetalMat);
  barrel.position.set(0, 0.004, -0.16);
  weaponGroup.add(barrel);

  // Muzzle brake baffle cuts
  for (let i = 0; i < 3; i++) {
    const ringGeo = trackGeo(new THREE.CylinderGeometry(0.0185, 0.0185, 0.01, 12));
    ringGeo.rotateX(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, scopeBodyMat);
    ring.position.set(0, 0.004, -0.775 - i * 0.018);
    weaponGroup.add(ring);
  }

  // 3. Detachable Box Magazine (animated during reload) + Trigger Guard & Trigger
  const magazineGroup = new THREE.Group();
  magazineGroup.position.set(0, -0.08, -0.068);
  magazineGroup.rotation.x = 0.07;

  const magBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.105, 0.078)), scopeBodyMat);
  magBody.position.set(0, -0.04, 0);
  magazineGroup.add(magBody);

  const magFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.014, 0.084)), gripRubberMat);
  magFloor.position.set(0, -0.095, 0);
  magazineGroup.add(magFloor);

  // Visible brass cartridge at top of magazine
  const brassRound = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0055, 0.006, 0.055, 8)), brassMat);
  brassRound.rotation.x = Math.PI / 2;
  brassRound.position.set(0, 0.012, -0.005);
  magazineGroup.add(brassRound);

  weaponGroup.add(magazineGroup);

  // Trigger guard & trigger
  const guardBottom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.006, 0.048)), scopeBodyMat);
  guardBottom.position.set(0, -0.088, 0.005);
  weaponGroup.add(guardBottom);
  const guardFront = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.026, 0.006)), scopeBodyMat);
  guardFront.position.set(0, -0.074, -0.016);
  weaponGroup.add(guardFront);

  const triggerMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.024, 0.009)), brushedSteelMat);
  triggerMesh.position.set(0, -0.068, 0.006);
  triggerMesh.rotation.x = -0.25;
  weaponGroup.add(triggerMesh);

  // 4. Animated Bolt Carrier & Bolt Handle
  const boltGroup = new THREE.Group();
  boltGroup.position.set(0, 0.004, 0.02);

  const boltBodyGeo = trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.13, 12));
  boltBodyGeo.rotateX(Math.PI / 2);
  const boltBody = new THREE.Mesh(boltBodyGeo, brushedSteelMat);
  boltGroup.add(boltBody);

  const boltStemGeo = trackGeo(new THREE.CylinderGeometry(0.005, 0.006, 0.054, 8));
  boltStemGeo.rotateZ(-Math.PI / 2.35);
  const boltStem = new THREE.Mesh(boltStemGeo, gunmetalMat);
  boltStem.position.set(0.028, -0.009, 0.036);
  boltGroup.add(boltStem);

  const boltKnob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0135, 10, 10)), gripRubberMat);
  boltKnob.position.set(0.053, -0.022, 0.04);
  boltGroup.add(boltKnob);

  weaponGroup.add(boltGroup);

  // 5. Picatinny Rail & Heavy Tactical Scope Mounts
  const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.026, 0.012, 0.23)), scopeBodyMat);
  rail.position.set(0, 0.027, -0.045);
  weaponGroup.add(rail);

  for (let i = 0; i < 11; i++) {
    const tooth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.028, 0.005, 0.01)), gunmetalMat);
    tooth.position.set(0, 0.034, 0.055 - i * 0.02);
    weaponGroup.add(tooth);
  }

  [-0.005, -0.11].forEach((zPos) => {
    const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.022, 0.024)), scopeBodyMat);
    base.position.set(0, 0.042, zPos);
    weaponGroup.add(base);

    const ringGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.022, 16));
    ringGeo.rotateX(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, scopeBodyMat);
    ring.position.set(0, 0.072, zPos);
    weaponGroup.add(ring);
  });

  // 6. Detailed Variable-Zoom Tactical Scope
  const scopeProfile = [
    new THREE.Vector2(0.026, 0),
    new THREE.Vector2(0.026, 0.072),
    new THREE.Vector2(0.019, 0.094),
    new THREE.Vector2(0.019, 0.235),
    new THREE.Vector2(0.033, 0.29),
    new THREE.Vector2(0.033, 0.39),
  ];
  const scopeGeo = trackGeo(new THREE.LatheGeometry(scopeProfile, 20));
  scopeGeo.rotateX(-Math.PI / 2);
  const scopeMesh = new THREE.Mesh(scopeGeo, scopeBodyMat);
  scopeMesh.position.set(0, 0.072, 0.088);
  weaponGroup.add(scopeMesh);

  // Magnification ring & turrets
  const magRingGeo = trackGeo(new THREE.CylinderGeometry(0.027, 0.027, 0.018, 16));
  magRingGeo.rotateX(Math.PI / 2);
  const magRing = new THREE.Mesh(magRingGeo, gunmetalMat);
  magRing.position.set(0, 0.072, 0.01);
  weaponGroup.add(magRing);

  const topTurret = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.024, 14)), gunmetalMat);
  topTurret.position.set(0, 0.1, -0.058);
  weaponGroup.add(topTurret);

  const sideTurretGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.024, 14));
  sideTurretGeo.rotateZ(Math.PI / 2);
  const leftTurret = new THREE.Mesh(sideTurretGeo, gunmetalMat);
  leftTurret.position.set(-0.028, 0.072, -0.058);
  weaponGroup.add(leftTurret);

  const rightTurret = new THREE.Mesh(sideTurretGeo, gunmetalMat);
  rightTurret.position.set(0.028, 0.072, -0.058);
  weaponGroup.add(rightTurret);

  const ocularLens = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.023, 18)), lensMat);
  ocularLens.position.set(0, 0.072, 0.089);
  weaponGroup.add(ocularLens);

  const objLensGeo = trackGeo(new THREE.CircleGeometry(0.029, 18));
  objLensGeo.rotateY(Math.PI);
  const objLens = new THREE.Mesh(objLensGeo, lensMat);
  objLens.position.set(0, 0.072, -0.303);
  weaponGroup.add(objLens);

  // 7. Folding Bipod under Forend
  [-0.03, 0.03].forEach((xOff, i) => {
    const legGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.18, 8));
    legGeo.rotateX(Math.PI / 2.2);
    const leg = new THREE.Mesh(legGeo, gunmetalMat);
    leg.position.set(xOff, -0.068, -0.26);
    leg.rotation.y = i === 0 ? 0.15 : -0.15;
    weaponGroup.add(leg);

    const footGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.012, 0.016, 8));
    footGeo.rotateX(Math.PI / 2.2);
    const foot = new THREE.Mesh(footGeo, gripRubberMat);
    foot.position.set(xOff * 1.45, -0.08, -0.175);
    weaponGroup.add(foot);
  });

  // 8. Articulated Stickman FPS Hands & Forearms (Left cradling forend, Right gripping pistol grip)
  const leftArmGroup = new THREE.Group();
  const leftSleeve = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.038, 0.42, 12)), sleeveMat);
  leftSleeve.position.set(-0.125, -0.205, -0.07);
  leftSleeve.rotation.set(Math.PI / 2.9, 0, -0.52);
  leftArmGroup.add(leftSleeve);

  const leftWrist = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.028, 10, 10)), gloveMat);
  leftWrist.position.set(-0.022, -0.072, -0.215);
  leftArmGroup.add(leftWrist);

  const leftPalm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.036, 0.075)), gloveMat);
  leftPalm.position.set(0, -0.072, -0.235);
  leftArmGroup.add(leftPalm);

  // Left fingers wrapping under & up right side of forend
  for (let f = 0; f < 4; f++) {
    const finger = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.007, 0.028, 4, 6)), gloveMat);
    finger.position.set(0.028, -0.056, -0.205 - f * 0.017);
    finger.rotation.z = -0.3;
    leftArmGroup.add(finger);
  }
  const leftThumb = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.0075, 0.03, 4, 6)), gloveMat);
  leftThumb.position.set(-0.029, -0.048, -0.23);
  leftThumb.rotation.x = Math.PI / 2.3;
  leftArmGroup.add(leftThumb);
  weaponGroup.add(leftArmGroup);

  const rightArmGroup = new THREE.Group();
  const rightSleeve = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.04, 0.4, 12)), sleeveMat);
  rightSleeve.position.set(0.115, -0.23, 0.22);
  rightSleeve.rotation.set(Math.PI / 2.7, 0, 0.45);
  rightArmGroup.add(rightSleeve);

  const rightWrist = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.028, 10, 10)), gloveMat);
  rightWrist.position.set(0.035, -0.115, 0.095);
  rightArmGroup.add(rightWrist);

  const rightPalm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.046, 0.058, 0.055)), gloveMat);
  rightPalm.position.set(0.016, -0.112, 0.055);
  rightArmGroup.add(rightPalm);

  // Trigger finger + grip fingers
  const triggerFinger = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.0065, 0.028, 4, 6)), gloveMat);
  triggerFinger.position.set(0.014, -0.074, 0.016);
  triggerFinger.rotation.x = Math.PI / 2.2;
  rightArmGroup.add(triggerFinger);

  for (let f = 0; f < 3; f++) {
    const gripFinger = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.0068, 0.028, 4, 6)), gloveMat);
    gripFinger.position.set(-0.016, -0.1 - f * 0.016, 0.032);
    gripFinger.rotation.z = Math.PI / 2;
    rightArmGroup.add(gripFinger);
  }
  weaponGroup.add(rightArmGroup);

  // 9. Muzzle Flash & Point Light
  const flashMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffd275,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  const flashGeo = trackGeo(new THREE.ConeGeometry(0.075, 0.26, 6));
  flashGeo.rotateX(-Math.PI / 2);
  const muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
  muzzleFlash.position.set(0, 0.004, -0.92);
  muzzleFlash.visible = false;
  weaponGroup.add(muzzleFlash);

  const muzzleLight = new THREE.PointLight(0xffb84d, 0, 8, 2);
  muzzleLight.position.set(0, 0.03, -0.88);
  weaponGroup.add(muzzleLight);

  return {
    root,
    weaponGroup,
    boltGroup,
    magazineGroup,
    rightArmGroup,
    leftArmGroup,
    triggerMesh,
    muzzleFlash,
    muzzleLight,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
