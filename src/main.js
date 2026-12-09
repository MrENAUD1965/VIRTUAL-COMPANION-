import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createBlobCreature } from './blobCreature.js';
import { createStylizedAvatar } from './stylizedAvatar.js';
import { createRealisticAvatar } from './realisticAvatar.js';
import { createPhotoAvatar } from './photoAvatar.js';
import { createCustomModelCompanion } from './customModelCompanion.js';
import { createGPUFurPhysics } from './gpuPhysics.js';
import { createGPUFurSystem } from './furSystem.js';
import { createMinimalUI, FUR_PRESETS } from './ui.js';
import { createEnvironmentManager } from './environments.js';
import { createCompanionAI } from './companionAI.js';

const container = document.getElementById('canvas-container');
const uiContainer = document.getElementById('ui-root');
const hudHint = document.getElementById('hud-hint');

if (hudHint) {
  hudHint.textContent = 'Chat below, use Mic/Cam for gestures, or switch companions anytime';
}

const urlSearchParams = new URLSearchParams(window.location.search);
const forceWebGL = urlSearchParams.get('gpuFur') === '0' || urlSearchParams.get('mode') === 'webgl';
const initialGpuFur = !forceWebGL;
const urlCompanionParam = urlSearchParams.get('companion');
const initialCompanionType =
  urlCompanionParam === 'mochi' || urlCompanionParam === 'avatar' || urlCompanionParam === 'real'
    ? urlCompanionParam
    : 'real';

// Initial state from our Sakura Mochi preset + Studio environment + Aria (3D) companion
const simState = {
  ...FUR_PRESETS[0],
  companionType: initialCompanionType,
  avatarHairColor: '#3b2c4e',
  avatarOutfitColor: '#f472b6',
  avatarAccentColor: '#fde68a',
  keyColor: '#fff1d6',
  lightAngle: -58,
  lightIntensity: 1.48,
  rimIntensity: 1.15,
  windStrength: 0.35,
  environment: 'lounge',
  characterSize: 1.0,
  photoScale: 0.85,
  photoDepth: 0.72,
  photoCharDepth: 0.78,
  photoCutoutMode: 'auto',
  gpuFurEnabled: initialGpuFur
};

// 1. Initialize WebGL2 Renderer with alpha: true so the soft CSS radial studio or AR camera backdrop shines through
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  alpha: true
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// 2. Scene & Camera
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  42,
  window.innerWidth / window.innerHeight,
  0.1,
  80
);
camera.position.set(0.0, 0.45, 6.4);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 2.6;
controls.maxDistance = 15.0;
controls.maxPolarAngle = Math.PI * 0.62;
controls.target.set(0, 0.05, 0);

// 3. Synchronized 3-Point Studio Lighting Rig
const keyLight = new THREE.DirectionalLight('#fff7ed', simState.lightIntensity * 1.4);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.bias = -0.0005;
keyLight.shadow.radius = 2.5;
keyLight.shadow.camera.left = -2.2;
keyLight.shadow.camera.right = 2.2;
keyLight.shadow.camera.top = 2.2;
keyLight.shadow.camera.bottom = -2.2;
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 10.0;
keyLight.shadow.camera.updateProjectionMatrix();
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight('#c4b5fd', simState.rimIntensity * 1.2);
rimLight.position.set(-2.4, 1.8, -3.2);
scene.add(rimLight);

const hemiLight = new THREE.HemisphereLight('#f5d0fe', '#1e1b4b', 0.85);
scene.add(hemiLight);

// 4. Create Companions: Aria (Real), Aria (3D), Mochi-Puff (GPU Fur), & Custom .GLB/.VRM Loader
const creature = createBlobCreature();
scene.add(creature.root);

const realAvatar = createRealisticAvatar();
scene.add(realAvatar.root);

const avatar = createStylizedAvatar();
avatar.setPalette({
  hairColor: simState.avatarHairColor,
  outfitColor: simState.avatarOutfitColor,
  accentColor: simState.avatarAccentColor
});
scene.add(avatar.root);

const customModel = createCustomModelCompanion();
scene.add(customModel.root);

const photoAvatar = createPhotoAvatar();
scene.add(photoAvatar.root);

function getActiveCompanion() {
  if (simState.companionType === 'real') return realAvatar;
  if (simState.companionType === 'mochi') return creature;
  if (simState.companionType === 'model' && customModel.hasModel()) return customModel;
  if (simState.companionType === 'photo_char' && photoAvatar.hasPhoto()) return photoAvatar;
  return avatar;
}

function getActiveCompanionInfo() {
  if (simState.companionType === 'real') return { type: 'real', name: 'Aria' };
  if (simState.companionType === 'mochi') return { type: 'mochi', name: 'Mochi-Puff' };
  if (simState.companionType === 'model' && customModel.hasModel()) {
    return { type: 'model', name: customModel.getModelName() || 'Custom 3D Companion' };
  }
  if (simState.companionType === 'photo_char') return { type: 'photo_char', name: 'Photo Companion' };
  return { type: 'avatar', name: 'Aria' };
}

