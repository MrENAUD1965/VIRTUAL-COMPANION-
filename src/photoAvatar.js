import * as THREE from 'three';
import { buildPhotoAvatarAssets } from './photo3D.js';

/**
 * Turns any user-uploaded photo into a living 3D sculpted companion:
 * - Automatic 3D depth-map relief extrusion + anatomical spine curvature
 * - Smart subject cutout when isolated on a uniform backdrop, or soft 3D sculpted frame otherwise
 * - Interactive breathing, look-at tilt, voice/mic pulse, waving, nodding, dancing, and shadow casting
 */
export function createPhotoAvatar() {
  const root = new THREE.Group();
  root.name = 'PhotoCompanion3D';

  const rigRoot = new THREE.Group();
  root.add(rigRoot);

  // Tiny 1x1 neutral fallback textures until a photo is loaded
  const fallbackColorTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 0]), 1, 1);
  fallbackColorTex.needsUpdate = true;
  const fallbackDepthTex = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  fallbackDepthTex.needsUpdate = true;

  let currentImg = null;
  let currentCutoutMode = 'auto';
  let currentColorTex = fallbackColorTex;
  let currentDepthTex = fallbackDepthTex;
  let hasLoadedPhoto = false;
  let didCutout = false;
  let baseHeight = 1.88;

  const uniforms = {
    uMap: { value: fallbackColorTex },
    uDepthMap: { value: fallbackDepthTex },
    uDepthStrength: { value: 0.78 },
    uUseRoundedFrame: { value: 0.0 },
    uTime: { value: 0.0 },
    uHeadYaw: { value: 0.0 },
    uHeadPitch: { value: 0.0 },
    uHeadRoll: { value: 0.0 },
    uBreathe: { value: 0.0 },
    uDanceWave: { value: 0.0 },
    uDancePhase: { value: 0.0 },
    uWaveLean: { value: 0.0 },
    uWavePhase: { value: 0.0 },
    uAudio: { value: 0.0 },
    uSparkleGlow: { value: 0.0 },
    uKeyLightDir: { value: new THREE.Vector3(-0.6, 0.7, 0.4).normalize() },
    uKeyLightColor: { value: new THREE.Color('#fff1d6') },
    uKeyLightIntensity: { value: 1.4 },
    uRimLightColor: { value: new THREE.Color('#fde68a') },
    uRimIntensity: { value: 1.15 },
    uAmbientIntensity: { value: 0.68 }
  };

  const VERTEX_SHADER = /* glsl */ `
    uniform sampler2D uDepthMap;
    uniform float uDepthStrength;
    uniform float uHeadYaw;
    uniform float uHeadPitch;
    uniform float uHeadRoll;
    uniform float uBreathe;
    uniform float uDanceWave;
    uniform float uDancePhase;
    uniform float uWaveLean;
    uniform float uWavePhase;
    uniform float uAudio;

    varying vec2 vUv;
    varying vec3 vWorldPos;
    varying vec3 vNormal3D;

    void main() {
      vUv = uv;
      vec3 pos = position;

      float dCenter = texture2D(uDepthMap, uv).r;
      float dR = texture2D(uDepthMap, clamp(uv + vec2(0.015, 0.0), 0.0, 1.0)).r;
      float dL = texture2D(uDepthMap, clamp(uv - vec2(0.015, 0.0), 0.0, 1.0)).r;
      float dU = texture2D(uDepthMap, clamp(uv + vec2(0.0, 0.015), 0.0, 1.0)).r;
      float dD = texture2D(uDepthMap, clamp(uv - vec2(0.0, 0.015), 0.0, 1.0)).r;

      float cx = (uv.x - 0.5) * 2.0;
      float cy = (uv.y - 0.5) * 2.0;
      float spineCurve = cos(clamp(cx * 1.1, -1.57, 1.57)) * (0.85 + 0.15 * cos(clamp(cy * 0.9, -1.57, 1.57)));

      // Real 3D vertex extrusion from estimated depth map + volumetric spine curve
      float reliefZ = (dCenter - 0.35) * 0.32 * uDepthStrength + spineCurve * 0.075 * (0.4 + 0.6 * uDepthStrength);
      pos.z += reliefZ;

      // Living breathing swell in chest/center torso
      float chestZone = smoothstep(0.45, 0.68, uv.y) * (1.0 - smoothstep(0.78, 0.88, uv.y));
      float chestCore = smoothstep(0.75, 0.0, abs(cx));
      pos.z += chestZone * chestCore * (0.018 * uBreathe + 0.01 * uAudio);
      pos.y += chestZone * (0.008 * uBreathe);

      // Rhythmic dance sway
      float bodyFlex = smoothstep(0.06, 0.25, uv.y);
      pos.x += sin(uDancePhase) * 0.045 * uDanceWave * smoothstep(0.10, 0.85, uv.y) * bodyFlex;
      pos.z += cos(uDancePhase * 2.0) * 0.02 * uDanceWave * smoothstep(0.3, 0.8, uv.y);

      // Wave upper-right sway
      float rArmMask = smoothstep(0.58, 0.85, uv.x) * smoothstep(0.40, 0.58, uv.y) * (1.0 - smoothstep(0.80, 0.90, uv.y));
      if (uWaveLean > 0.001 && rArmMask > 0.0) {
        pos.x += (0.06 + 0.05 * sin(uWavePhase)) * uWaveLean * rArmMask;
        pos.y += (0.03 + 0.02 * cos(uWavePhase)) * uWaveLean * rArmMask;
        pos.z += 0.04 * uWaveLean * rArmMask;
      }

      // Upper head / portrait articulated tilt
      float headWeight = smoothstep(0.68, 0.84, uv.y);
      if (headWeight > 0.001) {
        vec3 pivot = vec3(0.0, 0.42, 0.02);
        vec3 rel = pos - pivot;

        float cr = cos(uHeadRoll * headWeight);
        float sr = sin(uHeadRoll * headWeight);
        rel.xy = mat2(cr, -sr, sr, cr) * rel.xy;

        float cp = cos(uHeadPitch * headWeight);
        float sp = sin(uHeadPitch * headWeight);
        rel.yz = mat2(cp, -sp, sp, cp) * rel.yz;

        float cyRot = cos(uHeadYaw * headWeight);
        float syRot = sin(uHeadYaw * headWeight);
        rel.xz = mat2(cyRot, -syRot, syRot, cyRot) * rel.xz;

        pos = pivot + rel;
      }

      // Finite-difference 3D surface normal from depth gradient + anatomical curve
      float gradX = (dL - dR) * 2.2 * uDepthStrength;
      float gradY = (dD - dU) * 2.2 * uDepthStrength;
      vec3 nLocal = normalize(vec3(cx * 0.35 + gradX, cy * 0.12 + gradY, 0.95));
      vNormal3D = normalize(mat3(modelMatrix) * nLocal);

      vec4 wp = modelMatrix * vec4(pos, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const FRAGMENT_SHADER = /* glsl */ `
    uniform sampler2D uMap;
    uniform sampler2D uDepthMap;
    uniform float uUseRoundedFrame;
    uniform float uSparkleGlow;
    uniform vec3 uKeyLightDir;
    uniform vec3 uKeyLightColor;
    uniform float uKeyLightIntensity;
    uniform vec3 uRimLightColor;
    uniform float uRimIntensity;
    uniform float uAmbientIntensity;

    varying vec2 vUv;
    varying vec3 vWorldPos;
    varying vec3 vNormal3D;

    void main() {
      vec4 texel = texture2D(uMap, vUv);
      float alpha = texel.a;

      // For non-isolated busy scenes, sculpt into a clean soft rounded 3D relief portrait
      if (uUseRoundedFrame > 0.5) {
        vec2 q = abs(vUv - 0.5) * 2.0;
        float cornerDist = length(max(q - vec2(0.84, 0.88), 0.0));
        float rectMask = 1.0 - smoothstep(0.08, 0.145, cornerDist);
        float edgeMask =
          smoothstep(0.0, 0.035, vUv.x) * (1.0 - smoothstep(0.965, 1.0, vUv.x)) *
          smoothstep(0.0, 0.035, vUv.y) * (1.0 - smoothstep(0.965, 1.0, vUv.y));
        alpha *= rectMask * edgeMask;
      }

      if (alpha < 0.04) {
        discard;
      }

      vec3 col = texel.rgb;
      vec3 N = normalize(vNormal3D);
      vec3 L = normalize(uKeyLightDir);
      vec3 V = normalize(cameraPosition - vWorldPos);
      float ndotl = max(0.0, dot(N, L));
      float rim = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 2.2);

      // Subtle depth AO & scene directional relief shading
      float depthVal = texture2D(uDepthMap, vUv).r;
      float reliefAO = mix(0.84, 1.04, depthVal);
      vec3 sceneTone = mix(vec3(1.0), uKeyLightColor, 0.22);
      float lightLift = clamp(0.84 + 0.14 * uAmbientIntensity + 0.16 * ndotl * clamp(uKeyLightIntensity, 0.5, 2.0), 0.78, 1.20);
      col = col * sceneTone * lightLift * reliefAO;

      // Crisp silhouette rim lighting
      col += uRimLightColor * rim * clamp(uRimIntensity, 0.0, 2.0) * 0.26;

      if (uSparkleGlow > 0.005) {
        col += vec3(1.0, 0.92, 0.78) * (rim * 0.35 + 0.05) * uSparkleGlow;
      }

      gl_FragColor = vec4(col, alpha);
      #include <colorspace_fragment>
    }
  `;

  const photoMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: true,
    alphaTest: 0.04
  });

  const depthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: fallbackColorTex,
    alphaTest: 0.35
  });

  const photoGeo = new THREE.PlaneGeometry(1.2, baseHeight, 56, 72);
  const photoMesh = new THREE.Mesh(photoGeo, photoMat);
  photoMesh.name = 'PhotoCompanion3DMesh';
  photoMesh.position.y = 0.0;
  photoMesh.castShadow = true;
  photoMesh.receiveShadow = false;
  photoMesh.customDepthMaterial = depthMaterial;
  photoMesh.visible = false;
  rigRoot.add(photoMesh);

  // Raycast hit collider
  const hitGeo = new THREE.CapsuleGeometry(0.45, 1.15, 6, 12);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const bodyMesh = new THREE.Mesh(hitGeo, hitMat);
  bodyMesh.name = 'PhotoCompanionCollider';
  bodyMesh.position.y = 0.0;
  rigRoot.add(bodyMesh);

  function rebuildFromImage(img, mode = currentCutoutMode) {
    if (!img) return;
    currentImg = img;
    currentCutoutMode = mode === 'full' ? 'full' : 'auto';

    const assets = buildPhotoAvatarAssets(img, currentCutoutMode);
    if (currentColorTex !== fallbackColorTex) currentColorTex.dispose();
    if (currentDepthTex !== fallbackDepthTex) currentDepthTex.dispose();

    currentColorTex = assets.colorTex;
    currentDepthTex = assets.depthTex;
    didCutout = assets.didCutout;
    hasLoadedPhoto = true;

    uniforms.uMap.value = currentColorTex;
    uniforms.uDepthMap.value = currentDepthTex;
    uniforms.uUseRoundedFrame.value = didCutout ? 0.0 : 1.0;

    depthMaterial.map = currentColorTex;
    depthMaterial.needsUpdate = true;

    // Fit height naturally at y = -0.94..+0.94; wider landscape cards stay proportional without exceeding stage
    const aspect = Math.max(0.28, Math.min(1.65, assets.aspect));
    baseHeight = aspect > 1.15 ? 1.55 : 1.88;
    const width = baseHeight * aspect;
    photoMesh.scale.set(width / 1.2, baseHeight / 1.88, 1.0);
    photoMesh.position.y = -0.94 + baseHeight * 0.5;
    photoMesh.visible = true;

    return {
      hasPhoto: true,
      didCutout,
      aspect: assets.aspect
    };
  }

  function clearPhoto() {
    currentImg = null;
    hasLoadedPhoto = false;
    didCutout = false;
    photoMesh.visible = false;
  }

  const animState = {
    time: 0,
    baseScale: 1.0,
    baseX: 0.0,
    baseY: 0.0,
    baseZ: 0.0,
    boopImpulse: 0,
    boopPhase: 0,
    audioLevel: 0,
    audioSmooth: 0,
    activeGesture: 'none',
    gestureTimer: 0,
    gestureDuration: 0,
    gestureIntensity: 1.0,
    velocity: new THREE.Vector3(),
    angularVelocity: new THREE.Vector3(),
    targetLook: new THREE.Vector2(0, 0),
    currentLook: new THREE.Vector2(0, 0)
  };

  const anchorPos = new THREE.Vector3(0, 0, 0);
  const targetAnchorPos = new THREE.Vector3(0, 0, 0);
  const startAnchorPos = new THREE.Vector3(0, 0, 0);
  let isPlaced = false;
  let isPlacing = false;
  let placeProgress = 1.0;
  let placeHopHeight = 0.0;
  let facingYaw = 0.0;
  let facingPitch = 0.0;
  let targetFacingYaw = 0.0;
  let targetFacingPitch = 0.0;
  let faceViewerHoldTimer = 0.0;

  function placeAt(targetWorldPos, _normal, animate = true, cameraPos = null) {
    if (!targetWorldPos) return;
    isPlaced = true;
    const s = animState.baseScale;
    const targetCenterY = targetWorldPos.y + 0.94 * s;
    animState.targetLook.set(0, 0);
    animState.currentLook.set(0, 0);
    faceViewerHoldTimer = 1.4;

    if (cameraPos) {
      const dx = cameraPos.x - targetWorldPos.x;
      const dy = cameraPos.y - targetCenterY;
      const dz = cameraPos.z - targetWorldPos.z;
      const horizDist = Math.max(0.001, Math.hypot(dx, dz));
      targetFacingYaw = Math.atan2(dx, dz);
      targetFacingPitch = -Math.atan2(dy, horizDist) * 0.25;
      if (!animate) {
        facingYaw = targetFacingYaw;
        facingPitch = targetFacingPitch;
      }
    }

    if (animate) {
      startAnchorPos.copy(anchorPos);
      targetAnchorPos.set(targetWorldPos.x, targetCenterY, targetWorldPos.z);
      placeProgress = 0.0;
      isPlacing = true;
      placeHopHeight = Math.min(0.65, Math.max(0.18, startAnchorPos.distanceTo(targetAnchorPos) * 0.22));
      animState.boopImpulse = 0.65;
      animState.boopPhase = 0.0;
    } else {
      anchorPos.set(targetWorldPos.x, targetCenterY, targetWorldPos.z);
      targetAnchorPos.copy(anchorPos);
      isPlacing = false;
      placeProgress = 1.0;
    }
  }

  function resetPlacement(animate = true) {
    isPlaced = false;
    targetFacingYaw = 0.0;
    targetFacingPitch = 0.0;
    faceViewerHoldTimer = 0.0;
    animState.targetLook.set(0, 0);
    animState.currentLook.set(0, 0);
    const s = animState.baseScale;
    const ox = animState.baseX || 0.0;
    const oz = animState.baseZ || 0.0;
    const targetY = -0.94 + 0.94 * s;
    if (animate) {
      startAnchorPos.copy(anchorPos);
      targetAnchorPos.set(ox, targetY, oz);
      placeProgress = 0.0;
      isPlacing = true;
      placeHopHeight = Math.min(0.55, Math.max(0.18, startAnchorPos.distanceTo(targetAnchorPos) * 0.22));
      animState.boopImpulse = 0.65;
      animState.boopPhase = 0.0;
    } else {
      anchorPos.set(ox, targetY, oz);
      targetAnchorPos.set(ox, targetY, oz);
      startAnchorPos.set(ox, targetY, oz);
      facingYaw = 0.0;
      facingPitch = 0.0;
      isPlacing = false;
      placeProgress = 1.0;
      animState.boopImpulse = 0.0;
      animState.boopPhase = 0.0;
    }
  }

  function setEnvironmentScale(scale, offsetX = 0.0, offsetZ = 0.0) {
    const s = Number.isFinite(scale) && scale > 0 ? scale : 1.0;
    const ox = Number.isFinite(offsetX) ? offsetX : 0.0;
    const oz = Number.isFinite(offsetZ) ? offsetZ : 0.0;
    animState.baseScale = s;
    animState.baseX = ox;
    animState.baseY = -0.94 * (1.0 - s);
    animState.baseZ = oz;
    if (!isPlaced) {
      anchorPos.set(ox, -0.94 + 0.94 * s, oz);
      targetAnchorPos.copy(anchorPos);
      startAnchorPos.copy(anchorPos);
      facingYaw = 0.0;
      facingPitch = 0.0;
      targetFacingYaw = 0.0;
      targetFacingPitch = 0.0;
    }
  }

  function setScalePreservingGround(scale, planeY = -0.94) {
    const s = Number.isFinite(scale) && scale > 0 ? Math.max(0.1, Math.min(3.0, scale)) : 1.0;
    animState.baseScale = s;
    animState.baseY = -0.94 * (1.0 - s);
    if (isPlaced) {
      const targetCenterY = planeY + 0.94 * s;
      anchorPos.y = targetCenterY;
      targetAnchorPos.y = targetCenterY;
      startAnchorPos.y = targetCenterY;
    } else {
      const ox = animState.baseX || 0.0;
      const oz = animState.baseZ || 0.0;
      anchorPos.set(ox, -0.94 + 0.94 * s, oz);
      targetAnchorPos.copy(anchorPos);
      startAnchorPos.copy(anchorPos);
    }
  }

  function triggerBoop() {
    animState.boopImpulse = 1.0;
    animState.boopPhase = 0.0;
  }

  function triggerGesture(gestureName = 'wave', intensity = 1.0) {
    const safeGesture = typeof gestureName === 'string' ? gestureName.trim().toLowerCase() : 'wave';
    animState.activeGesture = safeGesture;
    animState.gestureTimer = 0.0;
    animState.gestureDuration =
      safeGesture === 'dance' ? 2.5 :
      safeGesture === 'curious' ? 1.9 :
      safeGesture === 'nod' ? 1.5 :
      safeGesture === 'shy' ? 1.9 :
      1.8;
    animState.gestureIntensity = Math.max(0.3, Math.min(1.5, Number(intensity) || 1.0));
    if (safeGesture === 'boop' || safeGesture === 'sparkle') {
      triggerBoop();
    }
  }

  function setAudioLevel(level) {
    const num = Number(level);
    animState.audioLevel = Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 0;
  }

  function setLighting({ keyLightDir, keyLightColor, keyLightIntensity, rimLightColor, rimIntensity, ambientIntensity } = {}) {
    if (keyLightDir) uniforms.uKeyLightDir.value.copy(keyLightDir).normalize();
    if (keyLightColor) uniforms.uKeyLightColor.value.copy(keyLightColor);
    if (Number.isFinite(keyLightIntensity)) uniforms.uKeyLightIntensity.value = keyLightIntensity;
    if (rimLightColor) uniforms.uRimLightColor.value.copy(rimLightColor);
    if (Number.isFinite(rimIntensity)) uniforms.uRimIntensity.value = rimIntensity;
    if (Number.isFinite(ambientIntensity)) uniforms.uAmbientIntensity.value = ambientIntensity;
  }

  function setDepthStrength(val) {
    const num = Number(val);
    if (Number.isFinite(num)) {
      uniforms.uDepthStrength.value = Math.max(0.0, Math.min(1.6, num));
    }
  }

  function setCutoutMode(mode) {
    const next = mode === 'full' ? 'full' : 'auto';
    if (next !== currentCutoutMode && currentImg) {
      return rebuildFromImage(currentImg, next);
    }
    currentCutoutMode = next;
    return { hasPhoto: hasLoadedPhoto, didCutout };
  }

  function update(dt, pointerNDC, cameraPos = null, isARMode = false) {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
    animState.time += safeDt;

    if (faceViewerHoldTimer > 0) {
      faceViewerHoldTimer = Math.max(0, faceViewerHoldTimer - safeDt);
    }

    if (pointerNDC && faceViewerHoldTimer <= 0) {
      animState.targetLook.set(pointerNDC.x * 0.35, pointerNDC.y * 0.25);
    } else if (faceViewerHoldTimer > 0) {
      animState.targetLook.set(0, 0);
    }
    animState.currentLook.lerp(animState.targetLook, Math.min(1.0, safeDt * 7.5));

    if (animState.boopImpulse > 0.001) {
      animState.boopPhase += safeDt * 12.0;
      animState.boopImpulse *= Math.exp(-safeDt * 4.0);
    } else {
      animState.boopImpulse = 0.0;
    }

    let hop = 0.0;
    if (isPlacing) {
      placeProgress += safeDt * 3.4;
      if (placeProgress >= 1.0) {
        placeProgress = 1.0;
        isPlacing = false;
        anchorPos.copy(targetAnchorPos);
        triggerBoop();
      } else {
        const p = placeProgress;
        anchorPos.lerpVectors(startAnchorPos, targetAnchorPos, p);
        hop = Math.sin(p * Math.PI) * placeHopHeight;
      }
    }

    if (cameraPos) {
      const dx = cameraPos.x - anchorPos.x;
      const dy = cameraPos.y - anchorPos.y;
      const dz = cameraPos.z - anchorPos.z;
      const horizDist = Math.max(0.001, Math.hypot(dx, dz));
      const fullYaw = Math.atan2(dx, dz);
      targetFacingYaw = (isPlaced || isARMode) ? fullYaw : Math.max(-0.55, Math.min(0.55, fullYaw * 0.65));
      targetFacingPitch = (isPlaced || isARMode) ? -Math.atan2(dy, horizDist) * 0.16 : 0.0;
    } else {
      targetFacingYaw = 0.0;
      targetFacingPitch = 0.0;
    }

    const yawDiff = Math.atan2(Math.sin(targetFacingYaw - facingYaw), Math.cos(targetFacingYaw - facingYaw));
    facingYaw += yawDiff * Math.min(1.0, safeDt * 10.0);
    facingPitch += (targetFacingPitch - facingPitch) * Math.min(1.0, safeDt * 10.0);

    animState.audioSmooth += (animState.audioLevel - animState.audioSmooth) * Math.min(1.0, safeDt * 18.0);
    const audioPulse = animState.audioSmooth;

    let headYaw = animState.currentLook.x * 0.30;
    let headPitch = -animState.currentLook.y * 0.20 + Math.sin(animState.time * 1.1) * 0.015;
    let headRoll = Math.sin(animState.time * 0.75) * 0.02;
    let bodyBounceY = Math.sin(animState.time * 1.75) * 0.008;
    let danceWave = 0.0;
    let dancePhase = 0.0;
    let waveLean = 0.0;
    let wavePhase = 0.0;
    let sparkleGlow = animState.boopImpulse * 0.7;

    if (animState.activeGesture !== 'none' && animState.gestureDuration > 0) {
      animState.gestureTimer += safeDt;
      const p = animState.gestureTimer / animState.gestureDuration;
      if (p >= 1.0) {
        animState.activeGesture = 'none';
      } else {
        const env = Math.sin(p * Math.PI) * animState.gestureIntensity;
        const g = animState.activeGesture;
        if (g === 'wave') {
          waveLean = env;
          wavePhase = p * Math.PI * 7.0;
          headRoll -= 0.09 * env;
          headYaw += 0.08 * env;
        } else if (g === 'nod') {
          headPitch += Math.sin(p * Math.PI * 4.0) * 0.20 * env;
        } else if (g === 'dance') {
          danceWave = env;
          dancePhase = p * Math.PI * 6.0;
          bodyBounceY += Math.abs(Math.sin(dancePhase)) * 0.045 * env;
          headRoll += Math.sin(dancePhase) * 0.09 * env;
        } else if (g === 'curious') {
          headRoll += 0.20 * env;
          headYaw += 0.15 * env;
        } else if (g === 'shy') {
          headPitch += 0.14 * env;
          headRoll -= 0.10 * env;
        } else if (g === 'sparkle' || g === 'boop') {
          bodyBounceY += Math.abs(Math.sin(p * Math.PI * 3.0)) * 0.05 * env;
          sparkleGlow = Math.max(sparkleGlow, env);
        }
      }
    }

    const s = animState.baseScale;
    const prevX = root.position.x;
    const prevY = root.position.y;
    const prevZ = root.position.z;

    const bounceOffset = bodyBounceY + Math.abs(Math.sin(animState.boopPhase)) * animState.boopImpulse * 0.08 + audioPulse * 0.03;
    root.position.set(
      anchorPos.x,
      anchorPos.y + bounceOffset * s + hop,
      anchorPos.z
    );

    const squashY = 1.0 + Math.sin(animState.boopPhase) * animState.boopImpulse * 0.04;
    const squashXZ = 1.0 / Math.sqrt(Math.max(0.7, squashY));
    root.scale.set(s * squashXZ, s * squashY, s);
    root.rotation.set(facingPitch, facingYaw, 0);

    uniforms.uTime.value = animState.time;
    uniforms.uHeadYaw.value = headYaw;
    uniforms.uHeadPitch.value = headPitch + audioPulse * 0.05;
    uniforms.uHeadRoll.value = headRoll;
    uniforms.uBreathe.value = 0.5 + 0.5 * Math.sin(animState.time * 1.75);
    uniforms.uDanceWave.value = danceWave;
    uniforms.uDancePhase.value = dancePhase;
    uniforms.uWaveLean.value = waveLean;
    uniforms.uWavePhase.value = wavePhase;
    uniforms.uAudio.value = audioPulse;
    uniforms.uSparkleGlow.value = sparkleGlow;

    animState.velocity.set(
      (root.position.x - prevX) / (safeDt * s),
      (root.position.y - prevY) / (safeDt * s),
      (root.position.z - prevZ) / (safeDt * s)
    );
  }

  return {
    root,
    bodyMesh,
    animState,
    setPhotoImage: rebuildFromImage,
    clearPhoto,
    hasPhoto: () => hasLoadedPhoto,
    setCutoutMode,
    getCutoutMode: () => currentCutoutMode,
    setDepthStrength,
    getDepthStrength: () => uniforms.uDepthStrength.value,
    setEnvironmentScale,
    setScalePreservingGround,
    triggerBoop,
    triggerGesture,
    setAudioLevel,
    setLighting,
    placeAt,
    resetPlacement,
    isPlaced: () => isPlaced,
    getAnchorPosition: () => anchorPos,
    update
  };
}
