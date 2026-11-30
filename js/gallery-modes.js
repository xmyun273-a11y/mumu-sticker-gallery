Events.on(engine, 'collisionStart', (event) => {
    if (currentMode !== 'physics' || isOrganizeMode) return;

    const now = performance.now();
    if (now - lastThudTime < 150) return; 

    let hitBottom = false;
    let hitSticker = false;

    event.pairs.forEach(pair => {
        const aSticker = !!pair.bodyA.el;
        const bSticker = !!pair.bodyB.el;
        const aBottom = pair.bodyA.label === 'bottomWall';
        const bBottom = pair.bodyB.label === 'bottomWall';

        const isBottomHit = (aSticker && bBottom) || (bSticker && aBottom);
        const isStickerHit = aSticker && bSticker;
        if (!isBottomHit && !isStickerHit) return;

        const relativeSpeed = Math.max(
            pair.bodyA.speed || 0,
            pair.bodyB.speed || 0
        );
        if (relativeSpeed < 2) return;

        if (isBottomHit) hitBottom = true;
        else hitSticker = true;
    });

    if (hitBottom) {
        lastThudTime = now;
        playSound('thud');
    } else if (hitSticker) {
        lastThudTime = now;
        playSound('thud', 0.35);
    }
});

let isDragging = false;
let selectedStickerForLink = null; 
let targetSticker = null;

galleryEl.addEventListener('pointerdown', (e) => {
    if (currentMode !== 'physics' || isOrganizeMode) return;
    e.preventDefault(); 

    // 核心修复 1：用 DOM 元素精准定位，避免透明边缘和物理体边角的误判
    const stickerEl = e.target.closest('.sticker-item');
    if (!stickerEl) {
        if (selectedStickerForLink) {
            selectedStickerForLink.el.classList.remove('selected');
            selectedStickerForLink = null;
        }
        return;
    }

    targetSticker = stickers.find(s => s.el === stickerEl);
    if (!targetSticker) return;

    const rect = galleryEl.getBoundingClientRect();
    const mousePos = { x: e.clientX - rect.left, y: e.clientY - rect.top };

    // 如果按住的是已经选中的贴纸，取消选中，并允许直接拖拽
    if (selectedStickerForLink === targetSticker) {
        targetSticker.el.classList.remove('selected');
        selectedStickerForLink = null;
    } else if (e.shiftKey) {
        handleLinkLogic(targetSticker);
        return;
    }

    // 准备拖拽
    isDragging = true;
    targetSticker.el.style.zIndex = 999;
    targetSticker.el.style.cursor = 'grabbing';

    dragConstraint = Constraint.create({
        pointA: mousePos, bodyB: targetSticker.body,
        pointB: { x: mousePos.x - targetSticker.body.position.x, y: mousePos.y - targetSticker.body.position.y },
        stiffness: 0.06, damping: 0.1, length: 0, render: { visible: false }
    });
    Composite.add(world, dragConstraint);
    playSound('pop');
});

window.addEventListener('pointermove', (e) => {
    if (currentMode === 'physics' && isDragging) {
        e.preventDefault();
    }
    if (!isDragging || !dragConstraint) return;
    const rect = galleryEl.getBoundingClientRect();
    dragConstraint.pointA.x = e.clientX - rect.left;
    dragConstraint.pointA.y = e.clientY - rect.top;
});

window.addEventListener('pointerup', () => {
    if (!isDragging) return;
    isDragging = false;
    if (dragConstraint) {
        const targetBody = dragConstraint.bodyB;
        const stickerData = stickers.find(s => s.body === targetBody);
        if (stickerData) { stickerData.el.style.zIndex = ''; stickerData.el.style.cursor = 'grab'; }
        Composite.remove(world, dragConstraint); dragConstraint = null;
    }
});

// 双击进入待连接状态（替代原来的长按连线）
galleryEl.addEventListener('dblclick', (e) => {
    if (currentMode !== 'physics' || isOrganizeMode) return;
    const stickerEl = e.target.closest('.sticker-item');
    if (!stickerEl) return;
    const targetSticker = stickers.find(s => s.el === stickerEl);
    if (!targetSticker) return;

    // 阻止双击选中文本
    window.getSelection().removeAllRanges();

    // 双击时，如果当前正在拖拽，先拔掉拖拽弹簧
    if (isDragging && dragConstraint) {
        targetSticker.el.style.zIndex = '';
        targetSticker.el.style.cursor = 'grab';
        Composite.remove(world, dragConstraint);
        dragConstraint = null;
        isDragging = false;
    }

    handleLinkLogic(targetSticker);
    playSound('click');
});

