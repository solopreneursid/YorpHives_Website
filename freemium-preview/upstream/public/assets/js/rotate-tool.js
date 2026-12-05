(function() {
  const uploadZone = document.getElementById('uploadZone');
  const fileInput = document.getElementById('fileInput');
  const rotateEditor = document.getElementById('rotateEditor');
  const rotateCanvas = document.getElementById('rotateCanvas');
  const rotateStateValue = document.getElementById('rotateStateValue');
  const rotateDimensions = document.getElementById('rotateDimensions');
  const rotateLeftBtn = document.getElementById('rotateLeftBtn');
  const rotateRightBtn = document.getElementById('rotateRightBtn');
  const rotate180Btn = document.getElementById('rotate180Btn');
  const flipHBtn = document.getElementById('flipHBtn');
  const flipVBtn = document.getElementById('flipVBtn');
  const rotateResetBtn = document.getElementById('rotateResetBtn');
  const rotateApplyBtn = document.getElementById('rotateApplyBtn');
  const rotateNewBtn = document.getElementById('rotateNewBtn');
  const downloadZone = document.getElementById('downloadZone');
  const downloadItems = document.getElementById('downloadItems');
  const downloadBtn = document.getElementById('downloadBtn');
  const rotateMoreBtn = document.getElementById('rotateMoreBtn');

  const ctx = rotateCanvas.getContext('2d');
  let originalFile = null;
  let sourceImage = null;
  let sourceUrl = null;
  let rotation = 0;
  let flipX = false;
  let flipY = false;
  let rotatedResult = null;

  if (!uploadZone || !fileInput || !rotateCanvas) return;

  uploadZone.addEventListener('click', () => fileInput.click());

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
    const file = Array.from(e.dataTransfer.files).find(f => isAccepted(f));
    if (file) loadImage(file);
  });

  fileInput.addEventListener('change', () => {
    if (fileInput.files.length) {
      loadImage(fileInput.files[0]);
      fileInput.value = '';
    }
  });

  rotateLeftBtn.addEventListener('click', () => {
    rotation = normalizeRotation(rotation - 90);
    renderPreview();
  });

  rotateRightBtn.addEventListener('click', () => {
    rotation = normalizeRotation(rotation + 90);
    renderPreview();
  });

  rotate180Btn.addEventListener('click', () => {
    rotation = normalizeRotation(rotation + 180);
    renderPreview();
  });

  flipHBtn.addEventListener('click', () => {
    flipX = !flipX;
    renderPreview();
  });

  flipVBtn.addEventListener('click', () => {
    flipY = !flipY;
    renderPreview();
  });

  rotateResetBtn.addEventListener('click', () => {
    rotation = 0;
    flipX = false;
    flipY = false;
    renderPreview();
  });

  rotateApplyBtn.addEventListener('click', () => {
    if (!sourceImage || !originalFile) return;

    rotateApplyBtn.disabled = true;
    const originalHTML = rotateApplyBtn.innerHTML;
    rotateApplyBtn.innerHTML = '<i class="ph ph-spinner"></i> <span>Processing...</span>';
    const spinner = rotateApplyBtn.querySelector('i');
    if (spinner && typeof gsap !== 'undefined') {
      gsap.to(spinner, { rotation: 360, duration: 0.8, repeat: -1, ease: 'linear' });
    }

    const output = getOutputFormat(originalFile);
    const canvas = buildTransformedCanvas();

    canvas.toBlob(function(blob) {
      if (spinner && typeof gsap !== 'undefined') gsap.killTweensOf(spinner);
      rotateApplyBtn.disabled = false;
      rotateApplyBtn.innerHTML = originalHTML;
      if (typeof applyLanguage === 'function' && typeof currentLang !== 'undefined') {
        applyLanguage(currentLang);
      }
      if (!blob) return;

      const baseName = originalFile.name.replace(/\.[^.]+$/, '');
      const suffix = getResultSuffix();
      const newName = baseName + suffix + '.' + output.ext;

      if (rotatedResult && rotatedResult.url) URL.revokeObjectURL(rotatedResult.url);
      rotatedResult = {
        blob: blob,
        name: newName,
        size: blob.size,
        width: canvas.width,
        height: canvas.height,
        url: URL.createObjectURL(blob)
      };

      showDownload();
    }, output.mime, output.quality);
  });

  rotateNewBtn.addEventListener('click', resetAll);
  rotateMoreBtn.addEventListener('click', resetAll);

  downloadBtn.addEventListener('click', () => {
    if (rotatedResult) downloadFile(rotatedResult);
  });

  function isAccepted(file) {
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const validExts = ['.jpg', '.jpeg', '.png', '.webp'];
    const name = (file.name || '').toLowerCase();
    return validTypes.includes(file.type) || validExts.some(ext => name.endsWith(ext));
  }

  function loadImage(file) {
    originalFile = file;
    rotation = 0;
    flipX = false;
    flipY = false;
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    sourceUrl = URL.createObjectURL(file);

    const img = new Image();
    img.onload = function() {
      sourceImage = img;
      showEditor();
      renderPreview();
    };
    img.onerror = function() {
      resetAll();
    };
    img.src = sourceUrl;
  }

  function buildTransformedCanvas() {
    const srcW = sourceImage.naturalWidth || sourceImage.width;
    const srcH = sourceImage.naturalHeight || sourceImage.height;
    const swapped = Math.abs(rotation) % 180 === 90;
    const outW = swapped ? srcH : srcW;
    const outH = swapped ? srcW : srcH;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    const output = getOutputFormat(originalFile);

    canvas.width = outW;
    canvas.height = outH;

    if (output.mime === 'image/jpeg') {
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, outW, outH);
    }

    context.save();
    context.translate(outW / 2, outH / 2);
    context.rotate(rotation * Math.PI / 180);
    context.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    context.drawImage(sourceImage, -srcW / 2, -srcH / 2, srcW, srcH);
    context.restore();

    return canvas;
  }

  function renderPreview() {
    if (!sourceImage) return;
    const preview = buildTransformedCanvas();
    rotateCanvas.width = preview.width;
    rotateCanvas.height = preview.height;
    ctx.clearRect(0, 0, rotateCanvas.width, rotateCanvas.height);
    ctx.drawImage(preview, 0, 0);
    updateState(preview.width, preview.height);
  }

  function updateState(width, height) {
    const parts = [rotation + '°'];
    if (flipX) parts.push('H');
    if (flipY) parts.push('V');
    rotateStateValue.textContent = parts.join(' + ');
    rotateDimensions.textContent = width + ' × ' + height;
  }

  function normalizeRotation(value) {
    return ((value % 360) + 360) % 360;
  }

  function getOutputFormat(file) {
    const name = (file.name || '').toLowerCase();
    if (file.type === 'image/png' || name.endsWith('.png')) {
      return { mime: 'image/png', ext: 'png', quality: undefined };
    }
    if (file.type === 'image/webp' || name.endsWith('.webp')) {
      return { mime: 'image/webp', ext: 'webp', quality: 0.92 };
    }
    return { mime: 'image/jpeg', ext: 'jpg', quality: 0.92 };
  }

  function getResultSuffix() {
    const actions = [];
    if (rotation) actions.push('rotated-' + rotation);
    if (flipX) actions.push('flipped-h');
    if (flipY) actions.push('flipped-v');
    return '-' + (actions.length ? actions.join('-') : 'rotated');
  }

  function showEditor() {
    uploadZone.style.display = 'none';
    downloadZone.style.display = 'none';
    rotateEditor.style.display = 'block';
    if (typeof gsap !== 'undefined') {
      gsap.fromTo(rotateEditor, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' });
    }
  }

  function showDownload() {
    rotateEditor.style.display = 'none';
    downloadItems.innerHTML = '';

    const item = document.createElement('div');
    item.className = 'download-item anim-fade-up';
    item.innerHTML = `
      <img class="download-item-preview" src="${rotatedResult.url}" alt="">
      <div class="download-item-info">
        <div class="download-item-name">${escapeHTML(rotatedResult.name)}</div>
        <div class="download-item-meta">${formatSize(rotatedResult.size)} • ${rotatedResult.width}×${rotatedResult.height}</div>
      </div>
      <button class="btn-download-single" id="singleDownloadBtn">
        <i class="ph ph-download-simple"></i>
      </button>
    `;
    downloadItems.appendChild(item);

    item.querySelector('#singleDownloadBtn').addEventListener('click', () => {
      if (rotatedResult) downloadFile(rotatedResult);
    });

    downloadZone.style.display = 'block';
    if (typeof gsap !== 'undefined') {
      gsap.fromTo(downloadZone, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' });
    }
  }

  function downloadFile(file) {
    const a = document.createElement('a');
    a.href = file.url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function resetAll() {
    originalFile = null;
    sourceImage = null;
    rotation = 0;
    flipX = false;
    flipY = false;
    rotateCanvas.width = 0;
    rotateCanvas.height = 0;
    if (sourceUrl) {
      URL.revokeObjectURL(sourceUrl);
      sourceUrl = null;
    }
    if (rotatedResult && rotatedResult.url) {
      URL.revokeObjectURL(rotatedResult.url);
      rotatedResult = null;
    }
    rotateEditor.style.display = 'none';
    downloadZone.style.display = 'none';
    uploadZone.style.display = 'block';
    if (typeof gsap !== 'undefined') {
      gsap.fromTo(uploadZone, { opacity: 0, scale: 0.95 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'power3.out' });
    }
  }

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>'"]/g, function(char) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        "'": '&#39;',
        '"': '&quot;'
      }[char];
    });
  }

  document.querySelectorAll('.faq-question').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = btn.closest('.faq-item');
      const isOpen = item.classList.contains('open');
      document.querySelectorAll('.faq-item.open').forEach(el => el.classList.remove('open'));
      if (!isOpen) item.classList.add('open');
    });
  });

  if (typeof gsap !== 'undefined') {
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

    if (typeof ScrollTrigger !== 'undefined') {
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
    }
  }
})();
