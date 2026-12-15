import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CHARACTERS,
  CharacterId,
  GameState,
  HudState,
  LaneIndex,
} from './types';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  buildFullBlockade,
  buildGoldCoin,
  buildHighGantry,
  buildLowBarrier,
  buildRunnerCharacter,
  buildTrainCar,
  RunnerRig,
} from './models';
import { buildCityChunk, CHUNK_COUNT, CHUNK_LENGTH } from './cityBuilder';
import { soundEngine } from './audio';

const LANE_WIDTH = 3.0;
const BASE_SPEED = 19.5;
const MAX_SPEED = 44.0;
const SPEED_ACCEL = 0.28; // m/s per second of survival
const JUMP_VELOCITY = 14.8;
const GRAVITY = 39.0;
const SLIDE_DURATION = 0.68;

type ObstacleKind = 'lowBarrier' | 'highGantry' | 'fullBlockade' | 'train' | 'rampTrain';

interface ActiveObstacle {
  id: number;
  kind: ObstacleKind;
  lane: LaneIndex;
  z: number;
  extraSpeed: number;
  mesh: THREE.Group;
}

interface ActiveCoin {
  lane: LaneIndex;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  mesh: THREE.Group;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();

function createSafeRenderer(): THREE.WebGLRenderer {
  const attempts: THREE.WebGLRendererParameters[] = [
    { antialias: true, powerPreference: 'default', alpha: false },
    { antialias: false, powerPreference: 'default', alpha: false },
    { antialias: false, failIfMajorPerformanceCaveat: false },
  ];

  let lastError: unknown = null;
  for (const params of attempts) {
    try {
      return new THREE.WebGLRenderer(params);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('WebGL could not be initialized on this device.');
}

function detectSoftwareGl(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class RunnerEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextures;
  private isSoftwareGl: boolean;
  private resizeObserver: ResizeObserver | null = null;

  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();

  private gameState: GameState = 'menu';
  private activeCharId: CharacterId = 'kairo';
  private runner!: RunnerRig;
  private cityChunks: THREE.Group[] = [];
  private obstacles: ActiveObstacle[] = [];
  private coins: ActiveCoin[] = [];
  private particles: BurstParticle[] = [];

  private sharedCoinMat: THREE.MeshStandardMaterial;
  private sharedCoinInnerMat: THREE.MeshStandardMaterial;
  private particleGeo: THREE.OctahedronGeometry;
  private particleMat: THREE.MeshBasicMaterial;

  // Player physics & kinematics
  private targetLane: LaneIndex = 0;
  private playerX = 0;
  private playerY = 0;
  private playerVy = 0;
  private isJumping = false;
  private isSliding = false;
  private slideTimer = 0;
  private laneTilt = 0;
  private runCycle = 0;
  private crashTimer = 0;
  private shakeIntensity = 0;

  // World & progression state
  private worldSpeed = BASE_SPEED;
  private distance = 0;
  private runCoins = 0;
  private totalCoins = 0;
  private highScore = 0;
  private isNewBest = false;
  private nextSpawnZ = -48;
  private obstacleCounter = 1;
  private lastHudEmit = 0;

  // Callbacks to React UI
  private onHudUpdate: (hud: HudState) => void;
  private onGameStateChange: (state: GameState) => void;
  private onFatalError?: (message: string) => void;
  private isMobile: boolean;

  // Unified Touch & Pointer swipe state
  private swipeActive = false;
  private swipePointerId: number | null = null;
  private swipeStartX = 0;
  private swipeStartY = 0;
  private swipeHandled = false;
  private usingTouchEvents = false;

  constructor(
    container: HTMLElement,
    initialChar: CharacterId,
    onHudUpdate: (hud: HudState) => void,
    onGameStateChange: (state: GameState) => void,
    onFatalError?: (message: string) => void
  ) {
    this.container = container;
    this.activeCharId = initialChar;
    this.onHudUpdate = onHudUpdate;
    this.onGameStateChange = onGameStateChange;
    this.onFatalError = onFatalError;
    this.isMobile =
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') ||
      Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);

    this.loadSavedProgress();

    this.renderer = createSafeRenderer();
    this.isSoftwareGl = detectSoftwareGl(this.renderer);

    const initW = Math.max(1, container.clientWidth || window.innerWidth || 360);
    const initH = Math.max(1, container.clientHeight || window.innerHeight || 640);

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setClearColor(0x60a5fa, 1);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(initW, initH);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.backgroundColor = '#020617';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Scene & golden-hour atmosphere
    this.scene = new THREE.Scene();
    const horizonColor = 0xf4a261;
    this.scene.background = new THREE.Color(0x60a5fa);
    this.scene.fog = new THREE.FogExp2(horizonColor, 0.0082);

    // Safe procedural studio environment reflection (skip on mobile WebGL drivers to avoid float FBO issues)
    if (!this.isMobile) {
      try {
        const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
        const roomEnv = new RoomEnvironment();
        this.scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
        pmremGenerator.dispose();
      } catch {
        // Fallback gracefully to direct lights if GPU lacks float render targets
      }
    }

    const aspect = initW / initH;
    this.camera = new THREE.PerspectiveCamera(this.getBaseFov(aspect), aspect, 0.2, 220);
    this.camera.position.set(2.4, 2.5, -4.5);

    let maxAniso = 1;
    try {
      maxAniso = this.isSoftwareGl
        ? 1
        : Math.max(1, Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    } catch {
      maxAniso = 1;
    }
    this.textures = createProceduralTextures(maxAniso);

    // Sky dome gradient sphere
    const skyGeo = new THREE.SphereGeometry(180, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      map: this.textures.skyDome,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(skyDome);

    // Three-point warm/cool outdoor daylight rig
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x334155, 1.05);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
    sun.position.set(24, 38, 18);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.width = this.isMobile ? 512 : 1024;
    sun.shadow.mapSize.height = this.isMobile ? 512 : 1024;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 90;
    sun.shadow.camera.left = -18;
    sun.shadow.camera.right = 18;
    sun.shadow.camera.top = 30;
    sun.shadow.camera.bottom = -20;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.8);
    rim.position.set(-18, 12, -24);
    this.scene.add(rim);

    // Shared coin & burst particle materials
    this.sharedCoinMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.28,
      metalness: 0.85,
      roughness: 0.2,
    });
    this.sharedCoinInnerMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
      metalness: 0.8,
      roughness: 0.24,
    });
    this.particleGeo = new THREE.OctahedronGeometry(0.11, 0);
    this.particleMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

    // Build initial city chunks
    for (let i = 0; i < CHUNK_COUNT; i++) {
      const chunk = buildCityChunk(i, this.textures);
      chunk.position.z = -i * CHUNK_LENGTH;
      this.scene.add(chunk);
      this.cityChunks.push(chunk);
    }

    // Build initial character
    this.buildCharacterModel(this.activeCharId);

    // Bind events
    this.bindEvents();

    if (!this.isSoftwareGl && !this.isMobile) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // Non-fatal on drivers that reject pre-compilation
      }
    }

    this.emitHud();
    this.clock.start();
    this.startLoop();
  }

  private getBaseFov(aspect: number): number {
    if (aspect >= 1) return 58;
    // Widen vertical FOV on portrait phones so all 3 lanes stay comfortably in frame
    const portraitBoost = THREE.MathUtils.clamp((1 - aspect) * 44, 0, 26);
    return 58 + portraitBoost;
  }

  private loadSavedProgress(): void {
    try {
      const hs = Number(localStorage.getItem('streetdash_highscore') || '0');
      const tc = Number(localStorage.getItem('streetdash_totalcoins') || '0');
      this.highScore = Number.isFinite(hs) ? hs : 0;
      this.totalCoins = Number.isFinite(tc) ? tc : 0;
    } catch {
      this.highScore = 0;
      this.totalCoins = 0;
    }
  }

  private saveProgress(): void {
    try {
      localStorage.setItem('streetdash_highscore', String(Math.floor(this.highScore)));
      localStorage.setItem('streetdash_totalcoins', String(this.totalCoins));
    } catch {
      // ignore storage quota errors
    }
  }

  private buildCharacterModel(charId: CharacterId): void {
    if (this.runner) {
      this.scene.remove(this.runner.root);
    }
    const profile = CHARACTERS.find((c) => c.id === charId) || CHARACTERS[0];
    this.runner = buildRunnerCharacter(profile, this.textures.contactShadow);
    this.runner.root.position.set(this.playerX, this.playerY, 0);
    this.scene.add(this.runner.root);
  }

  public setCharacter(charId: CharacterId): void {
    if (this.activeCharId === charId) return;
    this.activeCharId = charId;
    this.buildCharacterModel(charId);
    this.emitHud();
  }

  public startGame(): void {
    soundEngine.unlock();
    soundEngine.setTempoMultiplier(1.0);
    soundEngine.playStart();
    soundEngine.startMusic();

    this.clearWorldEntities();
    this.targetLane = 0;
    this.playerX = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.isJumping = false;
    this.isSliding = false;
    this.slideTimer = 0;
    this.laneTilt = 0;
    this.crashTimer = 0;
    this.shakeIntensity = 0;
    this.worldSpeed = BASE_SPEED;
    this.distance = 0;
    this.runCoins = 0;
    this.isNewBest = false;
    this.nextSpawnZ = -48;

    this.runner.root.position.set(0, 0, 0);
    this.runner.bodyGroup.rotation.set(0, 0, 0);
    this.runner.bodyGroup.position.set(0, 0.92, 0);

    while (this.nextSpawnZ > -155) {
      this.spawnNextWave();
    }

    this.gameState = 'playing';
    this.onGameStateChange('playing');
    this.emitHud();
  }

  public togglePause(): void {
    if (this.gameState === 'playing') {
      this.gameState = 'paused';
      soundEngine.pauseMusic();
      this.onGameStateChange('paused');
    } else if (this.gameState === 'paused') {
      this.clock.getDelta();
      this.gameState = 'playing';
      soundEngine.resumeMusic();
      this.onGameStateChange('playing');
    }
  }

  public returnToMenu(): void {
    soundEngine.stopMusic();
    this.clearWorldEntities();
    this.targetLane = 0;
    this.playerX = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.isJumping = false;
    this.isSliding = false;
    this.runner.root.position.set(0, 0, 0);
    this.runner.bodyGroup.rotation.set(0, 0, 0);
    this.runner.bodyGroup.position.set(0, 0.92, 0);
    this.gameState = 'menu';
    this.onGameStateChange('menu');
    this.emitHud();
  }

  public steerLeft(): void {
    if (this.gameState !== 'playing') return;
    if (this.targetLane > -1) {
      const candidate = (this.targetLane - 1) as LaneIndex;
      if (this.isSideBlocked(candidate)) {
        soundEngine.playLaneSwitch();
        this.laneTilt = -0.22;
        return;
      }
      this.targetLane = candidate;
      this.laneTilt = -0.35;
      soundEngine.playLaneSwitch();
    }
  }

  public steerRight(): void {
    if (this.gameState !== 'playing') return;
    if (this.targetLane < 1) {
      const candidate = (this.targetLane + 1) as LaneIndex;
      if (this.isSideBlocked(candidate)) {
        soundEngine.playLaneSwitch();
        this.laneTilt = 0.22;
        return;
      }
      this.targetLane = candidate;
      this.laneTilt = 0.35;
      soundEngine.playLaneSwitch();
    }
  }

  public jump(): void {
    if (this.gameState !== 'playing') return;
    const supportY = this.getSupportHeight(this.playerX, 0);
    const grounded = !this.isJumping && this.playerY <= supportY + 0.12;
    if (grounded) {
      this.isJumping = true;
      this.isSliding = false;
      this.slideTimer = 0;
      this.playerVy = JUMP_VELOCITY;
      soundEngine.playJump();
    }
  }

  public slide(): void {
    if (this.gameState !== 'playing') return;
    if (this.isJumping || this.playerY > this.getSupportHeight(this.playerX, 0) + 0.25) {
      this.playerVy = Math.min(this.playerVy, -24);
      this.isSliding = true;
      this.slideTimer = SLIDE_DURATION;
      soundEngine.playSlide();
      return;
    }
    if (!this.isSliding) {
      this.isSliding = true;
      this.slideTimer = SLIDE_DURATION;
      soundEngine.playSlide();
    } else {
      this.slideTimer = SLIDE_DURATION;
    }
  }

  private isSideBlocked(lane: LaneIndex): boolean {
    for (const obs of this.obstacles) {
      if (obs.lane !== lane) continue;
      if (obs.kind === 'train' || obs.kind === 'rampTrain') {
        if (obs.z > -7.6 && obs.z < 7.2 && this.playerY < 2.65) {
          return true;
        }
      }
    }
    return false;
  }

  private getSupportHeight(x: number, z: number): number {
    let highest = 0;
    for (const obs of this.obstacles) {
      if (obs.kind !== 'train' && obs.kind !== 'rampTrain') continue;
      const obsX = obs.lane * LANE_WIDTH;
      if (Math.abs(x - obsX) > 1.28) continue;

      const trainFrontZ = obs.z + 7.75;
      const trainBackZ = obs.z - 7.75;
      if (z >= trainBackZ && z <= trainFrontZ) {
        highest = Math.max(highest, 3.25);
      } else if (obs.kind === 'rampTrain') {
        const rampStartZ = trainFrontZ + 5.4;
        if (z > trainFrontZ && z <= rampStartZ) {
          const t = (rampStartZ - z) / 5.4;
          highest = Math.max(highest, t * 3.25);
        }
      }
    }
    return highest;
  }

  private clearWorldEntities(): void {
    for (const obs of this.obstacles) {
      this.scene.remove(obs.mesh);
    }
    this.obstacles = [];

    for (const c of this.coins) {
      this.scene.remove(c.mesh);
    }
    this.coins = [];

    for (const p of this.particles) {
      this.scene.remove(p.mesh);
    }
    this.particles = [];
  }

  private spawnNextWave(): void {
    const z = this.nextSpawnZ;
    const lanes: LaneIndex[] = [-1, 0, 1];
    for (let i = lanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }

    const patternRoll = Math.random();
    let waveDepth = 26;

    if (patternRoll < 0.28) {
      const trainLane1 = lanes[0];
      const trainLane2 = lanes[1];
      const openLane = lanes[2];

      const isMoving1 = this.distance > 120 && Math.random() < 0.45;
      const hasRamp2 = !isMoving1 && Math.random() < 0.72;

      this.spawnObstacle(
        isMoving1 ? 'train' : 'rampTrain',
        trainLane1,
        z,
        isMoving1 ? 11 + Math.random() * 5 : 0,
        isMoving1
      );
      this.spawnObstacle(hasRamp2 ? 'rampTrain' : 'train', trainLane2, z - 4, 0, false);

      if (hasRamp2) {
        for (let i = 0; i < 6; i++) {
          this.spawnCoin(trainLane2, 3.9, z - 4 - 5.5 + i * 2.3);
        }
      }

      if (Math.random() < 0.55) {
        this.spawnObstacle(Math.random() < 0.5 ? 'lowBarrier' : 'highGantry', openLane, z + 2, 0, false);
        this.spawnCoinArc(openLane, z + 2, Math.random() < 0.5);
      } else {
        for (let i = 0; i < 5; i++) {
          this.spawnCoin(openLane, 0.75, z + 5 - i * 2.4);
        }
      }
      waveDepth = 34;
    } else if (patternRoll < 0.58) {
      this.spawnObstacle('lowBarrier', lanes[0], z, 0, false);
      this.spawnObstacle('highGantry', lanes[1], z, 0, false);
      if (Math.random() < 0.65) {
        this.spawnObstacle('fullBlockade', lanes[2], z, 0, false);
      } else {
        for (let i = 0; i < 4; i++) {
          this.spawnCoin(lanes[2], 0.75, z + 3 - i * 2.2);
        }
      }
      this.spawnCoin(lanes[0], 2.05, z);
      this.spawnCoin(lanes[1], 0.65, z);
      waveDepth = 23;
    } else if (patternRoll < 0.82) {
      const movingLane = lanes[0];
      this.spawnObstacle('train', movingLane, z - 12, 13 + Math.random() * 6, true);
      this.spawnObstacle('lowBarrier', lanes[1], z + 2, 0, false);
      for (let i = 0; i < 5; i++) {
        this.spawnCoin(lanes[2], 0.75, z + 5 - i * 2.3);
      }
      waveDepth = 30;
    } else {
      this.spawnObstacle('fullBlockade', lanes[0], z + 4, 0, false);
      this.spawnObstacle('fullBlockade', lanes[1], z - 5, 0, false);
      for (let i = 0; i < 6; i++) {
        const cLane = i < 3 ? lanes[2] : lanes[0];
        this.spawnCoin(cLane, 0.75, z + 6 - i * 2.4);
      }
      waveDepth = 26;
    }

    const speedFactor = (this.worldSpeed - BASE_SPEED) * 0.35;
    this.nextSpawnZ = z - (waveDepth + speedFactor);
  }

  private spawnObstacle(
    kind: ObstacleKind,
    lane: LaneIndex,
    z: number,
    extraSpeed: number,
    isMoving: boolean
  ): void {
    let mesh: THREE.Group;
    const livery = Math.floor(Math.random() * 4);
    if (kind === 'train' || kind === 'rampTrain') {
      mesh = buildTrainCar(livery, kind === 'rampTrain', isMoving, this.textures);
    } else if (kind === 'lowBarrier') {
      mesh = buildLowBarrier(this.textures);
    } else if (kind === 'highGantry') {
      mesh = buildHighGantry(this.textures);
    } else {
      mesh = buildFullBlockade(this.textures);
    }

    mesh.position.set(lane * LANE_WIDTH, 0, z);
    this.scene.add(mesh);

    this.obstacles.push({
      id: this.obstacleCounter++,
      kind,
      lane,
      z,
      extraSpeed,
      mesh,
    });
  }

  private spawnCoin(lane: LaneIndex, y: number, z: number): void {
    const mesh = buildGoldCoin(this.sharedCoinMat, this.sharedCoinInnerMat);
    const x = lane * LANE_WIDTH;
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.coins.push({
      lane,
      x,
      y,
      z,
      collected: false,
      mesh,
    });
  }

  private spawnCoinArc(lane: LaneIndex, centerZ: number, high: boolean): void {
    const offsets = [-3.6, -1.8, 0, 1.8, 3.6];
    for (const dz of offsets) {
      const arcY = high
        ? 0.75 + Math.cos((dz / 3.8) * (Math.PI / 2)) * 1.45
        : 0.75;
      this.spawnCoin(lane, arcY, centerZ + dz);
    }
  }

  private spawnCoinBurst(x: number, y: number, z: number): void {
    const count = this.isSoftwareGl ? 4 : 7;
    for (let i = 0; i < count; i++) {
      const p = new THREE.Mesh(this.particleGeo, this.particleMat);
      p.position.set(x, y, z);
      this.scene.add(p);
      const angle = (i / count) * Math.PI * 2;
      this.particles.push({
        mesh: p,
        vx: Math.cos(angle) * (2.2 + Math.random() * 2.2),
        vy: 2.5 + Math.random() * 2.8,
        vz: Math.sin(angle) * 2.2,
        life: 0.36,
      });
    }
  }

  private triggerCrash(): void {
    if (this.gameState !== 'playing') return;
    soundEngine.stopMusic();
    soundEngine.playCrash();
    this.gameState = 'gameover';
    this.crashTimer = 0.01;
    this.shakeIntensity = 0.55;

    const finalScore = Math.floor(this.distance + this.runCoins * 10);
    if (finalScore > this.highScore) {
      this.highScore = finalScore;
      this.isNewBest = true;
    }
    this.totalCoins += this.runCoins;
    this.saveProgress();

    this.emitHud();
    this.onGameStateChange('gameover');
  }

  private emitHud(): void {
    const score = Math.floor(this.distance + this.runCoins * 10);
    this.onHudUpdate({
      score,
      highScore: Math.max(this.highScore, score),
      coins: this.runCoins,
      totalCoins: this.totalCoins,
      distance: Math.floor(this.distance),
      speedMultiplier: Number((this.worldSpeed / BASE_SPEED).toFixed(1)),
      isNewBest: this.isNewBest,
      activeCharacter: this.activeCharId,
    });
  }

  private updateMenuScene(dt: number, elapsed: number): void {
    const previewSpeed = 7.5;
    for (const chunk of this.cityChunks) {
      chunk.position.z += previewSpeed * dt;
      if (chunk.position.z > CHUNK_LENGTH * 1.1) {
        chunk.position.z -= CHUNK_COUNT * CHUNK_LENGTH;
      }
    }

    this.animateRunnerPose(dt, 9.5, 0);

    const isPortrait = this.camera.aspect < 1;
    const camX = Math.sin(elapsed * 0.45) * (isPortrait ? 1.4 : 2.1) + 1.1;
    const camZ = (isPortrait ? -4.9 : -3.8) + Math.cos(elapsed * 0.35) * 0.5;
    _vec3A.set(camX, isPortrait ? 2.15 : 2.05, camZ);
    this.camera.position.lerp(_vec3A, 1 - Math.exp(-4 * dt));
    _vec3B.set(0, isPortrait ? 1.05 : 1.25, 0);
    this.camera.lookAt(_vec3B);

    const targetFov = this.getBaseFov(this.camera.aspect) - 2;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    this.camera.updateProjectionMatrix();
  }

  private updatePlaying(dt: number): void {
    this.worldSpeed = Math.min(MAX_SPEED, this.worldSpeed + SPEED_ACCEL * dt);
    soundEngine.setTempoMultiplier(
      1 + ((this.worldSpeed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED)) * 0.16
    );
    const dz = this.worldSpeed * dt;
    this.distance += dz;
    this.nextSpawnZ += dz;

    while (this.nextSpawnZ > -155) {
      this.spawnNextWave();
    }

    for (const chunk of this.cityChunks) {
      chunk.position.z += dz;
      if (chunk.position.z > CHUNK_LENGTH * 1.2) {
        chunk.position.z -= CHUNK_COUNT * CHUNK_LENGTH;
      }
    }

    const targetX = this.targetLane * LANE_WIDTH;
    this.playerX = THREE.MathUtils.damp(this.playerX, targetX, 15, dt);
    this.laneTilt = THREE.MathUtils.damp(this.laneTilt, 0, 10, dt);

    const supportY = this.getSupportHeight(this.playerX, 0);
    if (this.isJumping || this.playerY > supportY + 0.02) {
      this.playerVy -= GRAVITY * dt;
      this.playerY += this.playerVy * dt;
      const newSupportY = this.getSupportHeight(this.playerX, 0);
      if (this.playerY <= newSupportY) {
        this.playerY = newSupportY;
        this.playerVy = 0;
        this.isJumping = false;
      }
    } else {
      this.playerY = supportY;
      this.playerVy = 0;
      this.isJumping = false;
    }

    if (this.isSliding) {
      this.slideTimer -= dt;
      if (this.slideTimer <= 0) {
        this.isSliding = false;
        this.slideTimer = 0;
      }
    }

    this.runner.root.position.set(this.playerX, this.playerY, 0);
    this.animateRunnerPose(dt, this.worldSpeed * 0.72, supportY);

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.z += (this.worldSpeed + obs.extraSpeed) * dt;
      obs.mesh.position.z = obs.z;

      const obsX = obs.lane * LANE_WIDTH;
      if (Math.abs(this.playerX - obsX) < 1.05) {
        if (obs.kind === 'lowBarrier') {
          if (Math.abs(obs.z) < 0.55 && this.playerY < 0.85) {
            this.triggerCrash();
            return;
          }
        } else if (obs.kind === 'highGantry') {
          if (Math.abs(obs.z) < 0.52 && !this.isSliding && this.playerY < 2.65) {
            this.triggerCrash();
            return;
          }
        } else if (obs.kind === 'fullBlockade') {
          if (Math.abs(obs.z) < 0.62 && this.playerY < 2.32) {
            this.triggerCrash();
            return;
          }
        } else if (obs.kind === 'train' || obs.kind === 'rampTrain') {
          const frontNoseZ = obs.z + 7.75;
          if (obs.kind === 'train') {
            if (frontNoseZ > -0.45 && obs.z - 7.3 < 0.45 && this.playerY < 2.68) {
              this.triggerCrash();
              return;
            }
          } else {
            if (obs.z + 7.2 > -0.4 && obs.z - 7.2 < 0.4 && this.playerY < 2.55) {
              this.triggerCrash();
              return;
            }
          }
        }
      }

      if (obs.z > 24) {
        this.scene.remove(obs.mesh);
        this.obstacles.splice(i, 1);
      }
    }

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.z += dz;
      c.mesh.position.z = c.z;
      c.mesh.rotation.y += dt * 4.2;

      if (!c.collected) {
        const dx = Math.abs(this.playerX - c.x);
        const dy = Math.abs(this.playerY + (this.isSliding ? 0.55 : 0.95) - c.y);
        const dzCoin = Math.abs(c.z);
        if (dx < 1.15 && dy < 1.25 && dzCoin < 1.15) {
          c.collected = true;
          this.runCoins += 1;
          soundEngine.playCoin();
          this.spawnCoinBurst(c.x, c.y, c.z);
          this.scene.remove(c.mesh);
          this.coins.splice(i, 1);
          continue;
        }
      }

      if (c.z > 16) {
        this.scene.remove(c.mesh);
        this.coins.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy -= 9.5 * dt;
      const s = p.life / 0.36;
      p.mesh.scale.setScalar(s);
    }

    const isPortrait = this.camera.aspect < 1;
    const targetCamX = this.playerX * (isPortrait ? 0.52 : 0.65);
    const targetCamY = this.playerY * 0.62 + (isPortrait ? 4.65 : 4.15);
    const targetCamZ = isPortrait ? 8.4 : 6.9;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetCamX, 9, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetCamY, 8, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetCamZ, 8, dt);

    _vec3B.set(this.playerX * 0.45, this.playerY * 0.65 + 1.5, -14);
    this.camera.lookAt(_vec3B);

    const speedRatio = (this.worldSpeed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED);
    const targetFov = this.getBaseFov(this.camera.aspect) + speedRatio * 9;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    this.camera.updateProjectionMatrix();

    if (this.clock.elapsedTime - this.lastHudEmit > 0.065) {
      this.lastHudEmit = this.clock.elapsedTime;
      this.emitHud();
    }
  }

  private updateGameOver(dt: number): void {
    this.crashTimer += dt;
    if (this.shakeIntensity > 0) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.6);
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
    }

    this.runner.bodyGroup.rotation.x = THREE.MathUtils.damp(
      this.runner.bodyGroup.rotation.x,
      -0.85,
      8,
      dt
    );
    this.runner.bodyGroup.position.y = THREE.MathUtils.damp(
      this.runner.bodyGroup.position.y,
      0.55,
      8,
      dt
    );
  }

  private animateRunnerPose(dt: number, cycleRate: number, groundY: number): void {
    this.runCycle += dt * cycleRate;

    if (this.isSliding) {
      this.runner.bodyGroup.position.y = THREE.MathUtils.damp(
        this.runner.bodyGroup.position.y,
        0.44,
        20,
        dt
      );
      this.runner.bodyGroup.rotation.x = THREE.MathUtils.damp(
        this.runner.bodyGroup.rotation.x,
        1.12,
        18,
        dt
      );
      this.runner.bodyGroup.rotation.z = THREE.MathUtils.damp(
        this.runner.bodyGroup.rotation.z,
        this.laneTilt * 0.4,
        15,
        dt
      );
      this.runner.leftLeg.rotation.x = -0.35;
      this.runner.rightLeg.rotation.x = 0.25;
      this.runner.leftShin.rotation.x = 0.15;
      this.runner.rightShin.rotation.x = 0.85;
      this.runner.leftArm.rotation.x = -0.9;
      this.runner.rightArm.rotation.x = 0.7;
    } else if (this.isJumping || this.playerY > groundY + 0.15) {
      this.runner.bodyGroup.position.y = THREE.MathUtils.damp(
        this.runner.bodyGroup.position.y,
        0.95,
        14,
        dt
      );
      this.runner.bodyGroup.rotation.x = THREE.MathUtils.damp(
        this.runner.bodyGroup.rotation.x,
        -0.16,
        10,
        dt
      );
      this.runner.bodyGroup.rotation.z = THREE.MathUtils.damp(
        this.runner.bodyGroup.rotation.z,
        -this.laneTilt * 0.8,
        12,
        dt
      );
      this.runner.leftLeg.rotation.x = -0.75;
      this.runner.rightLeg.rotation.x = 0.45;
      this.runner.leftShin.rotation.x = 1.05;
      this.runner.rightShin.rotation.x = 0.7;
      this.runner.leftArm.rotation.x = 1.1;
      this.runner.rightArm.rotation.x = -0.8;
    } else {
      const swing = Math.sin(this.runCycle);
      const bob = Math.abs(Math.cos(this.runCycle)) * 0.11;

      this.runner.bodyGroup.position.y = THREE.MathUtils.damp(
        this.runner.bodyGroup.position.y,
        0.92 + bob,
        22,
        dt
      );
      this.runner.bodyGroup.rotation.x = THREE.MathUtils.damp(
        this.runner.bodyGroup.rotation.x,
        -0.18,
        14,
        dt
      );
      this.runner.bodyGroup.rotation.z = THREE.MathUtils.damp(
        this.runner.bodyGroup.rotation.z,
        -this.laneTilt * 0.85,
        14,
        dt
      );

      this.runner.leftLeg.rotation.x = swing * 0.92;
      this.runner.rightLeg.rotation.x = -swing * 0.92;
      this.runner.leftShin.rotation.x = Math.max(0, -swing * 0.95 + 0.25);
      this.runner.rightShin.rotation.x = Math.max(0, swing * 0.95 + 0.25);

      this.runner.leftArm.rotation.x = -swing * 0.88;
      this.runner.rightArm.rotation.x = swing * 0.88;
    }

    const heightAboveGround = Math.max(0, this.playerY - groundY);
    this.runner.shadow.position.y = -heightAboveGround + 0.03;
    const shadowScale = Math.max(0.45, 1.0 - heightAboveGround * 0.16);
    this.runner.shadow.scale.setScalar(shadowScale);
    (this.runner.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(
      0.16,
      0.55 - heightAboveGround * 0.11
    );
  }

  private afterDraw(cb: () => void): void {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (!gl || gl.isContextLost?.() || typeof gl.fenceSync !== 'function') {
        this.frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        this.frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } catch {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;

      try {
        const gl = this.renderer.getContext();
        if (gl && gl.isContextLost?.()) {
          return;
        }

        const rawDt = this.clock.getDelta();
        const dt = Math.min(rawDt, 0.05);
        const elapsed = this.clock.elapsedTime;

        if (this.gameState === 'menu') {
          this.updateMenuScene(dt, elapsed);
        } else if (this.gameState === 'playing') {
          this.updatePlaying(dt);
        } else if (this.gameState === 'gameover') {
          this.updateGameOver(dt);
        }

        this.renderer.render(this.scene, this.camera);

        if (this.isSoftwareGl) {
          this.afterDraw(tick);
        } else {
          this.frameId = requestAnimationFrame(tick);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '3D render loop error';
        console.error('RunnerEngine render error:', err);
        this.onFatalError?.(msg);
      }
    };

    this.frameId = requestAnimationFrame(tick);
  }

  private triggerSwipeDirection(dx: number, dy: number): void {
    const threshold = 22;
    if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) {
      this.swipeHandled = true;
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) this.steerLeft();
        else this.steerRight();
      } else {
        if (dy < 0) this.jump();
        else this.slide();
      }
    }
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.gameState === 'playing') {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        this.steerLeft();
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        this.steerRight();
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') {
        e.preventDefault();
        this.jump();
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        this.slide();
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        this.togglePause();
      }
    } else if (this.gameState === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) {
      e.preventDefault();
      this.togglePause();
    } else if (this.gameState === 'gameover' && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      this.startGame();
    }
  };

  private handleTouchStart = (e: TouchEvent): void => {
    soundEngine.unlock();
    this.usingTouchEvents = true;
    if (this.gameState !== 'playing') return;
    if ((e.target as HTMLElement)?.closest('button, input, [data-ui-control]')) return;

    if (e.touches.length > 0) {
      this.swipeActive = true;
      this.swipeStartX = e.touches[0].clientX;
      this.swipeStartY = e.touches[0].clientY;
      this.swipeHandled = false;
    }
  };

  private handleTouchMove = (e: TouchEvent): void => {
    if (this.gameState === 'playing' && e.cancelable) {
      e.preventDefault();
    }
    if (!this.swipeActive || this.swipeHandled || e.touches.length === 0) return;
    const dx = e.touches[0].clientX - this.swipeStartX;
    const dy = e.touches[0].clientY - this.swipeStartY;
    this.triggerSwipeDirection(dx, dy);
  };

  private handleTouchEnd = (): void => {
    this.swipeActive = false;
  };

  private handlePointerDown = (e: PointerEvent): void => {
    soundEngine.unlock();
    if (this.usingTouchEvents && e.pointerType === 'touch') return;
    if (this.gameState !== 'playing') return;
    if ((e.target as HTMLElement)?.closest('button, input, [data-ui-control]')) return;

    this.swipeActive = true;
    this.swipePointerId = e.pointerId;
    this.swipeStartX = e.clientX;
    this.swipeStartY = e.clientY;
    this.swipeHandled = false;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.usingTouchEvents && e.pointerType === 'touch') return;
    if (!this.swipeActive || this.swipeHandled || e.pointerId !== this.swipePointerId) return;
    const dx = e.clientX - this.swipeStartX;
    const dy = e.clientY - this.swipeStartY;
    this.triggerSwipeDirection(dx, dy);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId === this.swipePointerId) {
      this.swipeActive = false;
      this.swipePointerId = null;
    }
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth || 360);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight || 640);
    this.camera.aspect = width / height;
    this.camera.fov = this.getBaseFov(this.camera.aspect);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2)
    );
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  };

  private handleContextRestored = (): void => {
    this.startLoop();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      if (this.gameState === 'playing') {
        this.togglePause();
      } else {
        soundEngine.pauseMusic();
      }
    }
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }

    const canvas = this.renderer.domElement;
    canvas.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    canvas.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    canvas.addEventListener('touchend', this.handleTouchEnd, { passive: true });
    canvas.addEventListener('touchcancel', this.handleTouchEnd, { passive: true });

    canvas.addEventListener('pointerdown', this.handlePointerDown, { passive: true });
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    window.addEventListener('pointerup', this.handlePointerUp, { passive: true });
    window.addEventListener('pointercancel', this.handlePointerUp, { passive: true });
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  public dispose(): void {
    this.disposed = true;
    soundEngine.stopMusic();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    this.resizeObserver?.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('touchstart', this.handleTouchStart);
    canvas.removeEventListener('touchmove', this.handleTouchMove);
    canvas.removeEventListener('touchend', this.handleTouchEnd);
    canvas.removeEventListener('touchcancel', this.handleTouchEnd);

    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.clearWorldEntities();
    this.textures.dispose();
    this.sharedCoinMat.dispose();
    this.sharedCoinInnerMat.dispose();
    this.particleGeo.dispose();
    this.particleMat.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