function forEachCompanion(fn) {
  fn(creature);
  fn(realAvatar);
  fn(avatar);
  fn(customModel);
  fn(photoAvatar);
}

function syncCompanionVisibility() {
  realAvatar.root.visible = simState.companionType === 'real';
  creature.root.visible = simState.companionType === 'mochi';
  photoAvatar.root.visible = simState.companionType === 'photo_char' && photoAvatar.hasPhoto();
  avatar.root.visible =
    simState.companionType === 'avatar' ||
    (simState.companionType === 'model' && !customModel.hasModel()) ||
    (simState.companionType === 'photo_char' && !photoAvatar.hasPhoto());
  customModel.root.visible = simState.companionType === 'model' && customModel.hasModel();
}

syncCompanionVisibility();

const gpuPhysics = createGPUFurPhysics(renderer);
// Automatic WebGL fallback if GPGPU ping-pong physics is unsupported by the device/browser
if (simState.gpuFurEnabled && !gpuPhysics.isGPGPUActive) {
  simState.gpuFurEnabled = false;
}
const furSystem = createGPUFurSystem(creature.bodyGeometry, simState);

// Attach both the 64-layer GPU shells and 60,000 instanced hair strands to creature root
creature.root.add(furSystem.shellMesh);
creature.root.add(furSystem.strandMesh);

// Initialize multi-environment manager (Studio, Sunny Meadow, Cozy Highrise, AR Camera)
const envManager = createEnvironmentManager({
  scene,
  renderer,
  container,
  keyLight,
  rimLight,
  hemiLight,
  furSystem,
  camera
});

// Helper to synchronize Key Light angle, color & intensity between scene lights and GLSL uniforms
function updateLightingFromState() {
  const rad = (simState.lightAngle * Math.PI) / 180.0;
  const lx = Math.sin(rad) * 2.8;
  const ly = 2.1;
  const lz = Math.cos(rad) * 2.8;

  keyLight.position.set(lx, ly, lz);
  keyLight.intensity = simState.lightIntensity * 1.35;
  rimLight.intensity = simState.rimIntensity * 1.15;
  if (simState.keyColor) {
    keyLight.color.set(simState.keyColor);
    furSystem.sharedUniforms.uKeyLightColor.value.set(simState.keyColor);
  }

  furSystem.sharedUniforms.uKeyLightDir.value.set(lx, ly, lz).normalize();
  furSystem.sharedUniforms.uKeyLightIntensity.value = simState.lightIntensity;
  furSystem.sharedUniforms.uRimIntensity.value = simState.rimIntensity;

  const companionLighting = {
    keyLightDir: furSystem.sharedUniforms.uKeyLightDir.value,
    keyLightColor: furSystem.sharedUniforms.uKeyLightColor.value,
    keyLightIntensity: simState.lightIntensity,
    rimLightColor: furSystem.sharedUniforms.uRimLightColor.value,
    rimIntensity: simState.rimIntensity,
    ambientIntensity: furSystem.sharedUniforms.uAmbientIntensity.value
  };
  realAvatar.setLighting(companionLighting);
  photoAvatar.setLighting(companionLighting);

  // Match under-skin color to darkened base root color so skin blends seamlessly
  creature.skinMaterial.color.set(simState.baseColor).multiplyScalar(0.55);
}

// Helper to center the camera & OrbitControls point-of-focus on companion with prominent hero framing across environments
function applyCameraFramingForEnvironment(envId) {
  const isDesk = envId === 'highrise';
  const isAR = envId === 'ar';
  const isPhoto = envId === 'photo';
  const isLounge = envId === 'lounge';
  const sizeMult = Number.isFinite(simState.characterSize) ? simState.characterSize : 1.0;
  const baseScale = isDesk ? 0.34 : (isAR ? 0.65 : (isPhoto ? (simState.photoScale || 0.85) : (isLounge ? 1.32 : 1.15)));
  const s = baseScale * (isPhoto ? 1.0 : sizeMult);

  // In Cozy Desk view, place slightly forward (+Z) and left (-X) so companion never intersects the keyboard
  const deskX = isDesk ? -0.14 : 0.0;
  const deskZ = isDesk ? 0.42 : 0.0;
  forEachCompanion((c) => c.setEnvironmentScale(s, deskX, deskZ));

  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const mobileZoomOut = isMobile
    ? Math.max(1.35, Math.min(1.80, 0.78 / Math.max(0.42, aspect)))
    : 1.0;

  if (isAR || isPhoto) {
    const targetY = -0.94 + 0.94 * s;
    controls.target.set(0.0, targetY, 0.0);
    camera.position.set(0.0, 0.30, 4.8 * mobileZoomOut);
    controls.minDistance = 1.4;
    controls.maxDistance = 14.0 * mobileZoomOut;
    controls.update();
  } else if (isLounge) {
    // Ground large companion naturally on the sunlit oak floor plane of the realistic room photo
    const targetY = -0.94 + 0.92 * s;
    controls.target.set(0.0, targetY, 0.0);
    camera.position.set(0.0, targetY + 0.08, 4.35 * mobileZoomOut);
    controls.minDistance = 1.8;
    controls.maxDistance = 10.5 * mobileZoomOut;
    controls.update();
  } else {
    const targetY = -0.94 + 0.94 * s;
    controls.target.set(deskX, targetY, deskZ);
    camera.position.set(deskX, targetY + 0.25 * s, deskZ + 4.4 * s * mobileZoomOut);
    controls.minDistance = 1.8 * s;
    controls.maxDistance = 14.0 * s * mobileZoomOut;
    controls.update();
  }
}

