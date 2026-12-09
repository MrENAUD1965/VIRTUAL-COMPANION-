import * as THREE from 'three';

/**
 * Computes a smooth, multi-cue monocular 3D depth map texture (CanvasTexture)
 * from any uploaded HTMLImageElement in ~6-10ms with zero external dependencies.
 * Combines:
 *  - Perspective floor-to-horizon ramp (bottom closer, upper sky/ceiling deeper)
 *  - Local edge sharpness / focus saliency (sharp foreground pops forward vs bokeh)
 *  - Center-weighted subject prominence & warm chroma lift
 *  - Multi-pass separable Gaussian-like blur for organic sculpted 3D contours
 */
export function generatePhotoDepthTexture(img, gridSize = 192) {
  const w = gridSize;
  const h = gridSize;

  const workCanvas = document.createElement('canvas');
  workCanvas.width = w;
  workCanvas.height = h;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !img) return null;

  ctx.drawImage(img, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;

  const luma = new Float32Array(w * h);
  const warm = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = rgba[i * 4] / 255;
    const g = rgba[i * 4 + 1] / 255;
    const b = rgba[i * 4 + 2] / 255;
    luma[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    warm[i] = Math.max(0, (r - b) * 0.65 + (r - g) * 0.25);
  }

  // Sobel-like local sharpness / focus energy map
  const edge = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const gx = luma[idx + 1] - luma[idx - 1];
      const gy = luma[idx + w] - luma[idx - w];
      edge[idx] = Math.min(1.0, Math.hypot(gx, gy) * 3.8);
    }
  }

  // Blur edge saliency so focus regions form broad foreground islands
  const edgeSmooth = separableBlur(edge, w, h, 8);

  const rawDepth = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const ny = y / (h - 1); // 0 = top, 1 = bottom
    // Ground perspective ramp: lower portion advances cleanly forward, upper sky/wall recedes
    const groundRamp = Math.pow(ny, 1.35) * 0.48;
    const skyRecede = Math.max(0, 0.38 - ny) * 0.45;

    for (let x = 0; x < w; x++) {
      const nx = x / (w - 1);
      const dx = (nx - 0.5) * 2.0;
      const dy = (ny - 0.52) * 2.0;
      const centerEnv = Math.exp(-(dx * dx * 1.15 + dy * dy * 0.95));

      const idx = y * w + x;
      const focusCue = edgeSmooth[idx] * (0.45 + 0.55 * centerEnv);
      const warmCue = warm[idx] * centerEnv * 0.28;
      const lumContrast = (0.35 + 0.65 * luma[idx]) * 0.12 * centerEnv;

      const d =
        0.24 +
        groundRamp -
        skyRecede +
        centerEnv * 0.28 +
        focusCue * 0.42 +
        warmCue +
        lumContrast;

      rawDepth[idx] = Math.max(0, Math.min(1, d));
    }
  }

  // 3-pass separable blur yields smooth sculptural 3D relief with zero spiky artifacts
  let smooth = separableBlur(rawDepth, w, h, 7);
  smooth = separableBlur(smooth, w, h, 6);
  smooth = separableBlur(smooth, w, h, 4);

  // Normalize contrast gently to [0.05..0.98]
  let minD = 1;
  let maxD = 0;
  for (let i = 0; i < smooth.length; i++) {
    if (smooth[i] < minD) minD = smooth[i];
    if (smooth[i] > maxD) maxD = smooth[i];
  }
  const span = Math.max(0.15, maxD - minD);

  const outImg = ctx.createImageData(w, h);
  const out = outImg.data;
  for (let i = 0; i < w * h; i++) {
    const v = Math.max(0, Math.min(255, Math.round(((smooth[i] - minD) / span) * 245 + 5)));
    out[i * 4] = v;
    out[i * 4 + 1] = v;
    out[i * 4 + 2] = v;
    out[i * 4 + 3] = 255;
  }
  ctx.putImageData(outImg, 0, 0);

  const tex = new THREE.CanvasTexture(workCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function separableBlur(src, w, h, radius) {
  const tmp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let cnt = 0;
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w - 1, x + radius);
      for (let kx = x0; kx <= x1; kx++) {
        sum += src[row + kx];
        cnt++;
      }
      tmp[row + x] = sum / cnt;
    }
  }

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let cnt = 0;
      for (let ky = y0; ky <= y1; ky++) {
        sum += tmp[ky * w + x];
        cnt++;
      }
      dst[y * w + x] = sum / cnt;
    }
  }

  return dst;
}

/**
 * Generates an RGBA Canvas + Depth Canvas for an uploaded photo to act as a 3D companion.
 * - If image already has alpha channel transparency, preserves it cleanly.
 * - In 'auto' cutoutMode, attempts smart border flood-fill subject extraction when a
 *   consistent studio/sky/wall backdrop is detected; otherwise falls back gracefully to
 *   a softly feathered 3D sculpted portrait frame.
 */
