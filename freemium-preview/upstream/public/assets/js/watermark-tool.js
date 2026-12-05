// 24Picture - Watermark Tool JS (Interactive canvas: text & image watermark)

(function() {
  // DOM
  var uploadZone     = document.getElementById('uploadZone');
  var fileInput      = document.getElementById('fileInput');
  var wmEditor       = document.getElementById('wmEditor');
  var canvas         = document.getElementById('wmPreviewCanvas');
  var wmFileInfo     = document.getElementById('wmFileInfo');
  var wmApplyBtn     = document.getElementById('wmApplyBtn');
  var wmNewBtn       = document.getElementById('wmNewBtn');
  var downloadZone   = document.getElementById('downloadZone');
  var downloadItems  = document.getElementById('downloadItems');
  var downloadAllBtn = document.getElementById('downloadAllBtn');
  var wmMoreBtn      = document.getElementById('wmMoreBtn');

  var modeTextBtn  = document.getElementById('wmModeText');
  var modeImageBtn = document.getElementById('wmModeImage');
  var textPanel    = document.getElementById('wmTextPanel');
  var imagePanel   = document.getElementById('wmImagePanel');

  var wmText       = document.getElementById('wmText');
  var wmFont       = document.getElementById('wmFont');
  var wmColor      = document.getElementById('wmColor');
  var wmColorLabel = document.getElementById('wmColorLabel');

  var wmSize          = document.getElementById('wmSize');
  var wmSizeValue     = document.getElementById('wmSizeValue');
  var wmOpacity       = document.getElementById('wmOpacity');
  var wmOpacityValue  = document.getElementById('wmOpacityValue');
  var wmRotation      = document.getElementById('wmRotation');
  var wmRotationValue = document.getElementById('wmRotationValue');
  var wmResetBtn      = document.getElementById('wmResetBtn');

  var wmImageUploadBtn = document.getElementById('wmImageUploadBtn');
  var wmImageInput     = document.getElementById('wmImageInput');
  var wmImageBtnLabel  = document.getElementById('wmImageBtnLabel');

  var wmPrevImg    = document.getElementById('wmPrevImg');
  var wmNextImg    = document.getElementById('wmNextImg');
  var wmImgCounter = document.getElementById('wmImgCounter');

  var ctx = canvas.getContext('2d');
  var previewContainer = canvas.parentNode;

  // Constants
  var BASE_FONT_RATIO = 0.08; // text height as fraction of image height at 100%
  var BASE_IMG_RATIO  = 0.28; // watermark image width as fraction of image width at 100%
  var FRAME_PAD  = 8;         // padding around content (canvas px)
  var HANDLE     = 7;         // half-size of handle (canvas px)
  var HANDLE_HIT = 16;        // hit radius for handles (canvas px)
  var ROT_OFFSET = 26;        // rotation handle distance above box (canvas px)
  var ACCENT     = '#2563eb';

  // State
  var files = [];
  var results = [];
  var previewImg = null;
  var previewIndex = 0;
  var drag = null;

  var st = {
    mode: 'text',
    cx: 0.5, cy: 0.86,
    sizePercent: 100,
    rotationDeg: 0,
    opacityPercent: 50,
    text: '24picture',
    font: 'Nunito',
    color: '#ffffff',
    wmImg: null,
    wmAspect: 1
  };

  function clamp01(v) { return Math.max(0, Math.min(1, v)); }
  function clampInt(v, min, max) { v = parseInt(v, 10); if (isNaN(v)) v = min; return Math.max(min, Math.min(max, v)); }
  function normalizeDeg(d) { while (d > 180) d -= 360; while (d < -180) d += 360; return d; }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }

  function escHtml(s) {
    var d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  // Upload
  uploadZone.addEventListener('click', function() { fileInput.click(); });
  uploadZone.addEventListener('dragover', function(e) { e.preventDefault(); uploadZone.classList.add('drag-over'); });
  uploadZone.addEventListener('dragleave', function() { uploadZone.classList.remove('drag-over'); });
  uploadZone.addEventListener('drop', function(e) {
    e.preventDefault();
    uploadZone.classList.remove('drag-over');
    var accepted = Array.prototype.slice.call(e.dataTransfer.files).filter(isAccepted);
    if (accepted.length) loadFiles(accepted);
  });
  fileInput.addEventListener('change', function() {
    if (fileInput.files.length) { loadFiles(Array.prototype.slice.call(fileInput.files)); fileInput.value = ''; }
  });

  function isAccepted(file) {
    var validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    var validExts = ['.jpg', '.jpeg', '.png', '.webp'];
    var name = (file.name || '').toLowerCase();
    return validTypes.indexOf(file.type) !== -1 || validExts.some(function(ext) { return name.endsWith(ext); });
  }

  // Load files + resolution check
  function getImageSize(file) {
    return new Promise(function(resolve) {
      var reader = new FileReader();
      reader.onload = function(e) {
        var img = new Image();
        img.onload = function() { resolve({ w: img.naturalWidth, h: img.naturalHeight }); };
        img.onerror = function() { resolve(null); };
        img.src = e.target.result;
      };
      reader.onerror = function() { resolve(null); };
      reader.readAsDataURL(file);
    });
  }

  function loadFiles(newFiles) {
    files = newFiles;
    previewIndex = 0;
    showEditor();
    loadPreview();
    if (files.length > 1) {
      Promise.all(files.map(getImageSize)).then(function(sizes) {
        var valid = sizes.filter(Boolean);
        if (valid.length < 2) return;
        var first = valid[0];
        var mismatch = valid.some(function(s) { return s.w !== first.w || s.h !== first.h; });
        if (mismatch) showResWarning();
      });
    }
  }

  function loadPreview() {
    if (!files.length) return;
    if (previewIndex >= files.length) previewIndex = 0;
    updateImgNav();
    var reader = new FileReader();
    reader.onload = function(e) {
      var img = new Image();
      img.onload = function() {
        previewImg = img;
        ensureFont(st.font).then(function() {
          updateFileInfo();
          renderPreview();
        });
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(files[previewIndex]);
  }

  function updateImgNav() {
    if (previewContainer) previewContainer.classList.toggle('has-multi', files.length > 1);
    if (wmImgCounter) wmImgCounter.textContent = (previewIndex + 1) + ' / ' + files.length;
  }

  function setPreviewIndex(i) {
    if (files.length < 2) return;
    previewIndex = (i + files.length) % files.length;
    loadPreview();
  }

  function updateFileInfo() {
    var f = files[previewIndex];
    if (!f) { wmFileInfo.textContent = ''; return; }
    wmFileInfo.textContent = f.name + ' \u2022 ' + formatSize(f.size);
  }

  function ensureFont(font) {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    try { return document.fonts.load('700 48px "' + font + '"').catch(function() {}); }
    catch (e) { return Promise.resolve(); }
  }

  // Mode switching
  function setMode(mode) {
    st.mode = mode;
    modeTextBtn.classList.toggle('active', mode === 'text');
    modeImageBtn.classList.toggle('active', mode === 'image');
    textPanel.style.display = mode === 'text' ? '' : 'none';
    imagePanel.style.display = mode === 'image' ? '' : 'none';
    renderPreview();
  }
  modeTextBtn.addEventListener('click', function() { setMode('text'); });
  modeImageBtn.addEventListener('click', function() { setMode('image'); });

  // Watermark image upload
  wmImageUploadBtn.addEventListener('click', function() { wmImageInput.click(); });
  wmImageInput.addEventListener('change', function() {
    var file = wmImageInput.files && wmImageInput.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function(e) {
      var img = new Image();
      img.onload = function() {
        st.wmImg = img;
        st.wmAspect = (img.naturalWidth / img.naturalHeight) || 1;
        if (wmImageBtnLabel) wmImageBtnLabel.textContent = file.name;
        renderPreview();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
    wmImageInput.value = '';
  });

  // Image navigation (multi-upload)
  if (wmPrevImg) wmPrevImg.addEventListener('click', function() { setPreviewIndex(previewIndex - 1); });
  if (wmNextImg) wmNextImg.addEventListener('click', function() { setPreviewIndex(previewIndex + 1); });
  document.addEventListener('keydown', function(e) {
    if (files.length < 2 || !wmEditor || wmEditor.style.display === 'none') return;
    var tag = (e.target && e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); setPreviewIndex(previewIndex - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); setPreviewIndex(previewIndex + 1); }
  });

  // Controls
  wmText.addEventListener('input', function() { st.text = wmText.value; renderPreview(); });
  wmFont.addEventListener('change', function() { st.font = wmFont.value; ensureFont(st.font).then(renderPreview); });
  wmColor.addEventListener('input', function() { st.color = wmColor.value; wmColorLabel.textContent = wmColor.value; renderPreview(); });

  wmSize.addEventListener('input', function() { st.sizePercent = clampInt(wmSize.value, 10, 300); wmSizeValue.textContent = st.sizePercent + '%'; renderPreview(); });
  wmOpacity.addEventListener('input', function() { st.opacityPercent = clampInt(wmOpacity.value, 5, 100); wmOpacityValue.textContent = st.opacityPercent + '%'; renderPreview(); });
  wmRotation.addEventListener('input', function() { st.rotationDeg = clampInt(wmRotation.value, -180, 180); wmRotationValue.textContent = st.rotationDeg + '\u00B0'; renderPreview(); });

  wmResetBtn.addEventListener('click', function() {
    st.cx = 0.5; st.cy = 0.86; st.sizePercent = 100; st.rotationDeg = 0;
    wmSize.value = 100; wmSizeValue.textContent = '100%';
    wmRotation.value = 0; wmRotationValue.textContent = '0\u00B0';
    renderPreview();
  });

  // Geometry
  function hasWatermark() {
    return st.mode === 'text' ? (st.text || '').trim() !== '' : !!st.wmImg;
  }

  function computeBox(c, W, H) {
    if (st.mode === 'text') {
      var fontPx = BASE_FONT_RATIO * H * (st.sizePercent / 100);
      c.font = '700 ' + fontPx + 'px "' + st.font + '", sans-serif';
      var tw = c.measureText((st.text || '').trim() || ' ').width;
      return { cxpx: st.cx * W, cypx: st.cy * H, hw: tw / 2, hh: fontPx * 0.62, fontPx: fontPx };
    }
    var wmW = BASE_IMG_RATIO * W * (st.sizePercent / 100);
    var wmH = wmW / (st.wmAspect || 1);
    return { cxpx: st.cx * W, cypx: st.cy * H, hw: wmW / 2, hh: wmH / 2, fontPx: 0 };
  }

  function drawWatermark(c, W, H) {
    if (!hasWatermark()) return;
    var b = computeBox(c, W, H);
    c.save();
    c.translate(b.cxpx, b.cypx);
    c.rotate(st.rotationDeg * Math.PI / 180);
    c.globalAlpha = st.opacityPercent / 100;
    if (st.mode === 'text') {
      c.font = '700 ' + b.fontPx + 'px "' + st.font + '", sans-serif';
      c.fillStyle = st.color;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText((st.text || '').trim(), 0, 0);
    } else if (st.wmImg) {
      c.drawImage(st.wmImg, -b.hw, -b.hh, b.hw * 2, b.hh * 2);
    }
    c.restore();
    c.globalAlpha = 1;
  }

  function drawKnob(x, y, round) {
    ctx.beginPath();
    if (round) ctx.arc(x, y, HANDLE, 0, Math.PI * 2);
    else ctx.rect(x - HANDLE, y - HANDLE, HANDLE * 2, HANDLE * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawFrame(b) {
    var hw = b.hw + FRAME_PAD, hh = b.hh + FRAME_PAD;
    ctx.save();
    ctx.translate(b.cxpx, b.cypx);
    ctx.rotate(st.rotationDeg * Math.PI / 180);
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(0, -hh);
    ctx.lineTo(0, -hh - ROT_OFFSET);
    ctx.stroke();
    drawKnob(0, -hh - ROT_OFFSET, true);
    drawKnob(-hw, -hh, false);
    drawKnob(hw, -hh, false);
    drawKnob(-hw, hh, false);
    drawKnob(hw, hh, false);
    ctx.restore();
  }

  // Render preview
  function renderPreview() {
    if (!previewImg) return;
    var maxW = 900, maxH = 680;
    var scale = Math.min(maxW / previewImg.width, maxH / previewImg.height, 1);
    canvas.width = Math.round(previewImg.width * scale);
    canvas.height = Math.round(previewImg.height * scale);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(previewImg, 0, 0, canvas.width, canvas.height);
    drawWatermark(ctx, canvas.width, canvas.height);
    if (hasWatermark()) drawFrame(computeBox(ctx, canvas.width, canvas.height));
  }

  // Pointer interactions
  function canvasPoint(e) {
    var rect = canvas.getBoundingClientRect();
    var cx = e.touches && e.touches.length ? e.touches[0].clientX : e.clientX;
    var cy = e.touches && e.touches.length ? e.touches[0].clientY : e.clientY;
    return {
      x: (cx - rect.left) * (canvas.width / rect.width),
      y: (cy - rect.top) * (canvas.height / rect.height)
    };
  }

  function localToCanvas(b, lx, ly) {
    var a = st.rotationDeg * Math.PI / 180;
    var cos = Math.cos(a), sin = Math.sin(a);
    return { x: b.cxpx + lx * cos - ly * sin, y: b.cypx + lx * sin + ly * cos };
  }

  function hitTest(p) {
    var b = computeBox(ctx, canvas.width, canvas.height);
    var hw = b.hw + FRAME_PAD, hh = b.hh + FRAME_PAD;
    var rot = localToCanvas(b, 0, -hh - ROT_OFFSET);
    if (dist(p.x, p.y, rot.x, rot.y) <= HANDLE_HIT) return { type: 'rotate', b: b };
    var corners = [[-hw, -hh], [hw, -hh], [-hw, hh], [hw, hh]];
    for (var i = 0; i < corners.length; i++) {
      var cpt = localToCanvas(b, corners[i][0], corners[i][1]);
      if (dist(p.x, p.y, cpt.x, cpt.y) <= HANDLE_HIT) return { type: 'scale', b: b };
    }
    var a = -st.rotationDeg * Math.PI / 180;
    var cos = Math.cos(a), sin = Math.sin(a);
    var dx = p.x - b.cxpx, dy = p.y - b.cypx;
    var lx = dx * cos - dy * sin, ly = dx * sin + dy * cos;
    if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) return { type: 'move', b: b };
    return null;
  }

  function onDown(e) {
    if (!hasWatermark() || !previewImg) return;
    var p = canvasPoint(e);
    var hit = hitTest(p);
    if (!hit) return;
    e.preventDefault();
    if (hit.type === 'move') {
      drag = { type: 'move', offX: p.x - hit.b.cxpx, offY: p.y - hit.b.cypx };
    } else if (hit.type === 'scale') {
      drag = { type: 'scale', startDist: dist(p.x, p.y, hit.b.cxpx, hit.b.cypx) || 1, startSize: st.sizePercent };
    } else if (hit.type === 'rotate') {
      var ang = Math.atan2(p.y - hit.b.cypx, p.x - hit.b.cxpx) * 180 / Math.PI;
      drag = { type: 'rotate', startAngle: ang, startRot: st.rotationDeg };
    }
    canvas.style.cursor = 'grabbing';
  }

  function onMove(e) {
    if (!drag) { updateHoverCursor(e); return; }
    e.preventDefault();
    var p = canvasPoint(e);
    if (drag.type === 'move') {
      st.cx = clamp01((p.x - drag.offX) / canvas.width);
      st.cy = clamp01((p.y - drag.offY) / canvas.height);
    } else if (drag.type === 'scale') {
      var b = computeBox(ctx, canvas.width, canvas.height);
      var d = dist(p.x, p.y, b.cxpx, b.cypx);
      var pct = Math.round(drag.startSize * (d / drag.startDist));
      st.sizePercent = Math.max(10, Math.min(300, pct));
      wmSize.value = st.sizePercent; wmSizeValue.textContent = st.sizePercent + '%';
    } else if (drag.type === 'rotate') {
      var b2 = computeBox(ctx, canvas.width, canvas.height);
      var ang = Math.atan2(p.y - b2.cypx, p.x - b2.cxpx) * 180 / Math.PI;
      var deg = Math.round(normalizeDeg(drag.startRot + (ang - drag.startAngle)));
      st.rotationDeg = deg;
      wmRotation.value = deg; wmRotationValue.textContent = deg + '\u00B0';
    }
    renderPreview();
  }

  function onUp() {
    if (drag) { drag = null; renderPreview(); }
    canvas.style.cursor = 'default';
  }

  function updateHoverCursor(e) {
    if (!hasWatermark() || !previewImg) { canvas.style.cursor = 'default'; return; }
    var hit = hitTest(canvasPoint(e));
    if (!hit) canvas.style.cursor = 'default';
    else if (hit.type === 'move') canvas.style.cursor = 'grab';
    else if (hit.type === 'rotate') canvas.style.cursor = 'crosshair';
    else canvas.style.cursor = 'nwse-resize';
  }

  canvas.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  canvas.addEventListener('touchstart', onDown, { passive: false });
  window.addEventListener('touchmove', onMove, { passive: false });
  window.addEventListener('touchend', onUp);

  // Apply
  function flashNeedWatermark() {
    var target = st.mode === 'image' ? wmImageUploadBtn : wmText;
    if (!target) return;
    target.classList.add('wm-flash');
    setTimeout(function() { target.classList.remove('wm-flash'); }, 1200);
  }

  wmApplyBtn.addEventListener('click', function() {
    if (!files.length) return;
    if (!hasWatermark()) { flashNeedWatermark(); return; }

    wmApplyBtn.disabled = true;
    var origHTML = wmApplyBtn.innerHTML;
    wmApplyBtn.innerHTML = '<i class="ph ph-spinner"></i> <span>Processing...</span>';

    ensureFont(st.font).then(function() {
      results = [];
      var processed = 0;
      files.forEach(function(file, idx) {
        var reader = new FileReader();
        reader.onload = function(e) {
          var img = new Image();
          img.onload = function() {
            var c = document.createElement('canvas');
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            var cc = c.getContext('2d');
            cc.drawImage(img, 0, 0);
            drawWatermark(cc, c.width, c.height);
            var fmt = getOutputFormat(file);
            c.toBlob(function(blob) {
              var baseName = file.name.replace(/\.[^.]+$/, '');
              results[idx] = { blob: blob, name: baseName + '-watermarked.' + fmt.ext, size: blob.size, url: URL.createObjectURL(blob) };
              processed++;
              if (processed === files.length) {
                wmApplyBtn.disabled = false;
                wmApplyBtn.innerHTML = origHTML;
                if (typeof applyLanguage === 'function' && typeof currentLang !== 'undefined') applyLanguage(currentLang);
                showDownload();
              }
            }, fmt.mime, fmt.quality);
          };
          img.src = e.target.result;
        };
        reader.readAsDataURL(file);
      });
    });
  });

  // Download
  function showDownload() {
    wmEditor.style.display = 'none';
    downloadItems.innerHTML = '';
    results.forEach(function(r, i) {
      var item = document.createElement('div');
      item.className = 'download-item anim-fade-up';
      item.innerHTML =
        '<img class="download-item-preview" src="' + r.url + '" alt="">' +
        '<div class="download-item-info">' +
          '<div class="download-item-name">' + escHtml(r.name) + '</div>' +
          '<div class="download-item-meta">' + formatSize(r.size) + '</div>' +
        '</div>' +
        '<button class="btn-download-single" data-idx="' + i + '"><i class="ph ph-download-simple"></i></button>';
      downloadItems.appendChild(item);
    });
    downloadItems.querySelectorAll('.btn-download-single').forEach(function(btn) {
      btn.addEventListener('click', function() { downloadFile(results[parseInt(btn.dataset.idx, 10)]); });
    });
    downloadZone.style.display = 'block';
    if (window.gsap) gsap.fromTo(downloadZone, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' });
  }

  downloadAllBtn.addEventListener('click', function() { results.forEach(downloadFile); });
  if (wmMoreBtn) wmMoreBtn.addEventListener('click', resetAll);
  wmNewBtn.addEventListener('click', resetAll);

  function downloadFile(f) {
    if (!f) return;
    var a = document.createElement('a');
    a.href = f.url;
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function getOutputFormat(file) {
    var name = (file.name || '').toLowerCase();
    if (file.type === 'image/png' || name.endsWith('.png')) return { mime: 'image/png', ext: 'png', quality: undefined };
    if (file.type === 'image/webp' || name.endsWith('.webp')) return { mime: 'image/webp', ext: 'webp', quality: 0.92 };
    return { mime: 'image/jpeg', ext: 'jpg', quality: 0.92 };
  }

  // UI state
  function showEditor() {
    uploadZone.style.display = 'none';
    downloadZone.style.display = 'none';
    wmEditor.style.display = 'block';
    setMode(st.mode);
    if (window.gsap) gsap.fromTo(wmEditor, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' });
  }

  function resetAll() {
    files = [];
    results = [];
    previewImg = null;
    previewIndex = 0;
    drag = null;
    if (previewContainer) previewContainer.classList.remove('has-multi');
    wmEditor.style.display = 'none';
    downloadZone.style.display = 'none';
    uploadZone.style.display = 'block';
    if (window.gsap) gsap.fromTo(uploadZone, { opacity: 0, scale: 0.95 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'power3.out' });
  }

  // Resolution mismatch warning (reuses subscribe-modal style)
  var RES_WARN = {
    en: { title: 'Images have different sizes', desc: 'Your selected images do not all share the same resolution. The watermark is positioned proportionally, so its placement and size may shift slightly between images.', ok: 'Got it' },
    zh: { title: '\u591a\u5f20\u56fe\u7247\u5206\u8fa8\u7387\u4e0d\u4e00\u81f4', desc: '\u4f60\u9009\u62e9\u7684\u56fe\u7247\u5206\u8fa8\u7387\u4e0d\u5b8c\u5168\u76f8\u540c\u3002\u6c34\u5370\u6309\u6bd4\u4f8b\u653e\u7f6e\uff0c\u56e0\u6b64\u5728\u4e0d\u540c\u56fe\u7247\u4e0a\u7684\u4f4d\u7f6e\u548c\u5927\u5c0f\u53ef\u80fd\u4f1a\u6709\u4e00\u4e9b\u504f\u5dee\u3002', ok: '\u6211\u77e5\u9053\u4e86' },
    ja: { title: '\u753b\u50cf\u306e\u30b5\u30a4\u30ba\u304c\u7570\u306a\u308a\u307e\u3059', desc: '\u9078\u629e\u3057\u305f\u753b\u50cf\u306e\u89e3\u50cf\u5ea6\u304c\u3059\u3079\u3066\u540c\u3058\u3067\u306f\u3042\u308a\u307e\u305b\u3093\u3002\u900f\u304b\u3057\u306f\u6bd4\u7387\u3067\u914d\u7f6e\u3055\u308c\u308b\u305f\u3081\u3001\u753b\u50cf\u3054\u3068\u306b\u4f4d\u7f6e\u3084\u30b5\u30a4\u30ba\u304c\u591a\u5c11\u305a\u308c\u308b\u5834\u5408\u304c\u3042\u308a\u307e\u3059\u3002', ok: 'OK' },
    es: { title: 'Las im\u00e1genes tienen tama\u00f1os distintos', desc: 'Las im\u00e1genes seleccionadas no comparten la misma resoluci\u00f3n. La marca de agua se coloca de forma proporcional, por lo que su posici\u00f3n y tama\u00f1o pueden variar ligeramente entre im\u00e1genes.', ok: 'Entendido' },
    pt: { title: 'As imagens t\u00eam tamanhos diferentes', desc: 'As imagens selecionadas n\u00e3o t\u00eam a mesma resolu\u00e7\u00e3o. A marca d\'\u00e1gua \u00e9 posicionada proporcionalmente, ent\u00e3o a posi\u00e7\u00e3o e o tamanho podem variar um pouco entre as imagens.', ok: 'Entendi' }
  };

  function getLang() {
    var l = (document.documentElement.lang || '').toLowerCase();
    if (l.indexOf('zh') === 0) return 'zh';
    if (l.indexOf('ja') === 0) return 'ja';
    if (l.indexOf('es') === 0) return 'es';
    if (l.indexOf('pt') === 0) return 'pt';
    return 'en';
  }

  function resText() {
    var lang = getLang();
    var fb = RES_WARN[lang] || RES_WARN.en;
    var shared = window.__24picTranslations && window.__24picTranslations[lang];
    if (!shared) return fb;
    return {
      title: shared['tp.watermark.warn.title'] || fb.title,
      desc: shared['tp.watermark.warn.desc'] || fb.desc,
      ok: shared['tp.watermark.warn.ok'] || fb.ok
    };
  }

  function showResWarning() {
    var t = resText();
    var overlay = document.getElementById('wmResModal');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.className = 'subscribe-modal-overlay';
      overlay.id = 'wmResModal';
      overlay.innerHTML =
        '<div class="subscribe-modal">' +
          '<button class="subscribe-modal-close" id="wmResClose" aria-label="Close"><i class="ph ph-x"></i></button>' +
          '<div class="subscribe-modal-icon"><i class="ph ph-warning"></i></div>' +
          '<h2 class="subscribe-modal-title" id="wmResTitle"></h2>' +
          '<p class="subscribe-modal-desc" id="wmResDesc"></p>' +
          '<div class="subscribe-input-group" style="justify-content:center;">' +
            '<button type="button" class="subscribe-submit" id="wmResOk"></button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(overlay);
      var close = function() { overlay.classList.remove('active'); document.body.style.overflow = ''; };
      overlay.addEventListener('click', function(e) { if (e.target === overlay) close(); });
      document.getElementById('wmResClose').addEventListener('click', close);
      document.getElementById('wmResOk').addEventListener('click', close);
      document.addEventListener('keydown', function(e) { if (e.key === 'Escape' && overlay.classList.contains('active')) close(); });
    }
    document.getElementById('wmResTitle').textContent = t.title;
    document.getElementById('wmResDesc').textContent = t.desc;
    document.getElementById('wmResOk').textContent = t.ok;
    overlay.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  // FAQ toggle
  document.querySelectorAll('.faq-question').forEach(function(btn) {
    btn.addEventListener('click', function() {
      var item = btn.closest('.faq-item');
      var isOpen = item.classList.contains('open');
      document.querySelectorAll('.faq-item.open').forEach(function(el) { el.classList.remove('open'); });
      if (!isOpen) item.classList.add('open');
    });
  });

  // Init labels
  wmColorLabel.textContent = st.color;
  wmSizeValue.textContent = st.sizePercent + '%';
  wmOpacityValue.textContent = st.opacityPercent + '%';
  wmRotationValue.textContent = st.rotationDeg + '\u00B0';

  // Entry animations
  if (window.gsap) {
    gsap.fromTo('.tool-hero-icon', { opacity: 0, scale: 0.5, rotation: -15 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.6, ease: 'back.out(1.7)', delay: 0.1 });
    gsap.fromTo('.tool-hero-title', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out', delay: 0.2 });
    gsap.fromTo('.tool-hero-desc', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out', delay: 0.3 });
    gsap.fromTo('.tool-breadcrumb', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out', delay: 0.35 });
    gsap.fromTo('.upload-zone', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out', delay: 0.4 });
    if (window.ScrollTrigger) {
      gsap.registerPlugin(ScrollTrigger);
      ScrollTrigger.batch('.feature-card', { onEnter: function(el) { gsap.fromTo(el, { opacity: 0, y: 30 }, { opacity: 1, y: 0, stagger: 0.1, duration: 0.6, ease: 'power3.out' }); }, once: true });
      ScrollTrigger.batch('.faq-item', { onEnter: function(el) { gsap.fromTo(el, { opacity: 0, y: 20 }, { opacity: 1, y: 0, stagger: 0.08, duration: 0.5, ease: 'power3.out' }); }, once: true });
      ScrollTrigger.batch('.tool-blog-card', { onEnter: function(el) { gsap.fromTo(el, { opacity: 0, y: 30 }, { opacity: 1, y: 0, stagger: 0.1, duration: 0.6, ease: 'power3.out' }); }, once: true });
      ScrollTrigger.batch('.tool-section-title', { onEnter: function(el) { gsap.fromTo(el, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }); }, once: true });
    }
  }
})();