function applyEnvironmentPreset(envId) {
  const prevEnv = simState.environment;
  simState.environment = envId;

  // When switching away from AR/Photo mode to another view, reset companion position to center
  const wasSpatial = prevEnv === 'ar' || prevEnv === 'photo';
  const isSpatial = envId === 'ar' || envId === 'photo';
  forEachCompanion((c) => {
    if ((wasSpatial && !isSpatial) || (!isSpatial && c.isPlaced && c.isPlaced())) {
      c.resetPlacement(false);
    }
  });

  const envPreset = envManager.setEnvironment(envId);
  const u = furSystem.sharedUniforms;
  if (envPreset) {
    if (envPreset.keyColor !== undefined) {
      simState.keyColor = envPreset.keyColor;
    }
    simState.lightAngle = envPreset.lightAngle;
    simState.lightIntensity = envPreset.lightIntensity;
    simState.rimIntensity = envPreset.rimIntensity;
    simState.windStrength = envPreset.windStrength;
    u.uWindStrength.value = envPreset.windStrength;
  }
  applyCameraFramingForEnvironment(envId);
  updateLightingFromState();
  if (hudHint) {
    if (envId === 'ar') {
      hudHint.textContent = 'AR Active: Tap screen to place companion on detected surface · Drag to orbit';
    } else if (envId === 'photo') {
      hudHint.textContent = envManager.hasPhoto()
        ? 'Photo Mode: Tap photo to place companion · Drag & drop new image anytime'
        : 'Photo Mode: Choose a photo or drag & drop an image anywhere';
    } else if (envId === 'lounge') {
      hudHint.textContent = 'Sunlit Loft · Chat below, toggle Mic/Cam for gestures, or switch scenes';
    } else {
      hudHint.textContent = 'Chat below, use Mic/Cam for gestures, or click companion to wave';
    }
  }
}

const ALLOWED_ENV_IDS = new Set(['lounge', 'studio', 'meadow', 'highrise', 'ar', 'photo']);
const urlEnvParam = new URLSearchParams(window.location.search).get('env');
const initialEnvId = urlEnvParam && ALLOWED_ENV_IDS.has(urlEnvParam) ? urlEnvParam : simState.environment;
applyEnvironmentPreset(initialEnvId);