export function buildPhotoAvatarAssets(img, cutoutMode = 'auto') {
  const maxDim = 900;
  const nw = img.naturalWidth || img.width || 512;
  const nh = img.naturalHeight || img.height || 512;
  const scale = Math.min(1.0, maxDim / Math.max(nw, nh));
  const w = Math.max(64, Math.round(nw * scale));
  const h = Math.max(64, Math.round(nh * scale));

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const px = imgData.data;

  // Check if the uploaded image already provides alpha transparency (e.g. PNG sticker/cutout)
  let hasExistingAlpha = false;
  for (let i = 3; i < px.length; i += 16) {
    if (px[i] < 235) {
      hasExistingAlpha = true;
      break;
    }
  }

  let didCutout = hasExistingAlpha;
  let cropX0 = 0;
  let cropY0 = 0;
  let cropX1 = w - 1;
  let cropY1 = h - 1;

  if (!hasExistingAlpha && cutoutMode === 'auto') {
    // Sample outer perimeter pixels to determine background color & uniformity
    const borderSamples = [];
    for (let x = 0; x < w; x += 4) {
      const topIdx = x * 4;
      borderSamples.push([px[topIdx], px[topIdx + 1], px[topIdx + 2]]);
    }
    for (let y = 0; y < Math.floor(h * 0.72); y += 4) {
      const lIdx = (y * w) * 4;
      const rIdx = (y * w + (w - 1)) * 4;
      borderSamples.push([px[lIdx], px[lIdx + 1], px[lIdx + 2]]);
      borderSamples.push([px[rIdx], px[rIdx + 1], px[rIdx + 2]]);
    }

    let meanR = 0;
    let meanG = 0;
    let meanB = 0;
    for (const s of borderSamples) {
      meanR += s[0];
      meanG += s[1];
      meanB += s[2];
    }
    const n = Math.max(1, borderSamples.length);
    meanR /= n;
    meanG /= n;
    meanB /= n;

    let spread = 0;
    for (const s of borderSamples) {
      spread += Math.hypot(s[0] - meanR, s[1] - meanG, s[2] - meanB);
    }
    spread /= n;

    // If perimeter has a reasonably coherent background (studio, sky, solid wall), run flood-fill cutout
    if (spread < 54) {
      const bgMask = new Uint8Array(w * h);
      const stackX = new Int32Array(w * h);
      const stackY = new Int32Array(w * h);
      let top = 0;

      const maxDist = Math.max(28, Math.min(68, spread * 1.35 + 26));
      const isBgColor = (idx4) => {
        const dr = px[idx4] - meanR;
        const dg = px[idx4 + 1] - meanG;
        const db = px[idx4 + 2] - meanB;
        return Math.sqrt(dr * dr + dg * dg + db * db) < maxDist;
      };

      const push = (x, y) => {
        const idx = y * w + x;
        if (!bgMask[idx] && isBgColor(idx * 4)) {
          bgMask[idx] = 1;
          stackX[top] = x;
          stackY[top] = y;
          top++;
        }
      };

      for (let x = 0; x < w; x++) {
        push(x, 0);
        push(x, h - 1);
      }
      for (let y = 0; y < h; y++) {
        push(0, y);
        push(w - 1, y);
      }

      let ptr = 0;
      while (ptr < top) {
        const cx = stackX[ptr];
        const cy = stackY[ptr];
        ptr++;
        if (cx > 0) push(cx - 1, cy);
        if (cx < w - 1) push(cx + 1, cy);
        if (cy > 0) push(cx, cy - 1);
        if (cy < h - 1) push(cx, cy + 1);
      }

      const removedFrac = top / (w * h);
      if (removedFrac >= 0.08 && removedFrac <= 0.90) {
        didCutout = true;
        for (let i = 0; i < w * h; i++) {
          if (bgMask[i]) {
            px[i * 4 + 3] = 0;
          }
        }
        // Soft 1px alpha feather on foreground boundary to prevent jagged cutout edges
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const idx = y * w + x;
            if (!bgMask[idx]) {
              const adjBg =
                bgMask[idx - 1] + bgMask[idx + 1] + bgMask[idx - w] + bgMask[idx + w];
              if (adjBg > 0) {
                px[idx * 4 + 3] = Math.round(255 * (1 - adjBg * 0.16));
              }
            }
          }
        }
        ctx.putImageData(imgData, 0, 0);
      }
    }
  }

  // Tightly crop transparent margins when cutout or PNG alpha exists
  if (didCutout) {
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (px[(y * w + x) * 4 + 3] > 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX > minX + 12 && maxY > minY + 12) {
      cropX0 = Math.max(0, minX - 8);
      cropX1 = Math.min(w - 1, maxX + 8);
      cropY0 = Math.max(0, minY - 8);
      cropY1 = Math.min(h - 1, maxY + 2);
    }
  }

  const cw = cropX1 - cropX0 + 1;
  const ch = cropY1 - cropY0 + 1;
  const croppedCanvas = document.createElement('canvas');
  croppedCanvas.width = cw;
  croppedCanvas.height = ch;
  const cCtx = croppedCanvas.getContext('2d');
  cCtx.drawImage(colorCanvas, cropX0, cropY0, cw, ch, 0, 0, cw, ch);

  const colorTex = new THREE.CanvasTexture(croppedCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = 8;
  colorTex.needsUpdate = true;

  const depthTex = generatePhotoDepthTexture(croppedCanvas, 160);

  return {
    colorTex,
    depthTex,
    width: cw,
    height: ch,
    aspect: cw / Math.max(1, ch),
    didCutout
  };
}
