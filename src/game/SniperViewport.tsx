import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { HudSnapshot, MissionConfig, ScreenMode } from '../types/game';
import { createSniperRifle } from './rifleModel';
import { createStickmanFactory, type StickmanActor } from './stickmanModel';
import { createContactShadowTexture } from './textures';
import { buildMissionScenario, type ScenarioBuildResult } from './scenarioBuilder';
import { soundEngine } from '../audio/soundEngine';

export interface MoveInput {
  x: number;
  y: number;
}

interface SniperViewportProps {
  mission: MissionConfig;
  mode: ScreenMode;
  sensitivity: number;
  moveInputRef: React.MutableRefObject<MoveInput>;
  scopeActive: boolean;
  zoomLevel: number;
  fireCountRef: React.MutableRefObject<number>;
  reloadCountRef: React.MutableRefObject<number>;
  coverChangeCountRef: React.MutableRefObject<number>;
  restartToken: number;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onScopeVisualChange: (showOverlay: boolean) => void;
  onRequestScopeOff: () => void;
  onMissionEnd: (outcome: 'victory' | 'defeat', snapshot: HudSnapshot) => void;
}

const _raycaster = new THREE.Raycaster();
const _ndcCenter = new THREE.Vector2(0, 0);
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _targetVec = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _losOrigin = new THREE.Vector3();
const _losTarget = new THREE.Vector3();
const _losDir = new THREE.Vector3();
const _flashColor = new THREE.Color(0xffffff);
const _blackColor = new THREE.Color(0x14171d);

interface CoverTransitionState {
  active: boolean;
  t: number;
  duration: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromYaw: number;
  toYaw: number;
  fromPitch: number;
  toPitch: number;
  targetIdx: number;
  lastStepSlot: number;
}