// 5. Build Minimalist UI Controls
const ui = createMinimalUI(uiContainer, simState, (key, value) => {
  const u = furSystem.sharedUniforms;
  switch (key) {
    case 'environment': {
      applyEnvironmentPreset(value);
      ui.syncUI();
      break;
    }
    case 'toggleGPUFur': {
      const enabled = Boolean(value);
      simState.gpuFurEnabled = enabled;
      furSystem.setGPUFurEnabled(enabled);
      ui.setGPUFurEnabled(enabled);
      if (hudHint) {
        hudHint.textContent = enabled
          ? 'WebGPU Fur ON (Default) · 64 Volumetric Shells + 60,000 3D Strands + GPGPU Verlet Physics'
          : 'WebGL Mode ON · Lightweight Analytical WebGL Fur · Toggle WebGPU Fur anytime';
      }
      break;
    }
    case 'arToggleMirror': {
      const mirrored = envManager.toggleMirror();
      ui.setMirrorLabel(mirrored);
      break;
    }
    case 'arFlipCamera':
      envManager.flipCamera();
      break;
    case 'furLength':
      u.uFurLength.value = value;
      break;
    case 'furDensity':
      furSystem.updateDensity(value);
      break;
    case 'clumping':
      u.uClumping.value = value;
      break;
    case 'curliness':
      u.uCurliness.value = value;
      break;
    case 'baseColor':
      u.uBaseColor.value.set(value);
      creature.skinMaterial.color.set(value).multiplyScalar(0.55);
      break;
    case 'tipColor':
      u.uTipColor.value.set(value);
      break;
    case 'roughness':
      u.uRoughness.value = value;
      break;
    case 'specular':
      u.uSpecular.value = value;
      break;
    case 'keyColor':
    case 'lightAngle':
    case 'lightIntensity':
    case 'rimIntensity':
      updateLightingFromState();
      break;
    case 'windStrength':
      u.uWindStrength.value = value;
      break;
    case 'toggleRecordMode': {
      isRecordMode = Boolean(value);
      if (isRecordMode) {
        currentDPR = 1.0;
        renderer.setPixelRatio(1.0);
        document.body.classList.add('record-mode');
        furSystem.updateDensity(0.48);
        if (hudHint) {
          hudHint.textContent = 'Record Mode ON · 1x DPR · 60 FPS Lock';
        }
      } else {
        currentDPR = targetDPR;
        renderer.setPixelRatio(targetDPR);
        document.body.classList.remove('record-mode');
        furSystem.updateDensity(simState.furDensity || 0.75);
      }
      break;
    }
    case 'setDPR': {
      targetDPR = value === '1x' ? 1.0 : (value === '1.5x' ? 1.5 : Math.min(window.devicePixelRatio || 1, 2));
      currentDPR = targetDPR;
      renderer.setPixelRatio(currentDPR);
      break;
    }
    case 'toggleAutoFPSGuard': {
      autoFPSGuard = Boolean(value);
      break;
    }
    case 'arToggleTapPlace':
      tapToPlaceEnabled = Boolean(value);
      ui.setTapPlaceActive(tapToPlaceEnabled);
      break;
    case 'arToggleLightEst': {
      const enabled = Boolean(value);
      envManager.setLightEstimationEnabled(enabled);
      if (hudHint) {
        hudHint.textContent = enabled
          ? 'AR Light Estimation ON · Sampling webcam color temperature, key direction & brightness'
          : 'AR Light Estimation OFF · Restored neutral studio AR lighting (sliders unlocked)';
      }
      break;
    }
    case 'arResetPosition':
      forEachCompanion((c) => c.resetPlacement());
      envManager.resetARAnchor();
      if (hudHint) {
        hudHint.textContent = 'Companion reset to center position · Tap screen to place on detected surface';
      }
      break;
    case 'uploadPhotoFile': {
      handlePhotoFileUpload(value);
      break;
    }
    case 'uploadModelFile': {
      handleModelFileUpload(value);
      break;
    }
    case 'companionType': {
      const nextType = ['real', 'avatar', 'mochi', 'model', 'photo_char'].includes(value) ? value : 'real';
      simState.companionType = nextType;
      if (nextType === 'photo_char' && !photoAvatar.hasPhoto() && envManager.getPhotoImage()) {
        photoAvatar.setPhotoImage(envManager.getPhotoImage(), simState.photoCutoutMode);
        photoAvatar.setDepthStrength(simState.photoCharDepth);
      }
      if (nextType === 'photo_char' && photoAvatar.hasPhoto() && simState.environment === 'photo') {
        applyEnvironmentPreset('lounge');
        ui.setActiveEnvironment('lounge');
      }
      syncCompanionVisibility();
      ui.setCompanionType(nextType);
      if (nextType === 'model' && customModel.hasModel()) {
        ui.setCompanionDisplayName(customModel.getModelName());
      }
      if (nextType === 'photo_char' && photoAvatar.hasPhoto()) {
        photoAvatar.triggerGesture('wave', 1.0);
      }
      if (hudHint) {
        const info = getActiveCompanionInfo();
        hudHint.textContent = `Active companion: ${info.name} · Chat, wave, nod, or dance!`;
      }
      break;
    }
    case 'avatarHairColor':
    case 'avatarOutfitColor':
    case 'avatarAccentColor': {
      avatar.setPalette({
        hairColor: simState.avatarHairColor,
        outfitColor: simState.avatarOutfitColor,
        accentColor: simState.avatarAccentColor
      });
      break;
    }
    case 'clearPhoto': {
      envManager.clearPhoto();
      photoAvatar.clearPhoto();
      syncCompanionVisibility();
      if (hudHint && simState.environment === 'photo') {
        hudHint.textContent = 'Photo removed · Choose a photo or drag & drop an image anywhere';
      }
      break;
    }
    case 'photoDepth': {
      simState.photoDepth = value;
      envManager.setPhotoDepthStrength(value);
      break;
    }
    case 'photoCharDepth': {
      simState.photoCharDepth = value;
      photoAvatar.setDepthStrength(value);
      break;
    }
    case 'photoCutoutMode': {
      simState.photoCutoutMode = value === 'full' ? 'full' : 'auto';
      const cutoutRes = photoAvatar.setCutoutMode(simState.photoCutoutMode);
      if (hudHint) {
        hudHint.textContent = simState.photoCutoutMode === 'full'
          ? '3D Photo Character: Full sculpted relief card mode'
          : (cutoutRes && cutoutRes.didCutout
            ? '3D Photo Character: Auto background cutout enabled'
            : '3D Photo Character: Soft 3D portrait relief active');
      }
      break;
    }
    case 'usePhotoAsAvatar': {
      const loadedImg = envManager.getPhotoImage();
      if (loadedImg) {
        const res = photoAvatar.setPhotoImage(loadedImg, simState.photoCutoutMode);
        photoAvatar.setDepthStrength(simState.photoCharDepth);
        simState.companionType = 'photo_char';
        if (simState.environment === 'photo') {
          applyEnvironmentPreset('lounge');
          ui.setActiveEnvironment('lounge');
        }
        syncCompanionVisibility();
        applyCameraFramingForEnvironment(simState.environment);
        ui.setCompanionType('photo_char');
        ui.closeMobileSheet();
        photoAvatar.triggerGesture('wave', 1.0);
        if (hudHint) {
          hudHint.textContent = res && res.didCutout
            ? '3D Photo Character active · Subject extracted & waving in 3D space!'
            : '3D Photo Character active · Relief sculpt waving in 3D space!';
        }
      }
      break;
    }
    case 'characterSize': {
      simState.characterSize = value;
      const isDesk = simState.environment === 'highrise';
      const isAR = simState.environment === 'ar';
      const isPhoto = simState.environment === 'photo';
      const isLounge = simState.environment === 'lounge';
      const baseScale = isDesk ? 0.34 : (isAR ? 0.65 : (isPhoto ? (simState.photoScale || 0.85) : (isLounge ? 1.32 : 1.15)));
      forEachCompanion((c) => c.setScalePreservingGround(baseScale * value, envManager.getCurrentAnchorY()));
      break;
    }
    case 'photoScale': {
      simState.photoScale = value;
      if (simState.environment === 'photo') {
        forEachCompanion((c) => c.setScalePreservingGround(value, envManager.getCurrentAnchorY()));
      }
      break;
    }
    case 'photoFitMode': {
      envManager.setPhotoFitMode(value);
      break;
    }
    case 'photoToggleLightEst': {
      const enabled = Boolean(value);
      envManager.setPhotoLightEstimationEnabled(enabled);
      if (hudHint) {
        hudHint.textContent = enabled
          ? 'Photo Light Matching ON · Auto-sampling key color, angle & brightness from your photo'
          : 'Photo Light Matching OFF · Neutral lighting (sliders unlocked)';
      }
      break;
    }
    case 'photoResetPosition': {
      forEachCompanion((c) => c.resetPlacement());
      envManager.resetARAnchor();
      if (hudHint) {
        hudHint.textContent = 'Companion reset to center · Tap anywhere on your photo to place';
      }
      break;
    }
    case 'photoMatchFurColors': {
      const palette = envManager.samplePhotoFurPalette();
      if (palette) {
        simState.baseColor = palette.baseColor;
        simState.tipColor = palette.tipColor;
        furSystem.sharedUniforms.uBaseColor.value.set(palette.baseColor);
        furSystem.sharedUniforms.uTipColor.value.set(palette.tipColor);
        creature.skinMaterial.color.set(palette.baseColor).multiplyScalar(0.55);
        ui.syncUI();
        if (hudHint) {
          hudHint.textContent = 'Fur colors matched to your uploaded photo palette';
        }
      }
      break;
    }
    case 'photoAnimMode': {
      envManager.setPhotoAnimationMode(value);
      break;
    }
    case 'toggleMic': {
      companionAI.toggleMic();
      break;
    }
    case 'toggleCam': {
      companionAI.toggleCam();
      break;
    }
    case 'toggleVoiceReply': {
      companionAI.setVoiceReplyEnabled(value);
      break;
    }
    case 'triggerGesture': {
      const activeComp = getActiveCompanion();
      if (activeComp) {
        activeComp.triggerGesture(value, 1.0);
      }
      if (value === 'boop' || value === 'sparkle') {
        boopShockwave = Math.max(boopShockwave, 0.9);
      }
      break;
    }
    case 'askMochi': {
      const pText = value && typeof value.prompt === 'string' ? value.prompt : '';
      const pSrc = value && typeof value.source === 'string' ? value.source : 'text';
      companionAI.askMochi(pText, pSrc);
      break;
    }
    default:
      break;
  }
});