function handleLinkLogic(stickerData) {
    if (!selectedStickerForLink) {
        selectedStickerForLink = stickerData; stickerData.el.classList.add('selected');
    } else if (selectedStickerForLink === stickerData) {
        stickerData.el.classList.remove('selected'); selectedStickerForLink = null;
    } else {
        selectedStickerForLink.el.classList.remove('selected');
        createRubberBand(selectedStickerForLink, stickerData);
        selectedStickerForLink = null;
    }
}

function createRubberBand(stickerA, stickerB) {
    const exist = rubberBands.find(rb => 
        (rb.stickerA === stickerA && rb.stickerB === stickerB) || (rb.stickerA === stickerB && rb.stickerB === stickerA)
    );
    if (exist) {
        Composite.remove(world, exist.constraint); exist.line.remove();
        rubberBands = rubberBands.filter(rb => rb !== exist); return;
    }
    const constraint = Constraint.create({
        bodyA: stickerA.body, bodyB: stickerB.body,
        stiffness: 0.002,  // 刚度再降一点，像真正的橡皮筋
        damping: 0.1,      // 增加阻尼，让它拉长时更柔和
        length: globalRubberLength, render: { visible: false }
    });
    Composite.add(world, constraint);

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('class', 'rubber-band-line');
    path.setAttribute('fill', 'none'); // 曲线不需要填充
    document.getElementById('line-layer').appendChild(path);
    rubberBands.push({ stickerA, stickerB, constraint, line: path });
}

let activeDrag3D = null;

function bind3DDrag(wrapper, innerItem) {
    innerItem.addEventListener('pointerdown', (e) => {
        if (currentMode !== 'exhibit' || isOrganizeMode) return;
        e.preventDefault(); 
        
        wrapper.classList.add('is-dragging');
        
        activeDrag3D = {
            wrapper: wrapper,
            inner: innerItem,
            rect: innerItem.getBoundingClientRect()
        };
        
        innerItem.style.transition = 'none';
    });
}

window.addEventListener('pointermove', (e) => {
    if (!activeDrag3D) return;
    if (activeDrag3D) e.preventDefault();
    
    const { wrapper, inner, rect } = activeDrag3D;
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    
    let dx = (e.clientX - centerX) / (rect.width / 2);
    let dy = (e.clientY - centerY) / (rect.height / 2);
    
    dx = Math.max(-1.5, Math.min(1.5, dx));
    dy = Math.max(-1.5, Math.min(1.5, dy));
    
    const rotateX = -dy * 20;
    const rotateY = dx * 20;
    const shadowX = -dx * 18;
    const shadowY = -dy * 18;

    wrapper.style.filter = `drop-shadow(${shadowX.toFixed(1)}px ${(shadowY + 18).toFixed(1)}px 18px rgba(0, 0, 0, 0.22)) drop-shadow(${(shadowX * 0.6).toFixed(1)}px ${(shadowY * 0.6 - 4).toFixed(1)}px 10px rgba(255, 255, 255, 0.75))`;
    inner.style.transform = `scale(1.08) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateZ(20px)`;
});

function resetDrag3D() {
    if (!activeDrag3D) return;
    const { wrapper, inner } = activeDrag3D;
    
    wrapper.classList.remove('is-dragging');
    wrapper.style.filter = '';
    
    inner.style.transition = 'transform 0.6s var(--ease-bounce)';
    inner.style.transform = `scale(1) rotateX(0deg) rotateY(0deg) translateZ(0px)`;
    
    setTimeout(() => {
        if (!wrapper.classList.contains('is-dragging')) {
            inner.style.transition = '';
            inner.style.transform = ''; 
        }
    }, 600);
    
    activeDrag3D = null;
}

window.addEventListener('pointerup', resetDrag3D);
window.addEventListener('pointercancel', resetDrag3D);

