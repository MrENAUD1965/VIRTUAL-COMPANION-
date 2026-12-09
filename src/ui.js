// Minimalist, XSS-safe Glassmorphic DOM UI for GPU Fur Simulation
// Features:
// 1. Primary Scene Selection Menu as a top-floating glass pill bar
// 2. Collapsible Materials & Lighting Settings panel on the side
// 3. Native Google Sans font typography with full fallbacks
// 4. Strict pure safe DOM construction with input sanitization

import { ENVIRONMENT_PRESETS, sanitizeEnvId } from './environments.js';

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export function clampNumber(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function sanitizeHexColor(val, fallback) {
  if (typeof val === 'string' && HEX_COLOR_REGEX.test(val.trim())) {
    return val.trim();
  }
  return fallback;
}

export const FUR_PRESETS = [
  {
    name: 'Sakura Mochi',
    baseColor: '#5e2bff',
    tipColor: '#ff9ec7',
    furLength: 0.31,
    furDensity: 0.75,
    roughness: 0.77,
    specular: 0.24,
    clumping: 0.35,
    curliness: 0.23
  },
  {
    name: 'Golden Fluff',
    baseColor: '#7c3f14',
    tipColor: '#fde68a',
    furLength: 0.38,
    furDensity: 0.92,
    roughness: 0.77,
    specular: 0.24,
    clumping: 0.64,
    curliness: 0.58
  },
  {
    name: 'Midnight Velvet',
    baseColor: '#131638',
    tipColor: '#67e8f9',
    furLength: 0.29,
    furDensity: 0.95,
    roughness: 0.77,
    specular: 0.24,
    clumping: 0.44,
    curliness: 0.15
  },
  {
    name: 'Matcha Puff',
    baseColor: '#1e4631',
    tipColor: '#bbf7d0',
    furLength: 0.36,
    furDensity: 0.86,
    roughness: 0.77,
    specular: 0.24,
    clumping: 0.62,
    curliness: 0.72
  }
];

export function createMinimalUI(container, state, onChange) {
  // =========================================================================
  // 1. PRIMARY SCENE SELECTION MENU (TOP GLASS PILL BAR)
  // =========================================================================
  let sceneNav = document.getElementById('scene-nav');
  if (!sceneNav) {
    sceneNav = document.createElement('nav');
    sceneNav.id = 'scene-nav';
    sceneNav.className = 'scene-nav-bar';
    sceneNav.setAttribute('aria-label', 'Scene Selection');
    document.body.appendChild(sceneNav);
  }
  sceneNav.replaceChildren();

  const sceneButtons = {};
  let hasUploadedPhoto = false;

  // Hidden file input for photo upload (shared across top pill, empty overlay, and side panel)
  let photoFileInput = document.getElementById('photo-file-input');
  if (!photoFileInput) {
    photoFileInput = document.createElement('input');
    photoFileInput.id = 'photo-file-input';
    photoFileInput.type = 'file';
    photoFileInput.accept = 'image/*';
    photoFileInput.style.display = 'none';
    document.body.appendChild(photoFileInput);
  }

  function openPhotoPicker() {
    photoFileInput.value = '';
    photoFileInput.click();
  }

  // Hidden file input for .glb / .vrm / .gltf 3D avatar upload
  let modelFileInput = document.getElementById('model-file-input');
  if (!modelFileInput) {
    modelFileInput = document.createElement('input');
    modelFileInput.id = 'model-file-input';
    modelFileInput.type = 'file';
    modelFileInput.accept = '.glb,.vrm,.gltf,model/gltf-binary,model/gltf+json';
    modelFileInput.style.display = 'none';
    document.body.appendChild(modelFileInput);
  }

  function openModelPicker() {
    modelFileInput.value = '';
    modelFileInput.click();
  }

  let hasCustomModel = false;
  let activeCompanionName = (state.companionType || 'real') === 'mochi' ? 'Mochi-Puff' : 'Aria';

  for (const env of ENVIRONMENT_PRESETS) {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'scene-pill';
    pill.setAttribute('data-env', env.id);
    pill.setAttribute('aria-label', `${env.name} · ${env.subtitle}`);
    const isCurrent = (state.environment || 'studio') === env.id;
    if (isCurrent) {
      pill.classList.add('active');
      pill.setAttribute('aria-selected', 'true');
    } else {
      pill.setAttribute('aria-selected', 'false');
    }

    const dot = document.createElement('span');
    dot.className = 'scene-pill-dot';

    const label = document.createElement('span');
    label.className = 'scene-pill-label';
    label.textContent = env.id === 'photo' && !hasUploadedPhoto ? 'Upload Photo' : env.name;

    pill.appendChild(dot);
    pill.appendChild(label);

    pill.addEventListener('click', () => {
      const safeEnv = sanitizeEnvId(env.id, 'studio');
      state.environment = safeEnv;
      updateEnvSelectionUI(safeEnv);
      onChange('environment', safeEnv);
      if (safeEnv === 'photo' && !hasUploadedPhoto) {
        openPhotoPicker();
      }
    });

    sceneButtons[env.id] = pill;
    sceneNav.appendChild(pill);
  }

  // Divider + 1-Click WebGL / GPU Fur Toggle Pill in Top Floating Bar
  const navDivider = document.createElement('span');
  navDivider.className = 'scene-nav-divider';
  navDivider.setAttribute('aria-hidden', 'true');
  sceneNav.appendChild(navDivider);

  const topGpuFurPill = document.createElement('button');
  topGpuFurPill.type = 'button';
  topGpuFurPill.className = 'scene-pill gpu-fur-pill';
  topGpuFurPill.setAttribute('aria-label', 'Toggle between default WebGL Fur and full GPU Fur');

  const topGpuDot = document.createElement('span');
  topGpuDot.className = 'scene-pill-dot';

  const topGpuLabel = document.createElement('span');
  topGpuLabel.className = 'scene-pill-label';

  topGpuFurPill.appendChild(topGpuDot);
  topGpuFurPill.appendChild(topGpuLabel);
  sceneNav.appendChild(topGpuFurPill);

  // =========================================================================
  // 2. COLLAPSIBLE MATERIALS & LIGHTING SETTINGS PANEL (SIDE GLASS CARD ON DESKTOP, BOTTOM SHEET ON MOBILE)
  // =========================================================================
  container.replaceChildren();

  // Mobile Bottom Sheet Backdrop & Bottom Controls Trigger Button (hidden on desktop via CSS)
  let mobileBackdrop = document.getElementById('mobile-sheet-backdrop');
  if (!mobileBackdrop) {
    mobileBackdrop = document.createElement('div');
    mobileBackdrop.id = 'mobile-sheet-backdrop';
    mobileBackdrop.className = 'mobile-sheet-backdrop';
    mobileBackdrop.setAttribute('aria-hidden', 'true');
    document.body.appendChild(mobileBackdrop);
  }

  let mobileControlsBtn = document.getElementById('mobile-controls-btn');
  if (!mobileControlsBtn) {
    mobileControlsBtn = document.createElement('button');
    mobileControlsBtn.id = 'mobile-controls-btn';
    mobileControlsBtn.type = 'button';
    mobileControlsBtn.className = 'mobile-controls-btn';
    mobileControlsBtn.setAttribute('aria-label', 'Open simulation controls');
    mobileControlsBtn.setAttribute('aria-expanded', 'false');
    document.body.appendChild(mobileControlsBtn);
  }
  mobileControlsBtn.replaceChildren();

  const mobileBtnDot = document.createElement('span');
  mobileBtnDot.className = 'mobile-controls-btn-dot';

  const mobileBtnLabel = document.createElement('span');
  mobileBtnLabel.className = 'mobile-controls-btn-label';
  mobileBtnLabel.textContent = 'Controls';

  const mobileBtnSep = document.createElement('span');
  mobileBtnSep.className = 'mobile-controls-btn-sep';
  mobileBtnSep.setAttribute('aria-hidden', 'true');
  mobileBtnSep.textContent = '·';

  const mobileBtnScene = document.createElement('span');
  mobileBtnScene.className = 'mobile-controls-btn-scene';
  const currentPresetInit =
    ENVIRONMENT_PRESETS.find((e) => e.id === (state.environment || 'studio')) ||
    ENVIRONMENT_PRESETS[0];
  mobileBtnScene.textContent = currentPresetInit.name;

  mobileControlsBtn.appendChild(mobileBtnDot);
  mobileControlsBtn.appendChild(mobileBtnLabel);
  mobileControlsBtn.appendChild(mobileBtnSep);
  mobileControlsBtn.appendChild(mobileBtnScene);

  // Mobile sheet drag handle bar (hidden on desktop via CSS)
  const handleWrap = document.createElement('div');
  handleWrap.className = 'mobile-sheet-handle-wrap';
  handleWrap.setAttribute('aria-hidden', 'true');
  const handleBar = document.createElement('div');
  handleBar.className = 'mobile-sheet-handle';
  handleWrap.appendChild(handleBar);
  container.appendChild(handleWrap);

  // Glass Header Bar with Title and Collapse / Expand / Close toggle
  const header = document.createElement('div');
  header.className = 'ui-header';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'ui-title-wrap';

  const dot = document.createElement('span');
  dot.className = 'ui-dot';

  const title = document.createElement('span');
  title.className = 'ui-title';
  title.textContent = 'Materials & Lighting';

  titleWrap.appendChild(dot);
  titleWrap.appendChild(title);

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'ui-toggle-btn';

  function isMobileViewport() {
    return window.matchMedia('(max-width: 768px)').matches;
  }

  function syncToggleBtnLabel() {
    if (isMobileViewport()) {
      const isOpen = container.classList.contains('mobile-sheet-open');
      toggleBtn.textContent = isOpen ? 'Done' : 'Controls';
      toggleBtn.setAttribute('aria-expanded', String(isOpen));
      mobileControlsBtn.setAttribute('aria-expanded', String(isOpen));
    } else {
      const isCollapsed = container.classList.contains('collapsed');
      toggleBtn.textContent = isCollapsed ? 'Expand' : 'Collapse';
      toggleBtn.setAttribute('aria-expanded', String(!isCollapsed));
    }
  }

  function setMobileSheetOpen(open) {
    const isOpen = Boolean(open);
    container.classList.toggle('mobile-sheet-open', isOpen);
    mobileBackdrop.classList.toggle('active', isOpen);
    document.body.classList.toggle('mobile-sheet-active', isOpen);
    syncToggleBtnLabel();
  }

  toggleBtn.setAttribute('aria-label', 'Toggle settings panel');
  syncToggleBtnLabel();

  mobileControlsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setMobileSheetOpen(true);
  });

  mobileBackdrop.addEventListener('click', (e) => {
    e.stopPropagation();
    setMobileSheetOpen(false);
  });

  handleWrap.addEventListener('click', (e) => {
    e.stopPropagation();
    if (isMobileViewport()) {
      setMobileSheetOpen(false);
    }
  });

  // Support downward swipe gesture on the drag handle / header to dismiss the bottom sheet on mobile
  let touchStartY = null;
  function onSheetTouchStart(e) {
    if (!isMobileViewport()) return;
    if (e.touches && e.touches.length === 1) {
      touchStartY = e.touches[0].clientY;
    }
  }
  function onSheetTouchEnd(e) {
    if (touchStartY === null || !isMobileViewport()) return;
    if (e.changedTouches && e.changedTouches.length === 1) {
      const deltaY = e.changedTouches[0].clientY - touchStartY;
      if (deltaY > 36) {
        setMobileSheetOpen(false);
      }
    }
    touchStartY = null;
  }
  handleWrap.addEventListener('touchstart', onSheetTouchStart, { passive: true });
  handleWrap.addEventListener('touchend', onSheetTouchEnd, { passive: true });
  header.addEventListener('touchstart', onSheetTouchStart, { passive: true });
  header.addEventListener('touchend', onSheetTouchEnd, { passive: true });

  window.addEventListener('resize', () => {
    if (!isMobileViewport() && container.classList.contains('mobile-sheet-open')) {
      setMobileSheetOpen(false);
    } else {
      syncToggleBtnLabel();
    }
  });

  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (isMobileViewport()) {
      const nextOpen = !container.classList.contains('mobile-sheet-open');
      setMobileSheetOpen(nextOpen);
      return;
    }
    const isCollapsed = container.classList.toggle('collapsed');
    toggleBtn.textContent = isCollapsed ? 'Expand' : 'Collapse';
    toggleBtn.setAttribute('aria-expanded', String(!isCollapsed));
  });

  header.addEventListener('click', () => {
    if (isMobileViewport()) {
      return;
    }
    if (container.classList.contains('collapsed')) {
      container.classList.remove('collapsed');
      toggleBtn.textContent = 'Collapse';
      toggleBtn.setAttribute('aria-expanded', 'true');
    }
  });

  header.appendChild(titleWrap);
  header.appendChild(toggleBtn);
  container.appendChild(header);

  // Body container that collapses smoothly
  const body = document.createElement('div');
  body.className = 'ui-body';
  container.appendChild(body);

  const sliderRefs = {};
  const colorRefs = {};
  const mobileSceneButtons = {};

  function addSection(titleText) {
    const sec = document.createElement('section');
    sec.className = 'ui-section';
    const h = document.createElement('div');
    h.className = 'ui-section-title';
    h.textContent = titleText;
    sec.appendChild(h);
    body.appendChild(sec);
    return sec;
  }

  // --- Mobile-Only Section: Scene Selection inside the Bottom Sheet ---
  const mobileSceneSection = addSection('Scene Selection');
  mobileSceneSection.classList.add('mobile-scene-section');

  const mobileSceneGrid = document.createElement('div');
  mobileSceneGrid.className = 'preset-grid mobile-scene-grid';

  for (const env of ENVIRONMENT_PRESETS) {
    const mBtn = document.createElement('button');
    mBtn.type = 'button';
    mBtn.className = 'preset-btn mobile-scene-btn';
    mBtn.setAttribute('data-env', env.id);
    mBtn.setAttribute('aria-label', `${env.name} · ${env.subtitle}`);
    const isCur = (state.environment || 'studio') === env.id;
    if (isCur) {
      mBtn.classList.add('active');
      mBtn.setAttribute('aria-selected', 'true');
    } else {
      mBtn.setAttribute('aria-selected', 'false');
    }

    const mDot = document.createElement('span');
    mDot.className = 'scene-pill-dot';

    const mLabel = document.createElement('span');
    mLabel.className = 'preset-label';
    mLabel.textContent = env.id === 'photo' && !hasUploadedPhoto ? 'Upload Photo' : env.name;

    mBtn.appendChild(mDot);
    mBtn.appendChild(mLabel);

    mBtn.addEventListener('click', () => {
      const safeEnv = sanitizeEnvId(env.id, 'studio');
      state.environment = safeEnv;
      updateEnvSelectionUI(safeEnv);
      onChange('environment', safeEnv);
      if (safeEnv === 'photo' && !hasUploadedPhoto) {
        openPhotoPicker();
      }
    });

    mobileSceneButtons[env.id] = mBtn;
    mobileSceneGrid.appendChild(mBtn);
  }
  mobileSceneSection.appendChild(mobileSceneGrid);

  function addSlider(parent, key, labelText, min, max, step, formatFn) {
    const row = document.createElement('div');
    row.className = 'control-row';

    const labelRow = document.createElement('div');
    labelRow.className = 'control-label-row';

    const lbl = document.createElement('span');
    lbl.className = 'control-label';
    lbl.textContent = labelText;

    const valSpan = document.createElement('span');
    valSpan.className = 'control-val';
    valSpan.textContent = formatFn(state[key]);

    labelRow.appendChild(lbl);
    labelRow.appendChild(valSpan);

    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(state[key]);
    input.setAttribute('aria-label', labelText);

    input.addEventListener('input', () => {
      const sanitized = clampNumber(input.value, min, max, state[key]);
      state[key] = sanitized;
      valSpan.textContent = formatFn(sanitized);
      onChange(key, sanitized);
    });

    row.appendChild(labelRow);
    row.appendChild(input);
    parent.appendChild(row);

    sliderRefs[key] = { input, valSpan, formatFn };
  }

  // --- Section 0: Companion Avatar Switcher ---
  const companionSection = addSection('Companion Avatar');
  const companionGrid = document.createElement('div');
  companionGrid.className = 'preset-grid';

  const companionOptions = [
    { id: 'real', label: 'Aria (Real)' },
    { id: 'avatar', label: 'Aria (3D)' },
    { id: 'mochi', label: 'Mochi-Puff' },
    { id: 'model', label: 'Upload .GLB/.VRM' },
    { id: 'photo_char', label: 'Photo Avatar' }
  ];
  const companionButtons = {};
  const topCompanionButtons = {};

  // Populate top-left quick switcher pills alongside page nav
  const pageNav = document.getElementById('page-nav');
  if (pageNav) {
    pageNav.replaceChildren();
    [
      { id: 'real', label: 'Aria (Real)' },
      { id: 'avatar', label: 'Aria (3D)' },
      { id: 'mochi', label: 'Mochi-Puff' },
      { id: 'model', label: '.GLB/.VRM' }
    ].forEach((opt) => {
      const aBtn = document.createElement('button');
      aBtn.type = 'button';
      aBtn.className = 'nav-pill nav-pill-btn';
      aBtn.textContent = opt.label;
      if ((state.companionType || 'real') === opt.id) {
        aBtn.classList.add('active');
      }
      aBtn.addEventListener('click', () => {
        if (opt.id === 'model' && !hasCustomModel) {
          openModelPicker();
          return;
        }
        onChange('companionType', opt.id);
      });
      topCompanionButtons[opt.id] = aBtn;
      pageNav.appendChild(aBtn);
    });
  }

  companionOptions.forEach((opt) => {
    const cBtn = document.createElement('button');
    cBtn.type = 'button';
    cBtn.className = 'preset-btn mobile-scene-btn';
    cBtn.setAttribute('data-companion', opt.id);
    if ((state.companionType || 'real') === opt.id) {
      cBtn.classList.add('active');
    }
    const cDot = document.createElement('span');
    cDot.className = 'scene-pill-dot';
    const cLabel = document.createElement('span');
    cLabel.className = 'preset-label';
    cLabel.textContent = opt.label;
    cBtn.appendChild(cDot);
    cBtn.appendChild(cLabel);
    cBtn.addEventListener('click', () => {
      if (opt.id === 'model' && !hasCustomModel) {
        openModelPicker();
        return;
      }
      onChange('companionType', opt.id);
      if (opt.id === 'photo_char' && !hasUploadedPhoto) {
        openPhotoPicker();
      }
    });
    companionButtons[opt.id] = cBtn;
    companionGrid.appendChild(cBtn);
  });
  companionSection.appendChild(companionGrid);

  // Custom .GLB / .VRM Status & Upload Row
  const customModelWrap = document.createElement('div');
  customModelWrap.className = 'ar-controls-wrap';
  customModelWrap.style.marginTop = '8px';
  customModelWrap.style.display = (state.companionType || 'avatar') === 'model' ? 'flex' : 'none';

  const modelStatusRow = document.createElement('div');
  modelStatusRow.className = 'ar-status-row';
  const modelStatusDot = document.createElement('span');
  modelStatusDot.className = 'ar-status-dot';
  const modelStatusText = document.createElement('span');
  modelStatusText.className = 'ar-status-text';
  modelStatusText.textContent = 'No .glb / .vrm loaded';
  modelStatusRow.appendChild(modelStatusDot);
  modelStatusRow.appendChild(modelStatusText);
  customModelWrap.appendChild(modelStatusRow);

  const modelBtnRow = document.createElement('div');
  modelBtnRow.className = 'action-row';
  const uploadModelBtn = document.createElement('button');
  uploadModelBtn.type = 'button';
  uploadModelBtn.className = 'action-btn active';
  uploadModelBtn.textContent = 'Choose .GLB / .VRM';
  uploadModelBtn.addEventListener('click', () => openModelPicker());
  modelBtnRow.appendChild(uploadModelBtn);
  customModelWrap.appendChild(modelBtnRow);
  companionSection.appendChild(customModelWrap);

  // 3D Photo Character Controls (visible when companionType === 'photo_char')
  const photoCharWrap = document.createElement('div');
  photoCharWrap.className = 'ar-controls-wrap';
  photoCharWrap.style.marginTop = '8px';
  photoCharWrap.style.display = (state.companionType || 'real') === 'photo_char' ? 'flex' : 'none';

  const photoCharBtnRow = document.createElement('div');
  photoCharBtnRow.className = 'action-row';

  const photoCharUploadBtn = document.createElement('button');
  photoCharUploadBtn.type = 'button';
  photoCharUploadBtn.className = 'action-btn active';
  photoCharUploadBtn.textContent = 'Change Photo';
  photoCharUploadBtn.addEventListener('click', () => openPhotoPicker());

  let photoCutoutMode = state.photoCutoutMode === 'full' ? 'full' : 'auto';
  const photoCutoutBtn = document.createElement('button');
  photoCutoutBtn.type = 'button';
  photoCutoutBtn.className = 'action-btn';
  photoCutoutBtn.textContent = photoCutoutMode === 'full' ? 'Cutout: Full 3D' : 'Cutout: Auto';
  photoCutoutBtn.addEventListener('click', () => {
    photoCutoutMode = photoCutoutMode === 'auto' ? 'full' : 'auto';
    state.photoCutoutMode = photoCutoutMode;
    photoCutoutBtn.textContent = photoCutoutMode === 'full' ? 'Cutout: Full 3D' : 'Cutout: Auto';
    onChange('photoCutoutMode', photoCutoutMode);
  });

  photoCharBtnRow.appendChild(photoCharUploadBtn);
  photoCharBtnRow.appendChild(photoCutoutBtn);
  photoCharWrap.appendChild(photoCharBtnRow);

  addSlider(
    photoCharWrap,
    'photoCharDepth',
    '3D Relief Depth',
    0.0,
    1.6,
    0.05,
    (v) => `${Math.round(v * 100)}%`
  );
  companionSection.appendChild(photoCharWrap);

  addSlider(
    companionSection,
    'characterSize',
    'Character Size',
    0.55,
    2.0,
    0.05,
    (v) => `${Math.round(v * 100)}%`
  );

  // Aria Style Palette (Hair / Outfit / Eye & Accent)
  const avatarStyleSection = addSection('Aria Style');
  avatarStyleSection.style.display = (state.companionType || 'avatar') === 'avatar' ? 'block' : 'none';
  const avatarColorGrid = document.createElement('div');
  avatarColorGrid.className = 'color-grid';

  function addSimpleColorCell(parentGrid, key, labelText, fallbackHex) {
    const cell = document.createElement('label');
    cell.className = 'color-cell';
    const span = document.createElement('span');
    span.textContent = labelText;
    const picker = document.createElement('input');
    picker.type = 'color';
    picker.value = sanitizeHexColor(state[key], fallbackHex);
    picker.setAttribute('aria-label', labelText);
    picker.addEventListener('input', () => {
      const safe = sanitizeHexColor(picker.value, fallbackHex);
      state[key] = safe;
      onChange(key, safe);
    });
    cell.appendChild(span);
    cell.appendChild(picker);
    parentGrid.appendChild(cell);
    colorRefs[key] = picker;
  }

  addSimpleColorCell(avatarColorGrid, 'avatarHairColor', 'Hair', '#3b2c4e');
  addSimpleColorCell(avatarColorGrid, 'avatarOutfitColor', 'Outfit', '#f472b6');
  addSimpleColorCell(avatarColorGrid, 'avatarAccentColor', 'Eyes/Clip', '#fde68a');
  avatarStyleSection.appendChild(avatarColorGrid);

  // --- Section 1: Quick Presets ---
  const presetSection = addSection('Quick Presets');
  const presetGrid = document.createElement('div');
  presetGrid.className = 'preset-grid';

  for (const preset of FUR_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-btn';

    const pDot = document.createElement('span');
    pDot.className = 'preset-dot';
    pDot.style.background = `linear-gradient(135deg, ${preset.tipColor} 0%, ${preset.baseColor} 100%)`;

    const pLabel = document.createElement('span');
    pLabel.className = 'preset-label';
    pLabel.textContent = preset.name;

    btn.appendChild(pDot);
    btn.appendChild(pLabel);

    btn.addEventListener('click', () => {
      Object.keys(preset).forEach((k) => {
        if (k === 'name') return;
        state[k] = preset[k];
        if (sliderRefs[k]) {
          sliderRefs[k].input.value = String(preset[k]);
          sliderRefs[k].valSpan.textContent = sliderRefs[k].formatFn(preset[k]);
        }
        if (colorRefs[k]) {
          colorRefs[k].value = preset[k];
        }
        onChange(k, preset[k]);
      });
    });
    presetGrid.appendChild(btn);
  }
  presetSection.appendChild(presetGrid);

  // --- Section 2: Coat Materials (Geometry & Clumping) ---
  const geoSection = addSection('Coat Materials');

  const engineModeRow = document.createElement('div');
  engineModeRow.className = 'dpr-selector-row engine-mode-row';

  const gpuFurModeBtn = document.createElement('button');
  gpuFurModeBtn.type = 'button';
  gpuFurModeBtn.className = 'dpr-pill-btn engine-mode-btn';
  gpuFurModeBtn.textContent = 'WebGPU (Default)';
  gpuFurModeBtn.setAttribute('aria-label', 'Switch to default 60k WebGPU Fur and GPGPU physics');

  const webglModeBtn = document.createElement('button');
  webglModeBtn.type = 'button';
  webglModeBtn.className = 'dpr-pill-btn engine-mode-btn';
  webglModeBtn.textContent = 'WebGL';
  webglModeBtn.setAttribute('aria-label', 'Switch to lightweight WebGL Fur fallback mode');

  engineModeRow.appendChild(gpuFurModeBtn);
  engineModeRow.appendChild(webglModeBtn);
  geoSection.appendChild(engineModeRow);

  addSlider(
    geoSection,
    'furLength',
    'Fur Length',
    0.06,
    0.62,
    0.01,
    (v) => `${(v * 2.0).toFixed(2)}" (${Math.round(v * 50.8)} mm)`
  );
  addSlider(
    geoSection,
    'furDensity',
    'Fur Density',
    0.12,
    1.0,
    0.01,
    (v) =>
      state.gpuFurEnabled
        ? `${Math.round(v * 100)}% (${Math.round(v * 60)}k)`
        : `${Math.round(v * 100)}% (WebGL)`
  );
  addSlider(
    geoSection,
    'curliness',
    'Curl / Waviness',
    0.0,
    1.0,
    0.01,
    (v) => `${Math.round(v * 100)}%`
  );
  addSlider(
    geoSection,
    'clumping',
    'Tuft Clumping',
    0.0,
    1.0,
    0.01,
    (v) => `${Math.round(v * 100)}%`
  );

  // --- Section 3: Physical Hair Shading ---
  const shadingSection = addSection('Physical Hair Shading');

  const colorGrid = document.createElement('div');
  colorGrid.className = 'color-grid';

  function addColorPicker(key, labelText) {
    const cell = document.createElement('label');
    cell.className = 'color-cell';

    const span = document.createElement('span');
    span.textContent = labelText;

    const picker = document.createElement('input');
    picker.type = 'color';
    picker.value = sanitizeHexColor(state[key], '#ff9ec7');
    picker.setAttribute('aria-label', labelText);

    picker.addEventListener('input', () => {
      const safeColor = sanitizeHexColor(picker.value, state[key]);
      state[key] = safeColor;
      onChange(key, safeColor);
    });

    cell.appendChild(span);
    cell.appendChild(picker);
    colorGrid.appendChild(cell);
    colorRefs[key] = picker;
  }

  addColorPicker('baseColor', 'Root Color');
  addColorPicker('tipColor', 'Tip Color');
  shadingSection.appendChild(colorGrid);

  addSlider(
    shadingSection,
    'roughness',
    'Roughness',
    0.06,
    0.95,
    0.01,
    (v) => v.toFixed(2)
  );
  addSlider(
    shadingSection,
    'specular',
    'Specular',
    0.0,
    2.0,
    0.02,
    (v) => v.toFixed(2)
  );

  // --- Section 4: Studio Lighting & Wind ---
  const lightSection = addSection('Lighting & Wind');

  const keyColorCell = document.createElement('label');
  keyColorCell.className = 'color-cell';
  keyColorCell.style.marginBottom = '9px';

  const keyColorSpan = document.createElement('span');
  keyColorSpan.textContent = 'Key Light Color';

  const keyColorPicker = document.createElement('input');
  keyColorPicker.type = 'color';
  keyColorPicker.value = sanitizeHexColor(state.keyColor, '#fff7ed');
  keyColorPicker.setAttribute('aria-label', 'Key Light Color');

  keyColorPicker.addEventListener('input', () => {
    const safeColor = sanitizeHexColor(keyColorPicker.value, state.keyColor || '#fff7ed');
    state.keyColor = safeColor;
    onChange('keyColor', safeColor);
  });

  keyColorCell.appendChild(keyColorSpan);
  keyColorCell.appendChild(keyColorPicker);
  lightSection.appendChild(keyColorCell);
  colorRefs.keyColor = keyColorPicker;

  addSlider(
    lightSection,
    'lightAngle',
    'Key Light Angle',
    -180,
    180,
    1,
    (v) => `${Math.round(v)}°`
  );
  addSlider(
    lightSection,
    'lightIntensity',
    'Key Intensity',
    0.2,
    2.5,
    0.05,
    (v) => v.toFixed(2)
  );
  addSlider(
    lightSection,
    'rimIntensity',
    'Rim Scatter',
    0.0,
    2.5,
    0.05,
    (v) => v.toFixed(2)
  );
  addSlider(
    lightSection,
    'windStrength',
    'Wind Breeze',
    0.0,
    2.5,
    0.05,
    (v) => v.toFixed(2)
  );

  // --- Section 5: Recording & Performance (Hidden per user preference; Retina enabled by default) ---
  const perfSection = addSection('Recording & Performance');
  perfSection.style.display = 'none';
  perfSection.setAttribute('aria-hidden', 'true');

  let recordModeActive = false;
  const recordBtn = document.createElement('button');
  recordBtn.type = 'button';
  recordBtn.className = 'action-btn perf-toggle-btn';
  recordBtn.textContent = '⏺ Record Mode (60 FPS): OFF';
  recordBtn.setAttribute('aria-label', 'Toggle 60 FPS recording optimization');

  recordBtn.addEventListener('click', () => {
    recordModeActive = !recordModeActive;
    recordBtn.textContent = recordModeActive ? '⏺ Record Mode: 60 FPS ON' : '⏺ Record Mode (60 FPS): OFF';
    recordBtn.classList.toggle('active', recordModeActive);
    onChange('toggleRecordMode', recordModeActive);
  });
  perfSection.appendChild(recordBtn);

  const dprRow = document.createElement('div');
  dprRow.className = 'dpr-selector-row';

  const dprOptions = [
    { label: '1x (Fast/Record)', val: '1x' },
    { label: '1.5x', val: '1.5x' },
    { label: '2x (Retina)', val: '2x' }
  ];
  const dprButtons = {};

  dprOptions.forEach((opt) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dpr-pill-btn';
    btn.textContent = opt.label;
    if (opt.val === '2x') btn.classList.add('active');
    btn.addEventListener('click', () => {
      Object.values(dprButtons).forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      onChange('setDPR', opt.val);
    });
    dprButtons[opt.val] = btn;
    dprRow.appendChild(btn);
  });
  perfSection.appendChild(dprRow);

  let autoGuardActive = true;
  const autoGuardBtn = document.createElement('button');
  autoGuardBtn.type = 'button';
  autoGuardBtn.className = 'action-btn active';
  autoGuardBtn.textContent = '🛡 Auto-Protect 60 FPS: ON';
  autoGuardBtn.addEventListener('click', () => {
    autoGuardActive = !autoGuardActive;
    autoGuardBtn.textContent = autoGuardActive ? '🛡 Auto-Protect 60 FPS: ON' : '🛡 Auto-Protect 60 FPS: OFF';
    autoGuardBtn.classList.toggle('active', autoGuardActive);
    onChange('toggleAutoFPSGuard', autoGuardActive);
  });
  perfSection.appendChild(autoGuardBtn);

  // --- Section 6: AR Camera Controls (Active only in AR Mode) ---
  const arSection = addSection('AR Camera Controls');
  arSection.className = 'ui-section ar-section';
  arSection.style.display = (state.environment === 'ar') ? 'block' : 'none';

  const arControlsWrap = document.createElement('div');
  arControlsWrap.className = 'ar-controls-wrap';

  const arStatusRow = document.createElement('div');
  arStatusRow.className = 'ar-status-row';

  const arStatusDot = document.createElement('span');
  arStatusDot.className = 'ar-status-dot';

  const arStatusText = document.createElement('span');
  arStatusText.className = 'ar-status-text';
  arStatusText.textContent = 'Ready for AR Camera';

  arStatusRow.appendChild(arStatusDot);
  arStatusRow.appendChild(arStatusText);
  arControlsWrap.appendChild(arStatusRow);

  const arPlaneRow = document.createElement('div');
  arPlaneRow.className = 'ar-plane-row';

  const arPlaneInfo = document.createElement('div');
  arPlaneInfo.className = 'ar-plane-info';

  const arPlaneDot = document.createElement('span');
  arPlaneDot.className = 'ar-plane-dot';

  const arPlaneText = document.createElement('span');
  arPlaneText.className = 'ar-plane-text';
  arPlaneText.textContent = 'Estimating plane from video...';

  arPlaneInfo.appendChild(arPlaneDot);
  arPlaneInfo.appendChild(arPlaneText);

  const arPlaneBadge = document.createElement('span');
  arPlaneBadge.className = 'ar-plane-badge';
  arPlaneBadge.textContent = '0 pts';

  arPlaneRow.appendChild(arPlaneInfo);
  arPlaneRow.appendChild(arPlaneBadge);
  arControlsWrap.appendChild(arPlaneRow);

  const arLightRow = document.createElement('div');
  arLightRow.className = 'ar-plane-row';

  const arLightInfo = document.createElement('div');
  arLightInfo.className = 'ar-plane-info';

  const arLightDot = document.createElement('span');
  arLightDot.className = 'ar-plane-dot';
  arLightDot.style.background = '#fffdf7';
  arLightDot.style.boxShadow = '0 0 6px rgba(253, 224, 71, 0.8)';

  const arLightText = document.createElement('span');
  arLightText.className = 'ar-plane-text';
  arLightText.textContent = 'Light Est: 5200K · 100% · -32°';

  arLightInfo.appendChild(arLightDot);
  arLightInfo.appendChild(arLightText);

  const arLightBadge = document.createElement('span');
  arLightBadge.className = 'ar-plane-badge';
  arLightBadge.textContent = '#fffdf7';

  arLightRow.appendChild(arLightInfo);
  arLightRow.appendChild(arLightBadge);
  arControlsWrap.appendChild(arLightRow);

  const arActionRow = document.createElement('div');
  arActionRow.className = 'action-row';

  let tapPlaceActive = true;
  const tapPlaceBtn = document.createElement('button');
  tapPlaceBtn.type = 'button';
  tapPlaceBtn.className = 'action-btn active';
  tapPlaceBtn.textContent = 'Tap to Place: ON';
  tapPlaceBtn.addEventListener('click', () => {
    tapPlaceActive = !tapPlaceActive;
    tapPlaceBtn.textContent = tapPlaceActive ? 'Tap to Place: ON' : 'Tap to Place: OFF';
    tapPlaceBtn.classList.toggle('active', tapPlaceActive);
    onChange('arToggleTapPlace', tapPlaceActive);
  });

  let lightEstActive = true;
  const lightEstBtn = document.createElement('button');
  lightEstBtn.type = 'button';
  lightEstBtn.className = 'action-btn active';
  lightEstBtn.textContent = 'Light Est: ON';
  lightEstBtn.addEventListener('click', () => {
    lightEstActive = !lightEstActive;
    lightEstBtn.textContent = lightEstActive ? 'Light Est: ON' : 'Light Est: OFF';
    lightEstBtn.classList.toggle('active', lightEstActive);
    onChange('arToggleLightEst', lightEstActive);
  });

  const resetPosBtn = document.createElement('button');
  resetPosBtn.type = 'button';
  resetPosBtn.className = 'action-btn';
  resetPosBtn.textContent = 'Reset';
  resetPosBtn.addEventListener('click', () => {
    onChange('arResetPosition', true);
  });

  arActionRow.appendChild(tapPlaceBtn);
  arActionRow.appendChild(lightEstBtn);
  arActionRow.appendChild(resetPosBtn);
  arControlsWrap.appendChild(arActionRow);

  const arBtnRow = document.createElement('div');
  arBtnRow.className = 'action-row';

  const mirrorBtn = document.createElement('button');
  mirrorBtn.type = 'button';
  mirrorBtn.className = 'action-btn';
  mirrorBtn.textContent = 'Mirror: ON';
  mirrorBtn.addEventListener('click', () => {
    onChange('arToggleMirror', true);
  });

  const flipBtn = document.createElement('button');
  flipBtn.type = 'button';
  flipBtn.className = 'action-btn';
  flipBtn.textContent = 'Flip / Retry Cam';
  flipBtn.addEventListener('click', () => {
    onChange('arFlipCamera', true);
  });

  arBtnRow.appendChild(mirrorBtn);
  arBtnRow.appendChild(flipBtn);
  arControlsWrap.appendChild(arBtnRow);
  arSection.appendChild(arControlsWrap);

  // --- Section 7: Photo Backdrop Controls (Active only in Photo Mode) ---
  const photoSection = addSection('Photo Backdrop');
  photoSection.className = 'ui-section photo-section';
  photoSection.style.display = state.environment === 'photo' ? 'block' : 'none';

  const photoControlsWrap = document.createElement('div');
  photoControlsWrap.className = 'ar-controls-wrap';

  const photoStatusRow = document.createElement('div');
  photoStatusRow.className = 'ar-status-row';

  const photoStatusDot = document.createElement('span');
  photoStatusDot.className = 'ar-status-dot';

  const photoStatusText = document.createElement('span');
  photoStatusText.className = 'ar-status-text';
  photoStatusText.textContent = 'No photo selected';

  photoStatusRow.appendChild(photoStatusDot);
  photoStatusRow.appendChild(photoStatusText);
  photoControlsWrap.appendChild(photoStatusRow);

  const photoLightRow = document.createElement('div');
  photoLightRow.className = 'ar-plane-row';

  const photoLightInfo = document.createElement('div');
  photoLightInfo.className = 'ar-plane-info';

  const photoLightDot = document.createElement('span');
  photoLightDot.className = 'ar-plane-dot';
  photoLightDot.style.background = '#fffdf7';
  photoLightDot.style.boxShadow = '0 0 6px rgba(253, 224, 71, 0.8)';

  const photoLightText = document.createElement('span');
  photoLightText.className = 'ar-plane-text';
  photoLightText.textContent = 'Photo Light: Neutral Studio';

  photoLightInfo.appendChild(photoLightDot);
  photoLightInfo.appendChild(photoLightText);

  const photoLightBadge = document.createElement('span');
  photoLightBadge.className = 'ar-plane-badge';
  photoLightBadge.textContent = '#fffdf7';

  photoLightRow.appendChild(photoLightInfo);
  photoLightRow.appendChild(photoLightBadge);
  photoControlsWrap.appendChild(photoLightRow);

  const photoFileBtnRow = document.createElement('div');
  photoFileBtnRow.className = 'action-row';

  const uploadPhotoBtn = document.createElement('button');
  uploadPhotoBtn.type = 'button';
  uploadPhotoBtn.className = 'action-btn active';
  uploadPhotoBtn.textContent = 'Upload Photo';
  uploadPhotoBtn.setAttribute('aria-label', 'Upload a photo backdrop');
  uploadPhotoBtn.addEventListener('click', () => {
    openPhotoPicker();
  });

  const removePhotoBtn = document.createElement('button');
  removePhotoBtn.type = 'button';
  removePhotoBtn.className = 'action-btn';
  removePhotoBtn.textContent = 'Remove';
  removePhotoBtn.disabled = true;
  removePhotoBtn.style.opacity = '0.45';
  removePhotoBtn.addEventListener('click', () => {
    onChange('clearPhoto', true);
  });

  photoFileBtnRow.appendChild(uploadPhotoBtn);
  photoFileBtnRow.appendChild(removePhotoBtn);
  photoControlsWrap.appendChild(photoFileBtnRow);

  // Character Size & 3D Depth sliders for uploaded photos
  addSlider(
    photoControlsWrap,
    'photoScale',
    'Character Photo Size',
    0.25,
    2.0,
    0.05,
    (v) => `${Math.round(v * 100)}%`
  );

  addSlider(
    photoControlsWrap,
    'photoDepth',
    '3D Photo Depth',
    0.0,
    1.6,
    0.05,
    (v) => `${Math.round(v * 100)}%`
  );

  const photoActionRow = document.createElement('div');
  photoActionRow.className = 'action-row';

  let photoTapPlaceActive = true;
  const photoTapPlaceBtn = document.createElement('button');
  photoTapPlaceBtn.type = 'button';
  photoTapPlaceBtn.className = 'action-btn active';
  photoTapPlaceBtn.textContent = 'Tap to Place: ON';
  photoTapPlaceBtn.addEventListener('click', () => {
    photoTapPlaceActive = !photoTapPlaceActive;
    photoTapPlaceBtn.textContent = photoTapPlaceActive ? 'Tap to Place: ON' : 'Tap to Place: OFF';
    photoTapPlaceBtn.classList.toggle('active', photoTapPlaceActive);
    onChange('arToggleTapPlace', photoTapPlaceActive);
  });

  let photoLightEstActive = true;
  const photoLightEstBtn = document.createElement('button');
  photoLightEstBtn.type = 'button';
  photoLightEstBtn.className = 'action-btn active';
  photoLightEstBtn.textContent = 'Photo Light: ON';
  photoLightEstBtn.addEventListener('click', () => {
    photoLightEstActive = !photoLightEstActive;
    photoLightEstBtn.textContent = photoLightEstActive ? 'Photo Light: ON' : 'Photo Light: OFF';
    photoLightEstBtn.classList.toggle('active', photoLightEstActive);
    onChange('photoToggleLightEst', photoLightEstActive);
  });

  const photoResetPosBtn = document.createElement('button');
  photoResetPosBtn.type = 'button';
  photoResetPosBtn.className = 'action-btn';
  photoResetPosBtn.textContent = 'Reset';
  photoResetPosBtn.addEventListener('click', () => {
    onChange('photoResetPosition', true);
  });

  photoActionRow.appendChild(photoTapPlaceBtn);
  photoActionRow.appendChild(photoLightEstBtn);
  photoActionRow.appendChild(photoResetPosBtn);
  photoControlsWrap.appendChild(photoActionRow);

  const photoStyleRow = document.createElement('div');
  photoStyleRow.className = 'action-row';

  let photoFitMode = 'cover';
  const photoFitBtn = document.createElement('button');
  photoFitBtn.type = 'button';
  photoFitBtn.className = 'action-btn';
  photoFitBtn.textContent = 'Fit: Cover';
  photoFitBtn.addEventListener('click', () => {
    photoFitMode = photoFitMode === 'cover' ? 'contain' : 'cover';
    photoFitBtn.textContent = photoFitMode === 'cover' ? 'Fit: Cover' : 'Fit: Contain';
    onChange('photoFitMode', photoFitMode);
  });

  const matchFurBtn = document.createElement('button');
  matchFurBtn.type = 'button';
  matchFurBtn.className = 'action-btn';
  matchFurBtn.textContent = 'Match Fur Colors';
  matchFurBtn.disabled = true;
  matchFurBtn.style.opacity = '0.45';
  matchFurBtn.addEventListener('click', () => {
    onChange('photoMatchFurColors', true);
  });

  photoStyleRow.appendChild(photoFitBtn);
  photoStyleRow.appendChild(matchFurBtn);
  photoControlsWrap.appendChild(photoStyleRow);

  const photoUseAvatarRow = document.createElement('div');
  photoUseAvatarRow.className = 'action-row';
  const usePhotoAsAvatarBtn = document.createElement('button');
  usePhotoAsAvatarBtn.type = 'button';
  usePhotoAsAvatarBtn.className = 'action-btn active';
  usePhotoAsAvatarBtn.textContent = 'Use as 3D Character';
  usePhotoAsAvatarBtn.disabled = true;
  usePhotoAsAvatarBtn.style.opacity = '0.45';
  usePhotoAsAvatarBtn.addEventListener('click', () => {
    onChange('usePhotoAsAvatar', true);
  });
  photoUseAvatarRow.appendChild(usePhotoAsAvatarBtn);
  photoControlsWrap.appendChild(photoUseAvatarRow);

  // Photo Animation mode selector
  const animRowLabel = document.createElement('div');
  animRowLabel.className = 'control-label-row';
  animRowLabel.style.marginTop = '4px';
  const animLbl = document.createElement('span');
  animLbl.className = 'control-label';
  animLbl.textContent = 'Photo Animation';
  const animVal = document.createElement('span');
  animVal.className = 'control-val';
  animVal.textContent = 'Parallax';
  animRowLabel.appendChild(animLbl);
  animRowLabel.appendChild(animVal);
  photoControlsWrap.appendChild(animRowLabel);

  const photoAnimRow = document.createElement('div');
  photoAnimRow.className = 'dpr-selector-row';
  photoAnimRow.style.marginBottom = '2px';

  const photoAnimModes = [
    { id: 'parallax', label: 'Parallax' },
    { id: 'breathe', label: 'Breathe' },
    { id: 'pulse', label: 'Pulse' },
    { id: 'static', label: 'Static' }
  ];
  const photoAnimButtons = {};

  function updatePhotoAnimButtons(activeMode) {
    const safeMode = photoAnimButtons[activeMode] ? activeMode : 'parallax';
    Object.keys(photoAnimButtons).forEach((m) => {
      photoAnimButtons[m].classList.toggle('active', m === safeMode);
    });
    const matched = photoAnimModes.find((m) => m.id === safeMode);
    if (matched) animVal.textContent = matched.label;
  }

  photoAnimModes.forEach((mode) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dpr-pill-btn';
    btn.textContent = mode.label;
    if (mode.id === 'parallax') btn.classList.add('active');
    btn.addEventListener('click', () => {
      updatePhotoAnimButtons(mode.id);
      onChange('photoAnimMode', mode.id);
    });
    photoAnimButtons[mode.id] = btn;
    photoAnimRow.appendChild(btn);
  });
  photoControlsWrap.appendChild(photoAnimRow);
  photoSection.appendChild(photoControlsWrap);

  // --- Section 8: AI Companion, Mic & Cam Gestures ---
  const aiSection = addSection('AI Companion & Sensors');
  const aiControlsWrap = document.createElement('div');
  aiControlsWrap.className = 'ar-controls-wrap';

  const aiSensorRow = document.createElement('div');
  aiSensorRow.className = 'action-row';

  const panelMicBtn = document.createElement('button');
  panelMicBtn.type = 'button';
  panelMicBtn.className = 'action-btn';
  panelMicBtn.textContent = 'Mic: OFF';
  panelMicBtn.addEventListener('click', () => {
    onChange('toggleMic', true);
  });

  const panelCamBtn = document.createElement('button');
  panelCamBtn.type = 'button';
  panelCamBtn.className = 'action-btn';
  panelCamBtn.textContent = 'Cam: OFF';
  panelCamBtn.addEventListener('click', () => {
    onChange('toggleCam', true);
  });

  let voiceReplyOn = true;
  const panelVoiceBtn = document.createElement('button');
  panelVoiceBtn.type = 'button';
  panelVoiceBtn.className = 'action-btn active';
  panelVoiceBtn.textContent = 'TTS: ON';
  panelVoiceBtn.addEventListener('click', () => {
    voiceReplyOn = !voiceReplyOn;
    panelVoiceBtn.textContent = voiceReplyOn ? 'TTS: ON' : 'TTS: OFF';
    panelVoiceBtn.classList.toggle('active', voiceReplyOn);
    onChange('toggleVoiceReply', voiceReplyOn);
  });

  aiSensorRow.appendChild(panelMicBtn);
  aiSensorRow.appendChild(panelCamBtn);
  aiSensorRow.appendChild(panelVoiceBtn);
  aiControlsWrap.appendChild(aiSensorRow);

  const aiGestureRow = document.createElement('div');
  aiGestureRow.className = 'action-row';

  [
    { id: 'wave', label: 'Wave' },
    { id: 'nod', label: 'Nod' },
    { id: 'dance', label: 'Dance' },
    { id: 'curious', label: 'Curious' }
  ].forEach((g) => {
    const gBtn = document.createElement('button');
    gBtn.type = 'button';
    gBtn.className = 'action-btn';
    gBtn.textContent = g.label;
    gBtn.addEventListener('click', () => {
      onChange('triggerGesture', g.id);
    });
    aiGestureRow.appendChild(gBtn);
  });
  aiControlsWrap.appendChild(aiGestureRow);
  aiSection.appendChild(aiControlsWrap);

  // --- Floating Mochi Speech Bubble, Companion Dock & Camera Gesture PiP ---
  let speechBubble = document.getElementById('mochi-speech-bubble');
  if (!speechBubble) {
    speechBubble = document.createElement('div');
    speechBubble.id = 'mochi-speech-bubble';
    speechBubble.className = 'mochi-speech-bubble';
    speechBubble.setAttribute('aria-live', 'polite');
    document.body.appendChild(speechBubble);
  }
  speechBubble.replaceChildren();

  const speechBadge = document.createElement('span');
  speechBadge.className = 'mochi-speech-badge';
  speechBadge.textContent = 'Mochi-Puff';

  const speechText = document.createElement('span');
  speechText.className = 'mochi-speech-text';

  speechBubble.appendChild(speechBadge);
  speechBubble.appendChild(speechText);

  let speechHideTimer = null;

  let companionDock = document.getElementById('companion-dock');
  if (!companionDock) {
    companionDock = document.createElement('form');
    companionDock.id = 'companion-dock';
    companionDock.className = 'companion-dock';
    document.body.appendChild(companionDock);
  }
  companionDock.replaceChildren();

  const dockMicBtn = document.createElement('button');
  dockMicBtn.type = 'button';
  dockMicBtn.className = 'dock-icon-btn';
  dockMicBtn.setAttribute('aria-label', 'Toggle microphone interaction');
  dockMicBtn.title = 'Toggle Microphone (Voice & Audio)';

  const micMeterRing = document.createElement('span');
  micMeterRing.className = 'dock-mic-ring';
  const micBtnLabel = document.createElement('span');
  micBtnLabel.className = 'dock-btn-label';
  micBtnLabel.textContent = 'Mic';
  dockMicBtn.appendChild(micMeterRing);
  dockMicBtn.appendChild(micBtnLabel);
  dockMicBtn.addEventListener('click', () => {
    onChange('toggleMic', true);
  });

  const dockCamBtn = document.createElement('button');
  dockCamBtn.type = 'button';
  dockCamBtn.className = 'dock-icon-btn';
  dockCamBtn.setAttribute('aria-label', 'Toggle camera gestures');
  dockCamBtn.title = 'Toggle Camera Gestures & Vision';
  const camDot = document.createElement('span');
  camDot.className = 'dock-cam-dot';
  const camBtnLabel = document.createElement('span');
  camBtnLabel.className = 'dock-btn-label';
  camBtnLabel.textContent = 'Cam';
  dockCamBtn.appendChild(camDot);
  dockCamBtn.appendChild(camBtnLabel);
  dockCamBtn.addEventListener('click', () => {
    onChange('toggleCam', true);
  });

  const dockInput = document.createElement('input');
  dockInput.type = 'text';
  dockInput.className = 'dock-input';
  dockInput.placeholder = 'Talk or ask Mochi...';
  dockInput.setAttribute('aria-label', 'Message Mochi-Puff');
  dockInput.maxLength = 240;

  const dockSendBtn = document.createElement('button');
  dockSendBtn.type = 'submit';
  dockSendBtn.className = 'dock-send-btn';
  dockSendBtn.textContent = 'Ask';
  dockSendBtn.setAttribute('aria-label', 'Send message to Mochi-Puff');

  const dockReactBtn = document.createElement('button');
  dockReactBtn.type = 'button';
  dockReactBtn.className = 'dock-react-btn';
  dockReactBtn.textContent = 'React';
  dockReactBtn.title = 'Let Mochi react to your camera & photo';
  dockReactBtn.setAttribute('aria-label', 'Ask Mochi to react to your scene and camera');
  dockReactBtn.addEventListener('click', () => {
    onChange('askMochi', { prompt: '', source: 'react' });
  });

  companionDock.addEventListener('submit', (e) => {
    e.preventDefault();
    const txt = dockInput.value.trim();
    if (!txt) {
      onChange('askMochi', { prompt: '', source: 'react' });
      return;
    }
    dockInput.value = '';
    onChange('askMochi', { prompt: txt, source: 'text' });
  });

  companionDock.appendChild(dockMicBtn);
  companionDock.appendChild(dockCamBtn);
  companionDock.appendChild(dockInput);
  companionDock.appendChild(dockSendBtn);
  companionDock.appendChild(dockReactBtn);

  // Mini Camera Gesture PiP preview
  let camPipWrap = document.getElementById('cam-gesture-pip');
  if (!camPipWrap) {
    camPipWrap = document.createElement('div');
    camPipWrap.id = 'cam-gesture-pip';
    camPipWrap.className = 'cam-gesture-pip';
    document.body.appendChild(camPipWrap);
  }
  camPipWrap.replaceChildren();
  const camPipSlot = document.createElement('div');
  camPipSlot.className = 'cam-pip-slot';
  const camPipBadge = document.createElement('div');
  camPipBadge.className = 'cam-pip-badge';
  camPipBadge.textContent = 'Cam Gestures ON';
  camPipWrap.appendChild(camPipSlot);
  camPipWrap.appendChild(camPipBadge);

  // --- Center Empty-State Upload Prompt (visible only in Photo mode when no photo is loaded) ---
  let photoEmptyOverlay = document.getElementById('photo-empty-overlay');
  if (!photoEmptyOverlay) {
    photoEmptyOverlay = document.createElement('div');
    photoEmptyOverlay.id = 'photo-empty-overlay';
    photoEmptyOverlay.className = 'photo-empty-overlay';
    document.body.appendChild(photoEmptyOverlay);
  }
  photoEmptyOverlay.replaceChildren();

  const emptyCard = document.createElement('div');
  emptyCard.className = 'photo-empty-card';

  const iconSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  iconSvg.setAttribute('viewBox', '0 0 24 24');
  iconSvg.setAttribute('width', '28');
  iconSvg.setAttribute('height', '28');
  iconSvg.setAttribute('fill', 'none');
  iconSvg.setAttribute('stroke', 'currentColor');
  iconSvg.setAttribute('stroke-width', '1.8');
  iconSvg.setAttribute('stroke-linecap', 'round');
  iconSvg.setAttribute('stroke-linejoin', 'round');
  iconSvg.setAttribute('aria-hidden', 'true');
  iconSvg.classList.add('photo-empty-icon');

  const pathRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  pathRect.setAttribute('x', '3');
  pathRect.setAttribute('y', '4');
  pathRect.setAttribute('width', '18');
  pathRect.setAttribute('height', '16');
  pathRect.setAttribute('rx', '3');

  const pathCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  pathCircle.setAttribute('cx', '8.5');
  pathCircle.setAttribute('cy', '9.5');
  pathCircle.setAttribute('r', '1.5');

  const pathPoly = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  pathPoly.setAttribute('d', 'm21 15-4.5-4.5a1.5 1.5 0 0 0-2.1 0L6 19');

  iconSvg.appendChild(pathRect);
  iconSvg.appendChild(pathCircle);
  iconSvg.appendChild(pathPoly);

  const emptyTitle = document.createElement('div');
  emptyTitle.className = 'photo-empty-title';
  emptyTitle.textContent = 'Upload a Photo Backdrop';

  const emptySub = document.createElement('div');
  emptySub.className = 'photo-empty-sub';
  emptySub.textContent = 'Place Mochi-Puff into any photo with auto-matched lighting & shadows.';

  const emptyBtn = document.createElement('button');
  emptyBtn.type = 'button';
  emptyBtn.className = 'photo-empty-btn';
  emptyBtn.textContent = 'Choose Photo';
  emptyBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openPhotoPicker();
  });

  const emptyHint = document.createElement('div');
  emptyHint.className = 'photo-empty-hint';
  emptyHint.textContent = 'Or drag & drop PNG, JPG, or WebP anywhere';

  emptyCard.appendChild(iconSvg);
  emptyCard.appendChild(emptyTitle);
  emptyCard.appendChild(emptySub);
  emptyCard.appendChild(emptyBtn);
  emptyCard.appendChild(emptyHint);
  photoEmptyOverlay.appendChild(emptyCard);

  // Full-screen Drag & Drop highlight overlay
  let photoDropOverlay = document.getElementById('photo-drop-overlay');
  if (!photoDropOverlay) {
    photoDropOverlay = document.createElement('div');
    photoDropOverlay.id = 'photo-drop-overlay';
    photoDropOverlay.className = 'photo-drop-overlay';
    photoDropOverlay.setAttribute('aria-hidden', 'true');
    document.body.appendChild(photoDropOverlay);
  }
  photoDropOverlay.replaceChildren();
  const dropBox = document.createElement('div');
  dropBox.className = 'photo-drop-box';
  dropBox.textContent = 'Drop photo to place Mochi-Puff inside';
  photoDropOverlay.appendChild(dropBox);

  photoFileInput.onchange = () => {
    const file = photoFileInput.files && photoFileInput.files[0];
    if (file) {
      onChange('uploadPhotoFile', file);
      if (isMobileViewport()) {
        setMobileSheetOpen(false);
      }
    }
  };

  modelFileInput.onchange = () => {
    const file = modelFileInput.files && modelFileInput.files[0];
    if (file) {
      onChange('uploadModelFile', file);
      if (isMobileViewport()) {
        setMobileSheetOpen(false);
      }
    }
  };

  function syncCompanionUI(activeType) {
    const safeType = ['real', 'avatar', 'mochi', 'model', 'photo_char'].includes(activeType) ? activeType : 'real';
    state.companionType = safeType;

    Object.keys(companionButtons).forEach((id) => {
      companionButtons[id].classList.toggle('active', id === safeType);
    });
    Object.keys(topCompanionButtons).forEach((id) => {
      topCompanionButtons[id].classList.toggle('active', id === safeType);
    });

    const isMochi = safeType === 'mochi';
    presetSection.style.display = isMochi ? 'block' : 'none';
    geoSection.style.display = isMochi ? 'block' : 'none';
    shadingSection.style.display = isMochi ? 'block' : 'none';
    avatarStyleSection.style.display = safeType === 'avatar' ? 'block' : 'none';
    customModelWrap.style.display = safeType === 'model' ? 'flex' : 'none';
    photoCharWrap.style.display = safeType === 'photo_char' ? 'flex' : 'none';
    navDivider.style.display = isMochi ? 'block' : 'none';
    topGpuFurPill.style.display = isMochi ? 'flex' : 'none';

    if (safeType === 'mochi') activeCompanionName = 'Mochi-Puff';
    else if (safeType === 'real' || safeType === 'avatar') activeCompanionName = 'Aria';
    else if (safeType === 'photo_char') activeCompanionName = 'Photo Companion';

    dockInput.placeholder = `Talk or ask ${activeCompanionName}...`;
  }

  syncCompanionUI(state.companionType || 'real');

  function syncPhotoEmptyOverlay() {
    const showEmpty = state.environment === 'photo' && !hasUploadedPhoto;
    photoEmptyOverlay.classList.toggle('visible', showEmpty);
  }

  function updateGPUFurModeUI(isGpuFur) {
    const enabled = Boolean(isGpuFur);
    state.gpuFurEnabled = enabled;

    topGpuFurPill.classList.toggle('active', enabled);
    topGpuFurPill.setAttribute('aria-pressed', String(enabled));
    topGpuLabel.textContent = enabled ? 'WebGPU Fur: ON' : 'WebGL Mode: ON';

    webglModeBtn.classList.toggle('active', !enabled);
    webglModeBtn.setAttribute('aria-pressed', String(!enabled));
    gpuFurModeBtn.classList.toggle('active', enabled);
    gpuFurModeBtn.setAttribute('aria-pressed', String(enabled));

    if (sliderRefs.furDensity) {
      sliderRefs.furDensity.valSpan.textContent = sliderRefs.furDensity.formatFn(state.furDensity);
    }
  }

  topGpuFurPill.addEventListener('click', () => {
    const next = !state.gpuFurEnabled;
    updateGPUFurModeUI(next);
    onChange('toggleGPUFur', next);
  });

  webglModeBtn.addEventListener('click', () => {
    if (state.gpuFurEnabled) {
      updateGPUFurModeUI(false);
      onChange('toggleGPUFur', false);
    }
  });

  gpuFurModeBtn.addEventListener('click', () => {
    if (!state.gpuFurEnabled) {
      updateGPUFurModeUI(true);
      onChange('toggleGPUFur', true);
    }
  });

  updateGPUFurModeUI(Boolean(state.gpuFurEnabled));

  function updateEnvSelectionUI(activeId) {
    const safeId = sanitizeEnvId(activeId, 'studio');
    Object.keys(sceneButtons).forEach((id) => {
      const isSel = id === safeId;
      sceneButtons[id].classList.toggle('active', isSel);
      sceneButtons[id].setAttribute('aria-selected', String(isSel));
    });
    Object.keys(mobileSceneButtons).forEach((id) => {
      const isSel = id === safeId;
      mobileSceneButtons[id].classList.toggle('active', isSel);
      mobileSceneButtons[id].setAttribute('aria-selected', String(isSel));
    });
    const matchedPreset = ENVIRONMENT_PRESETS.find((e) => e.id === safeId);
    if (matchedPreset && mobileBtnScene) {
      mobileBtnScene.textContent = matchedPreset.name;
    }
    if (arSection) {
      arSection.style.display = safeId === 'ar' ? 'block' : 'none';
    }
    if (photoSection) {
      photoSection.style.display = safeId === 'photo' ? 'block' : 'none';
    }
    syncPhotoEmptyOverlay();
  }

  syncPhotoEmptyOverlay();

  return {
    syncUI() {
      Object.keys(sliderRefs).forEach((k) => {
        sliderRefs[k].input.value = String(state[k]);
        sliderRefs[k].valSpan.textContent = sliderRefs[k].formatFn(state[k]);
      });
      Object.keys(colorRefs).forEach((k) => {
        colorRefs[k].value = state[k];
      });
      updateEnvSelectionUI(state.environment || 'studio');
      updateGPUFurModeUI(Boolean(state.gpuFurEnabled));
    },
    setGPUFurEnabled(enabled) {
      updateGPUFurModeUI(Boolean(enabled));
    },
    setActiveEnvironment(envId) {
      const safeEnv = sanitizeEnvId(envId, 'studio');
      state.environment = safeEnv;
      updateEnvSelectionUI(safeEnv);
    },
    setARStatus(statusText, isLive) {
      arStatusText.textContent = String(statusText || '');
      arStatusDot.classList.toggle('live', Boolean(isLive));
    },
    setARPlaneStatus(surfaceType, planeY, confidence, featureCount) {
      const confPct = Math.round((confidence || 0.9) * 100);
      arPlaneText.textContent = `${surfaceType} (${confPct}% conf)`;
      arPlaneBadge.textContent = `${featureCount || 0} pts`;
    },
    setARLightStatus(lightInfo) {
      if (!lightInfo) return;
      const safeHex = sanitizeHexColor(lightInfo.keyColor, '#fffdf7');
      if (lightInfo.isManualReset) {
        arLightDot.style.background = '#94a3b8';
        arLightDot.style.boxShadow = 'none';
        arLightText.textContent = 'Light Est: OFF (Manual Studio Light)';
        arLightBadge.textContent = 'MANUAL';

        photoLightDot.style.background = '#94a3b8';
        photoLightDot.style.boxShadow = 'none';
        photoLightText.textContent = 'Photo Light: OFF (Manual Light)';
        photoLightBadge.textContent = 'MANUAL';
      } else {
        arLightDot.style.background = safeHex;
        arLightDot.style.boxShadow = `0 0 8px ${safeHex}`;
        arLightText.textContent = `Webcam Light: ${lightInfo.kelvin || 5200}K · ${lightInfo.luminancePct || 100}% · ${Math.round(lightInfo.lightAngle || 0)}°`;
        arLightBadge.textContent = safeHex;

        photoLightDot.style.background = safeHex;
        photoLightDot.style.boxShadow = `0 0 8px ${safeHex}`;
        photoLightText.textContent = `Photo Light: ${lightInfo.kelvin || 5200}K · ${lightInfo.luminancePct || 100}% · ${Math.round(lightInfo.lightAngle || 0)}°`;
        photoLightBadge.textContent = safeHex;
      }
      if (colorRefs.keyColor) {
        colorRefs.keyColor.value = safeHex;
      }
      ['lightAngle', 'lightIntensity', 'rimIntensity'].forEach((k) => {
        if (sliderRefs[k] && state[k] !== undefined) {
          sliderRefs[k].input.value = String(state[k]);
          sliderRefs[k].valSpan.textContent = sliderRefs[k].formatFn(state[k]);
        }
      });
    },
    setPhotoStatus(photoInfo) {
      const info = photoInfo || {};
      hasUploadedPhoto = Boolean(info.hasPhoto);
      photoStatusDot.classList.toggle('live', hasUploadedPhoto);

      if (hasUploadedPhoto) {
        const dims = info.width && info.height ? ` · ${info.width}×${info.height}` : '';
        photoStatusText.textContent = `${info.name || 'Photo'}${dims}`;
        uploadPhotoBtn.textContent = 'Change Photo';
        removePhotoBtn.disabled = false;
        removePhotoBtn.style.opacity = '1';
        matchFurBtn.disabled = false;
        matchFurBtn.style.opacity = '1';
        usePhotoAsAvatarBtn.disabled = false;
        usePhotoAsAvatarBtn.style.opacity = '1';
      } else {
        photoStatusText.textContent = 'No photo selected';
        uploadPhotoBtn.textContent = 'Upload Photo';
        removePhotoBtn.disabled = true;
        removePhotoBtn.style.opacity = '0.45';
        matchFurBtn.disabled = true;
        matchFurBtn.style.opacity = '0.45';
        usePhotoAsAvatarBtn.disabled = true;
        usePhotoAsAvatarBtn.style.opacity = '0.45';
        photoLightDot.style.background = '#fffdf7';
        photoLightDot.style.boxShadow = '0 0 6px rgba(253, 224, 71, 0.8)';
        photoLightText.textContent = 'Photo Light: Neutral Studio';
        photoLightBadge.textContent = '#fffdf7';
      }

      if (sceneButtons.photo) {
        const lbl = sceneButtons.photo.querySelector('.scene-pill-label');
        if (lbl) lbl.textContent = hasUploadedPhoto ? 'Photo' : 'Upload Photo';
      }
      if (mobileSceneButtons.photo) {
        const mlbl = mobileSceneButtons.photo.querySelector('.preset-label');
        if (mlbl) mlbl.textContent = hasUploadedPhoto ? 'Photo' : 'Upload Photo';
      }

      if (info.fitMode) {
        photoFitMode = info.fitMode;
        photoFitBtn.textContent = photoFitMode === 'cover' ? 'Fit: Cover' : 'Fit: Contain';
      }
      if (info.animMode) {
        updatePhotoAnimButtons(info.animMode);
      }
      if (typeof info.lightEstEnabled === 'boolean') {
        photoLightEstActive = info.lightEstEnabled;
        photoLightEstBtn.textContent = photoLightEstActive ? 'Photo Light: ON' : 'Photo Light: OFF';
        photoLightEstBtn.classList.toggle('active', photoLightEstActive);
      }

      syncPhotoEmptyOverlay();
    },
    setDropOverlayVisible(visible) {
      photoDropOverlay.classList.toggle('active', Boolean(visible));
    },
    openPhotoPicker,
    closeMobileSheet() {
      if (isMobileViewport()) {
        setMobileSheetOpen(false);
      }
    },
    setMicStatus({ active }) {
      const isOn = Boolean(active);
      dockMicBtn.classList.toggle('active', isOn);
      panelMicBtn.classList.toggle('active', isOn);
      panelMicBtn.textContent = isOn ? 'Mic: ON' : 'Mic: OFF';
      if (!isOn) {
        micMeterRing.style.transform = 'scale(1)';
        micMeterRing.style.opacity = '0.6';
      }
    },
    setMicLevel(level) {
      const lvl = Math.max(0, Math.min(1, Number(level) || 0));
      micMeterRing.style.transform = `scale(${(1 + lvl * 0.65).toFixed(2)})`;
      micMeterRing.style.opacity = String((0.55 + lvl * 0.45).toFixed(2));
    },
    setCamStatus({ active, detail, usesSharedAR, videoEl }) {
      const isOn = Boolean(active);
      dockCamBtn.classList.toggle('active', isOn);
      panelCamBtn.classList.toggle('active', isOn);
      panelCamBtn.textContent = isOn ? 'Cam: ON' : 'Cam: OFF';

      if (isOn && !usesSharedAR && videoEl) {
        if (!camPipSlot.contains(videoEl)) {
          camPipSlot.replaceChildren(videoEl);
        }
        camPipWrap.classList.add('active');
        camPipBadge.textContent = detail || 'Wave or pat cam!';
      } else {
        camPipWrap.classList.remove('active');
        if (!isOn) {
          camPipSlot.replaceChildren();
        }
      }
    },
    setCamGestureBadge(label) {
      if (label) {
        camPipBadge.textContent = String(label);
      }
    },
    setCompanionType(type) {
      syncCompanionUI(type);
    },
    setCompanionDisplayName(name) {
      if (name) {
        activeCompanionName = String(name);
        dockInput.placeholder = `Talk or ask ${activeCompanionName}...`;
      }
    },
    setCustomModelStatus({ hasModel, name }) {
      hasCustomModel = Boolean(hasModel);
      modelStatusDot.classList.toggle('live', hasCustomModel);
      if (hasCustomModel) {
        modelStatusText.textContent = `Loaded: ${name || 'Custom 3D Model'}`;
        uploadModelBtn.textContent = 'Change .GLB / .VRM';
        if (companionButtons.model) {
          const lbl = companionButtons.model.querySelector('.preset-label');
          if (lbl) lbl.textContent = name ? name.slice(0, 14) : 'Custom 3D';
        }
      } else {
        modelStatusText.textContent = 'No .glb / .vrm loaded';
        uploadModelBtn.textContent = 'Choose .GLB / .VRM';
      }
    },
    openModelPicker,
    setTranscript(text, isFinal) {
      if (!text) return;
      if (!isFinal) {
        dockInput.placeholder = `Hearing: "${text.slice(0, 36)}..."`;
      } else {
        dockInput.placeholder = `Talk or ask ${activeCompanionName}...`;
      }
    },
    setAIThinking(thinking) {
      const busy = Boolean(thinking);
      dockSendBtn.disabled = busy;
      dockReactBtn.disabled = busy;
      dockReactBtn.textContent = busy ? '...' : 'React';
      if (busy) {
        speechBadge.textContent = `${activeCompanionName} · Thinking`;
        speechText.textContent = '*listening & thinking...*';
        speechBubble.classList.add('visible');
      }
    },
    showAISpeech({ reply, gesture, mood }) {
      if (!reply) return;
      const gTag = gesture ? ` · ${gesture}` : '';
      const mTag = mood ? ` (${mood})` : '';
      speechBadge.textContent = `${activeCompanionName}${gTag}${mTag}`;
      speechText.textContent = String(reply);
      speechBubble.classList.add('visible');
      if (speechHideTimer) clearTimeout(speechHideTimer);
      speechHideTimer = setTimeout(() => {
        speechBubble.classList.remove('visible');
      }, 9500);
    },
    setLightEstActive(isActive) {
      lightEstActive = Boolean(isActive);
      lightEstBtn.textContent = lightEstActive ? 'Light Est: ON' : 'Light Est: OFF';
      lightEstBtn.classList.toggle('active', lightEstActive);
    },
    setSurfaceTrackedStatus(isLocked, confidence) {
      if (isLocked) {
        arPlaneDot.style.background = '#4ade80';
        arPlaneDot.style.boxShadow = '0 0 6px rgba(74, 222, 128, 0.8)';
        arPlaneBadge.textContent = `${confidence}% lock`;
        arPlaneBadge.style.color = '#86efac';
        arPlaneBadge.style.borderColor = '#4ade80';
      } else {
        arPlaneDot.style.background = '#38bdf8';
        arPlaneDot.style.boxShadow = '0 0 6px rgba(56, 189, 248, 0.7)';
        arPlaneBadge.style.color = '#7dd3fc';
        arPlaneBadge.style.borderColor = 'rgba(56, 189, 248, 0.35)';
      }
    },
    setTapPlaceActive(isActive) {
      tapPlaceActive = Boolean(isActive);
      tapPlaceBtn.textContent = tapPlaceActive ? 'Tap to Place: ON' : 'Tap to Place: OFF';
      tapPlaceBtn.classList.toggle('active', tapPlaceActive);
      photoTapPlaceActive = tapPlaceActive;
      photoTapPlaceBtn.textContent = photoTapPlaceActive ? 'Tap to Place: ON' : 'Tap to Place: OFF';
      photoTapPlaceBtn.classList.toggle('active', photoTapPlaceActive);
    },
    setMirrorLabel(isMirrored) {
      mirrorBtn.textContent = isMirrored ? 'Mirror: ON' : 'Mirror: OFF';
    }
  };
}