let currentAudioLevel = 0;
let camMotionOffsetX = 0;
let camMotionOffsetY = 0;

const companionAI = createCompanionAI({
  getEnvironment: () => simState.environment,
  getCompanionInfo: getActiveCompanionInfo,
  hasPhoto: () => envManager.hasPhoto(),
  capturePhotoFrameDataUrl: () => envManager.capturePhotoFrameDataUrl(),
  getARVideoState: () => envManager.getARVideoState(),
  onAudioLevel: (lvl) => {
    currentAudioLevel = lvl;
    forEachCompanion((c) => c.setAudioLevel(lvl));
    ui.setMicLevel(lvl);
  },
  onVoicePeak: () => {
    const activeComp = getActiveCompanion();
    if (activeComp) activeComp.triggerBoop();
    boopShockwave = Math.max(boopShockwave, 0.85);
  },
  onCamGesture: (gesture, label) => {
    const activeComp = getActiveCompanion();
    if (activeComp) activeComp.triggerGesture(gesture, 1.0);
    if (gesture === 'boop' || gesture === 'sparkle') {
      boopShockwave = Math.max(boopShockwave, 0.85);
    }
    ui.setCamGestureBadge(label);
    if (hudHint && label) {
      hudHint.textContent = label;
    }
  },
  onCamMotionOffset: (x, y) => {
    camMotionOffsetX = x;
    camMotionOffsetY = y;
  },
  onMicStateChange: (info) => {
    ui.setMicStatus(info);
  },
  onCamStateChange: (info) => {
    ui.setCamStatus(info);
  },
  onTranscript: (text, isFinal) => {
    ui.setTranscript(text, isFinal);
  },
  onAIThinking: (thinking) => {
    ui.setAIThinking(thinking);
  },
  onAIResponse: (res) => {
    if (!res) return;
    const activeComp = getActiveCompanion();
    if (res.gesture && activeComp) {
      activeComp.triggerGesture(res.gesture, 1.1);
      if (res.gesture === 'boop' || res.gesture === 'sparkle') {
        boopShockwave = Math.max(boopShockwave, 0.9);
      }
    }
    if (simState.companionType === 'mochi' && res.furTipHex && /^#[0-9a-fA-F]{6}$/.test(res.furTipHex)) {
      simState.tipColor = res.furTipHex;
      furSystem.sharedUniforms.uTipColor.value.set(res.furTipHex);
      ui.syncUI();
    }
    ui.showAISpeech(res);
  },
  onStatusMessage: (msg) => {
    if (hudHint && msg) {
      hudHint.textContent = msg;
    }
  }
});

