import * as THREE from 'three';

/**
 * Creates a safe, respectful, expressive stylized 3D companion ("Aria"):
 * - Articulated head/neck, blinking eyes with iris & catchlights, eyebrows, gentle smile
 * - Sculpted layered hair (crown, bangs, side locks, back hair)
 * - Articulated shoulders, upper arms, forearms, and hands for waving & dancing
 * - Cozy casual outfit silhouette sitting grounded at y = -0.94 (matching Mochi's scale frame)
 */
export function createStylizedAvatar() {
  const root = new THREE.Group();
  root.name = 'StylizedCompanionAria';

  const rigRoot = new THREE.Group();
  root.add(rigRoot);

  // Materials (customizable via setPalette)
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fbd9c8'),
    roughness: 0.62,
    metalness: 0.02
  });

  const blushMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ff7a9e'),
    transparent: true,
    opacity: 0.36,
    depthWrite: false
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#3b2c4e'),
    roughness: 0.42,
    metalness: 0.08
  });

  const outfitMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f472b6'),
    roughness: 0.72,
    metalness: 0.04
  });

  const skirtMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#312e59'),
    roughness: 0.68,
    metalness: 0.04
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fde68a'),
    roughness: 0.35,
    metalness: 0.25
  });

  const eyeWhiteMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    roughness: 0.15
  });

  const irisMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5b6ee1'),
    roughness: 0.12,
    metalness: 0.1
  });

  const pupilMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#131122')
  });

  const highlightMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffffff')
  });

  const browMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2d203d'),
    roughness: 0.5
  });

  const mouthMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#d95b7a')
  });

  // Ground anchor is at y = -0.94 when scale = 1.0 (total height ~ 1.92 units)
  // Pelvis / Skirt anchor
  const hipsGroup = new THREE.Group();
  hipsGroup.position.set(0, -0.34, 0);
  rigRoot.add(hipsGroup);

  // Cozy A-line skirt
  const skirtGeo = new THREE.CylinderGeometry(0.21, 0.37, 0.44, 32);
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.position.y = -0.06;
  skirtMesh.castShadow = true;
  skirtMesh.receiveShadow = true;
  hipsGroup.add(skirtMesh);

  // Subtle legs / boots grounded cleanly on y = -0.94
  for (const side of [-1, 1]) {
    const legGeo = new THREE.CapsuleGeometry(0.068, 0.28, 8, 16);
    const legMesh = new THREE.Mesh(legGeo, skinMat);
    legMesh.position.set(side * 0.11, -0.34, 0);
    legMesh.castShadow = true;
    hipsGroup.add(legMesh);

    const shoeGeo = new THREE.SphereGeometry(0.088, 16, 12);
    shoeGeo.scale(0.95, 0.65, 1.35);
    const shoeMesh = new THREE.Mesh(shoeGeo, skirtMat);
    shoeMesh.position.set(side * 0.11, -0.54, 0.03);
    shoeMesh.castShadow = true;
    hipsGroup.add(shoeMesh);
  }

  // Waistband / ribbon accent
  const beltGeo = new THREE.TorusGeometry(0.21, 0.025, 12, 32);
  beltGeo.rotateX(Math.PI / 2);
  const beltMesh = new THREE.Mesh(beltGeo, accentMat);
  beltMesh.position.y = 0.15;
  hipsGroup.add(beltMesh);

  // Torso (knit sweater top)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.16, 0);
  hipsGroup.add(torsoGroup);

  const torsoGeo = new THREE.CylinderGeometry(0.185, 0.205, 0.40, 28);
  const torsoMesh = new THREE.Mesh(torsoGeo, outfitMat);
  torsoMesh.position.y = 0.18;
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoGroup.add(torsoMesh);

  // Soft shoulder yoke
  const shouldersGeo = new THREE.SphereGeometry(0.21, 24, 16);
  shouldersGeo.scale(1.18, 0.56, 0.78);
  const shouldersMesh = new THREE.Mesh(shouldersGeo, outfitMat);
  shouldersMesh.position.y = 0.35;
  shouldersMesh.castShadow = true;
  torsoGroup.add(shouldersMesh);

  // Collar / scarf detail
  const collarGeo = new THREE.TorusGeometry(0.115, 0.032, 12, 24);
  collarGeo.rotateX(Math.PI / 2);
  const collarMesh = new THREE.Mesh(collarGeo, accentMat);
  collarMesh.position.y = 0.42;
  torsoGroup.add(collarMesh);

  // Neck + Head
  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, 0.43, 0);
  torsoGroup.add(neckGroup);

  const neckGeo = new THREE.CylinderGeometry(0.068, 0.078, 0.13, 18);
  const neckMesh = new THREE.Mesh(neckGeo, skinMat);
  neckMesh.position.y = 0.05;
  neckMesh.castShadow = true;
  neckGroup.add(neckMesh);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.30, 0.01);
  neckGroup.add(headGroup);

  // Sculpted stylized anime/Pixar-inspired face sphere
  const headGeo = new THREE.SphereGeometry(0.265, 36, 28);
  headGeo.scale(0.96, 1.04, 0.94);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  // Small cute ears
  for (const side of [-1, 1]) {
    const earGeo = new THREE.SphereGeometry(0.052, 14, 12);
    earGeo.scale(0.55, 0.95, 0.55);
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(side * 0.248, -0.02, -0.01);
    headGroup.add(ear);
  }

  // Stylized Hair: crown cap, back volume, bangs, side framing locks & twin hair clips
  const hairCapGeo = new THREE.SphereGeometry(0.282, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.62);
  hairCapGeo.scale(0.98, 1.04, 0.98);
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.position.set(0, 0.025, -0.015);
  hairCap.rotation.x = -0.18;
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  // Back hair flow
  const backHairGeo = new THREE.CylinderGeometry(0.25, 0.31, 0.52, 24);
  backHairGeo.scale(1.04, 1.0, 0.52);
  const backHair = new THREE.Mesh(backHairGeo, hairMat);
  backHair.position.set(0, -0.16, -0.13);
  backHair.rotation.x = 0.12;
  backHair.castShadow = true;
  headGroup.add(backHair);

  // Soft bangs
  for (let i = -2; i <= 2; i++) {
    const bangGeo = new THREE.ConeGeometry(0.068, 0.17, 12);
    const bang = new THREE.Mesh(bangGeo, hairMat);
    bang.position.set(i * 0.068, 0.145 - Math.abs(i) * 0.012, 0.215 - Math.abs(i) * 0.022);
    bang.rotation.x = Math.PI + 0.16;
    bang.rotation.z = -i * 0.12;
    headGroup.add(bang);
  }

  // Framing side locks
  for (const side of [-1, 1]) {
    const lockGeo = new THREE.CapsuleGeometry(0.056, 0.34, 8, 14);
    const lock = new THREE.Mesh(lockGeo, hairMat);
    lock.position.set(side * 0.225, -0.08, 0.09);
    lock.rotation.z = side * 0.1;
    lock.castShadow = true;
    headGroup.add(lock);

    // Cute star/pill hair clip
    const clipGeo = new THREE.BoxGeometry(0.065, 0.024, 0.025);
    const clip = new THREE.Mesh(clipGeo, accentMat);
    clip.position.set(side * 0.17, 0.15, 0.19);
    clip.rotation.z = -side * 0.35;
    clip.rotation.y = side * 0.45;
    headGroup.add(clip);
  }

  // Facial Features
  const eyes = [];
  const brows = [];
  for (const side of [-1, 1]) {
    const eyePivot = new THREE.Group();
    eyePivot.position.set(side * 0.092, 0.018, 0.232);
    eyePivot.rotation.y = side * 0.18;

    const scleraGeo = new THREE.SphereGeometry(0.044, 18, 14);
    scleraGeo.scale(1.05, 1.15, 0.45);
    const sclera = new THREE.Mesh(scleraGeo, eyeWhiteMat);
    eyePivot.add(sclera);

    const irisGeo = new THREE.SphereGeometry(0.032, 18, 14);
    irisGeo.scale(0.95, 1.12, 0.35);
    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.set(0, 0, 0.012);
    eyePivot.add(iris);

    const pupilGeo = new THREE.SphereGeometry(0.017, 14, 12);
    pupilGeo.scale(0.95, 1.05, 0.3);
    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(0, 0, 0.019);
    eyePivot.add(pupil);

    const hiMainGeo = new THREE.SphereGeometry(0.011, 10, 8);
    hiMainGeo.scale(1, 1, 0.35);
    const hiMain = new THREE.Mesh(hiMainGeo, highlightMat);
    hiMain.position.set(-side * 0.012, 0.014, 0.024);
    eyePivot.add(hiMain);

    const hiSubGeo = new THREE.SphereGeometry(0.0055, 8, 8);
    const hiSub = new THREE.Mesh(hiSubGeo, highlightMat);
    hiSub.position.set(side * 0.012, -0.012, 0.023);
    eyePivot.add(hiSub);

    headGroup.add(eyePivot);
    eyes.push({ pivot: eyePivot, iris, pupil, hiMain, side });

    // Expressive eyebrow
    const browGeo = new THREE.CapsuleGeometry(0.008, 0.055, 6, 10);
    browGeo.rotateZ(Math.PI / 2);
    const brow = new THREE.Mesh(browGeo, browMat);
    brow.position.set(side * 0.092, 0.088, 0.238);
    brow.rotation.y = side * 0.18;
    headGroup.add(brow);
    brows.push({ mesh: brow, baseY: 0.088, side });

    // Soft cheek blush
    const blushGeo = new THREE.SphereGeometry(0.036, 14, 10);
    blushGeo.scale(1.35, 0.7, 0.3);
    const blush = new THREE.Mesh(blushGeo, blushMat);
    blush.position.set(side * 0.138, -0.042, 0.212);
    blush.rotation.y = side * 0.35;
    headGroup.add(blush);
  }

  // Subtle nose tip
  const noseGeo = new THREE.SphereGeometry(0.014, 10, 8);
  noseGeo.scale(0.85, 0.75, 1.0);
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.position.set(0, -0.028, 0.254);
  headGroup.add(nose);

  // Gentle smile mouth (scales slightly when speaking via mic/TTS)
  const mouthGeo = new THREE.TorusGeometry(0.028, 0.0065, 8, 16, Math.PI * 0.85);
  const mouthMesh = new THREE.Mesh(mouthGeo, mouthMat);
  mouthMesh.position.set(0, -0.086, 0.242);
  mouthMesh.rotation.x = Math.PI + 0.15;
  mouthMesh.rotation.z = -Math.PI * 0.075;
  headGroup.add(mouthMesh);

  // Articulated Left & Right Arms (for waving, expressive posture, dancing)
  function createArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.245, 0.34, 0);
    torsoGroup.add(shoulder);

    const upperArmGeo = new THREE.CapsuleGeometry(0.048, 0.18, 8, 14);
    const upperArm = new THREE.Mesh(upperArmGeo, outfitMat);
    upperArm.position.y = -0.10;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.21, 0);
    shoulder.add(elbow);

    const foreArmGeo = new THREE.CapsuleGeometry(0.040, 0.17, 8, 14);
    const foreArm = new THREE.Mesh(foreArmGeo, skinMat);
    foreArm.position.y = -0.095;
    foreArm.castShadow = true;
    elbow.add(foreArm);

    const handGeo = new THREE.SphereGeometry(0.048, 14, 12);
    handGeo.scale(0.9, 1.15, 0.75);
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -0.21;
    hand.castShadow = true;
    elbow.add(hand);

    return { shoulder, elbow, hand };
  }

  const leftArm = createArm(-1);
  const rightArm = createArm(1);

  // Invisible unified raycast hit mesh so clicking/tapping anywhere on Aria works cleanly
  const hitGeo = new THREE.CapsuleGeometry(0.36, 1.15, 6, 12);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const bodyMesh = new THREE.Mesh(hitGeo, hitMat);
  bodyMesh.name = 'AvatarHitCollider';
  bodyMesh.position.y = 0.04;
  rigRoot.add(bodyMesh);

  // Animation & placement state (compatible with createBlobCreature)
  const animState = {
    time: 0,
    baseScale: 1.0,
    baseX: 0.0,
    baseY: 0.0,
    baseZ: 0.0,
    blinkTimer: 0,
    nextBlink: 2.9,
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
      targetFacingPitch = -Math.atan2(dy, horizDist) * 0.35;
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
      safeGesture === 'dance' ? 2.4 :
      safeGesture === 'curious' ? 1.85 :
      safeGesture === 'nod' ? 1.45 :
      safeGesture === 'shy' ? 1.9 :
      1.75;
    animState.gestureIntensity = Math.max(0.3, Math.min(1.5, Number(intensity) || 1.0));
    if (safeGesture === 'boop' || safeGesture === 'sparkle') {
      triggerBoop();
    }
  }

  function setAudioLevel(level) {
    const num = Number(level);
    animState.audioLevel = Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 0;
  }

  function setPalette({ hairColor, outfitColor, accentColor } = {}) {
    if (hairColor && /^#[0-9a-fA-F]{6}$/.test(hairColor)) {
      hairMat.color.set(hairColor);
      browMat.color.set(hairColor).multiplyScalar(0.8);
    }
    if (outfitColor && /^#[0-9a-fA-F]{6}$/.test(outfitColor)) {
      outfitMat.color.set(outfitColor);
    }
    if (accentColor && /^#[0-9a-fA-F]{6}$/.test(accentColor)) {
      accentMat.color.set(accentColor);
      irisMat.color.set(accentColor);
    }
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

    if ((isPlaced || isARMode) && cameraPos) {
      const dx = cameraPos.x - anchorPos.x;
      const dy = cameraPos.y - anchorPos.y;
      const dz = cameraPos.z - anchorPos.z;
      const horizDist = Math.max(0.001, Math.hypot(dx, dz));
      targetFacingYaw = Math.atan2(dx, dz);
      targetFacingPitch = -Math.atan2(dy, horizDist) * 0.28;
    } else if (!isPlaced) {
      targetFacingYaw = 0.0;
      targetFacingPitch = 0.0;
    }

    const yawDiff = Math.atan2(Math.sin(targetFacingYaw - facingYaw), Math.cos(targetFacingYaw - facingYaw));
    facingYaw += yawDiff * Math.min(1.0, safeDt * 12.0);
    facingPitch += (targetFacingPitch - facingPitch) * Math.min(1.0, safeDt * 12.0);

    animState.audioSmooth += (animState.audioLevel - animState.audioSmooth) * Math.min(1.0, safeDt * 18.0);
    const audioPulse = animState.audioSmooth;

    // Default friendly pose
    let lShoulderZ = -0.18 + Math.sin(animState.time * 1.4) * 0.04;
    let lShoulderX = 0.05;
    let lElbowX = -0.22;
    let lElbowZ = 0.08;

    let rShoulderZ = 0.18 - Math.sin(animState.time * 1.4) * 0.04;
    let rShoulderX = 0.05;
    let rElbowX = -0.22;
    let rElbowZ = -0.08;

    let headYaw = animState.currentLook.x * 0.55;
    let headPitch = -animState.currentLook.y * 0.35;
    let headRoll = 0.0;
    let torsoYaw = animState.currentLook.x * 0.16;
    let torsoRoll = 0.0;
    let bodyBounceY = Math.sin(animState.time * 2.0) * 0.015;
    let gSquint = false;
    let gBlushBoost = 0.0;
    let browLift = audioPulse * 0.014;

    if (animState.activeGesture !== 'none' && animState.gestureDuration > 0) {
      animState.gestureTimer += safeDt;
      const p = animState.gestureTimer / animState.gestureDuration;
      if (p >= 1.0) {
        animState.activeGesture = 'none';
      } else {
        const env = Math.sin(p * Math.PI) * animState.gestureIntensity;
        const g = animState.activeGesture;
        if (g === 'wave') {
          rShoulderZ = 0.18 + 2.15 * env;
          rShoulderX = -0.25 * env;
          rElbowX = -0.55 * env;
          rElbowZ = Math.sin(p * Math.PI * 7.0) * 0.45 * env;
          headRoll = -0.14 * env;
          headYaw += 0.12 * env;
          gSquint = p > 0.15 && p < 0.85;
          gBlushBoost = 0.20 * env;
        } else if (g === 'nod') {
          headPitch += Math.sin(p * Math.PI * 4.0) * 0.28 * env;
          browLift += 0.012 * env;
          rShoulderX -= 0.2 * env;
          rElbowX -= 0.3 * env;
        } else if (g === 'dance') {
          bodyBounceY += Math.abs(Math.sin(p * Math.PI * 6.0)) * 0.08 * env;
          torsoRoll = Math.sin(p * Math.PI * 6.0) * 0.14 * env;
          torsoYaw += Math.sin(p * Math.PI * 3.0) * 0.32 * env;
          lShoulderZ = -0.55 * env - Math.sin(p * Math.PI * 6.0) * 0.45 * env;
          rShoulderZ = 0.55 * env - Math.sin(p * Math.PI * 6.0) * 0.45 * env;
          lElbowX = -0.85 * env;
          rElbowX = -0.85 * env;
          headRoll = -torsoRoll * 0.6;
          gBlushBoost = 0.24 * env;
        } else if (g === 'curious') {
          headRoll = 0.26 * env;
          headYaw += 0.20 * env;
          browLift += 0.018 * env;
          rShoulderX = -0.38 * env;
          rElbowX = -1.15 * env;
        } else if (g === 'shy') {
          headPitch += 0.16 * env;
          headRoll = -0.12 * env;
          lShoulderZ = -0.1 * env;
          rShoulderZ = 0.1 * env;
          lElbowX = -0.95 * env;
          rElbowX = -0.95 * env;
          gBlushBoost = 0.38 * env;
          gSquint = p > 0.2 && p < 0.8;
        } else if (g === 'sparkle' || g === 'boop') {
          bodyBounceY += Math.abs(Math.sin(p * Math.PI * 3.0)) * 0.07 * env;
          lShoulderZ = -0.7 * env;
          rShoulderZ = 0.7 * env;
          lElbowX = -0.55 * env;
          rElbowX = -0.55 * env;
          browLift += 0.016 * env;
          gBlushBoost = 0.24 * env;
        }
      }
    }

    const s = animState.baseScale;
    const prevX = root.position.x;
    const prevY = root.position.y;
    const prevZ = root.position.z;

    root.position.set(
      anchorPos.x,
      anchorPos.y + (bodyBounceY + Math.abs(Math.sin(animState.boopPhase)) * animState.boopImpulse * 0.12 + audioPulse * 0.04) * s + hop,
      anchorPos.z
    );
    root.scale.setScalar(s);
    root.rotation.set(facingPitch, facingYaw, 0);

    torsoGroup.rotation.set(0, torsoYaw, torsoRoll);
    headGroup.rotation.set(headPitch + audioPulse * 0.06, headYaw, headRoll);

    leftArm.shoulder.rotation.set(lShoulderX, 0, lShoulderZ);
    leftArm.elbow.rotation.set(lElbowX, 0, lElbowZ);
    rightArm.shoulder.rotation.set(rShoulderX, 0, rShoulderZ);
    rightArm.elbow.rotation.set(rElbowX, 0, rElbowZ);

    blushMat.opacity = Math.min(0.85, 0.34 + gBlushBoost + audioPulse * 0.18);

    // Subtle speaking mouth animation when microphone/audio level rises
    const mouthOpen = 1.0 + audioPulse * 1.45;
    mouthMesh.scale.set(1.0 + audioPulse * 0.15, mouthOpen, 1.0);

    for (const b of brows) {
      b.mesh.position.y = b.baseY + browLift;
    }

    // Blinking & happy squint
    animState.blinkTimer += safeDt;
    let blinkScaleY = 1.0;
    if (animState.blinkTimer > animState.nextBlink) {
      const blinkProgress = (animState.blinkTimer - animState.nextBlink) / 0.15;
      if (blinkProgress < 1.0) {
        blinkScaleY = Math.max(0.08, Math.abs(Math.cos(blinkProgress * Math.PI)));
      } else {
        animState.blinkTimer = 0;
        animState.nextBlink = 2.5 + Math.random() * 2.8;
      }
    }
    if (animState.boopImpulse > 0.35 || gSquint) {
      blinkScaleY = Math.min(blinkScaleY, 0.22);
    }

    for (const eye of eyes) {
      eye.pivot.scale.y = blinkScaleY;
      eye.iris.position.x = animState.currentLook.x * 0.016;
      eye.iris.position.y = animState.currentLook.y * 0.012;
      eye.pupil.position.x = animState.currentLook.x * 0.018;
      eye.pupil.position.y = animState.currentLook.y * 0.014;
    }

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
    setPalette,
    placeAt,
    resetPlacement,
    isPlaced: () => isPlaced,
    getAnchorPosition: () => anchorPos,
    update
  };
}
