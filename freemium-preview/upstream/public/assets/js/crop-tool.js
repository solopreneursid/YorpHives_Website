// 24Picture - Crop Tool JS (Cropper.js integration)

(function() {
  const uploadZone = document.getElementById('uploadZone');
  const fileInput = document.getElementById('fileInput');
  const cropEditor = document.getElementById('cropEditor');
  const cropImage = document.getElementById('cropImage');
  const cropDimensions = document.getElementById('cropDimensions');
  const cropResetBtn = document.getElementById('cropResetBtn');
  const cropApplyBtn = document.getElementById('cropApplyBtn');
  const cropNewBtn = document.getElementById('cropNewBtn');
  const downloadZone = document.getElementById('downloadZone');
  const downloadItems = document.getElementById('downloadItems');
  const downloadBtn = document.getElementById('downloadBtn');
  const cropMoreBtn = document.getElementById('cropMoreBtn');

  let cropper = null;
  let originalFile = null;
  let croppedResult = null;

  // ═══ Upload ═══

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

  function isAccepted(file) {
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const validExts = ['.jpg', '.jpeg', '.png', '.webp'];
    const name = (file.name || '').toLowerCase();
    return validTypes.includes(file.type) || validExts.some(ext => name.endsWith(ext));
  }

  function escapeHTML(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ═══ Load Image & Init Cropper ═══

  function loadImage(file) {
    originalFile = file;
    const url = URL.createObjectURL(file);
    cropImage.src = url;

    cropImage.onload = function() {
      showCropEditor();
      initCropper();
    };
  }

  function initCropper() {
    if (cropper) {
      cropper.destroy();
      cropper = null;
    }

    cropper = new Cropper(cropImage, {
      viewMode: 1,
      dragMode: 'move',
      autoCropArea: 0.8,
      responsive: true,
      restore: false,
      guides: true,
      center: true,
      highlight: true,
      cropBoxMovable: true,
      cropBoxResizable: true,
      toggleDragModeOnDblclick: false,
      crop: function(e) {
        const w = Math.round(e.detail.width);
        const h = Math.round(e.detail.height);
        if (cropDimensions) {
          cropDimensions.textContent = w + ' × ' + h;
        }
      }
    });

    // Set active ratio button to "Free"
    document.querySelectorAll('.crop-ratio-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.ratio === 'free');
    });
  }

  // ═══ Aspect Ratio Buttons ═══

  document.querySelectorAll('.crop-ratio-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!cropper) return;

      document.querySelectorAll('.crop-ratio-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const ratio = btn.dataset.ratio;
      if (ratio === 'free') {
        cropper.setAspectRatio(NaN);
      } else {
        const parts = ratio.split(':');
        cropper.setAspectRatio(parseInt(parts[0]) / parseInt(parts[1]));
      }
    });
  });

  // ═══ Crop Actions ═══

  cropResetBtn.addEventListener('click', () => {
    if (cropper) cropper.reset();
  });

  cropApplyBtn.addEventListener('click', () => {
    if (!cropper || !originalFile) return;

    cropApplyBtn.disabled = true;
    const origHTML = cropApplyBtn.innerHTML;
    cropApplyBtn.innerHTML = '<i class="ph ph-spinner"></i> <span>Processing...</span>';
    gsap.to(cropApplyBtn.querySelector('i'), { rotation: 360, duration: 0.8, repeat: -1, ease: 'linear' });

    const fmt = getOutputFormat(originalFile);

    const croppedCanvas = cropper.getCroppedCanvas({
      imageSmoothingEnabled: true,
      imageSmoothingQuality: 'high'
    });

    croppedCanvas.toBlob(function(blob) {
      gsap.killTweensOf(cropApplyBtn.querySelector('i'));
      cropApplyBtn.disabled = false;
      cropApplyBtn.innerHTML = origHTML;
      if (typeof applyLanguage === 'function' && typeof currentLang !== 'undefined') {
        applyLanguage(currentLang);
      }

      if (!blob) return;

      const baseName = originalFile.name.replace(/\.[^.]+$/, '');
      const newName = baseName + '-cropped.' + fmt.ext;

      croppedResult = {
        blob: blob,
        name: newName,
        size: blob.size,
        width: croppedCanvas.width,
        height: croppedCanvas.height,
        url: URL.createObjectURL(blob)
      };

      showDownload();
    }, fmt.mime, fmt.quality);
  });

  cropNewBtn.addEventListener('click', () => {
    resetAll();
  });

  // ═══ Download ═══

  downloadBtn.addEventListener('click', () => {
    if (croppedResult) downloadFile(croppedResult);
  });

  cropMoreBtn.addEventListener('click', () => {
    resetAll();
  });

  function showDownload() {
    if (cropper) {
      cropper.destroy();
      cropper = null;
    }

    cropEditor.style.display = 'none';
    downloadItems.innerHTML = '';

    const item = document.createElement('div');
    item.className = 'download-item anim-fade-up';
    const safeName = escapeHTML(croppedResult.name);
    item.innerHTML = `
      <img class="download-item-preview" src="${croppedResult.url}" alt="">
      <div class="download-item-info">
        <div class="download-item-name">${safeName}</div>
        <div class="download-item-meta">${formatSize(croppedResult.size)} • ${croppedResult.width}×${croppedResult.height}</div>
      </div>
      <button class="btn-download-single" id="singleDownloadBtn">
        <i class="ph ph-download-simple"></i>
      </button>
    `;
    downloadItems.appendChild(item);

    item.querySelector('#singleDownloadBtn').addEventListener('click', () => {
      if (croppedResult) downloadFile(croppedResult);
    });

    downloadZone.style.display = 'block';
    gsap.fromTo(downloadZone, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' });
  }

  function downloadFile(file) {
    const a = document.createElement('a');
    a.href = file.url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  // ═══ Output Format ═══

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

  // ═══ UI State ═══

  function showCropEditor() {
    uploadZone.style.display = 'none';
    downloadZone.style.display = 'none';
    cropEditor.style.display = 'block';

    gsap.fromTo(cropEditor, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' });
  }

  function resetAll() {
    if (cropper) {
      cropper.destroy();
      cropper = null;
    }
    originalFile = null;
    croppedResult = null;
    cropImage.src = '';
    cropEditor.style.display = 'none';
    downloadZone.style.display = 'none';
    uploadZone.style.display = 'block';

    gsap.fromTo(uploadZone, { opacity: 0, scale: 0.95 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'power3.out' });
  }

  // ═══ Helpers ═══

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  // ═══ FAQ Toggle ═══
  document.querySelectorAll('.faq-question').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = btn.closest('.faq-item');
      const isOpen = item.classList.contains('open');
      document.querySelectorAll('.faq-item.open').forEach(el => el.classList.remove('open'));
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
})();