let tapToPlaceEnabled = true;

async function handleModelFileUpload(file) {
  if (!file) return;
  try {
    if (hudHint) {
      hudHint.textContent = `Loading 3D companion "${file.name}"...`;
    }
    const info = await customModel.loadFile(file);
    simState.companionType = 'model';
    syncCompanionVisibility();
    applyCameraFramingForEnvironment(simState.environment);
    ui.setCustomModelStatus({ hasModel: true, name: info.name });
    ui.setCompanionType('model');
    ui.setCompanionDisplayName(info.name);
    ui.closeMobileSheet();
    customModel.triggerGesture('wave', 1.0);
    if (hudHint) {
      hudHint.textContent = `Loaded "${info.name}" (.GLB/.VRM) · Ready to wave, nod, dance & chat!`;
    }
  } catch (err) {
    if (hudHint) {
      hudHint.textContent = err && err.message ? err.message : 'Unable to load 3D model file.';
    }
  }
}

async function handlePhotoFileUpload(file) {
  if (!file) return;
  try {
    const result = await envManager.setPhotoFile(file);
    if (result && result.image) {
      photoAvatar.setPhotoImage(result.image, simState.photoCutoutMode);
      photoAvatar.setDepthStrength(simState.photoCharDepth);
    }
    envManager.setPhotoDepthStrength(simState.photoDepth);

    if (simState.companionType === 'photo_char') {
      if (simState.environment === 'photo') {
        applyEnvironmentPreset('lounge');
        ui.setActiveEnvironment('lounge');
      }
      syncCompanionVisibility();
      applyCameraFramingForEnvironment(simState.environment);
      photoAvatar.triggerGesture('wave', 1.0);
    } else if (simState.environment !== 'photo') {
      simState.environment = 'photo';
      applyEnvironmentPreset('photo');
      ui.setActiveEnvironment('photo');
    } else if (envManager.isPhotoLightEstimationEnabled()) {
      // Refresh environment preset & re-sync sliders after photo load
      updateLightingFromState();
    }
    ui.syncUI();
    ui.closeMobileSheet();
    if (hudHint) {
      hudHint.textContent = simState.companionType === 'photo_char'
        ? `Loaded "${result.name}" as 3D sculpted companion · Drag to orbit depth!`
        : `Loaded "${result.name}" in 3D · Drag to orbit depth, or click "Use as 3D Character"`;
    }
  } catch (err) {
    if (hudHint) {
      hudHint.textContent = err && err.message ? err.message : 'Unable to load image file.';
    }
  }
}

envManager.onPhotoChange((photoInfo) => {
  ui.setPhotoStatus(photoInfo);
});

// Drag & Drop image or .GLB/.VRM model support anywhere on the viewport
let dragDepth = 0;
window.addEventListener('dragenter', (e) => {
  if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
    e.preventDefault();
    dragDepth++;
    ui.setDropOverlayVisible(true);
  }
});

window.addEventListener('dragover', (e) => {
  if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }
});

window.addEventListener('dragleave', (e) => {
  if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      ui.setDropOverlayVisible(false);
    }
  }
});

window.addEventListener('drop', (e) => {
  dragDepth = 0;
  ui.setDropOverlayVisible(false);
  const files = e.dataTransfer && e.dataTransfer.files;
  if (files && files.length > 0) {
    e.preventDefault();
    const dropped = files[0];
    const lower = (dropped.name || '').toLowerCase();
    if (lower.endsWith('.glb') || lower.endsWith('.vrm') || lower.endsWith('.gltf')) {
      handleModelFileUpload(dropped);
    } else {
      handlePhotoFileUpload(dropped);
    }
  }
});

envManager.onARStatusChange((statusText, isLive) => {
  ui.setARStatus(statusText, isLive);
});

envManager.onPlaneDetected((planeInfo) => {
  ui.setARPlaneStatus(
    planeInfo.surfaceType,
    planeInfo.planeY,
    planeInfo.confidence,
    planeInfo.featureCount
  );
});