function renderExhibitMode() {
    const entries = getVisibleEntries();
    galleryEl.innerHTML = '<svg id="line-layer"></svg><div class="empty-tip" id="empty-tip"></div>';
    rubberBands = [];
    const tip = document.getElementById('empty-tip');
    if (entries.length === 0) {
        tip.innerText = imagesData.length === 0
            ? '当前是展览模式，双击屏幕换主题，点击右上角上传'
            : `「${currentCategory}」分类下还没有贴纸，点右上角上传吧`;
        return;
    }
    tip.style.display = 'none';

    entries.forEach(({ item, index }) => {
        const wrapper = document.createElement('div');
        wrapper.className = 'sticker-wrapper entering';
        const rot = (Math.random() * 16 - 8).toFixed(1) + 'deg';
        wrapper.style.setProperty('--rot', rot);
        wrapper.style.animationDelay = `${0.1 + Math.random() * 0.2}s, ${Math.random() * 2}s`;
        wrapper.dataset.index = index;

        const inner = document.createElement('div');
        inner.className = 'sticker-item';

        const img = document.createElement('img');
        img.src = item.src;
        
        const circle = document.createElement('div');
        circle.className = 'select-circle';
        circle.addEventListener('pointerdown', (e) => {
            if (!isOrganizeMode) return;
            e.stopPropagation();
        });
        circle.addEventListener('click', (e) => {
            if (!isOrganizeMode) return;
            e.stopPropagation();
            toggleSelectForDelete(wrapper, parseInt(wrapper.dataset.index, 10));
        });

        const handle = document.createElement('div');
        handle.className = 'drag-handle';
        handle.textContent = '✥';
        handle.addEventListener('pointerdown', (e) => startSortDrag(e, wrapper));

        bind3DDrag(wrapper, inner);

        inner.appendChild(img);
        inner.appendChild(circle);
        wrapper.appendChild(inner);
        wrapper.appendChild(handle);
        galleryEl.appendChild(wrapper);

        setTimeout(() => {
            wrapper.classList.remove('entering');
        }, 800);
    });
}

function renderPhysicsMode() {
    galleryEl.innerHTML = '<svg id="line-layer"></svg><div class="empty-tip" id="empty-tip" style="pointer-events:none; z-index:-1;">揪住耳朵甩一甩！<br><span style="font-size:1rem; opacity:0.8;">（双击贴纸可进行连线，再双击另一张完成连接）</span></div>';
    rubberBands = [];
    stickers.forEach(s => Composite.remove(world, s.body));
    stickers = [];
    if (dragConstraint) { Composite.remove(world, dragConstraint); dragConstraint = null; }
    if (selectedStickerForLink) { selectedStickerForLink = null; }

    const entries = getVisibleEntries();
    if (entries.length === 0) {
        document.getElementById('empty-tip').innerText =
            imagesData.length === 0 ? '还没有贴纸，先去上传吧～' : `「${currentCategory}」分类下还没有贴纸`;
        return;
    }

    // 提示语 30 秒后淡出
    const tipEl = document.getElementById('empty-tip');
    if (tipEl && tipEl.innerHTML.includes('揪住耳朵')) {
        setTimeout(() => {
            if (currentMode === 'physics' && tipEl.isConnected) {
                tipEl.style.transition = 'opacity 1s ease';
                tipEl.style.opacity = '0';
            }
        }, 30000);
    }

    entries.forEach(({ item }) => {
        const tempImg = new Image();
        tempImg.onload = () => {
            const maxSize = window.innerWidth > 768 ? 220 : 100;
            let w = tempImg.width, h = tempImg.height;
            if (w > maxSize || h > maxSize) {
                const ratio = maxSize / Math.max(w, h);
                w *= ratio; h *= ratio;
            }

            const vertices = [
                { x: -w/2 * 0.85, y: -h/2 * 0.85 }, { x: w/2 * 0.85, y: -h/2 * 0.85 },
                { x: w/2 * 0.85, y: h/2 * 0.85 }, { x: -w/2 * 0.85, y: h/2 * 0.85 }
            ];
            
            const startX = Math.random() * (window.innerWidth - w) + w / 2;
            const startY = -300 - Math.random() * 200;

            const body = Bodies.fromVertices(startX, startY, [vertices], {
                restitution: 0.6, friction: 0.1, density: 0.001,
            }, true);
            
            if (!body) return; 
            
            Matter.Body.setAngle(body, (Math.random() * 16 - 8) * (Math.PI / 180));
            Composite.add(world, body);

            const div = document.createElement('div');
            div.className = 'sticker-item';
            div.style.width = `${w}px`; div.style.height = `${h}px`;
            const imgEl = document.createElement('img'); imgEl.src = item.src;
            div.appendChild(imgEl);
            galleryEl.appendChild(div);

            body.el = div;
            stickers.push({ body, el: div, w, h });
        };
        tempImg.onerror = () => console.warn('贴纸加载失败（丢丢模式）', item);
        tempImg.src = item.src;
    });
}

/* ==========================================
   🌊 赛博水族馆（V1.3.9：修复摇摆过快、修复无游入动画、更换干净背景）
   ========================================== */
let aquariumState = [];
let aquariumAnimId = null;
let aquariumSession = 0;
let aquariumBounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
const aquariumMouse = { x: -1000, y: -1000 };

