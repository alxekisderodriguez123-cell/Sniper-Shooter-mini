import * as THREE from 'three';
import type { EnemyAlertState, EnemyConfig, Waypoint } from '../types/game';

export interface StickmanActor {
  id: string;
  isPrimary: boolean;
  config: EnemyConfig;
  group: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  torsoMesh: THREE.Mesh;
  leftArmPivot: THREE.Group;
  leftElbowPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  leftKneePivot: THREE.Group;
  rightLegPivot: THREE.Group;
  rightKneePivot: THREE.Group;
  markerMesh: THREE.Mesh | null;
  alertIconGroup: THREE.Group;
  questionIconGroup: THREE.Group;
  alertRingMesh: THREE.Mesh;
  muzzlePoint: THREE.Object3D;
  hitMeshes: THREE.Mesh[];
  alive: boolean;
  fallProgress: number;
  fallDir: number;
  hitFlashTimer: number;
  alerted: boolean;
  alertState: EnemyAlertState;
  investigateTarget: THREE.Vector3 | null;
  investigateTimer: number;
  searchPhase: number;
  reactTimer: number; // brief startled hop/crouch when ally falls
  detectProgress: number; // 0 to 1 -> fires at player when >= 1
  hasLineOfSight: boolean;
  waypointIndex: number;
  pauseTimer: number;
  walkPhase: number;
  currentSpeed: number;
  baseY: number;
  escapeTarget: THREE.Vector3;
  escaped: boolean;
}

export interface StickmanSharedAssets {
  dispose: () => void;
  createActor: (config: EnemyConfig, escapePoint: { x: number; z: number }) => StickmanActor;
}