envManager.onLightEstimated((lightInfo) => {
  if (simState.environment !== 'ar' && simState.environment !== 'photo') return;
  if (simState.environment === 'ar' && !lightInfo.isManualReset && !envManager.isLightEstimationEnabled()) return;
  if (simState.environment === 'photo' && !lightInfo.isManualReset && !envManager.isPhotoLightEstimationEnabled()) return;
  simState.keyColor = lightInfo.keyColor;
  simState.lightAngle = lightInfo.lightAngle;
  simState.lightIntensity = lightInfo.lightIntensity;
  simState.rimIntensity = lightInfo.rimIntensity;
  updateLightingFromState();
  ui.setARLightStatus(lightInfo);
});

// 6. Interactive 3D Pointer Raycasting for Petting, Combing & Booping
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2(0, 0);
const pointerLocalPos = new THREE.Vector3(0, 0, 2);
const prevPointerLocalPos = new THREE.Vector3(0, 0, 2);
const pointerVelocity = new THREE.Vector3(0, 0, 0);
let isPointerOverCreature = false;
let pointerDownPos = { x: 0, y: 0 };
let boopShockwave = 0.0;

function isEventOnUIOverlay(e) {
  return Boolean(
    e.target &&
    typeof e.target.closest === 'function' &&
    (e.target.closest('#ui-root') ||
      e.target.closest('#page-nav') ||
      e.target.closest('#scene-nav') ||
      e.target.closest('#mobile-controls-btn') ||
      e.target.closest('#mobile-sheet-backdrop') ||
      e.target.closest('#photo-empty-overlay') ||
      e.target.closest('#companion-dock') ||
      e.target.closest('#mochi-speech-bubble') ||
      e.target.closest('#cam-gesture-pip'))
  );
}

window.addEventListener('pointermove', (e) => {
  if (isEventOnUIOverlay(e)) {
    isPointerOverCreature = false;
    return;
  }
  pointerNDC.x = (e.clientX / window.innerWidth) * 2.0 - 1.0;
  pointerNDC.y = -(e.clientY / window.innerHeight) * 2.0 + 1.0;

  const activeComp = getActiveCompanion();
  const isSpatialEnv = simState.environment === 'ar' || simState.environment === 'photo';
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = activeComp ? raycaster.intersectObject(activeComp.bodyMesh, false) : [];
  if (hits.length > 0) {
    prevPointerLocalPos.copy(pointerLocalPos);
    pointerLocalPos.copy(hits[0].point);
    activeComp.root.worldToLocal(pointerLocalPos);

    if (isPointerOverCreature) {
      pointerVelocity.subVectors(pointerLocalPos, prevPointerLocalPos).multiplyScalar(32.0);
    }
    isPointerOverCreature = true;
    container.style.cursor = 'pointer';
    if (isSpatialEnv) {
      envManager.updateARCursor(pointerNDC.x, pointerNDC.y, false);
    }
  } else {
    isPointerOverCreature = false;
    pointerVelocity.multiplyScalar(0.5);
    container.style.cursor = 'grab';
    if (isSpatialEnv && tapToPlaceEnabled) {
      envManager.updateARCursor(pointerNDC.x, pointerNDC.y, true);
    }
  }
});

window.addEventListener('pointerdown', (e) => {
  pointerDownPos.x = e.clientX;
  pointerDownPos.y = e.clientY;
  if (isEventOnUIOverlay(e)) {
    return;
  }
  if (isPointerOverCreature) {
    controls.enabled = false;
  }
});

window.addEventListener('pointerup', (e) => {
  controls.enabled = true;
  const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  if (moveDist < 6) {
    if (isEventOnUIOverlay(e)) {
      return;
    }
    const activeComp = getActiveCompanion();
    const isSpatialEnv = simState.environment === 'ar' || (simState.environment === 'photo' && envManager.hasPhoto());
    if (isPointerOverCreature && activeComp) {
      activeComp.triggerGesture('wave', 1.0);
      if (simState.companionType === 'mochi') {
        activeComp.triggerBoop();
      }
      boopShockwave = 1.0;
    } else if (isSpatialEnv && tapToPlaceEnabled && activeComp) {
      const planeHit = envManager.estimatePlaneAt(pointerNDC.x, pointerNDC.y);
      if (planeHit && planeHit.point) {
        pointerNDC.set(0, 0);
        forEachCompanion((c) => c.placeAt(planeHit.point, planeHit.normal, true, camera.position));
        envManager.triggerPlacementPulse(planeHit.point);
        if (hudHint) {
          hudHint.textContent = `Placed companion on ${planeHit.surfaceType} · Depth: ${planeHit.depth.toFixed(2)}m (${Math.round(planeHit.confidence * 100)}% conf)`;
        }
      }
    }
  }
});

// Dynamic DPR & Framerate Guard variables (Zero GC) — Retina by default when compatible
let targetDPR = Math.min(window.devicePixelRatio || 1, 2);
let currentDPR = targetDPR;
let isRecordMode = false;
let autoFPSGuard = false;
let lowFpsFrames = 0;
let highFpsFrames = 0;

