import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Loads user-uploaded .glb, .vrm, or .gltf 3D companion models, auto-normalizes
 * their scale & ground alignment (standing on y = -0.94), supports embedded
 * AnimationClips as well as humanoid/VRM/Mixamo bone gestures (wave, nod,
 * dance, curious, shy, sparkle), and cleanly mirrors the companion interface.
 */
export function createCustomModelCompanion() {
  const root = new THREE.Group();
  root.name = 'CustomModelCompanion';

  const modelPivot = new THREE.Group();
  root.add(modelPivot);

  // Invisible fallback hit collider for raycasting (sized around ~2-unit tall figure)
  const hitGeo = new THREE.CapsuleGeometry(0.45, 1.15, 6, 12);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const bodyMesh = new THREE.Mesh(hitGeo, hitMat);
  bodyMesh.name = 'CustomModelHitCollider';
  bodyMesh.position.y = 0.04;
  root.add(bodyMesh);

  const loader = new GLTFLoader();
  let loadedGroup = null;
  let loadedObjectUrl = null;
  let modelName = '';
  let mixer = null;
  let activeClipAction = null;
  let clipActions = [];
  let boneRig = null;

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

  function findBone(sceneRoot, patterns) {
    let found = null;
    sceneRoot.traverse((obj) => {
      if (found || !obj.isBone) return;
      const lower = (obj.name || '').toLowerCase();
      for (const pat of patterns) {
        if (lower.includes(pat)) {
          found = obj;
          return;
        }
      }
    });
    return found;
  }

  function extractHumanoidRig(sceneRoot) {
    const bones = {
      head: findBone(sceneRoot, ['head']),
      neck: findBone(sceneRoot, ['neck']),
      spine: findBone(sceneRoot, ['upperchest', 'chest', 'spine2', 'spine1', 'spine']),
      rightUpperArm: findBone(sceneRoot, ['rightupperarm', 'rightarm', 'r_upperarm', 'upper_arm_r', 'arm_r', 'rarm']),
      rightLowerArm: findBone(sceneRoot, ['rightlowerarm', 'rightforearm', 'r_forearm', 'lower_arm_r', 'forearm_r']),
      leftUpperArm: findBone(sceneRoot, ['leftupperarm', 'leftarm', 'l_upperarm', 'upper_arm_l', 'arm_l', 'larm']),
      leftLowerArm: findBone(sceneRoot, ['leftlowerarm', 'leftforearm', 'l_forearm', 'lower_arm_l', 'forearm_l'])
    };

    const rest = {};
    let hasAny = false;
    Object.keys(bones).forEach((k) => {
      if (bones[k]) {
        rest[k] = bones[k].quaternion.clone();
        hasAny = true;
      }
    });
    return hasAny ? { bones, rest } : null;
  }

  function clearCurrentModel() {
    if (mixer) {
      mixer.stopAllAction();
      mixer = null;
    }
    clipActions = [];
    activeClipAction = null;
    boneRig = null;

    if (loadedGroup) {
      loadedGroup.traverse((obj) => {
        if (obj.isMesh) {
          if (obj.geometry) obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (m && typeof m.dispose === 'function') m.dispose();
          });
        }
      });
      modelPivot.remove(loadedGroup);
      loadedGroup = null;
    }
    if (loadedObjectUrl) {
      URL.revokeObjectURL(loadedObjectUrl);
      loadedObjectUrl = null;
    }
    modelName = '';
  }

  async function loadFile(file) {
    if (!file) throw new Error('No 3D model file provided.');
    const lowerName = (file.name || '').toLowerCase();
    if (!lowerName.endsWith('.glb') && !lowerName.endsWith('.vrm') && !lowerName.endsWith('.gltf')) {
      throw new Error('Please choose a .glb, .vrm, or .gltf 3D avatar file.');
    }
    if (file.size > 60 * 1024 * 1024) {
      throw new Error('3D model file must be under 60 MB.');
    }

    const objectUrl = URL.createObjectURL(file);
    try {
      const gltf = await new Promise((resolve, reject) => {
        loader.load(objectUrl, resolve, undefined, reject);
      });

      clearCurrentModel();
      loadedObjectUrl = objectUrl;
      loadedGroup = gltf.scene || (gltf.scenes && gltf.scenes[0]);
      if (!loadedGroup) {
        throw new Error('3D file does not contain a scene.');
      }

      // Compute bounding box & normalize height to ~1.92 units sitting at y = -0.94
      loadedGroup.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(loadedGroup);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const maxDim = Math.max(0.01, size.y, size.x * 0.8, size.z * 0.8);
      const normScale = 1.90 / maxDim;
      loadedGroup.scale.multiplyScalar(normScale);

      loadedGroup.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(loadedGroup);
      const scaledCenter = new THREE.Vector3();
      scaledBox.getCenter(scaledCenter);

      loadedGroup.position.x -= scaledCenter.x;
      loadedGroup.position.z -= scaledCenter.z;
      loadedGroup.position.y -= scaledBox.min.y + 0.94;

      // VRM 0.x models often face -Z; glTF/VRM 1.0 face +Z
      if (lowerName.endsWith('.vrm') && gltf.userData && gltf.userData.gltfExtensions && gltf.userData.gltfExtensions.VRM) {
        loadedGroup.rotation.y += Math.PI;
      }

      loadedGroup.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });

      modelPivot.add(loadedGroup);
      boneRig = extractHumanoidRig(loadedGroup);

      if (Array.isArray(gltf.animations) && gltf.animations.length > 0) {
        mixer = new THREE.AnimationMixer(loadedGroup);
        clipActions = gltf.animations.map((clip) => ({
          name: (clip.name || '').toLowerCase(),
          action: mixer.clipAction(clip)
        }));
        const idle = clipActions.find((c) => c.name.includes('idle')) || clipActions[0];
        if (idle) {
          idle.action.play();
          activeClipAction = idle.action;
        }
      }

      modelName = file.name.replace(/\.(glb|vrm|gltf)$/i, '').slice(0, 32) || 'Custom Avatar';
      return {
        name: modelName,
        hasBones: Boolean(boneRig),
        clipCount: clipActions.length
      };
    } catch (err) {
      URL.revokeObjectURL(objectUrl);
      throw err instanceof Error ? err : new Error('Unable to parse 3D model file.');
    }
  }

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
    } else {
      anchorPos.set(ox, targetY, oz);
      targetAnchorPos.set(ox, targetY, oz);
      startAnchorPos.set(ox, targetY, oz);
      facingYaw = 0.0;
      facingPitch = 0.0;
      isPlacing = false;
      placeProgress = 1.0;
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
      1.75;
    animState.gestureIntensity = Math.max(0.3, Math.min(1.5, Number(intensity) || 1.0));

    // Switch to matching embedded clip if the uploaded GLB/VRM includes one
    if (clipActions.length > 1 && mixer) {
      const match = clipActions.find((c) => c.name.includes(safeGesture));
      if (match && match.action !== activeClipAction) {
        if (activeClipAction) activeClipAction.fadeOut(0.25);
        match.action.reset().fadeIn(0.25).play();
        activeClipAction = match.action;
      }
    }

    if (safeGesture === 'boop' || safeGesture === 'sparkle') {
      triggerBoop();
    }
  }

  function setAudioLevel(level) {
    const num = Number(level);
    animState.audioLevel = Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 0;
  }

  const tmpEuler = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();

  function applyBoneOffset(key, rx, ry, rz) {
    if (!boneRig || !boneRig.bones[key] || !boneRig.rest[key]) return;
    tmpEuler.set(rx, ry, rz, 'XYZ');
    tmpQuat.setFromEuler(tmpEuler);
    boneRig.bones[key].quaternion.copy(boneRig.rest[key]).multiply(tmpQuat);
  }

  function update(dt, pointerNDC, cameraPos = null, isARMode = false) {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
    animState.time += safeDt;

    if (mixer) {
      mixer.update(safeDt);
    }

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
      targetFacingPitch = -Math.atan2(dy, horizDist) * 0.25;
    } else if (!isPlaced) {
      targetFacingYaw = 0.0;
      targetFacingPitch = 0.0;
    }

    const yawDiff = Math.atan2(Math.sin(targetFacingYaw - facingYaw), Math.cos(targetFacingYaw - facingYaw));
    facingYaw += yawDiff * Math.min(1.0, safeDt * 12.0);
    facingPitch += (targetFacingPitch - facingPitch) * Math.min(1.0, safeDt * 12.0);

    animState.audioSmooth += (animState.audioLevel - animState.audioSmooth) * Math.min(1.0, safeDt * 18.0);
    const audioPulse = animState.audioSmooth;

    let gBounceY = Math.sin(animState.time * 2.0) * 0.012;
    let gYaw = animState.currentLook.x * 0.22;
    let gPitch = -animState.currentLook.y * 0.12;
    let gRoll = 0.0;

    let headRx = -animState.currentLook.y * 0.25 + audioPulse * 0.05;
    let headRy = animState.currentLook.x * 0.45;
    let headRz = 0.0;
    let rArmRz = 0.0;
    let rForeRz = 0.0;
    let lArmRz = 0.0;

    if (animState.activeGesture !== 'none' && animState.gestureDuration > 0) {
      animState.gestureTimer += safeDt;
      const p = animState.gestureTimer / animState.gestureDuration;
      if (p >= 1.0) {
        animState.activeGesture = 'none';
      } else {
        const env = Math.sin(p * Math.PI) * animState.gestureIntensity;
        const g = animState.activeGesture;
        if (g === 'wave') {
          gRoll = -0.06 * env;
          gYaw += Math.sin(p * Math.PI * 3.0) * 0.14 * env;
          rArmRz = -1.65 * env;
          rForeRz = Math.sin(p * Math.PI * 7.0) * 0.42 * env;
          headRz = -0.14 * env;
        } else if (g === 'nod') {
          const nodOsc = Math.sin(p * Math.PI * 4.0) * 0.24 * env;
          headRx += nodOsc;
          gPitch += nodOsc * 0.45;
        } else if (g === 'dance') {
          gBounceY += Math.abs(Math.sin(p * Math.PI * 6.0)) * 0.09 * env;
          gRoll = Math.sin(p * Math.PI * 6.0) * 0.14 * env;
          gYaw += Math.sin(p * Math.PI * 3.0) * 0.32 * env;
          rArmRz = -0.65 * env - Math.sin(p * Math.PI * 6.0) * 0.4 * env;
          lArmRz = 0.65 * env - Math.sin(p * Math.PI * 6.0) * 0.4 * env;
        } else if (g === 'curious') {
          headRz = 0.24 * env;
          gRoll = 0.14 * env;
          gYaw += 0.18 * env;
        } else if (g === 'shy') {
          headRx += 0.16 * env;
          gPitch += 0.10 * env;
          gYaw += Math.sin(p * Math.PI * 2.0) * 0.12 * env;
        } else if (g === 'sparkle' || g === 'boop') {
          gBounceY += Math.abs(Math.sin(p * Math.PI * 3.0)) * 0.08 * env;
          rArmRz = -0.75 * env;
          lArmRz = 0.75 * env;
        }
      }
    }

    // Apply procedural bone offsets when humanoid/VRM bones exist and no clip overrides them
    if (boneRig && !mixer) {
      applyBoneOffset('head', headRx, headRy, headRz);
      applyBoneOffset('rightUpperArm', 0, 0, rArmRz);
      applyBoneOffset('rightLowerArm', 0, 0, rForeRz);
      applyBoneOffset('leftUpperArm', 0, 0, lArmRz);
    }

    const s = animState.baseScale;
    root.position.set(
      anchorPos.x,
      anchorPos.y + (gBounceY + Math.abs(Math.sin(animState.boopPhase)) * animState.boopImpulse * 0.1 + audioPulse * 0.04) * s + hop,
      anchorPos.z
    );
    root.scale.setScalar(s);
    root.rotation.set(facingPitch + gPitch, facingYaw + gYaw, gRoll);
  }

  return {
    root,
    bodyMesh,
    animState,
    loadFile,
    clearCurrentModel,
    hasModel: () => Boolean(loadedGroup),
    getModelName: () => modelName,
    setEnvironmentScale,
    setScalePreservingGround,
    triggerBoop,
    triggerGesture,
    setAudioLevel,
    placeAt,
    resetPlacement,
    isPlaced: () => isPlaced,
    getAnchorPosition: () => anchorPos,
    update
  };
}