/* ===== v1.7.0 beta3：水族馆速度档位（0 静止 / 1 慢速 / 2 基准 / 3 快速 / 4 冲刺） ===== */
const AQUARIUM_SPEED_KEY = 'mumu_aquarium_speed';
const AQUARIUM_SPEED_LEVELS = [
    { factor: 0.0,  label: '🍃 静止' },
    { factor: 0.6,  label: '🐢 慢速' },
    { factor: 1.0,  label: '🐟 基准' },
    { factor: 1.5,  label: '🐇 快速' },
    { factor: 30.0, label: '🚀 冲刺' }
];
let aquariumSpeedLevel = 2;
let aquariumSpeedTarget = 1.0;
let aquariumSpeedFactor = 1.0; // 每帧向目标缓动，避免档位切换时速度瞬变

function applyAquariumSpeedLevel(level, persist) {
    const max = AQUARIUM_SPEED_LEVELS.length - 1;
    const raw = parseInt(level, 10);
    const idx = Math.max(0, Math.min(max, isNaN(raw) ? 2 : raw));

    aquariumSpeedLevel = idx;
    aquariumSpeedTarget = AQUARIUM_SPEED_LEVELS[idx].factor;

    const range = document.getElementById('range-aquarium-speed');
    if (range && parseInt(range.value, 10) !== idx) range.value = String(idx);
    const label = document.getElementById('val-aquarium-speed');
    if (label) label.innerText = AQUARIUM_SPEED_LEVELS[idx].label;

    if (persist) Platform.storage.set(AQUARIUM_SPEED_KEY, String(idx));
}

(function initAquariumSpeedControl() {
    // 恢复上次档位，无记录时默认 2 档（🐟 基准）
    const saved = parseInt(Platform.storage.get(AQUARIUM_SPEED_KEY), 10);
    applyAquariumSpeedLevel(isNaN(saved) ? 2 : saved, false);
    aquariumSpeedFactor = aquariumSpeedTarget; // 初始不缓动

    const range = document.getElementById('range-aquarium-speed');
    if (!range) return;
    // 滑块是常驻静态节点，随页面存活，无需单独解绑
    range.addEventListener('input', (e) => {
        applyAquariumSpeedLevel(parseInt(e.target.value, 10), true);
    });
})();

// 4 套干净的深海配色：深海幽蓝 / 极夜星空 / 午夜紫罗兰 / 赛博青
const aquariumPalettes = [
    { a: '#070d19', b: '#101f3b', c: '#1b2b4c', glow: 'rgba(100, 200, 255, 0.15)' },
    { a: '#0a0a0f', b: '#14141f', c: '#222233', glow: 'rgba(255, 255, 255, 0.08)' },
    { a: '#0d0b1a', b: '#1a1533', c: '#261c42', glow: 'rgba(180, 150, 255, 0.15)' },
    { a: '#061a1c', b: '#0e2b30', c: '#12393c', glow: 'rgba(120, 255, 220, 0.12)' }
];
let lastAquariumPalette = -1;

function applyAquariumPalette() {
    // 极简模式：不写入深海配色变量，避免切模式瞬间先变深再变浅
    if (document.body.classList.contains('theme-line')) {
        galleryEl.style.removeProperty('--aq-a');
        galleryEl.style.removeProperty('--aq-b');
        galleryEl.style.removeProperty('--aq-c');
        galleryEl.style.removeProperty('--aq-glow');
        return;
    }
    let idx;
    do { idx = Math.floor(Math.random() * aquariumPalettes.length); }
    while (idx === lastAquariumPalette && aquariumPalettes.length > 1);
    lastAquariumPalette = idx;
    const p = aquariumPalettes[idx];
    galleryEl.style.setProperty('--aq-a', p.a);
    galleryEl.style.setProperty('--aq-b', p.b);
    galleryEl.style.setProperty('--aq-c', p.c);
    galleryEl.style.setProperty('--aq-glow', p.glow);
}

function getAquariumBounds() {
    const style = getComputedStyle(galleryEl);
    const padTop = parseFloat(style.paddingTop) || 0;
    const padLeft = parseFloat(style.paddingLeft) || 0;
    const padRight = parseFloat(style.paddingRight) || 0;
    const padBottom = parseFloat(style.paddingBottom) || 0;
    const safeTop = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-safe-top')) || 160;
    return {
        minX: padLeft,
        maxX: Math.max(padLeft + 10, galleryEl.clientWidth - padRight),
        minY: Math.max(padTop, safeTop),
        maxY: Math.max(padTop + 10, galleryEl.clientHeight - padBottom)
    };
}

function onAquariumPointerMove(e) {
    const rect = galleryEl.getBoundingClientRect();
    aquariumMouse.x = e.clientX - rect.left;
    aquariumMouse.y = e.clientY - rect.top;
}

