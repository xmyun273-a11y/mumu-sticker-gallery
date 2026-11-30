const Engine = Matter.Engine, Runner = Matter.Runner, Bodies = Matter.Bodies,
      Composite = Matter.Composite, Constraint = Matter.Constraint, Query = Matter.Query, Events = Matter.Events;
      
const engine = Engine.create();

engine.gravity.y = 0.25; 
engine.gravity.scale = 0.001;
engine.frictionAir = 0.08; 
engine.positionIterations = 12; 

const world = engine.world;
const galleryEl = document.getElementById('gallery');
const notebookContainer = document.getElementById('notebook-container');



let currentMode = 'exhibit'; 
let walls = [];
let stickers = []; 
let dragConstraint = null; 
let rubberBands = []; 
let globalRubberLength = window.innerWidth * 0.15;

const rangeExhibit = document.getElementById('range-exhibit-size');
const valExhibit = document.getElementById('val-exhibit-size');
const rangeRubber = document.getElementById('range-rubber-length');
const valRubber = document.getElementById('val-rubber-length');

// 动态计算顶部安全区（控制栏高度 + 30px 留白）
function updateSafeArea() {
    const header = document.querySelector('.header');
    if (!header) return;
    const headerHeight = header.offsetHeight;
    const safeTop = headerHeight + 30;
    document.documentElement.style.setProperty('--header-safe-top', `${safeTop}px`);

    // 强制让 gallery 的 padding-top 跟随控制栏高度变化
    if (galleryEl) {
        const collapsed = header.classList.contains('header-collapsed');
        galleryEl.style.paddingTop = collapsed ? '24px' : `${safeTop}px`;
    }
}
updateSafeArea();
window.addEventListener('load', () => {
    updateSafeArea();
    updateStickerSize();
});

function updateStickerSize() {
    const val = parseInt(rangeExhibit.value, 10);
    valExhibit.innerText = (val / 100).toFixed(2) + 'x'; 
    const scale = val / 100;
    
    let baseSize;
    const w = window.innerWidth;

    if (w <= 768) {
        const availableWidth = w - 20 - 16;
        baseSize = (availableWidth / 3) * 0.95;
    } else {
        baseSize = 270;
    }

    const safeTop = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-safe-top')) || 160;
    // 100 为底部安全区，取宽高可用空间的较小值，保证长条图也不穿顶部控制栏
    const availableHeight = Math.max(120, window.innerHeight - safeTop - 100);

    const finalSize = Math.min(baseSize, availableHeight) * scale;
    document.documentElement.style.setProperty('--sticker-exhibit-size', `${finalSize}px`);
}

rangeExhibit.addEventListener('input', updateStickerSize);

let aquariumResizeTimer = null;
// 记录上一次的视口尺寸，用于识别手机键盘弹起造成的高度变化
let lastWidth = window.innerWidth;
let lastHeight = window.innerHeight;
window.addEventListener('resize', () => {
    // 如果宽度未变，且高度变小（多半是手机键盘弹起），直接忽略
    if (window.innerWidth === lastWidth && window.innerHeight < lastHeight) {
        lastHeight = window.innerHeight;
        return;
    }
    lastWidth = window.innerWidth;
    lastHeight = window.innerHeight;

    updateSafeArea();
    updateStickerSize();
    createWalls();

    // 水族馆：只重算边界，不重建贴纸，避免移动端地址栏收缩导致的瞬移
    if (currentMode === 'aquarium') {
        clearTimeout(aquariumResizeTimer);
        aquariumResizeTimer = setTimeout(() => {
            if (currentMode === 'aquarium') aquariumBounds = getAquariumBounds();
        }, 150);
    }

    // 窗口尺寸变化后重算皮筋像素长度，并同步到已存在的约束
    const rubberVal = parseInt(rangeRubber.value, 10);
    globalRubberLength = (rubberVal / 100) * window.innerWidth;
    rubberBands.forEach(rb => { rb.constraint.length = globalRubberLength; });
});

setTimeout(updateStickerSize, 50);

rangeRubber.addEventListener('input', (e) => {
    const val = parseInt(e.target.value, 10);
    valRubber.innerText = val + '%';
    globalRubberLength = (val / 100) * window.innerWidth;
    rubberBands.forEach(rb => { rb.constraint.length = globalRubberLength; });
});
rangeRubber.dispatchEvent(new Event('input'));

function createWalls() {
    walls.forEach(w => Composite.remove(world, w));
    const w = window.innerWidth;
    const h = window.innerHeight;
    const opt = { isStatic: true, friction: 0.8, restitution: 0.8 }; 
    
    const bottomOffset = w <= 768 ? 90 : 0; 
    const bottomWallY = h + 25 - bottomOffset;

    walls = [
        Bodies.rectangle(-500, h / 2, 1000, h * 4, opt), 
        Bodies.rectangle(w + 500, h / 2, 1000, h * 4, opt),
        Bodies.rectangle(w / 2, bottomWallY, w * 4, 50, { ...opt, label: 'bottomWall' })
    ];
    Composite.add(world, walls);
}
createWalls();
