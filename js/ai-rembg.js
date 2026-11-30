// ===== AI 智能抠图（@imgly/background-removal，纯前端） =====
const aiRembgBtn = document.getElementById('ai-rembg-btn');
const aiProgressWrap = document.getElementById('ai-progress-wrap');
const aiProgressBar = document.getElementById('ai-progress-bar');
const AI_BTN_IDLE_TEXT = '✨ 一键智能抠图';
let aiProcessing = false;

function setAiProgress(percent) {
    const val = Math.max(0, Math.min(100, percent));
    aiProgressBar.style.width = val + '%';
}

const loadRemBg = async () => {
    // 资源地址在 js/config.js 里配置，默认同源加载（避免依赖可能被墙的公共 CDN）
    const module = await import(AI_REMBG_LIB_URL);

    // 兼容 Vite 打包后可能出现的不同导出格式
    if (typeof module.removeBackground === 'function') {
        return module.removeBackground;
    }
    if (module.default && typeof module.default.removeBackground === 'function') {
        return module.default.removeBackground;
    }
    if (typeof module.default === 'function') {
        return module.default;
    }
    throw new Error('未找到 removeBackground 导出函数');
};

function canvasToBlob(canvas) {
    return new Promise((resolve, reject) => {
        canvas.toBlob(b => b ? resolve(b) : reject(new Error('画布导出失败')), 'image/png');
    });
}

function canvasFromImage(img, maxSize) {
    const iw = img.width, ih = img.height;
    let sx = 0, sy = 0, sw = iw, sh = ih;

    // 未显式指定时使用设备相关上限（手机 400px，电脑 600px）
    const MAX_SIZE = maxSize || maxUploadSize;

    // 限制极端长宽比：超过 3:1 时按中心裁剪，避免显示成细线
    const ratio = iw / ih;
    if (ratio > 3) { sw = ih * 3; sx = (iw - sw) / 2; }
    else if (ratio < 1 / 3) { sh = iw * 3; sy = (ih - sh) / 2; }

    let width = sw, height = sh;
    if (width > MAX_SIZE || height > MAX_SIZE) {
        if (width > height) { height = Math.round((height * MAX_SIZE) / width); width = MAX_SIZE; }
        else { width = Math.round((width * MAX_SIZE) / height); height = MAX_SIZE; }
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    canvas.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    return canvas;
}

function loadImageFromBlob(blob) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('抠图结果解析失败')); };
        img.src = url;
    });
}

async function runRemoveBackground() {
    if (!pendingUploadCanvas || aiProcessing) return;
    aiProcessing = true;
    aiRembgBtn.disabled = true;
    aiRembgBtn.innerText = '准备中...';
    aiProgressWrap.style.display = 'block';
    setAiProgress(0);
    playSound('click');

    try {
        const blob = await canvasToBlob(pendingUploadCanvas);

        // 移动端安全检测：部分手机浏览器不支持WASM多线程或内存有限
        const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
        if (isMobile) {
            console.warn('[AI抠图] 检测到移动端设备，可能因内存或WASM限制而失败');
        }

        const removeBackground = await loadRemBg();

        // 库里原生进度回调：progress(key, current, total)
        const onProgress = (key, current, total) => {
            const k = String(key || '');
            if (k.includes('fetch')) {
                aiRembgBtn.innerText = '下载模型中...';
                setAiProgress(total > 0 ? (current / total) * 100 : 0);
            } else if (k.includes('compute')) {
                aiRembgBtn.innerText = '智能抠图中...';
                setAiProgress(100);
            }
        };

        // 超时保护：120 秒（首次需下载模型）
        const timeout = new Promise((_, reject) => {
            setTimeout(() => reject(new Error('抠图超时')), 120000);
        });
        const resultBlob = await Promise.race([
            removeBackground(blob, {
                model: 'isnet_quint8',
                publicPath: AI_REMBG_ASSET_PATH,
                progress: onProgress
            }),
            timeout
        ]);

        const img = await loadImageFromBlob(resultBlob);
        // 若期间弹窗被关闭/取消，则丢弃结果
        if (!uploadPreviewOverlay.classList.contains('show')) return;
        pendingUploadCanvas = canvasFromImage(img);
        renderUploadPreview();
        playSound('success');
        showToast('抠图完成，可以调整白边啦');
    } catch (err) {
        console.error('[AI抠图] 详细错误：', err);
        const errorMsg = err.message || '未知错误';
        // 如果是内存问题，给出更友好的提示
        if (errorMsg.includes('memory') || errorMsg.includes('OOM') || errorMsg.includes('WebAssembly')) {
            showToast(`手机内存不足或浏览器不支持，建议用电脑处理或换张更小的图`);
        } else {
            showToast(`抠图失败：${errorMsg}`);
        }
    } finally {
        aiProcessing = false;
        aiRembgBtn.disabled = false;
        aiRembgBtn.innerText = AI_BTN_IDLE_TEXT;
        aiProgressWrap.style.display = 'none';
        setAiProgress(0);
    }
}

aiRembgBtn.addEventListener('click', runRemoveBackground);