function onAquariumPointerLeave() {
    aquariumMouse.x = -1000;
    aquariumMouse.y = -1000;
}

function stopAquariumLoop() {
    if (aquariumAnimId) { cancelAnimationFrame(aquariumAnimId); aquariumAnimId = null; }
    window.removeEventListener('pointermove', onAquariumPointerMove);
    galleryEl.removeEventListener('pointerleave', onAquariumPointerLeave);
    aquariumState = [];
    aquariumSession++;
    aquariumMouse.x = -1000;
    aquariumMouse.y = -1000;
}

function startAquariumLoop() {
    if (aquariumAnimId) cancelAnimationFrame(aquariumAnimId);
    window.addEventListener('pointermove', onAquariumPointerMove, { passive: true });
    galleryEl.addEventListener('pointerleave', onAquariumPointerLeave);

    function loop(time) {
        if (currentMode !== 'aquarium') { aquariumAnimId = null; return; }

        const { minX, maxX, minY, maxY } = aquariumBounds;

        // 档位倍率缓动：约 0.3s 收敛，避免 30x 瞬间甩飞
        aquariumSpeedFactor += (aquariumSpeedTarget - aquariumSpeedFactor) * 0.08;
        if (Math.abs(aquariumSpeedTarget - aquariumSpeedFactor) < 0.01) {
            aquariumSpeedFactor = aquariumSpeedTarget;
        }

        aquariumState.forEach(s => {
            // 静止档下，还没完全游进画面的贴纸仍按基准速度游入，否则会永远停在屏幕外
            const fullyInside = s.x >= minX && s.x + s.w <= maxX && s.y >= minY && s.y + s.h <= maxY;
            const f = (aquariumSpeedFactor === 0 && !fullyInside) ? 1 : aquariumSpeedFactor;

            if (f > 0) {
                s.vx += (Math.random() - 0.5) * 0.08 * f;
                s.vy += (Math.random() - 0.5) * 0.08 * f;

                const cx = s.x + s.w / 2;
                const cy = s.y + s.h / 2;
                const dx = cx - aquariumMouse.x;
                const dy = cy - aquariumMouse.y;
                const dist = Math.hypot(dx, dy);
                if (dist > 0 && dist < 200) {
                    const force = (1 - dist / 200) * 0.15 * f;
                    s.vx += (dx / dist) * force;
                    s.vy += (dy / dist) * force;
                }

                s.vx *= 0.995;
                s.vy *= 0.995;
                const speed = Math.hypot(s.vx, s.vy);
                const maxSpeed = s.maxSpeed * f;
                if (speed > maxSpeed) {
                    s.vx = (s.vx / speed) * maxSpeed;
                    s.vy = (s.vy / speed) * maxSpeed;
                } else if (speed < 0.05) {
                    s.vx += (Math.random() - 0.5) * 0.12;
                    s.vy += (Math.random() - 0.5) * 0.12;
                }

                // 高速档不做坐标硬乘：位移拆成 ≤6px 的子步逐步检测边界，杜绝穿模飞出屏幕
                const stepX = s.vx;
                const stepY = s.vy;
                const stepDist = Math.hypot(stepX, stepY);
                const subSteps = Math.min(24, Math.max(1, Math.ceil(stepDist / 6)));
                for (let i = 0; i < subSteps; i++) {
                    s.x += stepX / subSteps;
                    s.y += stepY / subSteps;
                    // 边缘反弹：只反转速度，不做位置硬夹（否则屏幕外进场的贴纸会被瞬间拉到边缘）
                    if (s.x < minX && s.vx < 0) { s.vx = Math.abs(s.vx) * 0.8; s.vy *= 0.95; break; }
                    else if (s.x + s.w > maxX && s.vx > 0) { s.vx = -Math.abs(s.vx) * 0.8; s.vy *= 0.95; break; }
                    if (s.y < minY && s.vy < 0) { s.vy = Math.abs(s.vy) * 0.8; s.vx *= 0.95; break; }
                    else if (s.y + s.h > maxY && s.vy > 0) { s.vy = -Math.abs(s.vy) * 0.8; s.vx *= 0.95; break; }
                }
            }

            // 修复：使用浏览器原生的 time 计算摇摆，避免高刷屏导致摇摆过快
            const wob = Math.sin(time * s.wobbleSpeed + s.wobbleOffset);
            const renderY = s.y + wob * 15;
            const rotate = wob * 10;
            s.el.style.transform = `translate(${s.x.toFixed(2)}px, ${renderY.toFixed(2)}px) rotate(${rotate.toFixed(2)}deg)`;
        });

        aquariumAnimId = requestAnimationFrame(loop);
    }

    aquariumAnimId = requestAnimationFrame(loop);
}

