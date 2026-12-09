import * as THREE from 'three';

/**
 * Creates a safe, respectful, photorealistic interactive companion ("Aria (Real)")
 * using a living 2.5D subdivided portrait mesh with GLSL anatomical deformation,
 * natural eye blinking, voice-reactive mouth micro-motion, scene-synchronized lighting,
 * and real-time shadow casting grounded at y = -0.94.
 */
export function createRealisticAvatar(imageUrl = '/companions/aria_real.png') {
  const root = new THREE.Group();
  root.name = 'RealisticCompanionAria';

  const rigRoot = new THREE.Group();
  root.add(rigRoot);

  const DEFAULT_HEIGHT = 1.92;
  const DEFAULT_ASPECT = 340 / 1067;

  const texLoader = new THREE.TextureLoader();
  const portraitTex = texLoader.load(
    imageUrl,
    (loadedTex) => {
      loadedTex.colorSpace = THREE.SRGBColorSpace;
      loadedTex.anisotropy = 8;
      loadedTex.needsUpdate = true;
      if (loadedTex.image && loadedTex.image.width && loadedTex.image.height) {
        const aspect = loadedTex.image.width / loadedTex.image.height;
        portraitMesh.scale.x = aspect / DEFAULT_ASPECT;
      }
    }
  );
  portraitTex.colorSpace = THREE.SRGBColorSpace;

  const uniforms = {
    uMap: { value: portraitTex },
    uTime: { value: 0.0 },
    uLook: { value: new THREE.Vector2(0, 0) },
    uHeadYaw: { value: 0.0 },
    uHeadPitch: { value: 0.0 },
    uHeadRoll: { value: 0.0 },
    uBreathe: { value: 0.0 },
    uDanceWave: { value: 0.0 },
    uDancePhase: { value: 0.0 },
    uWaveArm: { value: 0.0 },
    uWavePhase: { value: 0.0 },
    uBlink: { value: 0.0 },
    uAudio: { value: 0.0 },
    uBlushBoost: { value: 0.0 },
    uSparkleGlow: { value: 0.0 },
    uKeyLightDir: { value: new THREE.Vector3(-0.6, 0.7, 0.4).normalize() },
    uKeyLightColor: { value: new THREE.Color('#fff1d6') },
    uKeyLightIntensity: { value: 1.4 },
    uRimLightColor: { value: new THREE.Color('#fde68a') },
    uRimIntensity: { value: 1.15 },
    uAmbientIntensity: { value: 0.68 }
  };

  const VERTEX_SHADER = /* glsl */ `
    uniform float uTime;
    uniform float uHeadYaw;
    uniform float uHeadPitch;
    uniform float uHeadRoll;
    uniform float uBreathe;
    uniform float uDanceWave;
    uniform float uDancePhase;
    uniform float uWaveArm;
    uniform float uWavePhase;
    uniform float uAudio;

    varying vec2 vUv;
    varying vec3 vNormal25D;
    varying vec3 vWorldPos;

    void main() {
      vUv = uv;
      vec3 pos = position;

      // Subtle 2.5D anatomical cylindrical relief so portrait feels volumetric from any slight camera angle
      float cx = (uv.x - 0.5) * 2.0;
      float spineCurve = cos(clamp(cx * 1.15, -1.57, 1.57));
      float headWeight = smoothstep(0.79, 0.87, uv.y);
      float torsoWeight = smoothstep(0.46, 0.56, uv.y) * (1.0 - smoothstep(0.76, 0.84, uv.y));
      float legWeight = 1.0 - smoothstep(0.42, 0.54, uv.y);

      // Gentle Z thickness on torso & head
      float depthZ = spineCurve * (0.075 * torsoWeight + 0.095 * headWeight + 0.045 * legWeight);
      pos.z += depthZ;

      // Natural slow breathing (chest expansion & gentle shoulder lift)
      float chestZone = smoothstep(0.55, 0.70, uv.y) * (1.0 - smoothstep(0.76, 0.82, uv.y));
      float chestCore = smoothstep(0.65, 0.0, abs(cx));
      pos.z += chestZone * chestCore * (0.016 * uBreathe + 0.006 * uAudio);
      pos.y += chestZone * (0.008 * uBreathe);

      // Subtle rhythmic dance groove across waist, hips & shoulders
      float bodyFlex = smoothstep(0.06, 0.25, uv.y);
      float hipSway = sin(uDancePhase) * 0.042 * uDanceWave * smoothstep(0.10, 0.52, uv.y) * (1.0 - smoothstep(0.65, 0.90, uv.y));
      float shoulderSway = -sin(uDancePhase) * 0.032 * uDanceWave * smoothstep(0.52, 0.85, uv.y);
      pos.x += (hipSway + shoulderSway) * bodyFlex;
      pos.z += cos(uDancePhase * 2.0) * 0.016 * uDanceWave * torsoWeight;

      // Expressive wave motion localized cleanly to viewer-right shoulder/arm & forearm region
      float rArmMask = smoothstep(0.66, 0.80, uv.x) * smoothstep(0.44, 0.56, uv.y) * (1.0 - smoothstep(0.76, 0.84, uv.y));
      if (uWaveArm > 0.001 && rArmMask > 0.0) {
        float armPivotY = 0.74 * 1.92 - 0.94;
        float dyArm = armPivotY - pos.y;
        float swing = (0.14 + 0.08 * sin(uWavePhase)) * uWaveArm * rArmMask;
        pos.x += swing * (0.4 + dyArm * 1.5);
        pos.y += rArmMask * uWaveArm * (0.045 + 0.025 * cos(uWavePhase));
        pos.z += rArmMask * uWaveArm * 0.04;
      }

      // Articulated head yaw / pitch / roll around the neck pivot (uv.y ≈ 0.815)
      if (headWeight > 0.001) {
        vec3 neckPivot = vec3(0.0, 0.815 * 1.92 - 0.94, 0.02);
        vec3 rel = pos - neckPivot;

        // Roll
        float cr = cos(uHeadRoll * headWeight);
        float sr = sin(uHeadRoll * headWeight);
        rel.xy = mat2(cr, -sr, sr, cr) * rel.xy;

        // Pitch
        float cp = cos(uHeadPitch * headWeight);
        float sp = sin(uHeadPitch * headWeight);
        rel.yz = mat2(cp, -sp, sp, cp) * rel.yz;

        // Yaw
        float cy = cos(uHeadYaw * headWeight);
        float sy = sin(uHeadYaw * headWeight);
        rel.xz = mat2(cy, -sy, sy, cy) * rel.xz;

        pos = neckPivot + rel;
      }

      // Approximate 2.5D surface normal for responsive scene lighting & rim scatter
      vec3 nLocal = normalize(vec3(cx * 0.42, (uv.y - 0.55) * 0.12, 0.92));
      vNormal25D = normalize(mat3(modelMatrix) * nLocal);

      vec4 wp = modelMatrix * vec4(pos, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const FRAGMENT_SHADER = /* glsl */ `
    uniform sampler2D uMap;
    uniform float uTime;
    uniform float uBlink;
    uniform float uAudio;
    uniform float uBlushBoost;
    uniform float uSparkleGlow;
    uniform vec3 uKeyLightDir;
    uniform vec3 uKeyLightColor;
    uniform float uKeyLightIntensity;
    uniform vec3 uRimLightColor;
    uniform float uRimIntensity;
    uniform float uAmbientIntensity;

    varying vec2 vUv;
    varying vec3 vNormal25D;
    varying vec3 vWorldPos;

    void main() {
      vec2 sampleUv = vUv;

      // Exact eye center UVs measured from public/companions/aria_real.png:
      // Left eye ~ (0.435, 0.914), Right eye ~ (0.559, 0.919)
      if (uBlink > 0.005) {
        vec2 dL = (vUv - vec2(0.435, 0.914)) / vec2(0.036, 0.011);
        vec2 dR = (vUv - vec2(0.559, 0.919)) / vec2(0.036, 0.011);
        float eyeMask = max(
          exp(-dot(dL, dL) * 1.45),
          exp(-dot(dR, dR) * 1.45)
        );
        // Pull upper eyelid skin downward smoothly across the eye ellipse
        sampleUv.y += eyeMask * uBlink * 0.014;
      }

      // Exact mouth center UV ~ (0.495, 0.877): subtle speech jaw motion during Mic / TTS
      float mouthCav = 0.0;
      if (uAudio > 0.025) {
        vec2 dM = (vUv - vec2(0.495, 0.873)) / vec2(0.044, 0.015);
        float lowerJawMask = exp(-dot(dM, dM) * 1.6) * smoothstep(0.880, 0.865, vUv.y);
        float osc = 0.55 + 0.45 * sin(uTime * 19.0);
        sampleUv.y += lowerJawMask * uAudio * osc * 0.0045;
        mouthCav = exp(-dot((vUv - vec2(0.495, 0.876)) / vec2(0.028, 0.006), (vUv - vec2(0.495, 0.876)) / vec2(0.028, 0.006))) * uAudio * osc;
      }

      vec4 texel = texture2D(uMap, sampleUv);
      if (texel.a < 0.04) {
        discard;
      }

      vec3 col = texel.rgb;

      // Subtle interior mouth shadow during speaking oscillation
      col *= (1.0 - mouthCav * 0.24);

      // Gentle rosy cheek warmth on shy / wave / happy gestures
      if (uBlushBoost > 0.005) {
        vec2 cL = (vUv - vec2(0.41, 0.892)) / vec2(0.045, 0.018);
        vec2 cR = (vUv - vec2(0.585, 0.896)) / vec2(0.045, 0.018);
        float cheekMask = max(exp(-dot(cL, cL)), exp(-dot(cR, cR)));
        col = mix(col, col * vec3(1.06, 0.88, 0.90) + vec3(0.08, 0.01, 0.02), cheekMask * uBlushBoost * 0.55);
      }

      // Scene-synchronized subtle directional warmth & silhouette rim scatter
      vec3 N = normalize(vNormal25D);
      vec3 L = normalize(uKeyLightDir);
      vec3 V = normalize(cameraPosition - vWorldPos);
      float ndotl = max(0.0, dot(N, L));
      float rim = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 2.3);

      // Edge-alpha rim boost so hair & sweater shoulders catch sunlit loft golden hour rim
      float alphaUp = texture2D(uMap, sampleUv + vec2(0.0, 0.004)).a;
      float alphaSide = texture2D(uMap, sampleUv + vec2(-0.005 * sign(L.x + 0.001), 0.0)).a;
      float edgeSilhouette = clamp(texel.a - min(alphaUp, alphaSide), 0.0, 1.0);

      // Blend subtly with scene key light while preserving photorealistic skin & fabric fidelity
      vec3 sceneTone = mix(vec3(1.0), uKeyLightColor, 0.22);
      float lightLift = clamp(0.84 + 0.14 * uAmbientIntensity + 0.14 * ndotl * clamp(uKeyLightIntensity, 0.5, 2.0), 0.78, 1.18);
      col = col * sceneTone * lightLift;

      // Soft warm hair & shoulder rim glow
      float rimFactor = (rim * 0.18 + edgeSilhouette * 0.42) * clamp(uRimIntensity, 0.0, 2.0);
      col += uRimLightColor * rimFactor * 0.24;

      // Subtle celebratory sparkle glow on boop/sparkle
      if (uSparkleGlow > 0.005) {
        col += vec3(1.0, 0.92, 0.78) * (rim * 0.35 + 0.05) * uSparkleGlow;
      }

      // Soft blink lash line crease
      if (uBlink > 0.25) {
        vec2 dL = (vUv - vec2(0.435, 0.911)) / vec2(0.032, 0.0032);
        vec2 dR = (vUv - vec2(0.559, 0.916)) / vec2(0.032, 0.0032);
        float lashLine = max(exp(-dot(dL, dL) * 2.2), exp(-dot(dR, dR) * 2.2));
        col = mix(col, vec3(0.18, 0.11, 0.09), lashLine * smoothstep(0.25, 0.95, uBlink) * 0.48);
      }

      gl_FragColor = vec4(col, texel.a);
      #include <colorspace_fragment>
    }
  `;

  const portraitMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: true,
    alphaTest: 0.04
  });

  const portraitGeo = new THREE.PlaneGeometry(DEFAULT_HEIGHT * DEFAULT_ASPECT, DEFAULT_HEIGHT, 40, 84);
  const portraitMesh = new THREE.Mesh(portraitGeo, portraitMat);
  portraitMesh.name = 'RealisticAriaMesh';
  portraitMesh.position.y = 0.02; // soles sit exactly at local y = -0.94
  portraitMesh.castShadow = true;
  portraitMesh.receiveShadow = false;
  portraitMesh.customDepthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: portraitTex,
    alphaTest: 0.45
  });
  rigRoot.add(portraitMesh);

  // Unified invisible hit collider for raycasting (clicking / tapping anywhere on Aria)
  const hitGeo = new THREE.CapsuleGeometry(0.32, 1.25, 6, 12);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const bodyMesh = new THREE.Mesh(hitGeo, hitMat);
  bodyMesh.name = 'RealisticAriaCollider';
  bodyMesh.position.y = 0.02;
  rigRoot.add(bodyMesh);

  const animState = {
    time: 0,
    baseScale: 1.0,
    baseX: 0.0,
    baseY: 0.0,
    baseZ: 0.0,
    blinkTimer: 0,
    nextBlink: 2.8,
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

    // Billboard slightly toward camera in non-placed orbit so photorealistic portrait never goes razor-thin edge-on
    if (cameraPos) {
      const dx = cameraPos.x - anchorPos.x;
      const dy = cameraPos.y - anchorPos.y;
      const dz = cameraPos.z - anchorPos.z;
      const horizDist = Math.max(0.001, Math.hypot(dx, dz));
      const fullYaw = Math.atan2(dx, dz);
      targetFacingYaw = (isPlaced || isARMode) ? fullYaw : Math.max(-0.55, Math.min(0.55, fullYaw * 0.72));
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

    let headYaw = animState.currentLook.x * 0.28;
    let headPitch = -animState.currentLook.y * 0.18 + Math.sin(animState.time * 1.1) * 0.015;
    let headRoll = Math.sin(animState.time * 0.75) * 0.02;
    let bodyBounceY = Math.sin(animState.time * 1.75) * 0.008;
    let danceWave = 0.0;
    let dancePhase = 0.0;
    let waveArm = 0.0;
    let wavePhase = 0.0;
    let blushBoost = audioPulse * 0.15;
    let sparkleGlow = animState.boopImpulse * 0.7;
    let gSquint = false;

    if (animState.activeGesture !== 'none' && animState.gestureDuration > 0) {
      animState.gestureTimer += safeDt;
      const p = animState.gestureTimer / animState.gestureDuration;
      if (p >= 1.0) {
        animState.activeGesture = 'none';
      } else {
        const env = Math.sin(p * Math.PI) * animState.gestureIntensity;
        const g = animState.activeGesture;
        if (g === 'wave') {
          waveArm = env;
          wavePhase = p * Math.PI * 7.0;
          headRoll -= 0.09 * env;
          headYaw += 0.08 * env;
          blushBoost = Math.max(blushBoost, 0.35 * env);
          gSquint = p > 0.2 && p < 0.8;
        } else if (g === 'nod') {
          headPitch += Math.sin(p * Math.PI * 4.0) * 0.19 * env;
        } else if (g === 'dance') {
          danceWave = env;
          dancePhase = p * Math.PI * 6.0;
          bodyBounceY += Math.abs(Math.sin(dancePhase)) * 0.042 * env;
          headRoll += Math.sin(dancePhase) * 0.08 * env;
          blushBoost = Math.max(blushBoost, 0.35 * env);
        } else if (g === 'curious') {
          headRoll += 0.20 * env;
          headYaw += 0.14 * env;
        } else if (g === 'shy') {
          headPitch += 0.14 * env;
          headRoll -= 0.10 * env;
          blushBoost = Math.max(blushBoost, 0.72 * env);
          gSquint = p > 0.25 && p < 0.75;
        } else if (g === 'sparkle' || g === 'boop') {
          bodyBounceY += Math.abs(Math.sin(p * Math.PI * 3.0)) * 0.048 * env;
          sparkleGlow = Math.max(sparkleGlow, env);
          blushBoost = Math.max(blushBoost, 0.30 * env);
        }
      }
    }

    // Natural eye blinking
    animState.blinkTimer += safeDt;
    let blinkAmount = 0.0;
    if (animState.blinkTimer > animState.nextBlink) {
      const blinkProgress = (animState.blinkTimer - animState.nextBlink) / 0.14;
      if (blinkProgress < 1.0) {
        blinkAmount = Math.sin(blinkProgress * Math.PI);
      } else {
        animState.blinkTimer = 0;
        animState.nextBlink = 2.6 + Math.random() * 2.8;
      }
    }
    if (gSquint || animState.boopImpulse > 0.35) {
      blinkAmount = Math.max(blinkAmount, 0.48);
    }

    const s = animState.baseScale;
    const prevX = root.position.x;
    const prevY = root.position.y;
    const prevZ = root.position.z;

    const bounceOffset = bodyBounceY + Math.abs(Math.sin(animState.boopPhase)) * animState.boopImpulse * 0.08 + audioPulse * 0.025;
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
    uniforms.uLook.value.copy(animState.currentLook);
    uniforms.uHeadYaw.value = headYaw;
    uniforms.uHeadPitch.value = headPitch + audioPulse * 0.05;
    uniforms.uHeadRoll.value = headRoll;
    uniforms.uBreathe.value = 0.5 + 0.5 * Math.sin(animState.time * 1.75);
    uniforms.uDanceWave.value = danceWave;
    uniforms.uDancePhase.value = dancePhase;
    uniforms.uWaveArm.value = waveArm;
    uniforms.uWavePhase.value = wavePhase;
    uniforms.uBlink.value = blinkAmount;
    uniforms.uAudio.value = audioPulse;
    uniforms.uBlushBoost.value = blushBoost;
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
