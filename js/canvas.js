/**
 * Flag Zoom — Smart-Zoom Flag Renderer
 *
 * Loads flag images from REST Countries Flag CDN with CORS enabled, picks a
 * deterministic high-detail focal point (so Guess 1 never lands on an empty
 * solid-color patch), and renders smooth animated zoom-out transitions on an
 * HTML5 <canvas> (with an automatic SVG <img> fallback if needed).
 */
(function (global) {
  'use strict';

  const FZ = (global.FlagZoom = global.FlagZoom || {});

  // Zoom levels for wrong-guess counts 0..5, plus full reveal (1.0)
  const ZOOM_LEVELS = [6.5, 4.6, 3.3, 2.3, 1.65, 1.22];

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  /**
   * Deterministically pick a visually interesting focal point (fx, fy in [0..1])
   * by scoring candidate crop windows for color variance and edge transitions.
   */
  function pickSmartFocalPoint(img, seedStr) {
    const rand = FZ.rng.mulberry32(FZ.rng.hashString(seedStr));
    const fallback = {
      fx: 0.28 + rand() * 0.44,
      fy: 0.28 + rand() * 0.44,
    };

    try {
      const sw = 120;
      const sh = Math.max(48, Math.round((img.naturalHeight / img.naturalWidth) * sw));
      const off = document.createElement('canvas');
      off.width = sw;
      off.height = sh;
      const ctx = off.getContext('2d', { willReadFrequently: true });
      if (!ctx) return fallback;

      ctx.drawImage(img, 0, 0, sw, sh);
      const { data } = ctx.getImageData(0, 0, sw, sh);

      const winW = Math.max(10, Math.round(sw / ZOOM_LEVELS[0]));
      const winH = Math.max(8, Math.round(sh / ZOOM_LEVELS[0]));
      const halfW = Math.floor(winW / 2);
      const halfH = Math.floor(winH / 2);

      const candidates = [];
      const cols = 7;
      const rows = 5;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const fx = 0.14 + (c / (cols - 1)) * 0.72;
          const fy = 0.16 + (r / (rows - 1)) * 0.68;
          const cx = clamp(Math.round(fx * sw), halfW, sw - halfW - 1);
          const cy = clamp(Math.round(fy * sh), halfH, sh - halfH - 1);

          let sumR = 0, sumG = 0, sumB = 0;
          let sumR2 = 0, sumG2 = 0, sumB2 = 0;
          let edgeSum = 0;
          let count = 0;
          let opaqueCount = 0;

          for (let y = cy - halfH; y <= cy + halfH; y++) {
            for (let x = cx - halfW; x <= cx + halfW; x++) {
              const i = (y * sw + x) * 4;
              const R = data[i];
              const G = data[i + 1];
              const B = data[i + 2];
              const A = data[i + 3];

              if (A > 128) opaqueCount++;
              sumR += R; sumG += G; sumB += B;
              sumR2 += R * R; sumG2 += G * G; sumB2 += B * B;
              count++;

              if (x < cx + halfW) {
                const j = i + 4;
                edgeSum +=
                  Math.abs(R - data[j]) +
                  Math.abs(G - data[j + 1]) +
                  Math.abs(B - data[j + 2]);
              }
              if (y < cy + halfH) {
                const k = i + sw * 4;
                edgeSum +=
                  Math.abs(R - data[k]) +
                  Math.abs(G - data[k + 1]) +
                  Math.abs(B - data[k + 2]);
              }
            }
          }

          if (count === 0) continue;
          // Avoid mostly-transparent regions (e.g., Nepal's non-rectangular cutout)
          const opacityRatio = opaqueCount / count;
          if (opacityRatio < 0.65) continue;

          const meanR = sumR / count;
          const meanG = sumG / count;
          const meanB = sumB / count;
          const varRGB =
            Math.max(0, sumR2 / count - meanR * meanR) +
            Math.max(0, sumG2 / count - meanG * meanG) +
            Math.max(0, sumB2 / count - meanB * meanB);

          const stdScore = Math.sqrt(varRGB);
          const edgeScore = edgeSum / count;
          // Prefer genuine color boundaries & details; slightly favor off-center mystery
          const centerDist = Math.hypot(fx - 0.5, fy - 0.5);
          const score = stdScore * 1.15 + edgeScore * 1.45 + centerDist * 14;

          candidates.push({ fx, fy, score });
        }
      }

      if (!candidates.length) return fallback;

      candidates.sort((a, b) => b.score - a.score);
      // Keep top ~35% interesting candidates (at least 4), then pick deterministically
      const topCount = Math.max(4, Math.ceil(candidates.length * 0.35));
      const pool = candidates.slice(0, topCount);
      const chosen = pool[Math.floor(rand() * pool.length)];

      // Small deterministic jitter within ±2% so points feel natural
      return {
        fx: clamp(chosen.fx + (rand() - 0.5) * 0.04, 0.12, 0.88),
        fy: clamp(chosen.fy + (rand() - 0.5) * 0.04, 0.12, 0.88),
      };
    } catch {
      return fallback;
    }
  }

  /**
   * Fetch a flag SVG and give it explicit width/height from its viewBox.
   * Without an intrinsic size, browsers draw SVGs onto a canvas at a default
   * 150px box and can crop them wrongly. Returns a same-origin blob URL, so
   * the canvas stays readable for the focal-point analysis.
   */
  async function loadSizedSvg(url) {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error(`SVG ${res.status}`);
    let text = await res.text();
    const vb = text.match(/viewBox="([^"]+)"/);
    if (!vb) throw new Error('SVG has no viewBox');
    const [, , vw, vh] = vb[1].trim().split(/[\s,]+/).map(Number);
    if (!vw || !vh) throw new Error('Bad viewBox');
    const w = 1280;
    const h = Math.round((w * vh) / vw);
    text = text.replace(/<svg\b([^>]*)>/, (_, attrs) =>
      `<svg${attrs.replace(/\s(width|height)="[^"]*"/g, '')} width="${w}" height="${h}">`
    );
    return URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
  }

  class FlagZoomRenderer {
    constructor(canvasEl, fallbackImgEl) {
      this.canvas = canvasEl;
      this.ctx = canvasEl.getContext('2d');
      this.fallbackImg = fallbackImgEl;

      this.img = null;
      this.useFallback = false;
      this.focal = { fx: 0.5, fy: 0.5 };

      this.currentZoom = ZOOM_LEVELS[0];
      this.targetZoom = ZOOM_LEVELS[0];
      this.revealProgress = 0; // 0 = cropped zoom mode, 1 = framed full-flag reveal
      this.targetReveal = 0;

      this.animFrame = null;
      this.loadToken = 0;

      this.style = null;
      // Called on every draw with the visible part of the flag, as fractions
      // of its width/height: { x, y, w, h, reveal }. Drives the mini-map.
      this.onView = null;
      this._handleResize = () => {
        this.refreshStyle();
        this.draw();
      };
      global.addEventListener('resize', this._handleResize);
      // Redraw when the stage box changes size
      if (typeof ResizeObserver !== 'undefined') {
        this._ro = new ResizeObserver(() => this.draw());
        this._ro.observe(canvasEl);
      }
    }

    /**
     * The page themes the canvas with CSS custom properties set on (or
     * inherited by) the <canvas>:
     *   --fz-stage      backdrop color, or "transparent" to let the page show through
     *   --fz-mat        card painted behind the revealed flag, or "none"
     *   --fz-shadow     shadow color for the revealed flag, or "none"
     *   --fz-border     hairline color around the revealed flag, or "none"
     *   --fz-reveal-pad padding around the revealed flag, as a fraction (0.065)
     *   --fz-flag-radius corner radius of the revealed flag, in CSS px (0)
     */
    refreshStyle() {
      const cs = global.getComputedStyle(this.canvas);
      const isDark = document.documentElement.dataset.theme === 'dark';
      const v = (name, fallback) => {
        const raw = cs.getPropertyValue(name).trim();
        return raw || fallback;
      };
      this.style = {
        stage: v('--fz-stage', isDark ? '#181c24' : '#efede7'),
        mat: v('--fz-mat', isDark ? '#252a36' : '#ffffff'),
        shadow: v('--fz-shadow', isDark ? 'rgba(0, 0, 0, 0.55)' : 'rgba(18, 22, 30, 0.16)'),
        border: v('--fz-border', isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(18, 22, 30, 0.14)'),
        pad: parseFloat(v('--fz-reveal-pad', '0.065')) || 0,
        radius: parseFloat(v('--fz-flag-radius', '0')) || 0,
      };
    }

    destroy() {
      this.cancelAnimation();
      global.removeEventListener('resize', this._handleResize);
      if (this._ro) this._ro.disconnect();
    }

    getZoomForWrongCount(wrongCount, revealed) {
      if (revealed) return 1.0;
      const idx = clamp(wrongCount, 0, ZOOM_LEVELS.length - 1);
      return ZOOM_LEVELS[idx];
    }

    /**
     * Load a country's flag and render it at the initial zoom / reveal state.
     */
    loadFlag(country, { seedStr, wrongCount = 0, revealed = false }) {
      const token = ++this.loadToken;
      this.cancelAnimation();
      // Drop the previous flag right away so it never shows under the new round
      this.img = null;
      if (this.ctx) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.useFallback = false;
      this.fallbackImg.hidden = true;
      this.canvas.hidden = false;

      const initialZoom = this.getZoomForWrongCount(wrongCount, revealed);
      this.currentZoom = initialZoom;
      this.targetZoom = initialZoom;
      this.revealProgress = revealed ? 1 : 0;
      this.targetReveal = revealed ? 1 : 0;

      return new Promise((resolve) => {
        const tryLoad = (url, withCors, isLastAttempt) => {
          const img = new Image();
          if (withCors) img.crossOrigin = 'anonymous';
          img.decoding = 'async';

          img.onload = () => {
            if (token !== this.loadToken) return resolve('stale');
            this.img = img;
            this.useFallback = !withCors;

            if (withCors) {
              this.focal = pickSmartFocalPoint(img, seedStr);
              this.fallbackImg.hidden = true;
              this.canvas.hidden = false;
              this.draw();
            } else {
              const rand = FZ.rng.mulberry32(FZ.rng.hashString(seedStr));
              this.focal = {
                fx: 0.28 + rand() * 0.44,
                fy: 0.28 + rand() * 0.44,
              };
              this.canvas.hidden = true;
              this.fallbackImg.src = url;
              this.fallbackImg.hidden = false;
              this.drawFallback();
            }
            resolve(true);
          };

          img.onerror = () => {
            if (token !== this.loadToken) return resolve('stale');
            if (isLastAttempt) return resolve(false);
            if (url === country.flagPng) {
              // The CDN occasionally serves a PNG without CORS headers; use the SVG instead
              loadSizedSvg(country.flagSvg)
                .then((blobUrl) => {
                  if (token !== this.loadToken) return resolve('stale');
                  tryLoad(blobUrl, true, false);
                })
                .catch(() => tryLoad(country.flagSvg, false, true));
            } else {
              tryLoad(country.flagSvg, false, true);
            }
          };

          img.src = url;
        };

        tryLoad(country.flagPng, true, false);
      });
    }

    /** Smoothly animate to a new wrong-guess zoom level or full reveal. */
    setView(wrongCount, revealed, animate = true) {
      const nextZoom = this.getZoomForWrongCount(wrongCount, revealed);
      const nextReveal = revealed ? 1 : 0;

      this.targetZoom = nextZoom;
      this.targetReveal = nextReveal;

      if (this.useFallback) {
        this.currentZoom = nextZoom;
        this.revealProgress = nextReveal;
        this.drawFallback();
        return;
      }

      if (!animate || !this.img) {
        this.cancelAnimation();
        this.currentZoom = nextZoom;
        this.revealProgress = nextReveal;
        this.draw();
        return;
      }

      const startZoom = this.currentZoom;
      const startReveal = this.revealProgress;
      const startTime = performance.now();
      const duration = revealed ? 620 : 440;

      this.cancelAnimation();

      const step = (now) => {
        const t = clamp((now - startTime) / duration, 0, 1);
        const eased = easeOutCubic(t);
        this.currentZoom = startZoom + (nextZoom - startZoom) * eased;
        this.revealProgress = startReveal + (nextReveal - startReveal) * eased;
        this.draw();

        if (t < 1) {
          this.animFrame = requestAnimationFrame(step);
        } else {
          this.animFrame = null;
        }
      };

      this.animFrame = requestAnimationFrame(step);
    }

    cancelAnimation() {
      if (this.animFrame !== null) {
        cancelAnimationFrame(this.animFrame);
        this.animFrame = null;
      }
    }

    drawFallback() {
      if (!this.fallbackImg) return;
      if (this.revealProgress >= 0.5) {
        this.fallbackImg.style.objectFit = 'contain';
        this.fallbackImg.style.transformOrigin = '50% 50%';
        this.fallbackImg.style.transform = 'scale(0.9)';
      } else {
        this.fallbackImg.style.objectFit = 'cover';
        this.fallbackImg.style.transformOrigin = `${(this.focal.fx * 100).toFixed(1)}% ${(this.focal.fy * 100).toFixed(1)}%`;
        this.fallbackImg.style.transform = `scale(${this.currentZoom.toFixed(3)})`;
      }
    }

    draw() {
      if (this.useFallback) {
        this.drawFallback();
        return;
      }
      if (!this.img || !this.ctx) return;

      const rect = this.canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const cw = Math.round(rect.width * dpr);
      const ch = Math.round(rect.height * dpr);

      if (this.canvas.width !== cw || this.canvas.height !== ch) {
        this.canvas.width = cw;
        this.canvas.height = ch;
      }

      const ctx = this.ctx;
      const img = this.img;
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;

      ctx.clearRect(0, 0, cw, ch);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (!this.style) this.refreshStyle();
      const st = this.style;
      if (st.stage !== 'transparent') {
        ctx.fillStyle = st.stage;
        ctx.fillRect(0, 0, cw, ch);
      }

      const canvasAspect = cw / ch;
      const imgAspect = iw / ih;

      // 1. Zoomed crop rectangle in source-image coordinates
      // At zoom=Z, crop covers (1/Z) of the image along the fitting axis while matching canvasAspect
      let baseSrcW, baseSrcH;
      if (imgAspect > canvasAspect) {
        baseSrcH = ih;
        baseSrcW = ih * canvasAspect;
      } else {
        baseSrcW = iw;
        baseSrcH = iw / canvasAspect;
      }

      const zoom = Math.max(1, this.currentZoom);
      const cropW = Math.min(iw, baseSrcW / zoom);
      const cropH = Math.min(ih, baseSrcH / zoom);

      const desiredX = this.focal.fx * iw - cropW / 2;
      const desiredY = this.focal.fy * ih - cropH / 2;
      const cropX = clamp(desiredX, 0, Math.max(0, iw - cropW));
      const cropY = clamp(desiredY, 0, Math.max(0, ih - cropH));

      // 2. Full-reveal destination rectangle (cleanly fitted with breathing room)
      const pad = Math.min(cw, ch) * st.pad;
      const availW = cw - pad * 2;
      const availH = ch - pad * 2;

      let fitW, fitH;
      if (imgAspect > availW / availH) {
        fitW = availW;
        fitH = availW / imgAspect;
      } else {
        fitH = availH;
        fitW = availH * imgAspect;
      }
      const fitX = (cw - fitW) / 2;
      const fitY = (ch - fitH) / 2;

      // Blend smoothly between zoomed crop (revealProgress = 0) and full framed flag (1)
      const p = clamp(this.revealProgress, 0, 1);

      if (typeof this.onView === 'function') {
        this.onView({ x: cropX / iw, y: cropY / ih, w: cropW / iw, h: cropH / ih, reveal: p });
      }

      const sx = cropX * (1 - p);
      const sy = cropY * (1 - p);
      const sw = cropW + (iw - cropW) * p;
      const sh = cropH + (ih - cropH) * p;

      const dx = fitX * p;
      const dy = fitY * p;
      const dw = cw + (fitW - cw) * p;
      const dh = ch + (fitH - ch) * p;

      // Soft shadow behind full flag on reveal so white flags pop cleanly
      if (p > 0.05 && st.mat !== 'none') {
        ctx.save();
        if (st.shadow !== 'none') {
          ctx.shadowColor = st.shadow;
          ctx.shadowBlur = 22 * dpr * p;
          ctx.shadowOffsetY = 6 * dpr * p;
        }
        ctx.fillStyle = st.mat;
        ctx.fillRect(dx, dy, dw, dh);
        ctx.restore();
      }

      // Round the flag's corners as it settles into the full reveal
      const r = st.radius * dpr * p;
      const rounded = r > 0.5 && typeof ctx.roundRect === 'function';
      if (rounded) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(dx, dy, dw, dh, r);
        ctx.clip();
      }
      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      if (rounded) ctx.restore();

      // Hairline border around full revealed flag
      if (p > 0.25 && st.border !== 'none') {
        ctx.save();
        ctx.globalAlpha = p;
        ctx.strokeStyle = st.border;
        ctx.lineWidth = Math.max(1, dpr);
        ctx.beginPath();
        if (rounded) ctx.roundRect(dx + 0.5, dy + 0.5, dw - 1, dh - 1, r);
        else ctx.rect(dx + 0.5, dy + 0.5, dw - 1, dh - 1);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  FZ.ZOOM_LEVELS = ZOOM_LEVELS;
  FZ.FlagZoomRenderer = FlagZoomRenderer;
})(window);
