// Embodied AI Companion, Microphone Audio/Speech, and Camera Gesture Engine for Mochi-Puff

export function createCompanionAI({
  getEnvironment,
  getCompanionInfo,
  hasPhoto,
  capturePhotoFrameDataUrl,
  getARVideoState,
  onAudioLevel,
  onVoicePeak,
  onCamGesture,
  onCamMotionOffset,
  onMicStateChange,
  onCamStateChange,
  onTranscript,
  onAIThinking,
  onAIResponse,
  onStatusMessage
}) {
  // --------------------------------------------------------------------------
  // 1. MICROPHONE & WEB AUDIO + SPEECH RECOGNITION STATE
  // --------------------------------------------------------------------------
  let micActive = false;
  let micStream = null;
  let audioCtx = null;
  let analyser = null;
  let audioData = null;
  let currentAudioLevel = 0;
  let lastVoicePeakTime = 0;

  let recognition = null;
  let speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  let restartRecognitionTimer = null;

  // --------------------------------------------------------------------------
  // 2. CAMERA GESTURE & VISION STATE
  // --------------------------------------------------------------------------
  let camActive = false;
  let ownCamStream = null;
  const pipVideo = document.createElement('video');
  pipVideo.setAttribute('autoplay', '');
  pipVideo.setAttribute('playsinline', '');
  pipVideo.setAttribute('muted', '');
  pipVideo.muted = true;
  pipVideo.className = 'cam-pip-video';

  const motionCanvas = document.createElement('canvas');
  motionCanvas.width = 80;
  motionCanvas.height = 60;
  const motionCtx = motionCanvas.getContext('2d', { willReadFrequently: true });

  const snapCanvas = document.createElement('canvas');
  snapCanvas.width = 320;
  snapCanvas.height = 240;
  const snapCtx = snapCanvas.getContext('2d');

  let prevLuma = new Uint8Array(80 * 60);
  let hasPrevLuma = false;
  let lastMotionSampleMs = 0;
  let lastGestureTriggerMs = 0;
  let lastAutoVisionMs = 0;
  let prevCentX = 0;
  let waveDirChanges = 0;
  let lastWaveDir = 0;
  let waveWindowStartMs = 0;
  let camSmoothX = 0;
  let camSmoothY = 0;

  // --------------------------------------------------------------------------
  // 3. GEMINI AI CONVERSATION & TTS VOICE REPLY STATE
  // --------------------------------------------------------------------------
  let voiceReplyEnabled = true;
  let isAIRequestPending = false;
  const chatHistory = [];

  function notifyMicState(active, detail = '') {
    if (typeof onMicStateChange === 'function') {
      onMicStateChange({ active, speechSupported, detail });
    }
  }

  function notifyCamState(active, detail = '', usesSharedAR = false) {
    if (typeof onCamStateChange === 'function') {
      onCamStateChange({
        active,
        detail,
        usesSharedAR,
        videoEl: usesSharedAR ? null : pipVideo
      });
    }
  }

  function stopSpeechRecognition() {
    if (restartRecognitionTimer) {
      clearTimeout(restartRecognitionTimer);
      restartRecognitionTimer = null;
    }
    if (recognition) {
      try {
        recognition.onresult = null;
        recognition.onend = null;
        recognition.onerror = null;
        recognition.stop();
      } catch (_e) {
        // ignore stop errors
      }
      recognition = null;
    }
  }

  function startSpeechRecognition() {
    if (!speechSupported || !micActive) return;
    stopSpeechRecognition();
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = navigator.language || 'en-US';

      rec.onresult = (event) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res && res[0] ? res[0].transcript : '';
          if (res.isFinal) {
            finalText += text;
          } else {
            interim += text;
          }
        }
        const trimmedInterim = interim.trim();
        if (trimmedInterim && typeof onTranscript === 'function') {
          onTranscript(trimmedInterim, false);
        }
        const trimmedFinal = finalText.trim();
        if (trimmedFinal) {
          if (typeof onTranscript === 'function') {
            onTranscript(trimmedFinal, true);
          }
          askMochi(trimmedFinal, 'voice');
        }
      };

      rec.onerror = (ev) => {
        if (ev && (ev.error === 'not-allowed' || ev.error === 'service-not-allowed')) {
          speechSupported = false;
        }
      };

      rec.onend = () => {
        if (micActive && speechSupported) {
          restartRecognitionTimer = setTimeout(() => {
            if (micActive) startSpeechRecognition();
          }, 350);
        }
      };

      rec.start();
      recognition = rec;
    } catch (_e) {
      // SpeechRecognition unavailable in this browser context; audio reactivity still works
    }
  }

  async function startMic() {
    if (micActive) return true;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      notifyMicState(false, 'Microphone API unavailable');
      if (typeof onStatusMessage === 'function') {
        onStatusMessage('Microphone API is not available in this browser.');
      }
      return false;
    }

    try {
      notifyMicState(false, 'Requesting mic...');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        },
        video: false
      });

      micStream = stream;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(stream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);
        audioData = new Uint8Array(analyser.frequencyBinCount);
      }

      micActive = true;
      startSpeechRecognition();
      notifyMicState(true, speechSupported ? 'Listening (Voice + Audio)' : 'Listening (Audio Reactive)');
      if (typeof onStatusMessage === 'function') {
        onStatusMessage(
          speechSupported
            ? 'Mic ON · Speak to Mochi-Puff or make sounds to watch him bounce!'
            : 'Mic ON · Mochi-Puff reacts to your voice & sounds (type below for AI chat)'
        );
      }
      return true;
    } catch (_err) {
      stopMic();
      notifyMicState(false, 'Mic permission denied');
      if (typeof onStatusMessage === 'function') {
        onStatusMessage('Microphone access declined. You can still type to talk to Mochi-Puff.');
      }
      return false;
    }
  }

  function stopMic() {
    micActive = false;
    currentAudioLevel = 0;
    stopSpeechRecognition();
    if (micStream) {
      micStream.getTracks().forEach((t) => t.stop());
      micStream = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    analyser = null;
    audioData = null;
    if (typeof onAudioLevel === 'function') onAudioLevel(0);
    notifyMicState(false, 'Mic Off');
  }

  async function toggleMic() {
    if (micActive) {
      stopMic();
      return false;
    }
    return await startMic();
  }

  function getActiveCameraSource() {
    const arState = typeof getARVideoState === 'function' ? getARVideoState() : null;
    if (getEnvironment() === 'ar' && arState && arState.isLive && arState.video && arState.video.readyState >= 2) {
      return { video: arState.video, mirrored: Boolean(arState.isMirrored), isSharedAR: true };
    }
    if (ownCamStream && pipVideo.readyState >= 2) {
      return { video: pipVideo, mirrored: true, isSharedAR: false };
    }
    return null;
  }

  async function startCam() {
    if (camActive) return true;
    const arState = typeof getARVideoState === 'function' ? getARVideoState() : null;
    if (getEnvironment() === 'ar' && arState && arState.isLive) {
      camActive = true;
      hasPrevLuma = false;
      notifyCamState(true, 'Using AR Camera', true);
      return true;
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      notifyCamState(false, 'Camera API unavailable');
      if (typeof onStatusMessage === 'function') {
        onStatusMessage('Camera API is unavailable in this browser.');
      }
      return false;
    }

    try {
      notifyCamState(false, 'Requesting camera...');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'user' },
          width: { ideal: 640 },
          height: { ideal: 480 }
        },
        audio: false
      });

      ownCamStream = stream;
      pipVideo.srcObject = stream;
      await pipVideo.play();
      camActive = true;
      hasPrevLuma = false;
      notifyCamState(true, 'Cam Gestures Active', false);
      if (typeof onStatusMessage === 'function') {
        onStatusMessage('Cam Gestures ON · Wave, pat the top of frame, or tap ✨ React for AI Vision!');
      }
      return true;
    } catch (_err) {
      stopCam();
      notifyCamState(false, 'Camera denied');
      if (typeof onStatusMessage === 'function') {
        onStatusMessage('Camera access declined. Photo & voice interaction remain active.');
      }
      return false;
    }
  }

  function stopCam() {
    camActive = false;
    hasPrevLuma = false;
    camSmoothX = 0;
    camSmoothY = 0;
    if (ownCamStream) {
      ownCamStream.getTracks().forEach((t) => t.stop());
      ownCamStream = null;
    }
    pipVideo.srcObject = null;
    if (typeof onCamMotionOffset === 'function') {
      onCamMotionOffset(0, 0);
    }
    notifyCamState(false, 'Cam Off', false);
  }

  async function toggleCam() {
    if (camActive) {
      stopCam();
      return false;
    }
    return await startCam();
  }

  function captureCameraFrameDataUrl() {
    const src = getActiveCameraSource();
    if (!src || !snapCtx) return null;
    try {
      const vw = src.video.videoWidth || 320;
      const vh = src.video.videoHeight || 240;
      const targetW = 320;
      const targetH = Math.max(120, Math.round((vh / Math.max(1, vw)) * targetW));
      snapCanvas.width = targetW;
      snapCanvas.height = targetH;
      snapCtx.save();
      if (src.mirrored) {
        snapCtx.translate(targetW, 0);
        snapCtx.scale(-1, 1);
      }
      snapCtx.drawImage(src.video, 0, 0, targetW, targetH);
      snapCtx.restore();
      return snapCanvas.toDataURL('image/jpeg', 0.7);
    } catch (_e) {
      return null;
    }
  }

  function speakReply(text) {
    if (!voiceReplyEnabled || !text) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.pitch = 1.28;
      utter.rate = 1.06;
      utter.volume = 0.9;
      window.speechSynthesis.speak(utter);
    } catch (_e) {
      // ignore TTS failures
    }
  }

  function localFallbackGestureReaction(promptText, gestureCtx) {
    const comp = typeof getCompanionInfo === 'function' ? getCompanionInfo() : { type: 'avatar', name: 'Aria' };
    const isMochi = comp && comp.type === 'mochi';
    const lower = `${promptText} ${gestureCtx}`.toLowerCase();
    if (lower.includes('wave') || lower.includes('hi') || lower.includes('hello') || lower.includes('hey')) {
      return {
        reply: isMochi ? 'Puff! *waves ears happily at you*' : 'Hi there! *waves cheerfully* How can I help you today?',
        gesture: 'wave',
        mood: 'happy',
        furTipHex: ''
      };
    }
    if (lower.includes('nod') || lower.includes('yes') || lower.includes('agree') || lower.includes('ok')) {
      return {
        reply: isMochi ? 'Puff-puff! *nods happily*' : 'Got it! *nods warmly*',
        gesture: 'nod',
        mood: 'happy',
        furTipHex: ''
      };
    }
    if (lower.includes('dance') || lower.includes('music') || lower.includes('sing')) {
      return {
        reply: isMochi ? 'Boing-boing! *does a fluffy happy wiggle dance*' : 'Let’s groove! *does a cheerful little dance*',
        gesture: 'dance',
        mood: 'excited',
        furTipHex: ''
      };
    }
    if (lower.includes('pat') || lower.includes('pet') || lower.includes('cute')) {
      return {
        reply: isMochi ? 'Mrr~ *blushes and leans into your pats*' : 'Aww, thank you! *smiles warmly*',
        gesture: 'shy',
        mood: 'cozy',
        furTipHex: ''
      };
    }
    if (lower.includes('curious') || lower.includes('why') || lower.includes('how') || lower.includes('what')) {
      return {
        reply: isMochi ? 'Puff? *tilts head curiously*' : 'Ooh, good question! *tilts head curiously*',
        gesture: 'curious',
        mood: 'curious',
        furTipHex: ''
      };
    }
    return {
      reply: isMochi ? 'Puff! *perks up ears and bounces*' : 'I’m right here with you! *smiles brightly*',
      gesture: 'sparkle',
      mood: 'playful',
      furTipHex: ''
    };
  }

  async function askMochi(promptText = '', source = 'text', gestureContext = '') {
    if (isAIRequestPending) return null;
    isAIRequestPending = true;
    if (typeof onAIThinking === 'function') onAIThinking(true);

    const cleanPrompt = typeof promptText === 'string' ? promptText.trim() : '';
    const env = typeof getEnvironment === 'function' ? getEnvironment() : 'studio';
    const comp = typeof getCompanionInfo === 'function' ? getCompanionInfo() : { type: 'avatar', name: 'Aria' };
    const photoActive = env === 'photo' && typeof hasPhoto === 'function' && hasPhoto();
    const cameraFrameBase64 = camActive || env === 'ar' ? captureCameraFrameDataUrl() : null;
    const photoFrameBase64 = photoActive && typeof capturePhotoFrameDataUrl === 'function'
      ? capturePhotoFrameDataUrl()
      : null;

    try {
      const res = await fetch('/api/ai-companion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleanPrompt,
          gestureContext: gestureContext || (source === 'voice' ? 'spoken aloud via microphone' : ''),
          environment: env,
          companionType: comp.type,
          companionName: comp.name,
          hasPhoto: photoActive,
          cameraFrameBase64,
          photoFrameBase64,
          history: chatHistory.slice(-6)
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const fallback = localFallbackGestureReaction(cleanPrompt, gestureContext);
        const msg = data && data.error === 'MISSING_API_KEY'
          ? `${fallback.reply} (Add GEMINI_API_KEY in Secrets for live Gemini AI)`
          : (data && data.message) || fallback.reply;
        const result = { ...fallback, reply: msg, isFallback: true };
        if (typeof onAIResponse === 'function') onAIResponse(result);
        return result;
      }

      if (cleanPrompt) {
        chatHistory.push({ role: 'user', text: cleanPrompt.slice(0, 220) });
      }
      if (data.reply) {
        chatHistory.push({ role: 'model', text: String(data.reply).slice(0, 220) });
      }
      if (chatHistory.length > 10) {
        chatHistory.splice(0, chatHistory.length - 10);
      }

      speakReply(data.reply);
      if (typeof onAIResponse === 'function') {
        onAIResponse(data);
      }
      return data;
    } catch (_err) {
      const fallback = localFallbackGestureReaction(cleanPrompt, gestureContext);
      if (typeof onAIResponse === 'function') onAIResponse({ ...fallback, isFallback: true });
      return fallback;
    } finally {
      isAIRequestPending = false;
      if (typeof onAIThinking === 'function') onAIThinking(false);
    }
  }

  function processCameraMotion(nowMs) {
    if (!camActive || !motionCtx) return;
    if (nowMs - lastMotionSampleMs < 70) return;
    lastMotionSampleMs = nowMs;

    const src = getActiveCameraSource();
    if (!src) return;

    try {
      motionCtx.save();
      if (src.mirrored) {
        motionCtx.translate(80, 0);
        motionCtx.scale(-1, 1);
      }
      motionCtx.drawImage(src.video, 0, 0, 80, 60);
      motionCtx.restore();

      const frame = motionCtx.getImageData(0, 0, 80, 60).data;
      if (!hasPrevLuma) {
        for (let i = 0; i < 80 * 60; i++) {
          const p = i * 4;
          prevLuma[i] = (frame[p] * 77 + frame[p + 1] * 150 + frame[p + 2] * 29) >> 8;
        }
        hasPrevLuma = true;
        return;
      }

      let totalMotion = 0;
      let topMotion = 0;
      let centerMotion = 0;
      let sumX = 0;
      let sumY = 0;
      let count = 0;

      for (let y = 2; y < 58; y += 2) {
        for (let x = 2; x < 78; x += 2) {
          const idx = y * 80 + x;
          const p = idx * 4;
          const luma = (frame[p] * 77 + frame[p + 1] * 150 + frame[p + 2] * 29) >> 8;
          const diff = Math.abs(luma - prevLuma[idx]);
          prevLuma[idx] = luma;

          if (diff > 22) {
            totalMotion += diff;
            sumX += (x / 80) * 2 - 1;
            sumY += 1 - (y / 60) * 2;
            count++;
            if (y < 22) topMotion += diff;
            if (x > 22 && x < 58 && y > 16 && y < 48) centerMotion += diff;
          }
        }
      }

      const normCount = count / 1100;
      if (count > 10) {
        const cx = sumX / count;
        const cy = sumY / count;
        camSmoothX += (cx - camSmoothX) * 0.25;
        camSmoothY += (cy - camSmoothY) * 0.25;
        if (typeof onCamMotionOffset === 'function') {
          onCamMotionOffset(camSmoothX, camSmoothY);
        }

        // Track horizontal oscillation for waving detection
        const dx = cx - prevCentX;
        prevCentX = cx;
        if (Math.abs(dx) > 0.08 && normCount > 0.03) {
          const dir = dx > 0 ? 1 : -1;
          if (nowMs - waveWindowStartMs > 1600) {
            waveWindowStartMs = nowMs;
            waveDirChanges = 0;
          }
          if (lastWaveDir !== 0 && dir !== lastWaveDir) {
            waveDirChanges++;
          }
          lastWaveDir = dir;
        }

        if (nowMs - lastGestureTriggerMs > 1700) {
          let detected = null;
          let gestureLabel = '';
          if (waveDirChanges >= 2 && normCount > 0.04) {
            detected = 'wave';
            gestureLabel = 'User waved at camera';
            waveDirChanges = 0;
          } else if (topMotion > totalMotion * 0.52 && normCount > 0.045) {
            detected = 'shy';
            gestureLabel = 'User reached near top of frame (head pat)';
          } else if (centerMotion > 4500 && normCount > 0.16) {
            detected = 'boop';
            gestureLabel = 'User made a quick playful jump/approach';
          }

          if (detected) {
            lastGestureTriggerMs = nowMs;
            if (typeof onCamGesture === 'function') {
              onCamGesture(detected, gestureLabel);
            }
            // Periodically invite Gemini Vision to respond to camera gesture
            if (nowMs - lastAutoVisionMs > 9000 && !isAIRequestPending) {
              lastAutoVisionMs = nowMs;
              askMochi('', 'gesture', gestureLabel);
            }
          }
        }
      } else {
        camSmoothX *= 0.92;
        camSmoothY *= 0.92;
        if (typeof onCamMotionOffset === 'function') {
          onCamMotionOffset(camSmoothX, camSmoothY);
        }
      }
    } catch (_e) {
      // ignore transient video frame read errors
    }
  }

  function update(nowMs) {
    // 1. Sample microphone audio amplitude (Zero-GC)
    if (micActive && analyser && audioData) {
      analyser.getByteFrequencyData(audioData);
      let sum = 0;
      const bins = Math.min(28, audioData.length);
      for (let i = 0; i < bins; i++) {
        sum += audioData[i];
      }
      const raw = sum / (bins * 255);
      const norm = Math.max(0, Math.min(1, (raw - 0.05) * 2.6));
      currentAudioLevel += (norm - currentAudioLevel) * 0.35;
      if (typeof onAudioLevel === 'function') {
        onAudioLevel(currentAudioLevel);
      }

      if (norm > 0.58 && nowMs - lastVoicePeakTime > 1200) {
        lastVoicePeakTime = nowMs;
        if (typeof onVoicePeak === 'function') {
          onVoicePeak(norm);
        }
      }
    }

    // 2. Sample camera gestures
    if (camActive) {
      processCameraMotion(nowMs);
    }
  }

  function setVoiceReplyEnabled(enabled) {
    voiceReplyEnabled = Boolean(enabled);
    if (!voiceReplyEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (_e) {
        // ignore
      }
    }
  }

  return {
    toggleMic,
    startMic,
    stopMic,
    isMicActive: () => micActive,
    toggleCam,
    startCam,
    stopCam,
    isCamActive: () => camActive,
    setVoiceReplyEnabled,
    isVoiceReplyEnabled: () => voiceReplyEnabled,
    askMochi,
    getAudioLevel: () => currentAudioLevel,
    getMotionOffset: () => ({ x: camSmoothX, y: camSmoothY }),
    update
  };
}