async function renderAquariumMode() {
    stopAquariumLoop();
    galleryEl.innerHTML = '<svg id="line-layer"></svg><div class="empty-tip" id="empty-tip"></div>';
    rubberBands = [];

    // 每次进入随机一套深海配色
    applyAquariumPalette();

    const entries = getVisibleEntries();
    const tip = document.getElementById('empty-tip');
    if (entries.length === 0) {
        tip.innerText = imagesData.length === 0
            ? '水族馆还空着，先上传几张贴纸吧'
            : `「${currentCategory}」分类下还没有贴纸`;
        return;
    }

    tip.innerText = '水族馆准备中…';
    tip.style.display = 'block';

    const session = ++aquariumSession;

    // 预加载全部图片
    const loadedItems = await Promise.all(entries.map(({ item }) => {
        return new Promise(resolve => {
            const img = new Image();
            img.onload = () => resolve({ item, img });
            img.onerror = () => resolve(null);
            img.src = item.src;
        });
    }));

    if (session !== aquariumSession || currentMode !== 'aquarium') return;

    const validItems = loadedItems.filter(Boolean);
    if (validItems.length === 0) {
        tip.innerText = '贴纸加载失败，请重新上传';
        return;
    }

    tip.style.display = 'none';

    aquariumBounds = getAquariumBounds();
    aquariumMouse.x = -1000;
    aquariumMouse.y = -1000;

    const scale = (parseInt(rangeExhibit.value, 10) || 100) / 100;
    const isMobile = window.innerWidth <= 768;
    const baseSize = isMobile ? ((window.innerWidth - 20 - 16) / 3) * 0.95 : 270;
    const maxSize = baseSize * 0.8 * scale;

    const halfCount = Math.ceil(validItems.length / 2);
    const containerWidth = galleryEl.clientWidth;

    validItems.forEach(({ item, img }, index) => {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (!w || !h) return;
        const ratio = maxSize / Math.max(w, h);
        w *= ratio;
        h *= ratio;

        const wrapper = document.createElement('div');
        wrapper.className = 'sticker-wrapper';
        wrapper.style.width = `${w}px`;
        wrapper.style.height = `${h}px`;

        const inner = document.createElement('div');
        inner.className = 'sticker-item';
        const imgEl = document.createElement('img');
        imgEl.src = item.src;
        inner.appendChild(imgEl);
        wrapper.appendChild(inner);

        // 统一入场：左半边从左侧屏幕边缘外游入，右半边从右侧游入
        const edgeOffset = 40 + Math.random() * 80;
        let startX, startVx;
        if (index < halfCount) {
            startX = -w - edgeOffset;
            startVx = 1.0 + Math.random() * 0.6;
        } else {
            startX = containerWidth + edgeOffset;
            startVx = -(1.0 + Math.random() * 0.6);
        }

        const y = aquariumBounds.minY + Math.random() * Math.max(1, aquariumBounds.maxY - aquariumBounds.minY - h);
        wrapper.style.transform = `translate(${startX}px, ${y}px)`;

        wrapper.addEventListener('pointerdown', () => {
            if (currentMode !== 'aquarium') return;
            playSound('pop');
        });

        galleryEl.appendChild(wrapper);

        aquariumState.push({
            el: wrapper,
            w, h,
            x: startX,
            y,
            vx: startVx,
            vy: (Math.random() - 0.5) * 0.6,
            maxSpeed: 1.5 + Math.random() * 0.5,
            wobbleOffset: Math.random() * Math.PI * 2,
            wobbleSpeed: 0.0012 + Math.random() * 0.0012
        });
    });

    startAquariumLoop();
}

const runner = Runner.create();
Events.on(engine, 'afterUpdate', () => {
    if (currentMode !== 'physics' || isOrganizeMode) return;
    
    const w = window.innerWidth;
    const h = window.innerHeight;

    stickers.forEach(s => {
        s.el.style.transform = `translate(${s.body.position.x - s.w/2}px, ${s.body.position.y - s.h/2}px) rotate(${s.body.angle}rad)`;

        const buffer = 100;
        if (
            s.body.position.y > h + buffer || 
            s.body.position.y < -h - buffer ||
            s.body.position.x < -buffer || 
            s.body.position.x > w + buffer
        ) {
            Matter.Body.setPosition(s.body, { x: w / 2, y: -150 });
            Matter.Body.setVelocity(s.body, { x: 0, y: 0 });
            Matter.Body.setAngularVelocity(s.body, 0);
        }
    });
    
    rubberBands.forEach(rb => {
        const { bodyA, bodyB } = rb.constraint;
        const x1 = bodyA.position.x;
        const y1 = bodyA.position.y;
        const x2 = bodyB.position.x;
        const y2 = bodyB.position.y;

        const dist = Math.hypot(x2 - x1, y2 - y1);
        // 计算下垂量：如果两点距离小于设定的皮筋长度，说明皮筋松弛，就会下垂
        const sag = Math.max(0, globalRubberLength - dist) * 0.35;

        const midX = (x1 + x2) / 2;
        const midY = (y1 + y2) / 2 + sag;

        // M 是起点，Q 是控制点(下垂点)和终点
        rb.line.setAttribute('d', `M ${x1} ${y1} Q ${midX} ${midY} ${x2} ${y2}`);
    });
});