let wasMobileViewport = window.matchMedia('(max-width: 768px)').matches;

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(currentDPR);
  renderer.setSize(window.innerWidth, window.innerHeight);

  const isMobileNow = window.matchMedia('(max-width: 768px)').matches;
  if (isMobileNow || isMobileNow !== wasMobileViewport) {
    wasMobileViewport = isMobileNow;
    applyCameraFramingForEnvironment(simState.environment);
  }
});

// 7. Zero-GC Real-Time Render Loop
const clock = new THREE.Clock();
let elapsedTime = 0.0;
const webglInertiaDisp = new THREE.Vector3(0, 0, 0);
const webglInertiaVel = new THREE.Vector3(0, 0, 0);
const webglForceTmp = new THREE.Vector3(0, 0, 0);
const effectiveLookNDC = new THREE.Vector2(0, 0);

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.033);
  elapsedTime += dt;

  // Step mic audio reactivity & camera gesture detection
  companionAI.update(performance.now());

  // Auto-FPS Guard: Automatically safeguards framerate during screen recording or heavy load
  if (autoFPSGuard && !isRecordMode) {
    if (dt > 0.024) { // frame dropped below ~41 FPS
      lowFpsFrames++;
      highFpsFrames = 0;
      if (lowFpsFrames > 45 && currentDPR > 1.0) {
        currentDPR = 1.0;
        renderer.setPixelRatio(1.0);
        lowFpsFrames = 0;
        if (hudHint) {
          hudHint.textContent = 'Auto-60 FPS Guard: Optimized resolution for screen recording / performance';
        }
      }
    } else if (dt < 0.018) { // solid 55-60 FPS
      highFpsFrames++;
      if (highFpsFrames > 300 && currentDPR < targetDPR) {
        currentDPR = targetDPR;
        renderer.setPixelRatio(targetDPR);
        highFpsFrames = 0;
      }
    }
  }

  controls.update();

  // Decay boop shockwave
  if (boopShockwave > 0.001) {
    boopShockwave *= Math.exp(-dt * 2.8);
  } else {
    boopShockwave = 0.0;
  }

  // Decay pointer velocity smoothly
  pointerVelocity.multiplyScalar(Math.exp(-dt * 12.0));

  const parallaxX = Math.max(-1, Math.min(1, pointerNDC.x + camMotionOffsetX * 0.65));
  const parallaxY = Math.max(-1, Math.min(1, pointerNDC.y + camMotionOffsetY * 0.65));
  effectiveLookNDC.set(parallaxX, parallaxY);

  const isSpatial = simState.environment === 'ar' || simState.environment === 'photo';
  const activeComp = getActiveCompanion();
  if (activeComp) {
    activeComp.update(dt, effectiveLookNDC, camera.position, isSpatial);
  } else {
    avatar.update(dt, effectiveLookNDC, camera.position, isSpatial);
  }

  const effectiveWind = simState.windStrength + currentAudioLevel * 1.15;
  const envFocusRoot = activeComp ? activeComp.root : avatar.root;

  // Update active 3D / AR / Animated Photo environment
  envManager.update(elapsedTime, effectiveWind, envFocusRoot, parallaxX, parallaxY, currentAudioLevel);

  if (simState.companionType === 'mochi') {
    let physicsTexture = gpuPhysics.fallbackTexture;
    if (simState.gpuFurEnabled) {
      physicsTexture = gpuPhysics.step({
        time: elapsedTime,
        dt,
        windStrength: effectiveWind,
        creatureVelocity: creature.animState.velocity,
        creatureAngularVel: creature.animState.angularVelocity,
        pointerLocalPos,
        pointerVelocity,
        pointerActive: isPointerOverCreature,
        boopShockwave
      });
    } else {
      webglForceTmp.set(0, -0.32, 0);
      webglForceTmp.addScaledVector(creature.animState.velocity, -1.65);
      if (isPointerOverCreature) {
        webglForceTmp.addScaledVector(pointerVelocity, 0.85);
      }
      webglForceTmp.addScaledVector(webglInertiaDisp, -24.0);
      webglInertiaVel.addScaledVector(webglForceTmp, dt);
      webglInertiaVel.multiplyScalar(Math.exp(-5.5 * dt));
      webglInertiaDisp.addScaledVector(webglInertiaVel, dt);
      if (webglInertiaDisp.lengthSq() > 0.64) {
        webglInertiaDisp.normalize().multiplyScalar(0.8);
      }
    }

    const u = furSystem.sharedUniforms;
    u.uPhysicsTex.value = physicsTexture;
    u.uTime.value = elapsedTime;
    u.uWindStrength.value = effectiveWind;
    u.uPointerLocalPos.value.copy(pointerLocalPos);
    u.uPointerActive.value = isPointerOverCreature ? 1.0 : 0.0;
    u.uWebGLInertia.value.copy(webglInertiaDisp);
    u.uBoopShockwave.value = boopShockwave;
  }

  renderer.render(scene, camera);
}

animate();

