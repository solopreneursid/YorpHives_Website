// 24Picture - Tool Page JS (Multi-tool support)

(function() {
  const uploadZone = document.getElementById('uploadZone');
  const fileInput = document.getElementById('fileInput');
  const fileList = document.getElementById('fileList');
  const fileItems = document.getElementById('fileItems');
  const fileCount = document.getElementById('fileCount');
  const addMoreBtn = document.getElementById('addMoreBtn');
  const clearBtn = document.getElementById('clearBtn');
  const convertBtn = document.getElementById('convertBtn');
  const downloadZone = document.getElementById('downloadZone');
  const downloadItems = document.getElementById('downloadItems');
  const downloadAllBtn = document.getElementById('downloadAllBtn');
  const convertMoreBtn = document.getElementById('convertMoreBtn');
  const compressOptions = document.getElementById('compressOptions');
  const qualitySlider = document.getElementById('qualitySlider');
  const qualityValue = document.getElementById('qualityValue');
  const batchOptions = document.getElementById('batchOptions');
  const outputFormatSelect = document.getElementById('outputFormat');

  let files = [];
  let convertedFiles = [];

  // Detect current tool type from URL
  const currentPath = window.location.pathname;
  const toolType = detectToolType(currentPath);

  const toolExtensions = {
    webp2png: ['.webp'],
    webp2jpg: ['.webp'],
    png2webp: ['.png'],
    png2jpg: ['.png'],
    jpg2png: ['.jpg', '.jpeg'],
    jpg2webp: ['.jpg', '.jpeg'],
    heic2jpg: ['.heic', '.heif'],
    heic2png: ['.heic', '.heif'],
    heic2webp: ['.heic', '.heif'],
    avif2jpg: ['.avif'],
    avif2png: ['.avif'],
    tiff2jpg: ['.tif', '.tiff'],
    tiff2png: ['.tif', '.tiff'],
    ico2png: ['.ico'],
    svg2png: ['.svg'],
    svg2jpg: ['.svg'],
    compress: ['.jpg', '.jpeg', '.png', '.webp'],
    batch: ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.tiff', '.tif']
  };

  function detectToolType(path) {
    if (path.includes('webp-to-png')) return 'webp2png';
    if (path.includes('webp-to-jpg')) return 'webp2jpg';
    if (path.includes('png-to-webp')) return 'png2webp';
    if (path.includes('png-to-jpg')) return 'png2jpg';
    if (path.includes('jpg-to-png')) return 'jpg2png';
    if (path.includes('jpg-to-webp')) return 'jpg2webp';
    if (path.includes('heic-to-jpg')) return 'heic2jpg';
    if (path.includes('heic-to-png')) return 'heic2png';
    if (path.includes('heic-to-webp')) return 'heic2webp';
    if (path.includes('avif-to-jpg')) return 'avif2jpg';
    if (path.includes('avif-to-png')) return 'avif2png';
    if (path.includes('tiff-to-jpg')) return 'tiff2jpg';
    if (path.includes('tiff-to-png')) return 'tiff2png';
    if (path.includes('ico-to-png')) return 'ico2png';
    if (path.includes('svg-to-png')) return 'svg2png';
    if (path.includes('svg-to-jpg')) return 'svg2jpg';
    if (path.includes('image-compress')) return 'compress';
    if (path.includes('batch-convert')) return 'batch';
    return 'jpg2png'; // default
  }

  function getAcceptedMimeTypes() {
    switch (toolType) {
      case 'webp2png': return ['image/webp'];
      case 'webp2jpg': return ['image/webp'];
      case 'png2webp': return ['image/png'];
      case 'png2jpg': return ['image/png'];
      case 'jpg2png': return ['image/jpeg'];
      case 'jpg2webp': return ['image/jpeg'];
      case 'heic2jpg':
      case 'heic2png':
      case 'heic2webp': return ['image/heic', 'image/heif'];
      case 'avif2jpg':
      case 'avif2png': return ['image/avif'];
      case 'tiff2jpg':
      case 'tiff2png': return ['image/tiff'];
      case 'ico2png': return ['image/x-icon', 'image/vnd.microsoft.icon'];
      case 'svg2png':
      case 'svg2jpg': return ['image/svg+xml'];
      case 'compress': return ['image/jpeg', 'image/png', 'image/webp'];
      case 'batch': return ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/tiff'];
      default: return ['image/jpeg'];
    }
  }

  function hasAcceptedExtension(file) {
    const name = (file.name || '').toLowerCase();
    return (toolExtensions[toolType] || []).some(ext => name.endsWith(ext));
  }

  function isAcceptedFile(file) {
    const acceptedTypes = getAcceptedMimeTypes();
    return acceptedTypes.includes(file.type) || hasAcceptedExtension(file);
  }

  function getPreviewSrc(file) {
    const opaqueTypes = ['heic2jpg', 'heic2png', 'heic2webp', 'tiff2jpg', 'tiff2png', 'ico2png'];
    if (!opaqueTypes.includes(toolType)) {
      return URL.createObjectURL(file);
    }

    const labelText = (file.name || getInputLabel()).slice(0, 32);
    const label = encodeURIComponent(labelText.replace(/</g, '').replace(/>/g, ''));
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240"><rect width="320" height="240" fill="#f3f3f3"/><rect x="96" y="52" width="128" height="136" rx="16" fill="#e0e0e0"/><circle cx="160" cy="108" r="18" fill="#c8c8c8"/><path d="M128 156l18-20 18 16 28-30 18 34H128z" fill="#b8b8b8"/><text x="160" y="210" text-anchor="middle" font-family="Nunito, Arial, sans-serif" font-size="18" fill="#666">${label}</text></svg>`)}`;
  }

  function escapeHTML(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getCurrentQuality() {
    return qualitySlider ? parseInt(qualitySlider.value, 10) / 100 : 0.8;
  }

  function updateQualityValue() {
    const valueEl = document.getElementById('qualityValue');
    if (valueEl && qualitySlider) {
      valueEl.textContent = `${qualitySlider.value}%`;
    }
  }

  function isCompressTool() {
    return toolType === 'compress';
  }

  function syncCompressOptionsVisibility(mode) {
    if (!compressOptions) return;
    compressOptions.style.display = isCompressTool() && mode !== 'download' ? 'block' : 'none';
  }

  function isBatchTool() {
    return toolType === 'batch';
  }

  function syncBatchOptionsVisibility(mode) {
    if (!batchOptions) return;
    batchOptions.style.display = isBatchTool() && mode !== 'download' ? 'block' : 'none';
  }

  function getBatchOutputFormat() {
    const val = outputFormatSelect ? outputFormatSelect.value : 'image/png';
    switch (val) {
      case 'image/jpeg': return { mime: 'image/jpeg', ext: 'jpg', label: 'JPG', quality: 0.80 };
      case 'image/webp': return { mime: 'image/webp', ext: 'webp', label: 'WebP', quality: 0.85 };
      default: return { mime: 'image/png', ext: 'png', label: 'PNG', quality: undefined };
    }
  }

  function getCompressOutputFormat(file) {
    const name = (file.name || '').toLowerCase();

    if (file.type === 'image/png' || name.endsWith('.png')) {
      return { mime: 'image/png', ext: 'png', label: 'PNG', quality: undefined };
    }

    if (file.type === 'image/webp' || name.endsWith('.webp')) {
      return { mime: 'image/webp', ext: 'webp', label: 'WebP', quality: getCurrentQuality() };
    }

    return { mime: 'image/jpeg', ext: name.endsWith('.jpeg') ? 'jpeg' : 'jpg', label: 'JPG', quality: getCurrentQuality() };
  }

  function getOutputFormat(file) {
    switch (toolType) {
      case 'webp2png': return { mime: 'image/png', ext: 'png', label: 'PNG', quality: undefined };
      case 'webp2jpg': return { mime: 'image/jpeg', ext: 'jpg', label: 'JPG', quality: 0.92 };
      case 'png2webp': return { mime: 'image/webp', ext: 'webp', label: 'WebP', quality: 0.92 };
      case 'png2jpg': return { mime: 'image/jpeg', ext: 'jpg', label: 'JPG', quality: 0.92 };
      case 'jpg2png': return { mime: 'image/png', ext: 'png', label: 'PNG', quality: undefined };
      case 'jpg2webp': return { mime: 'image/webp', ext: 'webp', label: 'WebP', quality: 0.92 };
      case 'heic2jpg': return { mime: 'image/jpeg', ext: 'jpg', label: 'JPG', quality: 0.92 };
      case 'heic2png': return { mime: 'image/png', ext: 'png', label: 'PNG', quality: undefined };
      case 'heic2webp': return { mime: 'image/webp', ext: 'webp', label: 'WebP', quality: 0.92 };
      case 'avif2jpg': return { mime: 'image/jpeg', ext: 'jpg', label: 'JPG', quality: 0.92 };
      case 'avif2png': return { mime: 'image/png', ext: 'png', label: 'PNG', quality: undefined };
      case 'tiff2jpg': return { mime: 'image/jpeg', ext: 'jpg', label: 'JPG', quality: 0.92 };
      case 'tiff2png': return { mime: 'image/png', ext: 'png', label: 'PNG', quality: undefined };
      case 'ico2png': return { mime: 'image/png', ext: 'png', label: 'PNG', quality: undefined };
      case 'svg2png': return { mime: 'image/png', ext: 'png', label: 'PNG', quality: undefined };
      case 'svg2jpg': return { mime: 'image/jpeg', ext: 'jpg', label: 'JPG', quality: 0.92 };
      case 'compress': return getCompressOutputFormat(file || { name: '', type: 'image/jpeg' });
      case 'batch': return getBatchOutputFormat();
      default: return { mime: 'image/png', ext: 'png', label: 'PNG', quality: undefined };
    }
  }

  function getCompressionTargetSizeMB(file) {
    const quality = getCurrentQuality();
    const originalSizeMB = file.size / (1024 * 1024);
    const targetRatio = Math.max(0.2, Math.min(0.98, 0.15 + (quality * 0.83)));

    return Math.max(0.01, originalSizeMB * targetRatio);
  }

  function getCompressionOptions(file, fmt) {
    return {
      maxSizeMB: getCompressionTargetSizeMB(file),
      useWebWorker: true,
      initialQuality: fmt.quality ?? getCurrentQuality(),
      alwaysKeepResolution: true,
      maxIteration: 12,
      fileType: fmt.mime,
      libURL: '/assets/vendor/browser-image-compression/browser-image-compression.js'
    };
  }

  function getInputLabel() {
    switch (toolType) {
      case 'webp2png':
      case 'webp2jpg': return 'WebP';
      case 'png2webp': return 'PNG';
      case 'png2jpg': return 'PNG';
      case 'jpg2png': return 'JPG';
      case 'jpg2webp': return 'JPG';
      case 'heic2jpg':
      case 'heic2png':
      case 'heic2webp': return 'HEIC';
      case 'avif2jpg':
      case 'avif2png': return 'AVIF';
      case 'tiff2jpg':
      case 'tiff2png': return 'TIFF';
      case 'ico2png': return 'ICO';
      case 'svg2png':
      case 'svg2jpg': return 'SVG';
      case 'compress': return 'IMG';
      case 'batch': return 'IMG';
      default: return 'IMG';
    }
  }

  function getFileTypeLabel(file) {
    return isCompressTool() ? getOutputFormat(file).label : getInputLabel();
  }

  function t(key, fallback) {
    if (typeof translations !== 'undefined' && typeof currentLang !== 'undefined') {
      return translations[currentLang]?.[key] || fallback;
    }

    return fallback;
  }

  function getSavingsText(percent) {
    if (percent <= 0) {
      return t('tp.compress.saved.none', 'No extra savings');
    }

    return `${t('tp.compress.saved', 'Saved')} ${percent}%`;
  }

  function getCompressionNote(file) {
    if (!isCompressTool() || file.savedPercent > 0) {
      return '';
    }

    const label = (file.outputLabel || '').toUpperCase();
    if (label === 'PNG') {
      return t('tp.compress.note.png', 'PNG usually will not shrink much with browser-only same-format compression. Convert PNG to WebP for much smaller files.');
    }

    return t('tp.compress.note.none', 'This file is already optimized or the re-encoded version was not smaller, so we kept the original file.');
  }

  // ═══ Upload Zone ═══

  if (qualitySlider) {
    updateQualityValue();
    qualitySlider.addEventListener('input', updateQualityValue);
  }

  syncCompressOptionsVisibility('upload');
  syncBatchOptionsVisibility('upload');

  // Click to browse
  uploadZone.addEventListener('click', () => fileInput.click());

  // Drag & drop
  uploadZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadZone.classList.add('drag-over');
  });

  uploadZone.addEventListener('dragleave', () => {
    uploadZone.classList.remove('drag-over');
  });

  uploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadZone.classList.remove('drag-over');
    const droppedFiles = Array.from(e.dataTransfer.files).filter(f => isAcceptedFile(f));
    if (droppedFiles.length) addFiles(droppedFiles);
  });

  // File input change
  fileInput.addEventListener('change', () => {
    if (fileInput.files.length) {
      addFiles(Array.from(fileInput.files));
      fileInput.value = '';
    }
  });

  // Add More button
  addMoreBtn.addEventListener('click', () => fileInput.click());

  // Clear All
  clearBtn.addEventListener('click', () => {
    files = [];
    convertedFiles = [];
    renderFiles();
    showUpload();
  });

  // Convert
  convertBtn.addEventListener('click', startConversion);

  // Download All
  downloadAllBtn.addEventListener('click', downloadAll);

  // Convert More
  convertMoreBtn.addEventListener('click', () => {
    files = [];
    convertedFiles = [];
    renderFiles();
    showUpload();
  });

  // ═══ File Management ═══

  function addFiles(newFiles) {
    const acceptedFiles = newFiles.filter(file => isAcceptedFile(file));
    files = files.concat(acceptedFiles);
    showFileList();
    renderFiles();
  }

  function removeFile(index) {
    files.splice(index, 1);
    renderFiles();
    if (files.length === 0) showUpload();
  }

  function renderFiles() {
    fileItems.innerHTML = '';
    fileCount.textContent = files.length;

    files.forEach((file, i) => {
      const item = document.createElement('div');
      item.className = 'file-item anim-fade-up';
      item.style.animationDelay = `${i * 0.05}s`;

      const preview = getPreviewSrc(file);
      const size = formatSize(file.size);
      const typeLabel = getFileTypeLabel(file);
      const safeName = escapeHTML(file.name);

      item.innerHTML = `
        <img class="file-item-preview" src="${preview}" alt="">
        <div class="file-item-info">
          <div class="file-item-name">${safeName}</div>
          <div class="file-item-size">${size} • ${typeLabel}</div>
        </div>
        <div class="file-item-status ready">
          <i class="ph ph-circle-dashed"></i>
          <span data-i18n="tp.status.ready">Ready</span>
        </div>
        <button class="file-item-remove" data-index="${i}">
          <i class="ph ph-x"></i>
        </button>
      `;

      fileItems.appendChild(item);

      // Apply current language to new elements
      if (typeof applyLanguage === 'function' && typeof currentLang !== 'undefined') {
        applyLanguage(currentLang);
      }
    });

    // Remove button handlers
    fileItems.querySelectorAll('.file-item-remove').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeFile(parseInt(btn.dataset.index));
      });
    });
  }

  // ═══ Conversion ═══

  async function startConversion() {
    if (files.length === 0) return;
    convertBtn.disabled = true;
    convertedFiles = [];

    const items = fileItems.querySelectorAll('.file-item');

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const item = items[i];
      const statusEl = item.querySelector('.file-item-status');

      // Update status to converting
      statusEl.className = 'file-item-status converting';
      statusEl.innerHTML = '<i class="ph ph-spinner"></i> <span data-i18n="tp.status.converting">Converting</span>';
      if (typeof applyLanguage === 'function') applyLanguage(currentLang);

      // Animate the spinner
      gsap.to(statusEl.querySelector('i'), {
        rotation: 360,
        duration: 0.8,
        repeat: -1,
        ease: 'linear'
      });

      // Convert
      try {
        const result = await convertFile(file);
        convertedFiles.push(result);

        // Kill spinner animation
        gsap.killTweensOf(statusEl.querySelector('i'));

        // Update status to done
        statusEl.className = 'file-item-status done';
        statusEl.innerHTML = '<i class="ph ph-check-circle"></i> <span data-i18n="tp.status.done">Done</span>';
        if (typeof applyLanguage === 'function') applyLanguage(currentLang);

        // Small delay between files for visual effect
        await sleep(200);
      } catch (err) {
        statusEl.className = 'file-item-status';
        statusEl.innerHTML = '<i class="ph ph-warning-circle"></i> Error';
      }
    }

    // Show download zone after a beat
    await sleep(500);
    showDownload();
    convertBtn.disabled = false;
  }

  function convertFile(file) {
    if (toolType === 'heic2jpg' || toolType === 'heic2png' || toolType === 'heic2webp') {
      return convertHeicFile(file);
    }

    if (toolType === 'tiff2jpg' || toolType === 'tiff2png') {
      return convertTiffFile(file);
    }

    if (toolType === 'ico2png') {
      return convertIcoFile(file);
    }

    if (toolType === 'compress') {
      return compressImageFile(file);
    }

    if (toolType === 'batch') {
      return convertBatchFile(file);
    }

    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        const fmt = getOutputFormat(file);

        if (fmt.mime === 'image/jpeg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        ctx.drawImage(img, 0, 0);

        canvas.toBlob((blob) => {
          if (blob) {
            const newName = file.name.replace(/\.[^.]+$/, '.' + fmt.ext);
            resolve({
              blob,
              name: newName,
              size: blob.size,
              width: img.naturalWidth,
              height: img.naturalHeight,
              url: URL.createObjectURL(blob)
            });
          } else {
            reject(new Error('Conversion failed'));
          }
        }, fmt.mime, fmt.quality);
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  async function buildCompressedResult(file, candidateBlob, fmt) {
    const finalBlob = candidateBlob && candidateBlob.size < file.size ? candidateBlob : file;
    const savedBytes = Math.max(0, file.size - finalBlob.size);
    const savedPercent = file.size ? Math.round((savedBytes / file.size) * 100) : 0;
    const baseName = file.name.replace(/\.[^.]+$/, '');
    const finalName = finalBlob === file ? file.name : `${baseName}-compressed.${fmt.ext}`;
    const dimensions = await getImageDimensions(finalBlob);

    return {
      blob: finalBlob,
      name: finalName,
      size: finalBlob.size,
      originalSize: file.size,
      savedBytes,
      savedPercent,
      width: dimensions.width,
      height: dimensions.height,
      url: URL.createObjectURL(finalBlob),
      outputLabel: fmt.label,
      note: finalBlob === file
        ? (fmt.label === 'PNG' ? 'png_no_savings' : 'no_savings')
        : ''
    };
  }

  function compressImageFileWithCanvas(file, fmt) {
    return new Promise((resolve, reject) => {
      const img = new Image();

      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;

        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);

        canvas.toBlob(async (blob) => {
          if (!blob) {
            reject(new Error('Compression failed'));
            return;
          }

          try {
            resolve(await buildCompressedResult(file, blob, fmt));
          } catch (error) {
            reject(error);
          }
        }, fmt.mime, fmt.quality);
      };

      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  async function compressImageFile(file) {
    const fmt = getOutputFormat(file);

    if (typeof imageCompression === 'function') {
      try {
        const compressedFile = await imageCompression(file, getCompressionOptions(file, fmt));
        return await buildCompressedResult(file, compressedFile, fmt);
      } catch (error) {
      }
    }

    return compressImageFileWithCanvas(file, fmt);
  }

  async function convertHeicFile(file) {
    if (typeof heic2any !== 'function') {
      throw new Error('heic2any is not loaded');
    }

    const fmt = getOutputFormat(file);
    const intermediateType = fmt.mime === 'image/webp' ? 'image/png' : fmt.mime;
    const heicResult = await heic2any({
      blob: file,
      toType: intermediateType,
      quality: fmt.quality ?? 0.92
    });

    let blob = Array.isArray(heicResult) ? heicResult[0] : heicResult;

    if (fmt.mime === 'image/webp') {
      blob = await reencodeBlob(blob, fmt);
    }

    const dimensions = await getImageDimensions(blob);
    const newName = file.name.replace(/\.[^.]+$/, '.' + fmt.ext);

    return {
      blob,
      name: newName,
      size: blob.size,
      width: dimensions.width,
      height: dimensions.height,
      url: URL.createObjectURL(blob)
    };
  }

  function reencodeBlob(sourceBlob, fmt) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');

        if (fmt.mime === 'image/jpeg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        ctx.drawImage(img, 0, 0);
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Re-encode failed'));
        }, fmt.mime, fmt.quality);
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(sourceBlob);
    });
  }

  async function convertTiffFile(file) {
    if (typeof UTIF === 'undefined') {
      throw new Error('UTIF is not loaded');
    }

    const fmt = getOutputFormat(file);
    const buffer = await file.arrayBuffer();
    const ifds = UTIF.decode(buffer);
    if (!ifds || ifds.length === 0) {
      throw new Error('No image data in TIFF');
    }

    const page = ifds[0];
    UTIF.decodeImage(buffer, page);
    const rgba = UTIF.toRGBA8(page);
    const width = page.width;
    const height = page.height;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    if (fmt.mime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }

    const imageData = ctx.createImageData(width, height);
    imageData.data.set(rgba);
    ctx.putImageData(imageData, 0, 0);

    if (fmt.mime === 'image/jpeg') {
      const flat = document.createElement('canvas');
      flat.width = width;
      flat.height = height;
      const fctx = flat.getContext('2d');
      fctx.fillStyle = '#ffffff';
      fctx.fillRect(0, 0, width, height);
      fctx.drawImage(canvas, 0, 0);
      const blob = await canvasToBlob(flat, fmt);
      return buildBinaryResult(file, blob, fmt, width, height);
    }

    const blob = await canvasToBlob(canvas, fmt);
    return buildBinaryResult(file, blob, fmt, width, height);
  }

  async function convertIcoFile(file) {
    const ICO = window.ICO;
    if (!ICO || typeof ICO.parse !== 'function') {
      throw new Error('icojs is not loaded');
    }

    const fmt = getOutputFormat(file);
    const buffer = await file.arrayBuffer();
    const images = await ICO.parse(buffer, 'image/png');
    if (!images || images.length === 0) {
      throw new Error('No images in ICO');
    }

    images.sort((a, b) => (b.width * b.height) - (a.width * a.height));
    const best = images[0];
    const blob = new Blob([best.buffer], { type: 'image/png' });
    return buildBinaryResult(file, blob, fmt, best.width, best.height);
  }

  function canvasToBlob(canvas, fmt) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Encode failed'));
      }, fmt.mime, fmt.quality);
    });
  }

  function buildBinaryResult(file, blob, fmt, width, height) {
    const newName = file.name.replace(/\.[^.]+$/, '.' + fmt.ext);
    return {
      blob,
      name: newName,
      size: blob.size,
      width,
      height,
      url: URL.createObjectURL(blob)
    };
  }

  function getImageDimensions(blob) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = reject;
      img.src = URL.createObjectURL(blob);
    });
  }

  // ═══ Download ═══

  function showDownload() {
    fileList.style.display = 'none';
    syncCompressOptionsVisibility('download');

    downloadItems.innerHTML = '';
    convertedFiles.forEach((file, i) => {
      const item = document.createElement('div');
      item.className = 'download-item anim-fade-up';
      item.style.animationDelay = `${i * 0.08}s`;

      const meta = isCompressTool()
        ? `${formatSize(file.originalSize)} → ${formatSize(file.size)} • ${getSavingsText(file.savedPercent)}`
        : `${formatSize(file.size)} • ${file.width}×${file.height} • ${getOutputFormat(file).label}`;
      const safeName = escapeHTML(file.name);

      const extra = isCompressTool()
        ? `<div class="download-item-extra">${file.width}×${file.height} • ${file.outputLabel}</div>${getCompressionNote(file) ? `<div class="download-item-extra">${getCompressionNote(file)}</div>` : ''}`
        : '';

      item.innerHTML = `
        <img class="download-item-preview" src="${file.url}" alt="">
        <div class="download-item-info">
          <div class="download-item-name">${safeName}</div>
          <div class="download-item-meta">${meta}</div>
          ${extra}
        </div>
        <button class="btn-download-single" data-index="${i}">
          <i class="ph ph-download-simple"></i>
        </button>
      `;
      downloadItems.appendChild(item);
    });

    // Single download handlers
    downloadItems.querySelectorAll('.btn-download-single').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.index);
        downloadFile(convertedFiles[idx]);
      });
    });

    downloadZone.style.display = 'block';

    // Animate in
    gsap.fromTo(downloadZone, 
      { opacity: 0, y: 24 },
      { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }
    );
  }

  function downloadFile(file) {
    const a = document.createElement('a');
    a.href = file.url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function downloadAll() {
    if (isBatchTool()) {
      downloadAllAsZip();
      return;
    }
    convertedFiles.forEach((file, i) => {
      setTimeout(() => downloadFile(file), i * 200);
    });
  }

  function convertBatchFile(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);

        const fmt = getBatchOutputFormat();
        canvas.toBlob((blob) => {
          if (blob) {
            const newName = file.name.replace(/\.[^.]+$/, '.' + fmt.ext);
            resolve({
              blob,
              name: newName,
              size: blob.size,
              width: img.naturalWidth,
              height: img.naturalHeight,
              url: URL.createObjectURL(blob)
            });
          } else {
            reject(new Error('Conversion failed'));
          }
        }, fmt.mime, fmt.quality);
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  async function downloadAllAsZip() {
    if (typeof JSZip === 'undefined') {
      convertedFiles.forEach((file, i) => {
        setTimeout(() => downloadFile(file), i * 200);
      });
      return;
    }

    const btn = downloadAllBtn;
    const origHTML = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="ph ph-spinner"></i> <span>Creating ZIP...</span>';
    gsap.to(btn.querySelector('i'), { rotation: 360, duration: 0.8, repeat: -1, ease: 'linear' });

    try {
      const zip = new JSZip();
      for (const file of convertedFiles) {
        const arrayBuffer = await file.blob.arrayBuffer();
        zip.file(file.name, arrayBuffer);
      }

      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'converted-images.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      convertedFiles.forEach((file, i) => {
        setTimeout(() => downloadFile(file), i * 200);
      });
    }

    gsap.killTweensOf(btn.querySelector('i'));
    btn.disabled = false;
    btn.innerHTML = origHTML;
  }

  // ═══ UI State Transitions ═══

  function showUpload() {
    fileList.style.display = 'none';
    downloadZone.style.display = 'none';
    uploadZone.style.display = 'block';
    syncCompressOptionsVisibility('upload');
    syncBatchOptionsVisibility('upload');

    gsap.fromTo(uploadZone,
      { opacity: 0, scale: 0.95 },
      { opacity: 1, scale: 1, duration: 0.5, ease: 'power3.out' }
    );
  }

  function showFileList() {
    uploadZone.style.display = 'none';
    downloadZone.style.display = 'none';
    fileList.style.display = 'block';
    syncCompressOptionsVisibility('file-list');
    syncBatchOptionsVisibility('file-list');

    gsap.fromTo(fileList,
      { opacity: 0, y: 20 },
      { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }
    );
  }

  // ═══ Helpers ═══

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  // ═══ FAQ Toggle ═══
  document.querySelectorAll('.faq-question').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = btn.closest('.faq-item');
      const isOpen = item.classList.contains('open');
      // Close all
      document.querySelectorAll('.faq-item.open').forEach(el => el.classList.remove('open'));
      // Toggle current
      if (!isOpen) item.classList.add('open');
    });
  });

  // ═══ Entry Animations ═══
  gsap.fromTo('.tool-hero-icon',
    { opacity: 0, scale: 0.5, rotation: -15 },
    { opacity: 1, scale: 1, rotation: 0, duration: 0.6, ease: 'back.out(1.7)', delay: 0.1 }
  );
  gsap.fromTo('.tool-hero-title',
    { opacity: 0, y: 20 },
    { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out', delay: 0.2 }
  );
  gsap.fromTo('.tool-hero-desc',
    { opacity: 0, y: 20 },
    { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out', delay: 0.3 }
  );
  gsap.fromTo('.tool-breadcrumb',
    { opacity: 0, y: 10 },
    { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out', delay: 0.35 }
  );
  gsap.fromTo('.upload-zone',
    { opacity: 0, y: 30 },
    { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out', delay: 0.4 }
  );

  // ScrollTrigger for below-fold sections
  gsap.registerPlugin(ScrollTrigger);

  ScrollTrigger.batch('.feature-card', {
    onEnter: elements => {
      gsap.fromTo(elements,
        { opacity: 0, y: 30 },
        { opacity: 1, y: 0, stagger: 0.1, duration: 0.6, ease: 'power3.out' }
      );
    },
    once: true
  });

  ScrollTrigger.batch('.faq-item', {
    onEnter: elements => {
      gsap.fromTo(elements,
        { opacity: 0, y: 20 },
        { opacity: 1, y: 0, stagger: 0.08, duration: 0.5, ease: 'power3.out' }
      );
    },
    once: true
  });

  ScrollTrigger.batch('.tool-blog-card', {
    onEnter: elements => {
      gsap.fromTo(elements,
        { opacity: 0, y: 30 },
        { opacity: 1, y: 0, stagger: 0.1, duration: 0.6, ease: 'power3.out' }
      );
    },
    once: true
  });

  ScrollTrigger.batch('.tool-section-title', {
    onEnter: elements => {
      gsap.fromTo(elements,
        { opacity: 0, y: 20 },
        { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }
      );
    },
    once: true
  });
})();