export function createStickmanFactory(shadowTex: THREE.CanvasTexture): StickmanSharedAssets {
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

  // Improved articulated Stickman geometries
  const headGeo = trackGeo(new THREE.SphereGeometry(0.165, 14, 14));
  const neckGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.06, 0.09, 8));
  const torsoGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.082, 0.56, 12));
  const pelvisGeo = trackGeo(new THREE.SphereGeometry(0.09, 10, 10));
  const jointGeo = trackGeo(new THREE.SphereGeometry(0.052, 8, 8));
  const upperArmGeo = trackGeo(new THREE.CapsuleGeometry(0.04, 0.22, 4, 8));
  const forearmGeo = trackGeo(new THREE.CapsuleGeometry(0.036, 0.22, 4, 8));
  const thighGeo = trackGeo(new THREE.CapsuleGeometry(0.052, 0.3, 4, 8));
  const shinGeo = trackGeo(new THREE.CapsuleGeometry(0.043, 0.3, 4, 8));
  const footGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.06, 0.19));

  // Primary target visual gear
  const vestGeo = trackGeo(new THREE.CylinderGeometry(0.13, 0.112, 0.44, 12));
  const beltGeo = trackGeo(new THREE.CylinderGeometry(0.118, 0.118, 0.06, 12));
  const capGeo = trackGeo(new THREE.CylinderGeometry(0.15, 0.175, 0.09, 12));
  const markerGeo = trackGeo(new THREE.OctahedronGeometry(0.17, 0));

  // Weapon prop for armed guards
  const gunBodyGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.085, 0.52));
  const gunBarrelGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.32, 8));
  gunBarrelGeo.rotateX(Math.PI / 2);

  // Alert exclamation ("!") and investigating question ("?") indicators
  const alertBarGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.26, 0.06));
  const alertDotGeo = trackGeo(new THREE.SphereGeometry(0.045, 8, 8));
  const alertRingGeo = trackGeo(new THREE.RingGeometry(0.1, 0.17, 16));
  const questionHookGeo = trackGeo(new THREE.TorusGeometry(0.11, 0.032, 6, 12, Math.PI * 1.35));
  const questionStemGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.12, 0.055));

  const shadowGeo = trackGeo(new THREE.PlaneGeometry(1.0, 1.0));
  const headHitGeo = trackGeo(new THREE.SphereGeometry(0.24, 8, 8));
  const bodyHitGeo = trackGeo(new THREE.CylinderGeometry(0.25, 0.25, 1.38, 8));

  const blackStickMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x14171d,
      roughness: 0.42,
      metalness: 0.18,
    })
  );

  const primaryVestMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x6b0a0a,
      emissiveIntensity: 0.6,
      roughness: 0.45,
      metalness: 0.1,
    })
  );

  const goldBeltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.35,
      metalness: 0.6,
    })
  );

  const primaryMarkerMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff3b3b,
    })
  );

  const alertMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf97316,
      side: THREE.DoubleSide,
    })
  );

  const questionMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      side: THREE.DoubleSide,
    })
  );

  const weaponMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a2f37,
      roughness: 0.32,
      metalness: 0.78,
    })
  );

  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    })
  );

  const hitProxyMat = trackMat(
    new THREE.MeshBasicMaterial({
      visible: false,
    })
  );

  const createActor = (config: EnemyConfig, escapePoint: { x: number; z: number }): StickmanActor => {
    const startWp: Waypoint = config.waypoints[0] || { x: 0, y: 0, z: -10 };
    const baseY = startWp.y ?? 0;

    const group = new THREE.Group();
    group.position.set(startWp.x, baseY, startWp.z);

    // Contact shadow plane on feet
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.02;
    group.add(contactShadow);

    const actorLimbMat = blackStickMat.clone();
    materials.push(actorLimbMat);

    const bodyGroup = new THREE.Group();
    group.add(bodyGroup);

    // Pelvis at y = 0.84
    const pelvis = new THREE.Mesh(pelvisGeo, actorLimbMat);
    pelvis.position.y = 0.84;
    pelvis.castShadow = true;
    bodyGroup.add(pelvis);

    const makeLeg = (xOff: number) => {
      const hipPivot = new THREE.Group();
      hipPivot.position.set(xOff, 0.84, 0);

      const thigh = new THREE.Mesh(thighGeo, actorLimbMat);
      thigh.position.y = -0.2;
      thigh.castShadow = true;
      hipPivot.add(thigh);

      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -0.4, 0);
      const knee = new THREE.Mesh(jointGeo, actorLimbMat);
      kneePivot.add(knee);

      const shin = new THREE.Mesh(shinGeo, actorLimbMat);
      shin.position.y = -0.2;
      shin.castShadow = true;
      kneePivot.add(shin);

      const foot = new THREE.Mesh(footGeo, actorLimbMat);
      foot.position.set(0, -0.41, 0.04);
      foot.castShadow = true;
      kneePivot.add(foot);

      hipPivot.add(kneePivot);
      bodyGroup.add(hipPivot);
      return { hipPivot, kneePivot };
    };

    const leftLeg = makeLeg(-0.095);
    const rightLeg = makeLeg(0.095);

    // Torso (y = 0.86 to 1.42)
    const torsoMesh = new THREE.Mesh(torsoGeo, actorLimbMat);
    torsoMesh.position.y = 1.14;
    torsoMesh.castShadow = true;
    bodyGroup.add(torsoMesh);

    if (config.isPrimary) {
      const vest = new THREE.Mesh(vestGeo, primaryVestMat);
      vest.position.y = 1.16;
      vest.castShadow = true;
      bodyGroup.add(vest);

      const belt = new THREE.Mesh(beltGeo, goldBeltMat);
      belt.position.y = 0.91;
      bodyGroup.add(belt);
    }

    // Head Group (y = 1.44)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.44, 0);
    const neck = new THREE.Mesh(neckGeo, actorLimbMat);
    neck.position.y = 0.04;
    headGroup.add(neck);

    const headMesh = new THREE.Mesh(headGeo, actorLimbMat);
    headMesh.position.y = 0.2;
    headMesh.castShadow = true;
    headGroup.add(headMesh);

    if (config.isPrimary) {
      const beret = new THREE.Mesh(capGeo, primaryVestMat);
      beret.position.set(0.015, 0.34, 0);
      beret.rotation.z = -0.16;
      headGroup.add(beret);
    }
    bodyGroup.add(headGroup);

    // Articulated Arms
    const makeArm = (xOff: number) => {
      const shoulderPivot = new THREE.Group();
      shoulderPivot.position.set(xOff, 1.38, 0);

      const shoulder = new THREE.Mesh(jointGeo, actorLimbMat);
      shoulderPivot.add(shoulder);

      const upperArm = new THREE.Mesh(upperArmGeo, actorLimbMat);
      upperArm.position.y = -0.15;
      upperArm.castShadow = true;
      shoulderPivot.add(upperArm);

      const elbowPivot = new THREE.Group();
      elbowPivot.position.set(0, -0.3, 0);
      const elbow = new THREE.Mesh(jointGeo, actorLimbMat);
      elbowPivot.add(elbow);

      const forearm = new THREE.Mesh(forearmGeo, actorLimbMat);
      forearm.position.y = -0.14;
      forearm.castShadow = true;
      elbowPivot.add(forearm);

      shoulderPivot.add(elbowPivot);
      bodyGroup.add(shoulderPivot);
      return { shoulderPivot, elbowPivot };
    };

    const leftArm = makeArm(-0.165);
    const rightArm = makeArm(0.165);

    const muzzlePoint = new THREE.Object3D();
    muzzlePoint.position.set(0, -0.26, 0.56);
    rightArm.elbowPivot.add(muzzlePoint);

    if (config.hasWeapon) {
      const gun = new THREE.Group();
      const gBody = new THREE.Mesh(gunBodyGeo, weaponMat);
      const gBarrel = new THREE.Mesh(gunBarrelGeo, weaponMat);
      gBarrel.position.set(0, 0.015, 0.38);
      gun.add(gBody, gBarrel);
      gun.position.set(-0.04, -0.25, 0.16);
      rightArm.elbowPivot.add(gun);

      rightArm.shoulderPivot.rotation.x = -0.55;
      rightArm.elbowPivot.rotation.x = -0.65;
    }

    // Primary target floating chevron marker
    let markerMesh: THREE.Mesh | null = null;
    if (config.isPrimary) {
      markerMesh = new THREE.Mesh(markerGeo, primaryMarkerMat);
      markerMesh.position.y = 2.38;
      group.add(markerMesh);
    }

    // Alert "!" icon above enemy when alerted/aiming
    const alertIconGroup = new THREE.Group();
    alertIconGroup.position.set(0, 2.08, 0);
    const bar = new THREE.Mesh(alertBarGeo, alertMat);
    bar.position.y = 0.18;
    const dot = new THREE.Mesh(alertDotGeo, alertMat);
    alertIconGroup.add(bar, dot);
    alertIconGroup.visible = false;
    group.add(alertIconGroup);

    // Investigating "?" icon above enemy when hearing a distant shot
    const questionIconGroup = new THREE.Group();
    questionIconGroup.position.set(0, 2.08, 0);
    const qHook = new THREE.Mesh(questionHookGeo, questionMat);
    qHook.position.set(0, 0.26, 0);
    qHook.rotation.z = -Math.PI * 0.15;
    const qStem = new THREE.Mesh(questionStemGeo, questionMat);
    qStem.position.set(0, 0.12, 0);
    const qDot = new THREE.Mesh(alertDotGeo, questionMat);
    questionIconGroup.add(qHook, qStem, qDot);
    questionIconGroup.visible = false;
    group.add(questionIconGroup);

    const alertRingMat = alertMat.clone();
    materials.push(alertRingMat);
    const alertRingMesh = new THREE.Mesh(alertRingGeo, alertRingMat);
    alertRingMesh.position.set(0, 1.48, 0.45);
    alertRingMesh.visible = false;
    group.add(alertRingMesh);

    // Hitbox proxies
    const headHit = new THREE.Mesh(headHitGeo, hitProxyMat);
    headHit.position.y = 1.64;
    headHit.userData = { enemyId: config.id, hitZone: 'head' };
    bodyGroup.add(headHit);

    const bodyHit = new THREE.Mesh(bodyHitGeo, hitProxyMat);
    bodyHit.position.y = 0.74;
    bodyHit.userData = { enemyId: config.id, hitZone: 'body' };
    bodyGroup.add(bodyHit);

    if (config.facingAngle !== undefined) {
      group.rotation.y = config.facingAngle;
    }

    return {
      id: config.id,
      isPrimary: config.isPrimary,
      config,
      group,
      bodyGroup,
      headGroup,
      torsoMesh,
      leftArmPivot: leftArm.shoulderPivot,
      leftElbowPivot: leftArm.elbowPivot,
      rightArmPivot: rightArm.shoulderPivot,
      rightElbowPivot: rightArm.elbowPivot,
      leftLegPivot: leftLeg.hipPivot,
      leftKneePivot: leftLeg.kneePivot,
      rightLegPivot: rightLeg.hipPivot,
      rightKneePivot: rightLeg.kneePivot,
      markerMesh,
      alertIconGroup,
      questionIconGroup,
      alertRingMesh,
      muzzlePoint,
      hitMeshes: [headHit, bodyHit],
      alive: true,
      fallProgress: 0,
      fallDir: Math.random() < 0.5 ? -1 : 1,
      hitFlashTimer: 0,
      alerted: false,
      alertState: 'calm',
      investigateTarget: null,
      investigateTimer: 0,
      searchPhase: Math.random() * Math.PI * 2,
      reactTimer: 0,
      detectProgress: 0,
      hasLineOfSight: false,
      waypointIndex: config.waypoints.length > 1 ? 1 : 0,
      pauseTimer: 0,
      walkPhase: Math.random() * Math.PI * 2,
      currentSpeed: config.speed,
      baseY,
      escapeTarget: new THREE.Vector3(escapePoint.x, 0, escapePoint.z),
      escaped: false,
    };
  };

  return {
    createActor,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
