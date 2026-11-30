// ===== 上传：白边预览与 Canvas 生成 =====
let pendingUploadCanvas = null;   // 缩放到 600px 以内的原图（无白边）
let uploadResultCanvas = null;    // 加上白边后的最终画布
let uploadQueue = [];             // 待处理的文件队列

// 移动端兼容：手机浏览器对 WASM 多线程/内存支持较差，降低处理分辨率
const IS_MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
let maxUploadSize = IS_MOBILE ? 400 : 600;

const uploadPreviewOverlay = document.getElementById('upload-preview-overlay');
const uploadPreviewImg = document.getElementById('upload-preview-img');
const outlineRange = document.getElementById('outline-range');
const outlineValue = document.getElementById('outline-value');
const uploadConfirmBtn = document.getElementById('upload-confirm-btn');
const uploadCancelBtn = document.getElementById('upload-cancel-btn');

function renderUploadPreview() {
    if (!pendingUploadCanvas) return;
    const padding = parseInt(outlineRange.value, 10) || 0;
    const base = pendingUploadCanvas;

    const out = document.createElement('canvas');
    out.width = base.width + padding * 2;
    out.height = base.height + padding * 2;
    const ctx = out.getContext('2d');

    if (padding > 0) {
        // 沿圆周多次平移绘制原图，模拟膨胀得到平滑剪影
        const steps = Math.max(16, padding * 6);
        for (let i = 0; i < steps; i++) {
            const angle = (Math.PI * 2 * i) / steps;
            ctx.drawImage(
                base,
                padding + Math.cos(angle) * padding,
                padding + Math.sin(angle) * padding
            );
        }
        // 保留剪影范围并整体染白，形成白边
        ctx.globalCompositeOperation = 'source-in';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, out.width, out.height);
    }

    // 恢复常态，把原图精准叠回中心
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(base, padding, padding);

    uploadResultCanvas = out;
    uploadPreviewImg.src = out.toDataURL('image/webp', 0.85);
}

function openUploadPreview() {
    uploadPreviewOverlay.classList.add('show');
}

function closeUploadPreview() {
    uploadPreviewOverlay.classList.remove('show');
}

function cancelUploadPreview() {
    closeUploadPreview();
    uploadQueue = [];   // 取消时清空队列，避免关闭后继续弹下一张
    pendingUploadCanvas = null;
    uploadResultCanvas = null;
    uploadPreviewImg.removeAttribute('src');
}

function confirmUploadPreview() {
    if (!uploadResultCanvas) return;
    const base64 = uploadResultCanvas.toDataURL('image/webp', 0.85);
    imagesData.push({
        id: genStickerId(),
        src: base64,
        category: currentCategory === ALL_CATEGORY ? DEFAULT_CATEGORY : currentCategory
    });
    if (!categories.includes(imagesData[imagesData.length - 1].category)) {
        categories.push(imagesData[imagesData.length - 1].category);
        saveCategories();
        renderCategoryMenu();
    }
    saveToStorage();
    rerenderGallery();
    playSound('success');
    showToast('贴纸已添加');

    // 先关闭弹窗，延迟 100ms 再处理下一张，避免动画冲突
    closeUploadPreview();
    pendingUploadCanvas = null;
    uploadResultCanvas = null;
    setTimeout(processNextUpload, 100);
}

outlineRange.addEventListener('input', () => {
    outlineValue.innerText = outlineRange.value + 'px';
    renderUploadPreview();
});
uploadConfirmBtn.addEventListener('click', confirmUploadPreview);
uploadCancelBtn.addEventListener('click', cancelUploadPreview);
uploadPreviewOverlay.addEventListener('click', (e) => {
    if (e.target === uploadPreviewOverlay) cancelUploadPreview();
});

const fileInput = document.getElementById('file-input');

// 处理队列中的下一张图片
function processNextUpload() {
    if (uploadQueue.length === 0) {
        cancelUploadPreview(); // 队列空了，确保弹窗关闭
        return;
    }

    const file = uploadQueue.shift(); // 取出第一张
    const reader = new FileReader();
    reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
            // 统一缩放（≤600px）并限制极端长宽比（超过 3:1 中心裁剪）
            pendingUploadCanvas = canvasFromImage(img);

            outlineRange.value = 4;
            outlineValue.innerText = '4px';

            renderUploadPreview();
            uploadPreviewOverlay.classList.add('show');

            // 游客模式提示：数据仅存本地
            const guestTip = document.getElementById('upload-guest-tip');
            if (guestTip) guestTip.style.display = getToken() ? 'none' : 'block';

            // 动态修改标题，提示还有几张
            const titleEl = document.querySelector('#upload-preview-overlay .manual-title');
            if (titleEl) {
                titleEl.innerText = uploadQueue.length > 0
                    ? `✨ 白边预览 (还有 ${uploadQueue.length} 张)`
                    : '✨ 白边预览';
            }
        };
        img.onerror = () => { showToast('图片读取失败，跳过'); processNextUpload(); };
        img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
}

fileInput.addEventListener('change', (e) => {
    const files = Array.from(e.target.files).filter(f => f.type.startsWith('image/'));
    if (files.length === 0) return;

    // 队列里还有没处理完的就追加到队尾
    uploadQueue.push(...files);
    fileInput.value = ''; // 清空 input 以允许重复选同一张图

    // 如果当前没有弹窗，开始处理队列
    if (!uploadPreviewOverlay.classList.contains('show')) {
        processNextUpload();
    }
});


window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
    e.preventDefault();
    if (currentMode === 'notebook') return; // 笔记模式下直接忽略拖入的文件，防止误触上传
    if (e.dataTransfer.files.length > 0) {
        fileInput.files = e.dataTransfer.files;
        fileInput.dispatchEvent(new Event('change'));
    }
});
