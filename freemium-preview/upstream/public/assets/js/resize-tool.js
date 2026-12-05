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
  const resizeOptions = document.getElementById('resizeOptions');
  const resizeWidth = document.getElementById('resizeWidth');
  const resizeHeight = document.getElementById('resizeHeight');
  const lockRatioBtn = document.getElementById('lockRatio');
  const ratioState = document.getElementById('ratioState');
  const originalDimensions = document.getElementById('originalDimensions');
  const presetButtons = Array.from(document.querySelectorAll('.resize-preset-btn'));

  const acceptedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
  const acceptedExtensions = ['.jpg', '.jpeg', '.png', '.webp'];

  let files = [];
  let resizedFiles = [];
  let lockRatio = true;
  let aspectRatio = 1;
  let currentView = 'upload';

  function t(key, fallback) {
    if (typeof translations !== 'undefined' && typeof currentLang !== 'undefined') {
      return translations[currentLang]?.[key] || fallback;
    }

    return fallback;
  }

  function escapeHTML(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function hasAcceptedExtension(file) {
    const name = (file.name || '').toLowerCase();
    return acceptedExtensions.some(ext => name.endsWith(ext));
  }

  function isAcceptedFile(file) {
    return acceptedMimeTypes.includes(file.type) || hasAcceptedExtension(file);
  }

  function getPreviewSrc(file) {
    return URL.createObjectURL(file);
  }

  function getOutputFormat(file) {
    const name = (file.name || '').toLowerCase();

    if (file.type === 'image/png' || name.endsWith('.png')) {
      return { mime: 'image/png', ext: 'png', label: 'PNG', quality: undefined };
    }

    if (file.type === 'image/webp' || name.endsWith('.webp')) {
      return { mime: 'image/webp', ext: 'webp', label: 'WebP', quality: 0.92 };
    }

    return { mime: 'image/jpeg', ext: name.endsWith('.jpeg') ? 'jpeg' : 'jpg', label: 'JPG', quality: 0.92 };
  }

  function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function canvasToBlob(canvas, mime, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) {
          resolve(blob);
          return;
        }

        reject(new Error('Resize failed'));
      }, mime, quality);
    });
  }

  function loadImage(source) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = source;
    });
  }

  async function getImageDimensions(source) {
    const img = await loadImage(source);
    return { width: img.naturalWidth, height: img.naturalHeight };
  }

  async function updateDimensionsFromFirstFile(force) {
    if (!files.length) {
      originalDimensions.textContent = '—';
      return;
    }

    const url = URL.createObjectURL(files[0]);
    try {
      const dims = await getImageDimensions(url);
      aspectRatio = dims.width / dims.height || 1;
      originalDimensions.textContent = `${dims.width}×${dims.height}`;

      if (force || !resizeWidth.value || !resizeHeight.value) {
        resizeWidth.value = dims.width;
        resizeHeight.value = dims.height;
      }
    } finally {
      URL.revokeObjectURL(url);
      updateConvertState();
    }
  }

  function getTargetDimensions() {
    const width = parseInt(resizeWidth.value, 10);
    const height = parseInt(resizeHeight.value, 10);

    if (!width || !height || width < 1 || height < 1) {
      return null;
    }

    return { width, height };
  }

  function updateConvertState() {
    convertBtn.disabled = !files.length || !getTargetDimensions();
  }

  function updateRatioState() {
    lockRatioBtn.classList.toggle('active', lockRatio);
    lockRatioBtn.setAttribute('aria-pressed', String(lockRatio));
    const icon = lockRatioBtn.querySelector('i');
    if (icon) {
      icon.className = lockRatio ? 'ph ph-link-simple' : 'ph ph-link-break';
    }
    ratioState.textContent = lockRatio
      ? t('tp.resize.keepRatio', 'Lock aspect ratio')
      : t('tp.resize.unlockRatio', 'Aspect ratio unlocked');
  }

  function clearPresetSelection() {
    presetButtons.forEach(btn => btn.classList.remove('active'));
  }

  function markPresetActive(width, height) {
    presetButtons.forEach(btn => {
      const isActive = String(width) === btn.dataset.w && String(height) === btn.dataset.h;
      btn.classList.toggle('active', isActive);
    });
  }

  function syncHeightFromWidth() {
    if (!lockRatio || !aspectRatio) return;
    const width = parseInt(resizeWidth.value, 10);
    if (!width || width < 1) return;
    resizeHeight.value = Math.max(1, Math.round(width / aspectRatio));
  }

  function syncWidthFromHeight() {
    if (!lockRatio || !aspectRatio) return;
    const height = parseInt(resizeHeight.value, 10);
    if (!height || height < 1) return;
    resizeWidth.value = Math.max(1, Math.round(height * aspectRatio));
  }

  function renderFiles() {
    fileItems.innerHTML = '';
    fileCount.textContent = files.length;

    files.forEach((file, index) => {
      const item = document.createElement('div');
      item.className = 'file-item anim-fade-up';
      item.style.animationDelay = `${index * 0.05}s`;

      const preview = getPreviewSrc(file);
      const safeName = escapeHTML(file.name);
      item.innerHTML = `
        <img class="file-item-preview" src="${preview}" alt="">
        <div class="file-item-info">
          <div class="file-item-name">${safeName}</div>
          <div class="file-item-size">${formatSize(file.size)}</div>
        </div>
        <div class="file-item-status ready">
          <i class="ph ph-circle-dashed"></i>
          <span>${t('tp.status.ready', 'Ready')}</span>
        </div>
        <button class="file-item-remove" data-index="${index}">
          <i class="ph ph-x"></i>
        </button>
      `;

      fileItems.appendChild(item);
    });

    fileItems.querySelectorAll('.file-item-remove').forEach(btn => {
      btn.addEventListener('click', event => {
        event.stopPropagation();
        removeFile(parseInt(btn.dataset.index, 10));
      });
    });
  }

  function renderDownloads() {
    downloadItems.innerHTML = '';

    resizedFiles.forEach((file, index) => {
      const item = document.createElement('div');
      item.className = 'download-item anim-fade-up';
      item.style.animationDelay = `${index * 0.08}s`;
      const safeName = escapeHTML(file.name);
      item.innerHTML = `
        <img class="download-item-preview" src="${file.url}" alt="">
        <div class="download-item-info">
          <div class="download-item-name">${safeName}</div>
          <div class="download-item-meta">${formatSize(file.size)} • ${file.width}×${file.height} • ${file.outputLabel}</div>
          <div class="download-item-extra">${t('tp.resize.original', 'Original')}: ${file.originalWidth}×${file.originalHeight}</div>
        </div>
        <button class="btn-download-single" data-index="${index}">
          <i class="ph ph-download-simple"></i>
        </button>
      `;
      downloadItems.appendChild(item);
    });

    downloadItems.querySelectorAll('.btn-download-single').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.index, 10);
        downloadFile(resizedFiles[idx]);
      });
    });
  }

  function addFiles(newFiles) {
    const acceptedFiles = newFiles.filter(isAcceptedFile);
    if (!acceptedFiles.length) {
      return;
    }

    files = files.concat(acceptedFiles);
    showFileList();
    renderFiles();
    updateDimensionsFromFirstFile(files.length === acceptedFiles.length);
  }

  function removeFile(index) {
    files.splice(index, 1);

    if (!files.length) {
      resetWorkspace();
      return;
    }

    renderFiles();
    updateDimensionsFromFirstFile(true);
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
    resizedFiles.forEach((file, index) => {
      setTimeout(() => downloadFile(file), index * 200);
    });
  }

  function cleanupUrls() {
    resizedFiles.forEach(file => {
      if (file.url) {
        URL.revokeObjectURL(file.url);
      }
    });
  }

  function resetWorkspace() {
    files = [];
    cleanupUrls();
    resizedFiles = [];
    fileInput.value = '';
    resizeWidth.value = '';
    resizeHeight.value = '';
    clearPresetSelection();
    originalDimensions.textContent = '—';
    updateConvertState();
    showUpload();
  }

  function showUpload() {
    currentView = 'upload';
    fileList.style.display = 'none';
    downloadZone.style.display = 'none';
    resizeOptions.style.display = 'none';
    uploadZone.style.display = 'block';

    gsap.fromTo(uploadZone, { opacity: 0, scale: 0.95 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'power3.out' });
  }

  function showFileList() {
    currentView = 'file-list';
    uploadZone.style.display = 'none';
    downloadZone.style.display = 'none';
    resizeOptions.style.display = 'block';
    fileList.style.display = 'block';

    gsap.fromTo(fileList, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' });
  }

  function showDownload() {
    currentView = 'download';
    fileList.style.display = 'none';
    resizeOptions.style.display = 'none';
    downloadZone.style.display = 'block';
    renderDownloads();

    gsap.fromTo(downloadZone, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' });
  }

  async function resizeImageFile(file) {
    const target = getTargetDimensions();
    const fmt = getOutputFormat(file);
    const imageUrl = URL.createObjectURL(file);

    try {
      const img = await loadImage(imageUrl);
      const canvas = document.createElement('canvas');
      canvas.width = target.width;
      canvas.height = target.height;

      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, target.width, target.height);

      const blob = await canvasToBlob(canvas, fmt.mime, fmt.quality);
      const baseName = file.name.replace(/\.[^.]+$/, '');

      return {
        blob,
        name: `${baseName}-resized.${fmt.ext}`,
        size: blob.size,
        originalWidth: img.naturalWidth,
        originalHeight: img.naturalHeight,
        width: target.width,
        height: target.height,
        outputLabel: fmt.label,
        url: URL.createObjectURL(blob)
      };
    } finally {
      URL.revokeObjectURL(imageUrl);
    }
  }

  async function startResize() {
    if (!files.length || !getTargetDimensions()) {
      return;
    }

    convertBtn.disabled = true;
    cleanupUrls();
    resizedFiles = [];

    const items = fileItems.querySelectorAll('.file-item');

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      const item = items[i];
      const statusEl = item.querySelector('.file-item-status');

      statusEl.className = 'file-item-status converting';
      statusEl.innerHTML = `<i class="ph ph-spinner"></i><span>${t('tp.status.converting', 'Converting')}</span>`;
      gsap.to(statusEl.querySelector('i'), { rotation: 360, duration: 0.8, repeat: -1, ease: 'linear' });

      try {
        const result = await resizeImageFile(file);
        resizedFiles.push(result);
        gsap.killTweensOf(statusEl.querySelector('i'));
        statusEl.className = 'file-item-status done';
        statusEl.innerHTML = `<i class="ph ph-check-circle"></i><span>${t('tp.status.done', 'Done')}</span>`;
        await sleep(180);
      } catch (error) {
        gsap.killTweensOf(statusEl.querySelector('i'));
        statusEl.className = 'file-item-status';
        statusEl.innerHTML = '<i class="ph ph-warning-circle"></i><span>Error</span>';
      }
    }

    await sleep(400);
    showDownload();
    convertBtn.disabled = false;
  }

  uploadZone.addEventListener('click', () => fileInput.click());
  addMoreBtn.addEventListener('click', () => fileInput.click());
  clearBtn.addEventListener('click', resetWorkspace);
  convertBtn.addEventListener('click', startResize);
  downloadAllBtn.addEventListener('click', downloadAll);
  convertMoreBtn.addEventListener('click', resetWorkspace);

  fileInput.addEventListener('change', event => {
    addFiles(Array.from(event.target.files || []));
  });

  ['dragenter', 'dragover'].forEach(eventName => {
    uploadZone.addEventListener(eventName, event => {
      event.preventDefault();
      uploadZone.classList.add('drag-over');
    });
  });

  ['dragleave', 'drop'].forEach(eventName => {
    uploadZone.addEventListener(eventName, event => {
      event.preventDefault();
      uploadZone.classList.remove('drag-over');
    });
  });

  uploadZone.addEventListener('drop', event => {
    addFiles(Array.from(event.dataTransfer?.files || []));
  });

  resizeWidth.addEventListener('input', () => {
    clearPresetSelection();
    syncHeightFromWidth();
    updateConvertState();
  });

  resizeHeight.addEventListener('input', () => {
    clearPresetSelection();
    syncWidthFromHeight();
    updateConvertState();
  });

  lockRatioBtn.addEventListener('click', () => {
    lockRatio = !lockRatio;
    updateRatioState();
    if (lockRatio) {
      syncHeightFromWidth();
      updateConvertState();
    }
  });

  presetButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      resizeWidth.value = btn.dataset.w;
      resizeHeight.value = btn.dataset.h;
      markPresetActive(btn.dataset.w, btn.dataset.h);
      updateConvertState();
    });
  });

  document.querySelectorAll('.faq-question').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = btn.closest('.faq-item');
      const isOpen = item.classList.contains('open');
      document.querySelectorAll('.faq-item.open').forEach(el => el.classList.remove('open'));
      if (!isOpen) item.classList.add('open');
    });
  });

  window.addEventListener('languageChanged', () => {
    updateRatioState();
    if (currentView === 'file-list') {
      renderFiles();
    }
    if (currentView === 'download') {
      renderDownloads();
    }
  });

  gsap.fromTo('.tool-hero-icon', { opacity: 0, scale: 0.5, rotation: -15 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.6, ease: 'back.out(1.7)', delay: 0.1 });
  gsap.fromTo('.tool-hero-title', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out', delay: 0.2 });
  gsap.fromTo('.tool-hero-desc', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out', delay: 0.3 });
  gsap.fromTo('.tool-breadcrumb', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out', delay: 0.35 });
  gsap.fromTo('.upload-zone', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out', delay: 0.4 });

  gsap.registerPlugin(ScrollTrigger);

  ScrollTrigger.batch('.feature-card', {
    onEnter: elements => {
      gsap.fromTo(elements, { opacity: 0, y: 30 }, { opacity: 1, y: 0, stagger: 0.1, duration: 0.6, ease: 'power3.out' });
    },
    once: true
  });

  ScrollTrigger.batch('.faq-item', {
    onEnter: elements => {
      gsap.fromTo(elements, { opacity: 0, y: 20 }, { opacity: 1, y: 0, stagger: 0.08, duration: 0.5, ease: 'power3.out' });
    },
    once: true
  });

  ScrollTrigger.batch('.tool-blog-card', {
    onEnter: elements => {
      gsap.fromTo(elements, { opacity: 0, y: 30 }, { opacity: 1, y: 0, stagger: 0.1, duration: 0.6, ease: 'power3.out' });
    },
    once: true
  });

  ScrollTrigger.batch('.tool-section-title', {
    onEnter: elements => {
      gsap.fromTo(elements, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' });
    },
    once: true
  });

  updateRatioState();
  updateConvertState();
})();