let isOrganizeMode = false;
let selectedForDeletion = new Set();
let isMouseDownForSelect = false;

function toggleOrganizeMode() {
    if (currentMode !== 'exhibit') {
        showToast('请先切换到展览模式进行整理');
        return;
    }
    isOrganizeMode = !isOrganizeMode;
    const btn = document.getElementById('organize-mode-btn');
    const bar = document.getElementById('delete-confirm-bar');
    
    if (isOrganizeMode) {
        btn.classList.add('active');
        btn.innerText = '✅ 完成';
        galleryEl.classList.add('organize-mode');
        bar.classList.add('show');
        selectedForDeletion.clear();
        updateSelectedCount();
    } else {
        finishSort();
        btn.classList.remove('active');
        btn.innerText = '🗂️ 整理';
        galleryEl.classList.remove('organize-mode');
        bar.classList.remove('show');
        document.querySelectorAll('.sticker-wrapper').forEach(el => el.classList.remove('marked-for-delete'));
        selectedForDeletion.clear();
    }
}

function toggleSelectForDelete(el, index) {
    if (!isOrganizeMode) return;
    if (selectedForDeletion.has(index)) {
        selectedForDeletion.delete(index);
        el.classList.remove('marked-for-delete');
    } else {
        selectedForDeletion.add(index);
        el.classList.add('marked-for-delete');
    }
    updateSelectedCount();
}

function updateSelectedCount() {
    document.getElementById('selected-count').innerText = selectedForDeletion.size;
}

let sortState = null;

function startSortDrag(e, wrapper) {
    if (!isOrganizeMode || currentMode !== 'exhibit' || sortState) return;
    e.preventDefault();
    e.stopPropagation();

    const rect = wrapper.getBoundingClientRect();
    const ghost = wrapper.cloneNode(true);
    ghost.querySelectorAll('.drag-handle, .select-circle').forEach(node => node.remove());
    ghost.classList.remove('entering');
    ghost.classList.add('sort-ghost', 'mode-exhibit');
    ghost.style.width = wrapper.offsetWidth + 'px';
    ghost.style.height = wrapper.offsetHeight + 'px';
    ghost.style.left = `${rect.left + rect.width / 2 - wrapper.offsetWidth / 2}px`;
    ghost.style.top = `${rect.top + rect.height / 2 - wrapper.offsetHeight / 2}px`;
    document.body.appendChild(ghost);

    wrapper.classList.add('sorting-source');
    sortState = { wrapper, ghost, startX: e.clientX, startY: e.clientY, changed: false };
}

function moveSortDrag(e) {
    if (!sortState) return;
    e.preventDefault();

    const dx = e.clientX - sortState.startX;
    const dy = e.clientY - sortState.startY;
    sortState.ghost.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;

    const under = document.elementFromPoint(e.clientX, e.clientY);
    const target = under ? under.closest('.sticker-wrapper') : null;
    if (!target || target === sortState.wrapper || target.classList.contains('sort-ghost')) return;

    const rect = target.getBoundingClientRect();
    const middleY = rect.top + rect.height / 2;
    const before = Math.abs(e.clientY - middleY) > rect.height * 0.25
        ? e.clientY < middleY
        : e.clientX < rect.left + rect.width / 2;

    if (before && target.previousElementSibling === sortState.wrapper) return;
    if (!before && target.nextElementSibling === sortState.wrapper) return;

    const prevRects = new Map();
    galleryEl.querySelectorAll('.sticker-wrapper').forEach(el => {
        if (el !== sortState.wrapper) prevRects.set(el, el.getBoundingClientRect());
    });

    if (before) galleryEl.insertBefore(sortState.wrapper, target);
    else galleryEl.insertBefore(sortState.wrapper, target.nextSibling);

    sortState.changed = true;
    flipAnimate(prevRects);
    playSound('swish');
}