export function SniperViewport({
  mission,
  mode,
  sensitivity,
  moveInputRef,
  scopeActive,
  zoomLevel,
  fireCountRef,
  reloadCountRef,
  coverChangeCountRef,
  restartToken,
  onHudUpdate,
  onScopeVisualChange,
  onRequestScopeOff,
  onMissionEnd,
}: SniperViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const modeRef = useRef(mode);
  modeRef.current = mode;

  const missionRef = useRef(mission);
  missionRef.current = mission;

  const sensRef = useRef(sensitivity);
  sensRef.current = sensitivity;

  const scopeRef = useRef(scopeActive);
  scopeRef.current = scopeActive;

  const zoomRef = useRef(zoomLevel);
  zoomRef.current = zoomLevel;

  const onHudRef = useRef(onHudUpdate);
  onHudRef.current = onHudUpdate;

  const onScopeVisRef = useRef(onScopeVisualChange);
  onScopeVisRef.current = onScopeVisualChange;

  const onRequestScopeOffRef = useRef(onRequestScopeOff);
  onRequestScopeOffRef.current = onRequestScopeOff;

  const onEndRef = useRef(onMissionEnd);
  onEndRef.current = onMissionEnd;

  const loadMissionFnRef = useRef<((m: MissionConfig) => void) | null>(null);

  useEffect(() => {
    if (loadMissionFnRef.current) {
      loadMissionFnRef.current(mission);
    }
  }, [mission, restartToken]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      62,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.08,
      360
    );
    camera.rotation.order = 'YXZ';
    scene.add(camera);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0xa8d1f0, 0x7a6a55, 0.8);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff0d6, 1.85);
    sunLight.position.set(42, 68, 35);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 160;
    const d = 48;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    // First-person detailed sniper rifle framed CoD-style in lower-right
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const rifleRig = createSniperRifle(isSoftwareGl, maxAniso);
    camera.add(rifleRig.root);

    const contactShadowTex = createContactShadowTexture();
    const stickmanFactory = createStickmanFactory(contactShadowTex);

    let currentScenario: ScenarioBuildResult | null = null;
    let actors: StickmanActor[] = [];
    let enemyHitMeshes: THREE.Object3D[] = [];

    // Non-graphic transient visual FX (dust puffs, shockwave ring, shell casing, tracers)
    interface TransientFx {
      obj: THREE.Object3D;
      life: number;
      maxLife: number;
      velocity?: THREE.Vector3;
      rotVel?: THREE.Vector3;
      expand?: boolean;
    }
    const transientFx: TransientFx[] = [];
    const puffGeo = new THREE.SphereGeometry(0.14, 7, 7);
    const dustMat = new THREE.MeshBasicMaterial({ color: 0xe2d8c5, transparent: true, opacity: 0.78 });
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.9 });
    const ringGeo = new THREE.RingGeometry(0.15, 0.24, 16);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    });
    const shellGeo = new THREE.CylinderGeometry(0.008, 0.009, 0.045, 8);
    const shellMat = new THREE.MeshStandardMaterial({
      color: 0xd4a44a,
      roughness: 0.25,
      metalness: 0.9,
    });
    const tracerMat = new THREE.LineBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.75 });
    const enemyTracerMat = new THREE.LineBasicMaterial({ color: 0xff5a36, transparent: true, opacity: 0.9 });

    // Gameplay mutable state
    let yaw = 0;
    let pitch = -0.14;
    let prevYaw = 0;
    let prevPitch = -0.14;
    let swayYaw = 0;
    let swayPitch = 0;
    let recoilPitch = 0;
    let recoilZ = 0;
    let recoilRoll = 0;
    let scopeLerp = 0; // 0 = hip-fire, 1 = scoped
    let lastOverlayVisible = false;
    let boltAnimTime = -1;
    let reloadAnimTime = -1;
    let inspectAnimTime = -1;
    let muzzleFlashTimer = 0;
    let bobPhase = 0;
    let lastFootstepCycle = 0;
    let enemyShotShake = 0;

    // Cover & stealth perception state
    let currentCoverIdx = 0;
    let repositionCountdown: number | null = null;
    let coverTransition: CoverTransitionState | null = null;
    let hasFiredFromCurrentCover = false;
    let hasEverFired = false;
    const lastShotPos = new THREE.Vector3();

    let ammoInMag = 5;
    let reserveAmmo = 20;
    let shotsFired = 0;
    let shotsHit = 0;
    let headshots = 0;
    let elapsedSeconds = 0;
    let alertTriggered = false;
    let escapeSecondsLeft = 65;
    let missionFinished = false;
    let hitFeedbackId = 0;
    let lastHitFeedback: HudSnapshot['hitFeedback'] = null;
    let hitFeedbackClearTimer = 0;

    let prevFireCount = fireCountRef.current;
    let prevReloadCount = reloadCountRef.current;
    let prevCoverChangeCount = coverChangeCountRef.current;

    const clearTransientFx = () => {
      transientFx.forEach((fx) => scene.remove(fx.obj));
      transientFx.length = 0;
    };

    const loadMission = (m: MissionConfig) => {
      clearTransientFx();
      if (currentScenario) {
        scene.remove(currentScenario.group);
        currentScenario.dispose();
        currentScenario = null;
      }
      actors.forEach((a) => scene.remove(a.group));
      actors = [];
      enemyHitMeshes = [];

      scene.background = new THREE.Color(m.skyColor);
      scene.fog = new THREE.FogExp2(m.fogColor, m.fogDensity);
      sunLight.color.set(m.sunColor);
      sunLight.intensity = m.sunIntensity;
      sunLight.position.set(...m.sunPosition);
      hemiLight.color.set(m.hemiSkyColor);
      hemiLight.groundColor.set(m.hemiGroundColor);
      hemiLight.intensity = m.hemiIntensity;

      currentScenario = buildMissionScenario(m, maxAniso);
      scene.add(currentScenario.group);

      m.enemies.forEach((ec) => {
        const actor = stickmanFactory.createActor(ec, m.escapePoint);
        actors.push(actor);
        scene.add(actor.group);
        actor.hitMeshes.forEach((hm) => enemyHitMeshes.push(hm));
      });

      currentCoverIdx = 0;
      const firstSpot = m.coverSpots[0];
      camera.position.set(
        firstSpot ? firstSpot.x : m.playerSpawn.x,
        firstSpot ? firstSpot.y : m.playerSpawn.y,
        firstSpot ? firstSpot.z : m.playerSpawn.z
      );
      yaw = firstSpot ? firstSpot.yaw : m.playerSpawn.yaw;
      pitch = firstSpot ? firstSpot.pitch : m.playerSpawn.pitch;
      prevYaw = yaw;
      prevPitch = pitch;
      swayYaw = 0;
      swayPitch = 0;
      recoilPitch = 0;
      recoilZ = 0;
      recoilRoll = 0;
      scopeLerp = 0;
      lastOverlayVisible = false;
      onScopeVisRef.current(false);
      boltAnimTime = -1;
      reloadAnimTime = -1;
      inspectAnimTime = -1;
      muzzleFlashTimer = 0;
      enemyShotShake = 0;
      bobPhase = 0;
      lastFootstepCycle = 0;

      repositionCountdown = null;
      coverTransition = null;
      hasFiredFromCurrentCover = false;
      hasEverFired = false;
      lastShotPos.copy(camera.position);

      ammoInMag = m.magSize;
      reserveAmmo = m.totalAmmo - m.magSize;
      shotsFired = 0;
      shotsHit = 0;
      headshots = 0;
      elapsedSeconds = 0;
      alertTriggered = false;
      escapeSecondsLeft = m.alertEscapeTime;
      missionFinished = false;
      lastHitFeedback = null;
      hitFeedbackClearTimer = 0;
      prevFireCount = fireCountRef.current;
      prevReloadCount = reloadCountRef.current;
      prevCoverChangeCount = coverChangeCountRef.current;

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
    };

    loadMissionFnRef.current = loadMission;
    loadMission(missionRef.current);

    let lookPointerId: number | null = null;
    let lastClientX = 0;
    let lastClientY = 0;
    const keysDown: Record<string, boolean> = {};

    const onPointerDown = (e: PointerEvent) => {
      if (modeRef.current !== 'playing' || missionFinished) return;
      if (coverTransition?.active) return;
      if (lookPointerId !== null) return;
      lookPointerId = e.pointerId;
      lastClientX = e.clientX;
      lastClientY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (modeRef.current !== 'playing' || missionFinished) return;
      if (e.pointerId !== lookPointerId) return;
      if (coverTransition?.active) return;

      const dx = e.clientX - lastClientX;
      const dy = e.clientY - lastClientY;
      lastClientX = e.clientX;
      lastClientY = e.clientY;

      const zoomScale = scopeRef.current ? 1 / Math.max(1.8, zoomRef.current * 0.72) : 1;
      const baseSpeed = 0.0032 * sensRef.current * zoomScale;

      yaw -= dx * baseSpeed;
      pitch -= dy * baseSpeed;
      yaw = THREE.MathUtils.clamp(yaw, -1.25, 1.25);
      pitch = THREE.MathUtils.clamp(pitch, -0.75, 0.35);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId === lookPointerId) {
        lookPointerId = null;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      keysDown[e.code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysDown[e.code] = false;
    };

    const domElem = renderer.domElement;
    domElem.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const hasUnobstructedLos = (
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number,
      margin = 1.2
    ): boolean => {
      _losOrigin.set(ax, ay, az);
      _losTarget.set(bx, by, bz);
      _losDir.copy(_losTarget).sub(_losOrigin);
      const dist = _losDir.length();
      if (dist < 0.05) return true;
      _losDir.divideScalar(dist);
      _raycaster.set(_losOrigin, _losDir);
      const hits = currentScenario
        ? _raycaster.intersectObjects(currentScenario.occluders, false)
        : [];
      return hits.length === 0 || hits[0].distance > dist - margin;
    };

    const startCoverChange = () => {
      if (missionFinished || coverTransition?.active) return;
      const spots = missionRef.current.coverSpots;
      if (spots.length <= 1) return;

      const nextIdx = (currentCoverIdx + 1) % spots.length;
      const dest = spots[nextIdx];
      repositionCountdown = null;
      inspectAnimTime = -1;

      if (scopeRef.current) {
        onRequestScopeOffRef.current();
      }
      if (lastOverlayVisible) {
        lastOverlayVisible = false;
        onScopeVisRef.current(false);
      }

      // Moving to a fresh cover breaks enemy line-of-sight lock on the player's old perch
      hasFiredFromCurrentCover = false;
      actors.forEach((a) => {
        a.detectProgress = 0;
        a.hasLineOfSight = false;
      });

      soundEngine.playCoverMove();

      coverTransition = {
        active: true,
        t: 0,
        duration: 0.95,
        fromPos: camera.position.clone(),
        toPos: new THREE.Vector3(dest.x, dest.y, dest.z),
        fromYaw: yaw,
        toYaw: dest.yaw,
        fromPitch: pitch,
        toPitch: dest.pitch,
        targetIdx: nextIdx,
        lastStepSlot: -1,
      };
    };

    const triggerReloadOrInspect = () => {
      if (coverTransition?.active) return;
      if (reloadAnimTime >= 0 || boltAnimTime >= 0) return;
      if (ammoInMag < missionRef.current.magSize && reserveAmmo > 0) {
        reloadAnimTime = 0;
        inspectAnimTime = -1;
        soundEngine.playReload();
      } else if (inspectAnimTime < 0 && !scopeRef.current) {
        inspectAnimTime = 0;
        soundEngine.playInspect();
      }
    };

    const spawnNonGraphicHitFx = (point: THREE.Vector3, isEnemy: boolean) => {
      const ring = new THREE.Mesh(ringGeo, ringMat.clone());
      ring.position.copy(point);
      ring.lookAt(camera.position);
      scene.add(ring);
      transientFx.push({ obj: ring, life: 0, maxLife: 0.28, expand: true });

      const count = isEnemy ? 6 : 5;
      for (let i = 0; i < count; i++) {
        const p = new THREE.Mesh(puffGeo, isEnemy ? sparkMat : dustMat);
        p.position.copy(point);
        p.scale.setScalar(0.6 + Math.random() * 0.5);
        scene.add(p);
        transientFx.push({
          obj: p,
          life: 0,
          maxLife: 0.42,
          velocity: new THREE.Vector3(
            (Math.random() - 0.5) * 3.8,
            1.1 + Math.random() * 2.2,
            (Math.random() - 0.5) * 3.8
          ),
        });
      }
    };

    const fireShot = () => {
      if (missionFinished || coverTransition?.active || boltAnimTime >= 0 || reloadAnimTime >= 0) {
        return;
      }
      if (ammoInMag <= 0) {
        triggerReloadOrInspect();
        return;
      }

      inspectAnimTime = -1;
      ammoInMag -= 1;
      shotsFired += 1;
      hasEverFired = true;
      hasFiredFromCurrentCover = true;
      lastShotPos.copy(camera.position);

      recoilPitch += scopeRef.current ? 0.024 : 0.042;
      recoilZ = 0.13;
      recoilRoll = (Math.random() < 0.5 ? 1 : -1) * 0.07;
      muzzleFlashTimer = 0.07;
      boltAnimTime = 0;
      soundEngine.playSniperShot();

      if (ammoInMag > 0) {
        soundEngine.playBoltCycle();
      }

      // Eject brass shell casing to the right during hip-fire
      if (!scopeRef.current) {
        const shell = new THREE.Mesh(shellGeo, shellMat);
        const ejectPos = new THREE.Vector3(0.24, -0.14, -0.42).applyMatrix4(camera.matrixWorld);
        shell.position.copy(ejectPos);
        scene.add(shell);
        const rightDir = new THREE.Vector3(1.8, 1.4, 0.2).applyQuaternion(camera.quaternion);
        transientFx.push({
          obj: shell,
          life: 0,
          maxLife: 0.75,
          velocity: rightDir,
          rotVel: new THREE.Vector3(12, 16, 9),
        });
      }

      _raycaster.setFromCamera(_ndcCenter, camera);
      const wallHits = currentScenario
        ? _raycaster.intersectObjects(currentScenario.occluders, false)
        : [];
      const wallDist = wallHits.length > 0 ? wallHits[0].distance : Infinity;

      const enemyHits = _raycaster.intersectObjects(enemyHitMeshes, false);

      const hitPoint = new THREE.Vector3();
      let hitEnemy = false;
      let eliminatedActor: StickmanActor | null = null;

      if (enemyHits.length > 0 && enemyHits[0].distance < wallDist) {
        const firstHit = enemyHits[0];
        const enemyId = firstHit.object.userData.enemyId as string;
        const hitZone = firstHit.object.userData.hitZone as 'head' | 'body';
        const actor = actors.find((a) => a.id === enemyId);

        if (actor && actor.alive) {
          hitEnemy = true;
          eliminatedActor = actor;
          hitPoint.copy(firstHit.point);
          shotsHit += 1;
          const isHeadshot = hitZone === 'head';
          if (isHeadshot) headshots += 1;

          actor.alive = false;
          actor.hitFlashTimer = 0.18;
          actor.detectProgress = 0;
          actor.alertIconGroup.visible = false;
          actor.questionIconGroup.visible = false;
          actor.alertRingMesh.visible = false;
          if (actor.markerMesh) actor.markerMesh.visible = false;
          soundEngine.playHit(isHeadshot);

          hitFeedbackId += 1;
          lastHitFeedback = {
            id: hitFeedbackId,
            isHeadshot,
            isElimination: true,
            isPrimary: actor.isPrimary,
          };
          hitFeedbackClearTimer = 0.75;

          spawnNonGraphicHitFx(hitPoint, true);
        }
      }

      if (!hitEnemy) {
        if (wallHits.length > 0) {
          hitPoint.copy(wallHits[0].point);
          soundEngine.playSurfaceImpact();
          spawnNonGraphicHitFx(hitPoint, false);
        } else {
          _raycaster.ray.at(120, hitPoint);
        }
      }

      const startPos = new THREE.Vector3(0.1, -0.08, -0.82).applyMatrix4(camera.matrixWorld);
      const tracerGeo = new THREE.BufferGeometry().setFromPoints([startPos, hitPoint]);
      const tracerLine = new THREE.Line(tracerGeo, tracerMat);
      scene.add(tracerLine);
      transientFx.push({ obj: tracerLine, life: 0, maxLife: 0.14 });

      // LOCAL PERCEPTION A: Witnessing an ally fall (requires proximity AND unobstructed LOS)
      let anyNewAlert = false;
      let anyNewInvestigate = false;

      if (eliminatedActor) {
        const fallen = eliminatedActor;
        actors.forEach((other) => {
          if (!other.alive || other.id === fallen.id) return;
          const distToAlly = other.group.position.distanceTo(fallen.group.position);
          if (distToAlly > 32) return;

          const sawFall = hasUnobstructedLos(
            other.group.position.x,
            other.group.position.y + 1.55,
            other.group.position.z,
            fallen.group.position.x,
            fallen.group.position.y + 1.05,
            fallen.group.position.z,
            0.9
          );
          if (!sawFall) return;

          if (other.isPrimary) {
            if (distToAlly <= 24) {
              alertTriggered = true;
              other.alerted = true;
              other.alertState = 'alert';
              other.reactTimer = 0.45;
              anyNewAlert = true;
            }
          } else {
            if (other.alertState !== 'alert') anyNewAlert = true;
            other.alertState = 'alert';
            other.alerted = true;
            other.reactTimer = 0.45;
            other.investigateTarget = new THREE.Vector3(
              THREE.MathUtils.clamp(fallen.group.position.x + (Math.random() - 0.5) * 4, -24, 24),
              other.baseY,
              THREE.MathUtils.clamp(fallen.group.position.z + (Math.random() - 0.5) * 4, -26, 8)
            );
            other.investigateTimer = 14.0;
          }
        });

        // Start 5s auto-reposition countdown if targets remain
        const remainingAlive = actors.some((a) => a.alive);
        if (remainingAlive) {
          repositionCountdown = 5.0;
        }
      }

      // LOCAL PERCEPTION B: Hearing the gunshot or nearby bullet impact (no global hive-mind)
      actors.forEach((other) => {
        if (!other.alive) return;
        const distToShotOrigin = other.group.position.distanceTo(camera.position);
        const distToImpact = other.group.position.distanceTo(hitPoint);

        // Primary only panics on direct near-miss / close impact, not distant shots
        if (other.isPrimary) {
          if (!other.alerted && distToImpact <= 10) {
            alertTriggered = true;
            other.alerted = true;
            other.alertState = 'alert';
            other.reactTimer = 0.45;
            anyNewAlert = true;
          }
          return;
        }

        const heardGunshot = distToShotOrigin <= 46;
        const heardImpact = distToImpact <= 15;
        if (!heardGunshot && !heardImpact) return;

        if (other.alertState === 'calm') {
          other.alertState = 'investigating';
          other.reactTimer = 0.32;
          anyNewInvestigate = true;

          // Investigate an approximate, noisy in-yard area (never exact sniper coordinates)
          const approxX = heardImpact
            ? hitPoint.x + (Math.random() - 0.5) * 5
            : THREE.MathUtils.lerp(other.group.position.x, camera.position.x, 0.42) +
              (Math.random() - 0.5) * 7;
          const approxZ = heardImpact
            ? hitPoint.z + (Math.random() - 0.5) * 5
            : Math.max(other.group.position.z + 5, 2) + (Math.random() - 0.5) * 4;

          other.investigateTarget = new THREE.Vector3(
            THREE.MathUtils.clamp(approxX, -24, 24),
            other.baseY,
            THREE.MathUtils.clamp(approxZ, -26, 8)
          );
          other.investigateTimer = 10.0 + Math.random() * 3.5;
        }
      });

      if (anyNewAlert) {
        soundEngine.playAlertPing();
      } else if (anyNewInvestigate) {
        soundEngine.playInvestigatePing();
      }

      if (ammoInMag === 0 && reserveAmmo > 0) {
        window.setTimeout(() => {
          if (!missionFinished && modeRef.current === 'playing') {
            triggerReloadOrInspect();
          }
        }, 280);
      }
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();
    let hudEmitAccum = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const animateWalkPose = (
      actor: StickmanActor,
      dt: number,
      moveSpeed: number,
      isRunning: boolean
    ) => {
      actor.walkPhase += dt * moveSpeed * 3.1;
      const amp = isRunning ? 0.72 : 0.48;
      const swing = Math.sin(actor.walkPhase) * amp;
      actor.leftLegPivot.rotation.x = swing;
      actor.rightLegPivot.rotation.x = -swing;
      actor.leftKneePivot.rotation.x =
        Math.max(0, -Math.cos(actor.walkPhase)) * (isRunning ? 0.65 : 0.35);
      actor.rightKneePivot.rotation.x =
        Math.max(0, Math.cos(actor.walkPhase)) * (isRunning ? 0.65 : 0.35);
      actor.leftArmPivot.rotation.x = -swing * 0.8;
      actor.leftElbowPivot.rotation.x = isRunning ? -0.75 : -0.3;
      if (!actor.config.hasWeapon) {
        actor.rightArmPivot.rotation.x = swing * 0.8;
        actor.rightElbowPivot.rotation.x = isRunning ? -0.75 : -0.3;
      } else {
        actor.rightArmPivot.rotation.x = THREE.MathUtils.damp(actor.rightArmPivot.rotation.x, -0.55, 8, dt);
        actor.rightElbowPivot.rotation.x = THREE.MathUtils.damp(actor.rightElbowPivot.rotation.x, -0.65, 8, dt);
      }
      actor.bodyGroup.rotation.x = isRunning ? 0.13 : 0.03;
    };

    const animateStandingScan = (actor: StickmanActor, dt: number, elapsed: number, scanSpeed = 1.6) => {
      actor.bodyGroup.rotation.x = Math.sin(elapsed * 1.8 + actor.walkPhase) * 0.025;
      actor.leftLegPivot.rotation.x = THREE.MathUtils.damp(actor.leftLegPivot.rotation.x, 0, 8, dt);
      actor.rightLegPivot.rotation.x = THREE.MathUtils.damp(actor.rightLegPivot.rotation.x, 0, 8, dt);
      actor.leftKneePivot.rotation.x = THREE.MathUtils.damp(actor.leftKneePivot.rotation.x, 0, 8, dt);
      actor.rightKneePivot.rotation.x = THREE.MathUtils.damp(actor.rightKneePivot.rotation.x, 0, 8, dt);
      actor.leftArmPivot.rotation.x = THREE.MathUtils.damp(actor.leftArmPivot.rotation.x, 0, 8, dt);
      actor.headGroup.rotation.y = Math.sin(elapsed * scanSpeed + actor.searchPhase) * 0.48;
      if (actor.config.hasWeapon) {
        actor.rightArmPivot.rotation.x = THREE.MathUtils.damp(actor.rightArmPivot.rotation.x, -0.55, 8, dt);
        actor.rightElbowPivot.rotation.x = THREE.MathUtils.damp(actor.rightElbowPivot.rotation.x, -0.65, 8, dt);
      }
    };

    const updateStickman = (
      actor: StickmanActor,
      dt: number,
      elapsed: number,
      isMovingPlayer: boolean
    ) => {
      if (actor.hitFlashTimer > 0) {
        actor.hitFlashTimer -= dt;
        const mat = actor.torsoMesh.material as THREE.MeshStandardMaterial;
        mat.emissive.copy(actor.hitFlashTimer > 0 ? _flashColor : _blackColor);
        mat.emissiveIntensity = actor.hitFlashTimer > 0 ? 0.9 : 0;
      }

      if (!actor.alive) {
        if (actor.fallProgress < 1) {
          actor.fallProgress = Math.min(1, actor.fallProgress + dt * 3.8);
          const ease = 1 - Math.pow(1 - actor.fallProgress, 3);
          actor.bodyGroup.rotation.x = actor.fallDir * ease * (Math.PI / 2);
          actor.bodyGroup.position.y = ease * 0.14;
          actor.leftKneePivot.rotation.x = ease * 0.65;
          actor.rightKneePivot.rotation.x = ease * 0.45;
          actor.leftArmPivot.rotation.z = -ease * 0.7;
          actor.rightArmPivot.rotation.z = ease * 0.6;
        }
        return;
      }

      if (actor.markerMesh) {
        actor.markerMesh.rotation.y += dt * 2.4;
        actor.markerMesh.position.y = 2.38 + Math.sin(elapsed * 3.5) * 0.1;
        actor.markerMesh.visible = !scopeRef.current && modeRef.current === 'playing';
      }

      // Brief startled reaction when shot heard or ally eliminated
      if (actor.reactTimer > 0) {
        actor.reactTimer -= dt;
        actor.bodyGroup.position.y = Math.sin((actor.reactTimer / 0.45) * Math.PI) * 0.16;
      } else {
        actor.bodyGroup.position.y = 0;
      }

      // Local Line-of-Sight & Player Detection:
      // Calm enemies NEVER detect or attack the player.
      // Investigating / Alerted armed guards only build detection if the player has fired from
      // their current cover (or is exposed near lastShotPos) AND has unobstructed LOS.
      const inTransition = Boolean(coverTransition?.active);
      if (
        modeRef.current === 'playing' &&
        !inTransition &&
        actor.alertState !== 'calm' &&
        actor.config.hasWeapon &&
        !actor.isPrimary
      ) {
        const distToCamera = actor.group.position.distanceTo(camera.position);
        const distFromLastShot = hasEverFired ? camera.position.distanceTo(lastShotPos) : 999;
        const playerExposed =
          hasFiredFromCurrentCover || distFromLastShot < 6.5 || distToCamera < 24;

        if (playerExposed) {
          const hasLos = hasUnobstructedLos(
            actor.group.position.x,
            actor.group.position.y + 1.55,
            actor.group.position.z,
            camera.position.x,
            camera.position.y - 0.15,
            camera.position.z,
            1.4
          );
          actor.hasLineOfSight = hasLos;

          if (hasLos) {
            const stateMult = actor.alertState === 'investigating' ? 0.5 : 1.0;
            const moveMult = isMovingPlayer ? 0.55 : 1.0;
            const detectRate = (stateMult * moveMult) / missionRef.current.detectDuration;
            actor.detectProgress = Math.min(1, actor.detectProgress + dt * detectRate);
            if (actor.detectProgress > 0.35 && actor.alertState === 'investigating') {
              actor.alertState = 'alert';
              actor.alerted = true;
            }
          } else {
            actor.detectProgress = Math.max(0, actor.detectProgress - dt * 0.55);
          }
        } else {
          actor.hasLineOfSight = false;
          actor.detectProgress = Math.max(0, actor.detectProgress - dt * 0.75);
        }
      } else {
        actor.hasLineOfSight = false;
        actor.detectProgress = Math.max(0, actor.detectProgress - dt * 0.8);
      }

      // 3D "?" and "!" overhead perception icons
      const isPlaying = modeRef.current === 'playing';
      const showAlertIcon =
        isPlaying && (actor.alertState === 'alert' || actor.alertState === 'searching' || actor.detectProgress > 0.25);
      const showQuestionIcon = isPlaying && !showAlertIcon && actor.alertState === 'investigating';

      actor.alertIconGroup.visible = showAlertIcon;
      actor.questionIconGroup.visible = showQuestionIcon;
      actor.alertRingMesh.visible = isPlaying && actor.detectProgress > 0.45;

      if (actor.questionIconGroup.visible) {
        actor.questionIconGroup.lookAt(camera.position);
        actor.questionIconGroup.position.y = 2.08 + Math.sin(elapsed * 4.2 + actor.searchPhase) * 0.06;
      }
      if (actor.alertIconGroup.visible) {
        actor.alertIconGroup.lookAt(camera.position);
        const pulse = actor.detectProgress > 0.25 ? 0.9 + Math.sin(elapsed * 12) * 0.14 : 0.9;
        actor.alertIconGroup.scale.setScalar(pulse);
      }
      if (actor.alertRingMesh.visible) {
        actor.alertRingMesh.lookAt(camera.position);
        actor.alertRingMesh.scale.setScalar(1 + Math.sin(elapsed * 14) * 0.22);
      }

      // If armed guard has visual lock & is actively aiming at player's exposed firing spot
      if (actor.detectProgress > 0.35 && actor.hasLineOfSight && isPlaying) {
        const dx = camera.position.x - actor.group.position.x;
        const dz = camera.position.z - actor.group.position.z;
        const targetAngle = Math.atan2(dx, dz);
        const angleDiff = Math.atan2(
          Math.sin(targetAngle - actor.group.rotation.y),
          Math.cos(targetAngle - actor.group.rotation.y)
        );
        actor.group.rotation.y += angleDiff * Math.min(1, dt * 8);
        actor.leftLegPivot.rotation.x = THREE.MathUtils.damp(actor.leftLegPivot.rotation.x, 0.08, 8, dt);
        actor.rightLegPivot.rotation.x = THREE.MathUtils.damp(actor.rightLegPivot.rotation.x, -0.08, 8, dt);
        actor.leftKneePivot.rotation.x = THREE.MathUtils.damp(actor.leftKneePivot.rotation.x, 0.15, 8, dt);
        actor.rightKneePivot.rotation.x = THREE.MathUtils.damp(actor.rightKneePivot.rotation.x, 0.15, 8, dt);
        actor.rightArmPivot.rotation.x = THREE.MathUtils.damp(actor.rightArmPivot.rotation.x, -1.25, 10, dt);
        actor.rightElbowPivot.rotation.x = THREE.MathUtils.damp(actor.rightElbowPivot.rotation.x, -0.35, 10, dt);
        actor.bodyGroup.rotation.x = 0.05;
        return;
      }

      // Primary target fleeing only when directly alerted
      const wps = actor.config.waypoints;
      if (actor.isPrimary && actor.alerted && isPlaying) {
        const dx = actor.escapeTarget.x - actor.group.position.x;
        const dz = actor.escapeTarget.z - actor.group.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.8) {
          actor.escaped = true;
          return;
        }
        if (actor.group.position.y > 0.05) {
          actor.group.position.y = Math.max(0, actor.group.position.y - dt * 3.5);
        }
        const fleeSpeed = Math.max(3.2, actor.config.speed * 1.25);
        actor.group.position.x += (dx / dist) * fleeSpeed * dt;
        actor.group.position.z += (dz / dist) * fleeSpeed * dt;
        actor.group.rotation.y = Math.atan2(dx, dz);
        animateWalkPose(actor, dt, fleeSpeed, true);
        return;
      }

      // Investigating / Alert Searching Movement (only guards on ground level or able to move)
      if (actor.alertState !== 'calm' && isPlaying) {
        actor.investigateTimer -= dt;
        if (actor.investigateTimer <= 0 && actor.detectProgress <= 0.05) {
          actor.alertState = 'calm';
          actor.alerted = false;
          actor.investigateTarget = null;
        } else if (actor.investigateTarget && actor.config.behavior !== 'idle') {
          const dx = actor.investigateTarget.x - actor.group.position.x;
          const dz = actor.investigateTarget.z - actor.group.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 1.8) {
            const invSpeed =
              actor.alertState === 'alert'
                ? Math.max(2.3, actor.config.speed * 1.1)
                : Math.max(1.75, actor.config.speed * 0.92);
            actor.group.position.x += (dx / dist) * invSpeed * dt;
            actor.group.position.z += (dz / dist) * invSpeed * dt;
            actor.group.position.y = THREE.MathUtils.damp(actor.group.position.y, actor.baseY, 8, dt);

            const targetAngle = Math.atan2(dx, dz);
            const angleDiff = Math.atan2(
              Math.sin(targetAngle - actor.group.rotation.y),
              Math.cos(targetAngle - actor.group.rotation.y)
            );
            actor.group.rotation.y += angleDiff * Math.min(1, dt * 7);
            actor.headGroup.rotation.y = Math.sin(elapsed * 2.5 + actor.searchPhase) * 0.25;
            animateWalkPose(actor, dt, invSpeed, invSpeed > 3.1);
            return;
          }
          // Arrived at investigation zone: look around (or glance toward last shot direction)
          if (hasEverFired) {
            const lookDx = lastShotPos.x - actor.group.position.x;
            const lookDz = lastShotPos.z - actor.group.position.z;
            const lookAngle = Math.atan2(lookDx, lookDz) + Math.sin(elapsed * 0.9 + actor.searchPhase) * 0.55;
            const diff = Math.atan2(
              Math.sin(lookAngle - actor.group.rotation.y),
              Math.cos(lookAngle - actor.group.rotation.y)
            );
            actor.group.rotation.y += diff * Math.min(1, dt * 3);
          }
          animateStandingScan(actor, dt, elapsed, 2.4);
          return;
        } else if (actor.config.behavior === 'idle') {
          // Watchtower / stationary guards turn slowly toward approximate sound / last shot & scan
          if (hasEverFired) {
            const lookDx = lastShotPos.x - actor.group.position.x;
            const lookDz = lastShotPos.z - actor.group.position.z;
            const lookAngle = Math.atan2(lookDx, lookDz) + Math.sin(elapsed * 0.8 + actor.searchPhase) * 0.5;
            const diff = Math.atan2(
              Math.sin(lookAngle - actor.group.rotation.y),
              Math.cos(lookAngle - actor.group.rotation.y)
            );
            actor.group.rotation.y += diff * Math.min(1, dt * 2.8);
          }
          animateStandingScan(actor, dt, elapsed, 2.1);
          return;
        }
      }

      // Standard Calm Idle / Patrol / Run
      if (actor.config.behavior === 'idle' || wps.length <= 1) {
        animateStandingScan(actor, dt, elapsed, 1.3);
        return;
      }

      if (actor.pauseTimer > 0) {
        actor.pauseTimer -= dt;
        animateStandingScan(actor, dt, elapsed, 2.0);
        return;
      }

      actor.headGroup.rotation.y = THREE.MathUtils.damp(actor.headGroup.rotation.y, 0, 6, dt);
      const targetWp = wps[actor.waypointIndex % wps.length];
      const ty = targetWp.y ?? actor.baseY;
      const dx = targetWp.x - actor.group.position.x;
      const dz = targetWp.z - actor.group.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.25) {
        actor.pauseTimer = targetWp.pause ?? 0.5;
        if (actor.config.behavior === 'patrol_change' && Math.random() < 0.4 && wps.length > 2) {
          actor.waypointIndex = (actor.waypointIndex - 1 + wps.length) % wps.length;
        } else {
          actor.waypointIndex = (actor.waypointIndex + 1) % wps.length;
        }
        return;
      }

      const moveSpeed = actor.config.speed;
      actor.group.position.x += (dx / dist) * moveSpeed * dt;
      actor.group.position.z += (dz / dist) * moveSpeed * dt;
      actor.group.position.y = THREE.MathUtils.damp(actor.group.position.y, ty, 8, dt);

      const targetAngle = Math.atan2(dx, dz);
      const angleDiff = Math.atan2(
        Math.sin(targetAngle - actor.group.rotation.y),
        Math.cos(targetAngle - actor.group.rotation.y)
      );
      actor.group.rotation.y += angleDiff * Math.min(1, dt * 8);

      animateWalkPose(actor, dt, moveSpeed, actor.config.behavior === 'run' || moveSpeed > 3.5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const totalElapsed = clock.elapsedTime;
      const curMission = missionRef.current;
      const curMode = modeRef.current;

      if (currentScenario) {
        currentScenario.update(dt, totalElapsed);
      }

      // Aspect-safe CoD-style hip-fire rifle placement (bottom-right)
      const aspectFactor = THREE.MathUtils.clamp(camera.aspect / 1.35, 0.72, 1.12);
      const hipPosX = 0.21 * aspectFactor;
      const hipPosY = -0.21;
      const hipPosZ = -0.68;
      const hipRotX = 0.03;
      const hipRotY = 0.27;
      const hipRotZ = -0.05;

      // Menu showcase camera + full rifle presentation
      if (curMode === 'menu' || curMode === 'missions' || curMode === 'settings') {
        camera.position.set(
          curMission.playerSpawn.x + Math.sin(totalElapsed * 0.25) * 1.2,
          curMission.playerSpawn.y,
          curMission.playerSpawn.z
        );
        camera.rotation.set(
          curMission.playerSpawn.pitch + Math.sin(totalElapsed * 0.4) * 0.015,
          curMission.playerSpawn.yaw + Math.sin(totalElapsed * 0.22) * 0.14,
          0
        );
        camera.fov = 58;
        camera.updateProjectionMatrix();

        rifleRig.root.visible = true;
        rifleRig.root.position.set(
          hipPosX,
          hipPosY + Math.sin(totalElapsed * 1.4) * 0.004,
          hipPosZ
        );
        rifleRig.root.rotation.set(hipRotX, hipRotY, hipRotZ);
        rifleRig.weaponGroup.position.set(0, 0, 0);
        rifleRig.weaponGroup.rotation.set(0, 0, 0);

        actors.forEach((a) => updateStickman(a, dt, totalElapsed, false));
        renderer.render(scene, camera);
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
        return;
      }

      // Active Gameplay
      if (curMode === 'playing' && !missionFinished) {
        elapsedSeconds += dt;

        if (coverChangeCountRef.current !== prevCoverChangeCount) {
          prevCoverChangeCount = coverChangeCountRef.current;
          startCoverChange();
        }
        if (fireCountRef.current !== prevFireCount) {
          prevFireCount = fireCountRef.current;
          fireShot();
        }
        if (reloadCountRef.current !== prevReloadCount) {
          prevReloadCount = reloadCountRef.current;
          triggerReloadOrInspect();
        }

        // Countdown to automatic cover change after eliminating an enemy
        if (repositionCountdown !== null && !coverTransition?.active) {
          repositionCountdown -= dt;
          if (repositionCountdown <= 0) {
            repositionCountdown = null;
            startCoverChange();
          }
        }

        let isMoving = false;
        let carryBlend = 0;
        let carryStepBob = 0;

        if (coverTransition?.active) {
          coverTransition.t += dt / coverTransition.duration;
          const u = Math.min(1, coverTransition.t);
          const s = u * u * (3 - 2 * u);

          camera.position.lerpVectors(coverTransition.fromPos, coverTransition.toPos, s);
          // Step slightly back along the ridge so camera glides cleanly behind cover walls
          camera.position.z += Math.sin(u * Math.PI) * 1.45;
          camera.position.y +=
            Math.sin(u * Math.PI * 5) * 0.055 - Math.sin(u * Math.PI) * 0.22;

          yaw = THREE.MathUtils.lerp(coverTransition.fromYaw, coverTransition.toYaw, s);
          pitch = THREE.MathUtils.lerp(coverTransition.fromPitch, coverTransition.toPitch, s);
          prevYaw = yaw;
          prevPitch = pitch;

          const stepSlot = Math.floor(u * 4);
          if (stepSlot > coverTransition.lastStepSlot && stepSlot < 4) {
            coverTransition.lastStepSlot = stepSlot;
            soundEngine.playFootstep();
          }

          carryBlend = Math.sin(u * Math.PI);
          carryStepBob = Math.sin(u * Math.PI * 6) * 0.015;
          isMoving = true;

          if (coverTransition.t >= 1) {
            camera.position.copy(coverTransition.toPos);
            yaw = coverTransition.toYaw;
            pitch = coverTransition.toPitch;
            currentCoverIdx = coverTransition.targetIdx;
            coverTransition = null;
            soundEngine.playCoverSettle();
          }
        } else {
          // Player lateral movement within current cover / ridge
          let moveX = moveInputRef.current.x;
          let moveY = moveInputRef.current.y;
          if (keysDown['KeyA'] || keysDown['ArrowLeft']) moveX -= 1;
          if (keysDown['KeyD'] || keysDown['ArrowRight']) moveX += 1;
          if (keysDown['KeyW'] || keysDown['ArrowUp']) moveY += 1;
          if (keysDown['KeyS'] || keysDown['ArrowDown']) moveY -= 1;

          const moveLen = Math.hypot(moveX, moveY);
          isMoving = moveLen > 0.08;
          if (isMoving) {
            const normX = moveLen > 1 ? moveX / moveLen : moveX;
            const normY = moveLen > 1 ? moveY / moveLen : moveY;
            const moveSpeed = scopeRef.current ? 2.4 : 4.8;

            _forward.set(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
            _right.set(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

            camera.position.addScaledVector(_right, normX * moveSpeed * dt);
            camera.position.addScaledVector(_forward, normY * moveSpeed * dt);

            camera.position.x = THREE.MathUtils.clamp(
              camera.position.x,
              curMission.moveBounds.minX,
              curMission.moveBounds.maxX
            );
            camera.position.z = THREE.MathUtils.clamp(
              camera.position.z,
              curMission.moveBounds.minZ,
              curMission.moveBounds.maxZ
            );
            bobPhase += dt * (scopeRef.current ? 5.5 : 8.5);
            const stepCycle = Math.floor(bobPhase / Math.PI);
            if (stepCycle !== lastFootstepCycle) {
              lastFootstepCycle = stepCycle;
              soundEngine.playFootstep();
            }
          }
        }

        // Recoil, Turn Inertia & Smooth ADS Scope Transition
        const dYaw = yaw - prevYaw;
        const dPitch = pitch - prevPitch;
        prevYaw = yaw;
        prevPitch = pitch;
        swayYaw = THREE.MathUtils.damp(swayYaw, THREE.MathUtils.clamp(dYaw * 2.5, -0.06, 0.06), 12, dt);
        swayPitch = THREE.MathUtils.damp(swayPitch, THREE.MathUtils.clamp(dPitch * 2.5, -0.05, 0.05), 12, dt);

        recoilPitch = THREE.MathUtils.damp(recoilPitch, 0, 10, dt);
        recoilZ = THREE.MathUtils.damp(recoilZ, 0, 14, dt);
        recoilRoll = THREE.MathUtils.damp(recoilRoll, 0, 12, dt);
        enemyShotShake = THREE.MathUtils.damp(enemyShotShake, 0, 10, dt);

        const targetScopeLerp = scopeRef.current && !coverTransition?.active ? 1 : 0;
        scopeLerp = THREE.MathUtils.damp(scopeLerp, targetScopeLerp, 16, dt);

        const showOverlayNow = scopeRef.current && !coverTransition?.active && scopeLerp > 0.65;
        if (showOverlayNow !== lastOverlayVisible) {
          lastOverlayVisible = showOverlayNow;
          onScopeVisRef.current(showOverlayNow);
        }

        const targetFov =
          scopeRef.current && !coverTransition?.active ? (zoomRef.current >= 8 ? 9.5 : 16.5) : 62;
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 14, dt);
          camera.updateProjectionMatrix();
        }

        const swayAmp = scopeRef.current ? 0.0007 : 0.00035;
        const breathX = Math.sin(totalElapsed * 1.5) * swayAmp;
        const breathY = Math.cos(totalElapsed * 2.1) * swayAmp * 1.2;
        const shakeX = enemyShotShake > 0.001 ? (Math.random() - 0.5) * enemyShotShake : 0;
        const shakeY = enemyShotShake > 0.001 ? (Math.random() - 0.5) * enemyShotShake : 0;

        camera.rotation.set(pitch + recoilPitch + breathY + shakeY, yaw + breathX + shakeX, 0);

        // Rifle visibility & CoD-style ADS/Walk/Reload/Inspect/Cover-Carry animations
        rifleRig.root.visible = !showOverlayNow;
        if (rifleRig.root.visible) {
          const bobX = isMoving && !coverTransition?.active ? Math.sin(bobPhase) * 0.012 : 0;
          const bobY = isMoving && !coverTransition?.active ? Math.abs(Math.cos(bobPhase)) * 0.012 : 0;
          const breathGunY = Math.sin(totalElapsed * 1.6) * 0.003;

          const adsX = THREE.MathUtils.lerp(hipPosX, 0, scopeLerp);
          const adsY = THREE.MathUtils.lerp(hipPosY, -0.072, scopeLerp);
          const adsZ = THREE.MathUtils.lerp(hipPosZ, -0.34, scopeLerp);
          const adsRotX = THREE.MathUtils.lerp(hipRotX, 0, scopeLerp);
          const adsRotY = THREE.MathUtils.lerp(hipRotY, 0, scopeLerp);
          const adsRotZ = THREE.MathUtils.lerp(hipRotZ, 0, scopeLerp);

          rifleRig.root.position.set(
            adsX + bobX * (1 - scopeLerp * 0.7) - swayYaw * 0.35,
            adsY - bobY * (1 - scopeLerp * 0.7) + breathGunY - swayPitch * 0.35,
            adsZ + recoilZ
          );
          rifleRig.root.rotation.set(
            adsRotX + recoilPitch * 1.6 + swayPitch * 0.6,
            adsRotY - swayYaw * 0.8,
            adsRotZ + recoilRoll
          );

          if (carryBlend > 0.01) {
            rifleRig.weaponGroup.rotation.set(
              carryBlend * 0.28,
              carryBlend * 0.62,
              carryBlend * 0.18
            );
            rifleRig.weaponGroup.position.set(
              -carryBlend * 0.08,
              -carryBlend * 0.09 + carryStepBob,
              carryBlend * 0.05
            );
            rifleRig.magazineGroup.position.y = -0.08;
            rifleRig.leftArmGroup.position.set(0, -carryBlend * 0.02, 0);
          } else if (reloadAnimTime >= 0) {
            const rt = reloadAnimTime / 1.05;
            const tilt = Math.sin(rt * Math.PI);
            rifleRig.weaponGroup.rotation.set(tilt * 0.24, tilt * 0.22, tilt * 0.32);
            rifleRig.weaponGroup.position.set(-tilt * 0.04, -tilt * 0.05, 0);

            const magDrop = rt < 0.72 ? Math.sin((rt / 0.72) * Math.PI) : 0;
            rifleRig.magazineGroup.position.y = -0.08 - magDrop * 0.16;
            rifleRig.leftArmGroup.position.set(0, -magDrop * 0.14, magDrop * 0.06);
          } else if (inspectAnimTime >= 0) {
            const it = inspectAnimTime / 1.8;
            const wave = Math.sin(it * Math.PI);
            rifleRig.weaponGroup.rotation.set(wave * 0.12, -wave * 0.48, wave * 0.25);
            rifleRig.weaponGroup.position.set(-wave * 0.05, wave * 0.03, 0.03 * wave);
            rifleRig.magazineGroup.position.y = -0.08;
            rifleRig.leftArmGroup.position.set(0, 0, 0);
          } else {
            rifleRig.weaponGroup.rotation.set(0, 0, 0);
            rifleRig.weaponGroup.position.set(0, 0, 0);
            rifleRig.magazineGroup.position.y = -0.08;
            rifleRig.leftArmGroup.position.set(0, 0, 0);
          }
        }

        // Bolt action + right hand cycling animation
        if (boltAnimTime >= 0) {
          boltAnimTime += dt;
          const t = boltAnimTime / 0.58;
          if (t >= 1) {
            boltAnimTime = -1;
            rifleRig.boltGroup.rotation.z = 0;
            rifleRig.boltGroup.position.z = 0.02;
            rifleRig.rightArmGroup.position.set(0, 0, 0);
            rifleRig.rightArmGroup.rotation.set(0, 0, 0);
          } else {
            const lift = t < 0.2 ? t / 0.2 : t > 0.8 ? (1 - t) / 0.2 : 1;
            const slide = t > 0.2 && t < 0.8 ? Math.sin(((t - 0.2) / 0.6) * Math.PI) : 0;
            rifleRig.boltGroup.rotation.z = lift * 0.95;
            rifleRig.boltGroup.position.z = 0.02 + slide * 0.085;
            rifleRig.rightArmGroup.position.set(lift * 0.02, lift * 0.065, slide * 0.075);
            rifleRig.rightArmGroup.rotation.set(0, 0, -lift * 0.14);
          }
        }

        if (reloadAnimTime >= 0) {
          reloadAnimTime += dt;
          if (reloadAnimTime >= 1.05) {
            reloadAnimTime = -1;
            const needed = curMission.magSize - ammoInMag;
            const loaded = Math.min(needed, reserveAmmo);
            ammoInMag += loaded;
            reserveAmmo -= loaded;
          }
        }

        if (inspectAnimTime >= 0) {
          inspectAnimTime += dt;
          if (inspectAnimTime >= 1.8) {
            inspectAnimTime = -1;
          }
        }

        if (muzzleFlashTimer > 0) {
          muzzleFlashTimer -= dt;
          rifleRig.muzzleFlash.visible = !showOverlayNow && muzzleFlashTimer > 0;
          (rifleRig.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = Math.max(
            0,
            muzzleFlashTimer / 0.07
          );
          rifleRig.muzzleLight.intensity = muzzleFlashTimer > 0 ? 3.5 : 0;
        } else {
          rifleRig.muzzleFlash.visible = false;
          rifleRig.muzzleLight.intensity = 0;
        }

        // Update Stickman enemies & check if any armed guard fires at player
        let attacker: StickmanActor | null = null;
        let maxDetectActor: StickmanActor | null = null;
        let maxDetectLevel = 0;

        actors.forEach((a) => {
          updateStickman(a, dt, totalElapsed, isMoving);
          if (a.alive && a.detectProgress > maxDetectLevel) {
            maxDetectLevel = a.detectProgress;
            maxDetectActor = a;
          }
          if (a.alive && a.detectProgress >= 1 && !attacker) {
            attacker = a;
          }
        });

        if (maxDetectLevel > 0.25) {
          soundEngine.playDangerPing(maxDetectLevel);
        }

        // Update transient sparks/dust/shells
        for (let i = transientFx.length - 1; i >= 0; i--) {
          const fx = transientFx[i];
          fx.life += dt;
          if (fx.life >= fx.maxLife) {
            scene.remove(fx.obj);
            transientFx.splice(i, 1);
          } else {
            if (fx.velocity) {
              fx.velocity.y -= 9.8 * dt;
              fx.obj.position.addScaledVector(fx.velocity, dt);
            }
            if (fx.rotVel) {
              fx.obj.rotation.x += fx.rotVel.x * dt;
              fx.obj.rotation.y += fx.rotVel.y * dt;
              fx.obj.rotation.z += fx.rotVel.z * dt;
            }
            if (fx.expand) {
              const s = 1 + (fx.life / fx.maxLife) * 3.5;
              fx.obj.scale.setScalar(s);
              const mesh = fx.obj as THREE.Mesh;
              (mesh.material as THREE.MeshBasicMaterial).opacity = 1 - fx.life / fx.maxLife;
            }
          }
        }

        if (hitFeedbackClearTimer > 0) {
          hitFeedbackClearTimer -= dt;
          if (hitFeedbackClearTimer <= 0) {
            lastHitFeedback = null;
          }
        }

        const primaryActor = actors.find((a) => a.isPrimary);
        const primaryAlive = primaryActor ? primaryActor.alive : false;
        if (alertTriggered && primaryAlive) {
          escapeSecondsLeft = Math.max(0, escapeSecondsLeft - dt);
        }

        // Check Enemy Shot Defeat
        if (attacker) {
          const shooter = attacker as StickmanActor;
          const shooterOrigin = new THREE.Vector3();
          shooter.muzzlePoint.getWorldPosition(shooterOrigin);
          const hitPlayerPos = camera.position.clone().add(new THREE.Vector3(0, -0.2, 0));
          const shotGeo = new THREE.BufferGeometry().setFromPoints([shooterOrigin, hitPlayerPos]);
          const shotLine = new THREE.Line(shotGeo, enemyTracerMat);
          scene.add(shotLine);
          transientFx.push({ obj: shotLine, life: 0, maxLife: 0.45 });

          enemyShotShake = 0.08;
          soundEngine.playEnemyShot();
          missionFinished = true;
          soundEngine.playDefeat();
          const finalSnap = buildHudSnapshot(
            actors.filter((a) => !a.alive).length,
            primaryActor,
            maxDetectActor,
            maxDetectLevel,
            'shot'
          );
          onHudRef.current(finalSnap);
          onEndRef.current('defeat', finalSnap);
          renderer.render(scene, camera);
          if (isSoftwareGl) afterDraw(tick);
          else frameId = requestAnimationFrame(tick);
          return;
        }

        const eliminatedCount = actors.filter((a) => !a.alive).length;
        const allEliminated = eliminatedCount === actors.length;
        const primaryEscaped =
          primaryActor &&
          primaryActor.alive &&
          (primaryActor.escaped || (alertTriggered && escapeSecondsLeft <= 0));
        const outOfAmmo =
          ammoInMag === 0 && reserveAmmo === 0 && reloadAnimTime < 0 && !allEliminated;

        if (allEliminated) {
          missionFinished = true;
          soundEngine.playVictory();
          const finalSnap = buildHudSnapshot(
            eliminatedCount,
            primaryActor,
            maxDetectActor,
            0
          );
          onHudRef.current(finalSnap);
          onEndRef.current('victory', finalSnap);
        } else if (primaryEscaped || outOfAmmo) {
          missionFinished = true;
          soundEngine.playDefeat();
          const finalSnap = buildHudSnapshot(
            eliminatedCount,
            primaryActor,
            maxDetectActor,
            maxDetectLevel,
            primaryEscaped ? 'escaped' : 'ammo'
          );
          onHudRef.current(finalSnap);
          onEndRef.current('defeat', finalSnap);
        } else {
          hudEmitAccum += dt;
          if (hudEmitAccum >= 0.05) {
            hudEmitAccum = 0;
            onHudRef.current(
              buildHudSnapshot(eliminatedCount, primaryActor, maxDetectActor, maxDetectLevel)
            );
          }
        }
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    const buildHudSnapshot = (
      eliminatedCount: number,
      primaryActor?: StickmanActor,
      dangerActor: StickmanActor | null = null,
      dangerLevel = 0,
      defeatReason: 'escaped' | 'ammo' | 'shot' | null = null
    ): HudSnapshot => {
      let px = 0.5;
      let py = 0.5;
      let pVisible = false;

      if (primaryActor && primaryActor.alive) {
        _targetVec.copy(primaryActor.group.position);
        _targetVec.y += 2.45;
        _projVec.copy(_targetVec).project(camera);
        if (_projVec.z < 1) {
          px = (_projVec.x + 1) * 0.5;
          py = (1 - _projVec.y) * 0.5;
          pVisible = px >= 0.05 && px <= 0.95 && py >= 0.08 && py <= 0.92;
        }
      }

      let dx = 0.5;
      let dy = 0.5;
      let dVisible = false;
      if (dangerActor && dangerActor.alive && dangerLevel > 0.25) {
        _targetVec.copy(dangerActor.group.position);
        _targetVec.y += 2.35;
        _projVec.copy(_targetVec).project(camera);
        if (_projVec.z < 1) {
          dx = THREE.MathUtils.clamp((_projVec.x + 1) * 0.5, 0.06, 0.94);
          dy = THREE.MathUtils.clamp((1 - _projVec.y) * 0.5, 0.12, 0.88);
          dVisible = true;
        }
      }

      let investigatingCount = 0;
      let alertedCount = 0;
      actors.forEach((a) => {
        if (!a.alive) return;
        if (a.alertState === 'investigating') investigatingCount += 1;
        else if (a.alertState === 'alert' || a.alertState === 'searching') alertedCount += 1;
      });

      const m = missionRef.current;
      return {
        targetsEliminated: eliminatedCount,
        totalTargets: actors.length,
        primaryEliminated: primaryActor ? !primaryActor.alive : false,
        ammoInMag,
        reserveAmmo,
        magSize: m.magSize,
        isReloading: reloadAnimTime >= 0,
        isScoped: scopeRef.current,
        zoomLevel: scopeRef.current ? zoomRef.current : 1,
        alertTriggered,
        escapeSecondsLeft,
        escapeProgress: alertTriggered ? Math.max(0, escapeSecondsLeft / m.alertEscapeTime) : 1,
        dangerLevel,
        dangerScreenPos: { x: dx, y: dy, visible: dVisible },
        coverIndex: currentCoverIdx,
        coverCount: m.coverSpots.length,
        isChangingCover: Boolean(coverTransition?.active),
        repositionCountdown,
        investigatingCount,
        alertedCount,
        shotsFired,
        shotsHit,
        headshots,
        elapsedSeconds,
        defeatReason,
        hitFeedback: lastHitFeedback,
        primaryScreenPos: { x: px, y: py, visible: pVisible },
      };
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      domElem.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);

      clearTransientFx();
      if (currentScenario) currentScenario.dispose();
      stickmanFactory.dispose();
      contactShadowTex.dispose();
      rifleRig.dispose();
      puffGeo.dispose();
      dustMat.dispose();
      sparkMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      shellGeo.dispose();
      shellMat.dispose();
      tracerMat.dispose();
      enemyTracerMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (domElem.parentNode === container) {
        container.removeChild(domElem);
      }
    };
  }, []);

  return <div ref={mountRef} className="w-full h-full touch-none-canvas" />;
}