function flipAnimate(prevRects) {
    prevRects.forEach((prev, el) => {
        const now = el.getBoundingClientRect();
        const dx = prev.left - now.left;
        const dy = prev.top - now.top;
        if (!dx && !dy) return;
        el.animate([
            { transform: `translate(${dx}px, ${dy}px)` },
            { transform: 'translate(0px, 0px)' }
        ], { duration: 200, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    });
}

function finishSort() {
    if (!sortState) return;
    const { wrapper, ghost, changed } = sortState;
    sortState = null;

    ghost.remove();
    wrapper.classList.remove('sorting-source');

    if (!changed) return;

    const wrappers = Array.from(galleryEl.querySelectorAll('.sticker-wrapper'));
    const slots = imagesData
        .map((item, index) => index)
        .filter(index => isVisibleItem(imagesData[index]))
        .sort((a, b) => a - b);

    if (wrappers.length !== slots.length) return;

    const reordered = wrappers.map(el => imagesData[parseInt(el.dataset.index, 10)]);
    slots.forEach((slot, i) => { imagesData[slot] = reordered[i]; });
    wrappers.forEach((el, i) => { el.dataset.index = slots[i]; });

    const marked = wrappers.filter(el => el.classList.contains('marked-for-delete'));
    selectedForDeletion = new Set(marked.map(el => parseInt(el.dataset.index, 10)));
    updateSelectedCount();
    saveToStorage();
}

window.addEventListener('pointermove', moveSortDrag);
window.addEventListener('pointerup', finishSort);
window.addEventListener('pointercancel', finishSort);

galleryEl.addEventListener('pointerdown', (e) => {
    if (!isOrganizeMode || sortState) return;
    if (e.target.closest('.drag-handle')) return;
    const stickerWrapper = e.target.closest('.sticker-wrapper');
    if (stickerWrapper && !e.target.classList.contains('select-circle')) {
        isMouseDownForSelect = true;
        e.preventDefault();
        
        const index = parseInt(stickerWrapper.dataset.index, 10);
        if (!selectedForDeletion.has(index)) {
            selectedForDeletion.add(index);
            stickerWrapper.classList.add('marked-for-delete');
            updateSelectedCount();
        }
    }
});

galleryEl.addEventListener('pointermove', (e) => {
    if (!isOrganizeMode || !isMouseDownForSelect) return;
    
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (el) {
        const stickerWrapper = el.closest('.sticker-wrapper');
        if (stickerWrapper) {
            const index = parseInt(stickerWrapper.dataset.index, 10);
            if (!isNaN(index) && !selectedForDeletion.has(index)) {
                selectedForDeletion.add(index);
                stickerWrapper.classList.add('marked-for-delete');
                updateSelectedCount();
            }
        }
    }
});

window.addEventListener('pointerup', () => {
    isMouseDownForSelect = false;
});

function confirmDelete() {
    if (selectedForDeletion.size === 0) {
        toggleOrganizeMode();
        return;
    }
    const isLoggedIn = !!getToken();
    openDialog({
        title: isLoggedIn ? '放入回收站' : '彻底删除',
        message: isLoggedIn
            ? `确定要将选中的 ${selectedForDeletion.size} 张贴纸放入回收站吗？（7 天内可复原）`
            : `当前处于本地游客模式，没有云端回收站。确定要永久删除这 ${selectedForDeletion.size} 张贴纸吗？该操作无法恢复。（提示：登录后可享受回收站找回功能）`,
        confirmText: isLoggedIn ? '放入回收站' : '彻底删除',
        danger: true,
        onConfirm: () => {
            closeDialog();
            selectedForDeletion.forEach(index => {
                const el = document.querySelector(`.sticker-wrapper[data-index="${index}"]`);
                if (el) el.classList.add('deleting');
            });
            
            setTimeout(() => {
                const sortedIndices = Array.from(selectedForDeletion).sort((a, b) => b - a);
                const deletedAt = Date.now();
                sortedIndices.forEach(index => {
                    const item = imagesData[index];
                    if (!item) return;
                    // 已登录：软删除，移入回收站并保留原分类与删除时间
                    // 游客模式：没有云端回收站，直接永久删除，不进 trashData
                    if (isLoggedIn) {
                        trashData.push({ src: item.src, category: item.category || DEFAULT_CATEGORY, deletedAt });
                    }
                    imagesData.splice(index, 1);
                });
                saveToStorage();
                toggleOrganizeMode(); 
                rerenderGallery(); 
                playSound('success');
                showToast(isLoggedIn ? '已放入回收站' : '已永久删除');
            }, 300);
        }
    });
}
