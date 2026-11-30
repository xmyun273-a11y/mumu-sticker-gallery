// ===== 手账笔记：信纸切换 / 暂存 / 保存 =====
// 花卉风格 key 兜底：优先取传入值，取不到就用配置里的第一个
function resolveFlowerKey(key) {
    if (key && FLOWER_STYLES[key]) return key;
    const keys = Object.keys(FLOWER_STYLES);
    return keys.length ? keys[0] : '';
}
// 解析信纸下拉框的值：default / floral-<风格key>
function parsePaperStyleValue(value) {
    const raw = value || 'default';
    if (raw.indexOf('floral-') === 0) return { paper: 'floral', flower: resolveFlowerKey(raw.slice(7)) };
    if (raw.indexOf('floral') === 0) return { paper: 'floral', flower: resolveFlowerKey('') };
    return { paper: 'default', flower: resolveFlowerKey('') };
}

// 当前选中的信纸值（保存笔记时读取）
let currentPaperValue = 'default';

function changePaperStyle(value) {
    const wrapper = document.getElementById('paper-wrapper');
    if (!wrapper) return;

    const parsed = parsePaperStyleValue(value);
    currentPaperValue = parsed.paper === 'floral' ? 'floral-' + parsed.flower : 'default';
    wrapper.className = 'paper-wrapper paper-' + parsed.paper;

    // 同步自定义下拉面板的按钮文字，并收起菜单
    updatePaperStyleButton();
    closePaperStyleMenu();

    if (parsed.paper === 'floral') {
        // 花绘描边：按选中的风格生成花卉
        generateFlowerGarden(parsed.flower);
    } else {
        // 其它信纸：清掉花卉
        const garden = document.getElementById('flower-garden');
        if (garden) garden.innerHTML = '';
    }

    // 设置面板开着时，切信纸要重新渲染成新花种的配置
    if (typeof renderModeSettings === 'function') {
        const manualOverlayEl = document.getElementById('manual-overlay');
        const settingsPane = document.getElementById('tip-pane-settings');
        if (manualOverlayEl && manualOverlayEl.classList.contains('show') &&
            settingsPane && settingsPane.classList.contains('active')) {
            renderModeSettings();
        }
    }
}

// ===== 自定义信纸下拉：按钮文字 / 展开收起 =====
function updatePaperStyleButton() {
    const label = document.getElementById('current-paper-name');
    if (!label) return;
    const parsed = parsePaperStyleValue(currentPaperValue);
    if (parsed.paper === 'floral') {
        const style = FLOWER_STYLES[parsed.flower];
        const clean = style && style.name
            ? String(style.name).replace(/^[^\u4e00-\u9fa5]+/, '')
            : parsed.flower;
        label.textContent = `样式(花卉：${clean})`;
    } else {
        label.textContent = '样式(基础)';
    }
}

function closePaperStyleMenu() {
    const dropdown = document.getElementById('paper-style-dropdown');
    if (dropdown) dropdown.classList.remove('show');
}

document.getElementById('paper-style-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    const dropdown = document.getElementById('paper-style-dropdown');
    if (dropdown) dropdown.classList.toggle('show');
});

// 点击菜单以外的区域时收起
document.addEventListener('click', (e) => {
    const dropdown = document.getElementById('paper-style-dropdown');
    if (dropdown && !dropdown.contains(e.target)) dropdown.classList.remove('show');
});

// ===== 手账专属：字体 =====
const NOTE_FONT_KEY = 'mumu_note_font';

// 字体选项：改为自定义下拉面板，不再用原生 select
const NOTE_FONT_OPTIONS = [
    { value: "'Segoe UI', system-ui, sans-serif", label: '字体(系统)' },
    { value: "'KaiTi', '楷体', serif", label: '字体(楷体)' },
    { value: "'SimSun', '宋体', serif", label: '字体(宋体)' }
];
let currentNoteFont = NOTE_FONT_OPTIONS[0].value;

function setNoteFont(font) {
    const paper = document.getElementById('notebook-paper');
    const titleInput = document.getElementById('notebook-title-input');
    if (paper) paper.style.fontFamily = font;
    if (titleInput) titleInput.style.fontFamily = font;
    Platform.storage.set(NOTE_FONT_KEY, font);
    currentNoteFont = font;
    updateFontButton();
}

function applySavedNoteStyle() {
    const font = Platform.storage.get(NOTE_FONT_KEY);
    if (font) {
        currentNoteFont = font;
        setNoteFontDom(font);
    }
    updateFontButton();
}

// 只改 DOM，不重复写存储
function setNoteFontDom(font) {
    const paper = document.getElementById('notebook-paper');
    const titleInput = document.getElementById('notebook-title-input');
    if (paper) paper.style.fontFamily = font;
    if (titleInput) titleInput.style.fontFamily = font;
}
applySavedNoteStyle();

// ===== 自定义字体下拉：按钮文字 / 展开收起 =====
function updateFontButton() {
    const label = document.getElementById('current-font-name');
    if (!label) return;
    const hit = NOTE_FONT_OPTIONS.find(opt => opt.value === currentNoteFont);
    label.textContent = hit ? hit.label : NOTE_FONT_OPTIONS[0].label;
}

function closeFontMenu() {
    const dropdown = document.getElementById('font-style-dropdown');
    if (dropdown) dropdown.classList.remove('show');
}

function renderFontMenu() {
    const menu = document.getElementById('font-style-menu');
    if (!menu) return;
    menu.innerHTML = '';
    NOTE_FONT_OPTIONS.forEach(opt => {
        const item = document.createElement('a');
        item.dataset.value = opt.value;
        item.textContent = opt.label;
        item.addEventListener('click', (e) => {
            e.stopPropagation();
            setNoteFont(opt.value);
            closeFontMenu();
        });
        menu.appendChild(item);
    });
    updateFontButton();
}
renderFontMenu();

document.getElementById('font-style-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    const dropdown = document.getElementById('font-style-dropdown');
    if (dropdown) dropdown.classList.toggle('show');
    closePaperStyleMenu(); // 两个下拉互斥
});

// 点击菜单以外的区域时收起
document.addEventListener('click', (e) => {
    const dropdown = document.getElementById('font-style-dropdown');
    if (dropdown && !dropdown.contains(e.target)) dropdown.classList.remove('show');
});

// ===== 花卉素材配置（新增花种只需加一行，并把文件放进 assets/flower-materials/文件夹名/） =====
let FLOWER_STYLES = {}; // 由 assets/flower-materials/styles.json 动态加载

// 读取花卉配置；失败时用默认玫瑰兜底，绝不让页面白屏
async function loadFlowerStyles() {
    const FALLBACK = { 'meigui': { name: '🌹 玫瑰花', flowers: ['flower1.png', 'flower2.png'], leaves: ['leaf1.png'] } };

    // 如果是直接双击打开（file://），浏览器会拦截 fetch，直接使用兜底数据
    if (window.location.protocol === 'file:') {
        console.warn('本地 file:// 协议下无法读取 JSON，已使用默认配置。请使用本地服务器运行。');
        FLOWER_STYLES = FALLBACK;
        renderStyleSelect();
        return;
    }

    try {
        // 请求同目录下的配置 JSON
        const res = await fetch('assets/flower-materials/styles.json');
        FLOWER_STYLES = res.ok ? await res.json() : FALLBACK;
    } catch (e) {
        FLOWER_STYLES = FALLBACK;
    }
    if (!FLOWER_STYLES || typeof FLOWER_STYLES !== 'object' || Array.isArray(FLOWER_STYLES)) {
        FLOWER_STYLES = FALLBACK;
    }
    // 兼容手改配置：缺字段/空数组的条目自动补全，坏条目直接丢弃
    for (let key in FLOWER_STYLES) {
        const item = FLOWER_STYLES[key];
        if (!item || typeof item !== 'object' || Array.isArray(item)) { delete FLOWER_STYLES[key]; continue; }
        if (!Array.isArray(item.flowers)) item.flowers = [];
        if (!Array.isArray(item.leaves)) item.leaves = [];
        if (!item.name) item.name = key;
    }
    if (!Object.keys(FLOWER_STYLES).length) {
        FLOWER_STYLES = FALLBACK;
    }

    renderStyleSelect();

    // 如果当前已经在花绘信纸下，配置到位后重新生成一次花朵
    const wrapper = document.getElementById('paper-wrapper');
    if (wrapper && wrapper.classList.contains('paper-floral')) {
        generateFlowerGarden(parsePaperStyleValue(currentPaperValue).flower);
    }
}

// 根据 FLOWER_STYLES 渲染自定义信纸下拉面板（file:// 兜底路径也会用到）
function renderStyleSelect() {
    const menu = document.getElementById('paper-style-menu');
    if (!menu) return;
    menu.innerHTML = '';

    const addItem = (value, text) => {
        const item = document.createElement('a');
        item.dataset.value = value;
        item.textContent = text;
        item.addEventListener('click', (e) => {
            e.stopPropagation();
            changePaperStyle(value);
        });
        menu.appendChild(item);
    };

    addItem('default', '样式(基础)');
    for (let key in FLOWER_STYLES) {
        addItem(`floral-${key}`, `样式(花卉：${String(FLOWER_STYLES[key].name).replace(/^[^\u4e00-\u9fa5]+/, '')})`);
    }

    // 配置里已无该风格时回到基础信纸
    if (currentPaperValue !== 'default' && !menu.querySelector('a[data-value="' + currentPaperValue + '"]')) {
        currentPaperValue = 'default';
    }
    updatePaperStyleButton();
    closePaperStyleMenu();
}

// 页面初始化时加载花卉配置（手账渲染流程会等待它完成）
const flowerStylesReady = loadFlowerStyles();

// ===== 花卉权重与密度：用户可在「模式设置」里调整 =====
const FLOWER_WEIGHT_DEFAULT = { branch: 3, vine: 6, bud: 6, flower: 9, petal: 6, leaf: 70 };
const FLOWER_DENSITY_DEFAULT = 100; // 百分比

// 开发者配置：针对不同花种的默认权重与密度（保证视觉饱满）
// 权重数值范围为 0-150，对应设置面板滑块的 0-100。
const FLOWER_STYLE_DEFAULTS = {
    'meigui': { weights: { branch: 3, vine: 6, bud: 6, flower: 9, petal: 6, leaf: 70 }, density: 100 },
    'mudan': { weights: { branch: 72, vine: 16, bud: 48, flower: 71, petal: 17, leaf: 15 }, density: 105 },
    'yujingx': { weights: { branch: 59, vine: 32, bud: 63, flower: 36, petal: 35, leaf: 19 }, density: 86 }
};

function getFlowerWeights(styleKey) {
    const v2Key = 'mumu_flower_weights_v2_' + styleKey; // 按花种存本地（权重范围 0-150）
    const oldKey = 'mumu_flower_weights_' + styleKey;   // 旧版键，仅用于一次性迁移
    const rawV2 = Platform.storage.get(v2Key);
    const rawOld = Platform.storage.get(oldKey);

    // 旧数据迁移：只在没有新数据时执行一次，迁移后删除旧键
    if (!rawV2 && rawOld) {
        try {
            const old = JSON.parse(rawOld);
            if (old && typeof old === 'object') {
                const migrated = {};
                Object.keys(FLOWER_WEIGHT_DEFAULT).forEach(k => {
                    const v = typeof old[k] === 'number' ? old[k] : FLOWER_WEIGHT_DEFAULT[k];
                    migrated[k] = Math.round(Math.max(0, Math.min(100, v)) * 1.5);
                });
                Platform.storage.set(v2Key, JSON.stringify(migrated));
                Platform.storage.remove(oldKey);
                return migrated;
            }
        } catch(e) {}
        // 旧数据损坏也直接清掉，避免每次读取都重复解析
        Platform.storage.remove(oldKey);
    }

    if (rawV2) {
        try {
            const raw = JSON.parse(rawV2);
            if (raw && typeof raw === 'object') {
                const merged = { ...FLOWER_WEIGHT_DEFAULT };
                Object.keys(merged).forEach(k => { if (typeof raw[k] === 'number') merged[k] = Math.max(0, Math.min(150, raw[k])); });
                return merged;
            }
        } catch(e) {}
    }
    // 如果没有用户自定义，读取开发者给该花种的默认值
    const styleDefaults = FLOWER_STYLE_DEFAULTS[styleKey];
    return styleDefaults && styleDefaults.weights ? { ...styleDefaults.weights } : { ...FLOWER_WEIGHT_DEFAULT };
}

function getFlowerDensity(styleKey) {
    const key = 'mumu_flower_density_' + styleKey;
    const v = parseFloat(Platform.storage.get(key) || '');
    if (Number.isFinite(v)) return Math.max(50, Math.min(150, v));
    const styleDefaults = FLOWER_STYLE_DEFAULTS[styleKey];
    return styleDefaults && styleDefaults.density ? styleDefaults.density : FLOWER_DENSITY_DEFAULT;
}

// ===== 素材尺寸：默认大小 + 随机幅度（单位 rem），按花种分组，可在「模式设置」里调整 =====
const FLOWER_SIZE_DEFAULTS = {
    'meigui': {
        branch: { base: 3.0, rand: 2.0 },
        vine:   { base: 2.5, rand: 1.5 },
        flower: { base: 2.8, rand: 1.2 },
        bud:    { base: 1.5, rand: 1.0 },
        leaf:   { base: 1.1, rand: 0.6 },
        petal:  { base: 0.8, rand: 0.6 }
    },
    'mudan': {
        branch: { base: 3.8, rand: 1.0 },
        vine:   { base: 1.3, rand: 0.4 },
        bud:    { base: 1.6, rand: 1.7 },
        flower: { base: 3.7, rand: 1.7 },
        petal:  { base: 1.3, rand: 0.7 },
        leaf:   { base: 1.3, rand: 0.5 }
    },
    'yujingx': {
        branch: { base: 3.5, rand: 1.0 },
        vine:   { base: 1.2, rand: 0.6 },
        bud:    { base: 2.4, rand: 1.3 },
        flower: { base: 3.0, rand: 1.6 },
        petal:  { base: 1.6, rand: 0.6 },
        leaf:   { base: 1.4, rand: 0.6 }
    }
};

function getFlowerSize(type, styleKey) {
    const styleSizes = FLOWER_SIZE_DEFAULTS[styleKey] || FLOWER_SIZE_DEFAULTS['meigui'];
    const def = styleSizes[type] || { base: 1.2, rand: 0.6 };
    let base = def.base;
    let rand = def.rand;
    try {
        // 用户自定义优先（按花种存本地，只覆盖大小，随机幅度沿用默认）
        const raw = JSON.parse(Platform.storage.get('mumu_flower_size_' + styleKey) || 'null');
        const custom = raw && raw[type];
        if (custom && typeof custom === 'object') {
            if (typeof custom.base === 'number') base = Math.max(0.3, Math.min(6, custom.base));
            if (typeof custom.rand === 'number') rand = Math.max(0, Math.min(4, custom.rand));
        }
    } catch(e) {}
    return { base, rand };
}

// ===== 花卉随机生长（图片素材，按风格加载） =====
function generateFlowerGarden(styleKey = 'meigui') {
    const garden = document.getElementById('flower-garden');
    if (!garden) return;
    garden.innerHTML = '';

    // 所有花朵先塞进 DocumentFragment，最后一次性插入，避免逐条触发布局计算
    const fragment = document.createDocumentFragment();

    // 按 key 读取配置并拼接完整路径（配置里没有该 key 时回落到第一个风格）
    const resolvedKey = resolveFlowerKey(styleKey);
    const currentStyle = FLOWER_STYLES[resolvedKey];
    if (!currentStyle) return;

    // 一次性提取 6 类素材的完整路径（单数 key 便于主循环里直接用 type 取池）
    const PATH_TYPES = {
        flower: 'flowers',
        leaf: 'leaves',
        bud: 'buds',
        branch: 'branches',
        vine: 'vines',
        petal: 'petals'
    };
    const pathMap = {};
    for (let type in PATH_TYPES) {
        pathMap[type] = (currentStyle[PATH_TYPES[type]] || [])
            .map(f => `assets/flower-materials/${resolvedKey}/${f}`);
    }
    const placedNodes = []; // 用于记录附近已生成的素材路径，防重叠
    const placedFlowers = []; // 已放置花朵的中心坐标，用于防止花朵重叠

    // 六类素材全部为空直接返回，避免后面从空数组里取到 undefined
    const availableTypes = Object.keys(pathMap).filter(t => pathMap[t].length > 0);
    if (availableTypes.length === 0) return;

    // 核心：每次生成前，从花卉库中随机抽取最多 7 朵，作为本次生成的专属素材池
    let selectedFlowers = [];
    if (pathMap.flower.length > 0) {
        const shuffled = [...pathMap.flower].sort(() => 0.5 - Math.random());
        selectedFlowers = shuffled.slice(0, 7); // 不足 7 张时自动全取，不会报错
    }

    // 按归一化权重抽取一个类型；空池降级在这里统一处理
    function pickType(edge) {
        const weights = getFlowerWeights(resolvedKey);
        const order = ['branch', 'vine', 'bud', 'flower', 'petal', 'leaf'];
        const total = order.reduce((sum, t) => sum + weights[t], 0);
        if (total <= 0) {
            return pathMap.leaf.length > 0 ? 'leaf' : availableTypes[0];
        }

        let r = Math.random() * total;
        for (let i = 0; i < order.length; i++) {
            const t = order[i];
            r -= weights[t];
            if (r <= 0) {
                // 该类型无素材时降级
                if (pathMap[t] && pathMap[t].length > 0) return t;
                return pathMap.leaf.length > 0 ? 'leaf' : availableTypes[0];
            }
        }
        return pathMap.leaf.length > 0 ? 'leaf' : availableTypes[0];
    }

    // 从一个类型池里随机取一个素材地址
    function pickSrc(type) {
        const pool = type === 'flower' && selectedFlowers.length > 0 ? selectedFlowers : pathMap[type];
        return pool[Math.floor(Math.random() * pool.length)];
    }

    // 内部函数：创建单个元素（type：flower / leaf / bud / branch / vine / petal）
    function createElement(imgSrc, x, y, type, edge) {
        const el = document.createElement('div');
        el.className = 'flower-el';

        // 尺寸：按类型读取「默认大小 + 随机幅度」
        const sizeConf = getFlowerSize(type, resolvedKey);
        const size = sizeConf.base + Math.random() * sizeConf.rand;

        el.style.width = `${size}rem`;
        el.style.height = `${size}rem`;
        el.style.left = `${x}%`;
        el.style.top = `${y}%`;
        el.style.transform = 'translate(-50%, -50%)';
        el.style.setProperty('--delay', `${Math.random() * 1.2}s`);

        // 旋转：花瓣随意飘落，花朵与花苞只做小幅倾斜，枝叶按边缘定向
        let rotate = 0;
        let scaleX = Math.random() > 0.5 ? 1 : -1;
        const scaleY = 1; // 强制不翻转：素材本身朝上，上下翻转会变成倒立

        if (type === 'petal') {
            rotate = Math.random() * 360;
        } else if (type === 'flower' || type === 'bud') {
            // 花朵与花苞：任何边缘都只允许 ±20° 轻微倾斜，绝不倒挂
            rotate = Math.random() * 40 - 20;
        } else if (type === 'leaf' || type === 'vine' || type === 'branch') {
            if (edge === 0) rotate = -30 + Math.random() * 20;        // 左边缘：朝右上
            else if (edge === 1) rotate = 30 - Math.random() * 20;     // 右边缘：朝左上
            else if (edge === 2) {
                // 顶边缘：向两侧自然伸展下垂，不再用 160° 大角度翻转
                rotate = Math.random() > 0.5
                    ? 30 + Math.random() * 30   // 向右下探
                    : -30 - Math.random() * 30; // 向左下探
            }
            else rotate = -10 + Math.random() * 20;                   // 底边缘：朝上
        } else {
            rotate = Math.random() * 20 - 10;
        }

        // 恢复质感：只给花朵加投影，叶子和花瓣不加，兼顾颜值与性能
        let shadowFilter = '';
        if (type === 'flower') {
            shadowFilter = 'filter: drop-shadow(1px 2px 4px rgba(0,0,0,0.12));';
        }
        el.innerHTML = `<img src="${imgSrc}" style="width:100%; height:100%; object-fit:contain; transform: rotate(${rotate}deg) scale(${scaleX}, ${scaleY}); ${shadowFilter}" alt="" onerror="this.parentNode.remove()">`;
        fragment.appendChild(el);
    }

    // 核心：沿着四条边生成藤蔓链条；步数随密度设置联动
    const densityRatio = getFlowerDensity(resolvedKey) / 100; // 0.5 ~ 1.5
    const steps = Math.round(22 * densityRatio);

    for (let edge = 0; edge < 4; edge++) {
        // 每条边随机留出一段 8% 的空白，避免花叶把框架围得太死
        const gapStart = Math.random() * 92;
        const gapEnd = gapStart + 8;

        for (let i = 0; i <= steps; i++) {
            const percent = (i / steps) * 100;

            if (percent >= gapStart && percent <= gapEnd) {
                continue; // 随机留白 8%
            }

            // 随机抖动，让线条不是笔直的
            const jitterX = (Math.random() - 0.5) * 6;
            const jitterY = (Math.random() - 0.5) * 6;

            let x = 0, y = 0;
            if (edge === 0) { x = 4 + jitterX; y = percent; } // 左（内收 4%）
            else if (edge === 1) { x = 96 + jitterX; y = percent; } // 右（内收 4%）
            else if (edge === 2) { x = percent; y = 0 + jitterY; } // 上
            else if (edge === 3) { x = percent; y = 100 + jitterY; } // 下

            // 对于顶部（edge === 2），因为要留白不挡按钮，我们强制减少花朵的概率，并且整体下移一点
            if (edge === 2) y += 2;

            // 按「模式设置」里的花叶比例抽类型
            let type = pickType(edge);
            // 花朵禁止重叠：与已有花朵中心距离小于 12% 时强制降级为叶子
            if (type === 'flower' && placedFlowers.some(f => Math.hypot(f.x - x, f.y - y) < 12)) {
                type = 'leaf';
            }
            const pool = type === 'flower' && selectedFlowers.length > 0 ? selectedFlowers : pathMap[type];
            let imgSrc = pool[Math.floor(Math.random() * pool.length)];

            // 防同名重叠：检查周围 5% 范围内是否已经有相同的素材
            let overlap = true;
            let attempts = 0;
            while (overlap && attempts < 5) {
                overlap = false;
                for (let p of placedNodes) {
                    if (p.src === imgSrc && Math.abs(p.x - x) < 5 && Math.abs(p.y - y) < 5) {
                        overlap = true;
                        // 冲突了，重新随机抽一个
                        imgSrc = pool[Math.floor(Math.random() * pool.length)];
                        break;
                    }
                }
                attempts++;
            }

            placedNodes.push({ src: imgSrc, x, y });

            // 在主干节点上生成一个主元素
            createElement(imgSrc, x, y, type, edge);
            if (type === 'flower') placedFlowers.push({ x, y });

            // 丛生：叶子节点按密度概率额外补 2-3 片，素材优先从 leaf / vine / petal 里抽
            if (type === 'leaf' && Math.random() < Math.min(1, 0.7 * densityRatio)) {
                const clusterTypes = ['leaf', 'vine', 'petal'].filter(t => pathMap[t].length > 0);
                if (clusterTypes.length > 0) {
                    const clusterCount = 2 + (Math.random() > 0.5 ? 1 : 0); // 每次必生 2-3 片
                    for (let c = 0; c < clusterCount; c++) {
                        const clusterType = clusterTypes[Math.floor(Math.random() * clusterTypes.length)];
                        const extraLeafSrc = pathMap[clusterType][Math.floor(Math.random() * pathMap[clusterType].length)];
                        // 偏移收紧到 ±5%，紧凑成簇，消除落叶感
                        const clusterX = x + (Math.random() - 0.5) * 10;
                        const clusterY = y + (Math.random() - 0.5) * 10;
                        createElement(extraLeafSrc, clusterX, clusterY, clusterType, edge);
                    }
                }
            }

            // 陪衬：基础概率 20%（100% 密度时），随密度缩放
            if (Math.random() < Math.min(1, 0.2 * densityRatio)) {
                let extraType = pickType(edge);
                const offsetX = x + (Math.random() - 0.5) * 8;
                const offsetY = y + (Math.random() - 0.5) * 8;
                // 花朵禁止重叠：陪衬花朵同样避让已有的花朵，强制降级为叶子
                if (extraType === 'flower' && placedFlowers.some(f => Math.hypot(f.x - offsetX, f.y - offsetY) < 12)) {
                    extraType = 'leaf';
                }
                const extraSrc = pickSrc(extraType);
                createElement(extraSrc, offsetX, offsetY, extraType, edge);
                if (extraType === 'flower') placedFlowers.push({ x: offsetX, y: offsetY });
            }
        }
    }

    // 一次性把碎片塞进页面，避免生成过程中的连续重排
    garden.appendChild(fragment);
}

// 花卉容器在 contenteditable 内部，用 data-empty 单独维护占位符
const notebookPaper = document.getElementById('notebook-paper');
function syncPaperPlaceholder() {
    const hasContent = Array.from(notebookPaper.childNodes).some(node => {
        if (node.nodeType === 3) return node.textContent.trim() !== '';
        if (node.nodeType === 1) return node.id !== 'flower-garden';
        return false;
    });
    notebookPaper.dataset.empty = hasContent ? 'false' : 'true';
}
notebookPaper.addEventListener('input', syncPaperPlaceholder);
syncPaperPlaceholder();

// ===== 专注模式：用 visualViewport 判断键盘弹起（不依赖 focus/blur） =====
if (window.visualViewport) {
    const viewport = window.visualViewport;
    const initialHeight = viewport.height;

    viewport.addEventListener('resize', () => {
        // 如果可视高度骤降超过 150px，判定为键盘弹起
        if (initialHeight - viewport.height > 150) {
            document.body.classList.add('keyboard-open');
        } else {
            document.body.classList.remove('keyboard-open');
        }
    });
}

// ===== 兜底：点击非输入区域时主动收起键盘（不操作 keyboard-open，交给 visualViewport 判断） =====
document.addEventListener('pointerdown', (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;

    // 点击目标是 input，或者可编辑区域（含其子节点），保持键盘
    const isInput = target.closest('input, [contenteditable="true"]');
    if (isInput) return;

    // 主动失焦，让系统收起键盘
    if (document.activeElement && document.activeElement.blur) {
        document.activeElement.blur();
    }
});


// ===== 暂存（草稿）与本地缓存检测 =====
const DRAFT_STORAGE_KEY = 'mumu_note_draft_v2';
const CACHE_FLAG_KEY = 'mumu_cache_flag';
// 记录「用户确实存过数据」，用来区分「缓存被清空」和「本来就是空的」
const CACHE_DATA_KEY = 'mumu_cache_had_data';

function hasAnyLocalData() {
    return !!(Platform.storage.get(TOKEN_KEY) ||
              Platform.storage.get(NOTES_STORAGE_KEY) ||
              Platform.storage.get(DRAFT_STORAGE_KEY) ||
              Platform.storage.get(STORAGE_KEY));
}

function markLocalData() {
    Platform.storage.set(CACHE_FLAG_KEY, 'active');
    if (hasAnyLocalData()) Platform.storage.set(CACHE_DATA_KEY, 'active');
}

function collectStickersData() {
    return Array.from(document.querySelectorAll('.note-sticker-wrapper')).map(el => ({
        src: el.querySelector('img').src,
        left: parseFloat(el.style.left),
        top: parseFloat(el.style.top),
        zIndex: el.style.zIndex,
        scale: parseFloat(el.dataset.scale || '1'),
        rotate: parseFloat(el.dataset.rotate || '0')
    }));
}

function saveDraft() {
    const titleInput = document.getElementById('notebook-title-input');
    const title = titleInput ? titleInput.value.trim() : '';
    const html = notebookPaper.innerHTML.trim();
    const hasText = notebookPaper.innerText.trim() !== '';
    const stickersData = collectStickersData();

    if (!title && !hasText && stickersData.length === 0) {
        showToast('草稿是空的，不需要暂存哦');
        return;
    }

    const data = {
        title,
        html,
        paperStyle: currentPaperValue,
        fontFamily: currentNoteFont,
        stickers: stickersData, // 只存贴纸的图片地址与位置，不存物理画布数据
        editingNoteId: editingNoteId,
        updatedAt: Date.now()
    };
    Platform.storage.set(DRAFT_STORAGE_KEY, JSON.stringify(data));
    markLocalData();
    showToast('草稿已暂存 💾');
}

// 进入手账模式时恢复暂存内容（编辑器已有内容时跳过，避免覆盖正在写的内容）
function loadDraft() {
    let draft = null;
    try {
        draft = JSON.parse(Platform.storage.get(DRAFT_STORAGE_KEY) || 'null');
    } catch (e) {
        draft = null;
    }
    if (!draft) return false;

    const titleInput = document.getElementById('notebook-title-input');
    if ((titleInput && titleInput.value.trim()) || notebookPaper.innerText.trim()) return false;

    if (titleInput) titleInput.value = draft.title || '';
    notebookPaper.innerHTML = draft.html || '';
    syncPaperPlaceholder();

    // 恢复信纸样式
    if (draft.paperStyle) changePaperStyle(draft.paperStyle);

    // 恢复字体（setNoteFont 会同时写到输入框、正文和本地存储）
    if (draft.fontFamily) setNoteFont(draft.fontFamily);

    editingNoteId = draft.editingNoteId || null;

    const layer = document.getElementById('note-sticker-layer');
    layer.innerHTML = '';
    (draft.stickers || []).forEach(s => {
        layer.appendChild(createStickerElement(s.src, s.left, s.top, s.zIndex, s.scale || 1, s.rotate || 0));
    });
    return true;
}

// 缓存被清空检测：只有「确实存过数据」又「全没了」才提醒，绝不会每次刷新都弹
function checkCacheCleared() {
    if (!Platform.storage.get(CACHE_FLAG_KEY)) {
        markLocalData(); // 第一次来，只打标记
        return;
    }
    if (!Platform.storage.get(CACHE_DATA_KEY)) {
        if (hasAnyLocalData()) Platform.storage.set(CACHE_DATA_KEY, 'active');
        return;
    }
    if (hasAnyLocalData()) return; // 数据都在，正常

    // 曾经有数据、现在账号/笔记/草稿/贴纸全空 → 判定为缓存被清
    Platform.storage.remove(CACHE_DATA_KEY);
    setTimeout(() => {
        openDialog({
            title: '⚠️ 数据丢失提醒',
            message: '检测到您的本地数据（账号、便签或草稿）可能被清空。这通常是因为浏览器开启了“关闭时自动清理缓存”或使用了无痕模式。建议关闭该功能以防数据丢失。',
            confirmText: '我知道了',
            onConfirm: () => { closeDialog(); }
        });
    }, 1500);
}

// ===== 笔记保存与书架 =====
const NOTES_STORAGE_KEY = 'mumu_saved_notes_v2';
let savedNotes = [];
let editingNoteId = null; // 非空表示正在编辑书架里的旧笔记

try {
    const raw = JSON.parse(Platform.storage.get(NOTES_STORAGE_KEY) || '[]');
    savedNotes = Array.isArray(raw) ? raw : [];
} catch (e) {
    savedNotes = [];
}

function saveNote() {
    // 获取所有贴纸的数据
    const stickerElements = document.querySelectorAll('.note-sticker-wrapper');
    const stickersData = Array.from(stickerElements).map(el => ({
        src: el.querySelector('img').src,
        left: parseFloat(el.style.left),
        top: parseFloat(el.style.top),
        zIndex: el.style.zIndex,
        scale: parseFloat(el.dataset.scale || '1'),
        rotate: parseFloat(el.dataset.rotate || '0')
    }));

    // 标题、正文、贴纸三者任一存在即可保存
    const titleInput = document.getElementById('notebook-title-input');
    const title = titleInput ? titleInput.value.trim() : '';
    const hasText = notebookPaper.innerText.trim() !== '';
    const hasStickers = stickersData.length > 0;
    if (!title && !hasText && !hasStickers) {
        showToast('便签还是空的，先写点什么吧');
        return;
    }

    const wrapper = document.getElementById('paper-wrapper');
    const paperStyle = (wrapper.className.match(/paper-(default|floral)/) || [])[1] || 'default';
    const flowerStyle = parsePaperStyleValue(currentPaperValue).flower;

    // 编辑旧笔记时原地更新，否则新增一条
    if (editingNoteId) {
        const idx = savedNotes.findIndex(n => n.id === editingNoteId);
        if (idx >= 0) savedNotes.splice(idx, 1);
    }
    const record = {
        id: editingNoteId || Date.now(),
        title,
        html: notebookPaper.innerHTML.trim(),
        paperStyle,
        flowerStyle,
        stickers: stickersData, // 贴纸数据
        updatedAt: Date.now()
    };
    savedNotes.unshift(record);
    Platform.storage.set(NOTES_STORAGE_KEY, JSON.stringify(savedNotes));
    Platform.storage.remove(DRAFT_STORAGE_KEY); // 正式保存后清掉暂存，避免恢复出旧内容
    markLocalData(); // 有正式笔记了，标记本地确实存过数据
    editingNoteId = null;

    showToast('便签已收进便签本 📚');

    // 清空当前编辑状态，准备下一篇（留在笔记模式，不合上书本）
    if (titleInput) titleInput.value = '';
    notebookPaper.innerHTML = '';
    syncPaperPlaceholder();
    document.getElementById('note-sticker-layer').innerHTML = '';

    // 稍作延迟后，如果当前是花绘信纸，重新生成一遍花朵
    const paperWrapper = document.getElementById('paper-wrapper');
    if (paperWrapper.classList.contains('paper-floral')) {
        generateFlowerGarden(parsePaperStyleValue(currentPaperValue).flower);
    }
}

let currentShelfIndex = 0;
let shelfNotesData = [];
let shelfSwipeMoved = false; // 滑动后抑制随后的 click，避免翻页被还原

function renderNoteShelf() {
    const container = document.getElementById('shelf-container');
    if (!container) return;
    container.innerHTML = '';

    if (!savedNotes.length) {
        container.innerHTML = '<div class="shelf-empty">便签本还是空的，去写一张便签吧 ✍️</div>';
        return;
    }

    currentShelfIndex = 0; // 每次打开重置
    savedNotes.forEach((note, index) => {
        const card = document.createElement('div');
        card.className = 'shelf-note';
        card.dataset.index = index;
        const title = (note.title || '').trim() || '无标题便签';
        const date = new Date(note.updatedAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });

        card.innerHTML = `
            <div class="shelf-header">
                <div class="shelf-note-title">${title}</div>
                <div class="shelf-note-meta">${note.paperStyle === 'floral' ? '花绘' : '基础'}</div>
            </div>
            <div class="shelf-content">
                ${note.html ? note.html.replace(/<[^>]+>/g, '').substring(0, 40) + '...' : '空白便签'}
            </div>
            <div class="shelf-note-date">${date}</div>
            <button class="delete-note-btn" onclick="deleteNote(event, ${note.id})">🗑️</button>
        `;

        // 点击卡片逻辑
        card.onclick = (e) => {
            if (e.target.closest('.delete-note-btn')) return;
            if (shelfSwipeMoved) return; // 刚滑动过，不当作点击
            if (currentShelfIndex === index) {
                openNoteFromShelf(note.id); // 当前卡片，直接打开
            } else {
                currentShelfIndex = index; // 不是当前卡片，设为当前
                updateShelfLayout();
            }
        };
        container.appendChild(card);
    });

    updateShelfLayout();
    bindShelfScroll();
}

function updateShelfLayout() {
    const cards = document.querySelectorAll('.shelf-note');
    cards.forEach((card, index) => {
        card.className = 'shelf-note'; // 重置类名
        if (index < currentShelfIndex) {
            // 翻上去的
            card.classList.add('gone');
            card.style.transform = ''; // 交给 CSS 的 .gone 位移，避免残留内联位移
        } else if (index === currentShelfIndex) {
            // 激活的
            card.classList.add('active');
            card.style.transform = ''; // 交给 CSS 的 .active 归位
            card.style.zIndex = 100;
        } else {
            // 后面的（2-9）
            card.classList.add('behind');
            const offset = index - currentShelfIndex;
            // 调整叠加深度，从 45 改为 38，露出部分刚刚好可以放下缩小的标题
            const translateY = offset * 38;
            card.style.transform = `translateY(${translateY}px) scale(1)`;
            card.style.zIndex = 100 - offset;
        }
    });
}

// 按住按钮连续翻页逻辑
let holdTimer = null;
function startHoldScroll(direction) {
    if (holdTimer) clearInterval(holdTimer);
    holdTimer = setInterval(() => {
        if (direction > 0 && currentShelfIndex < savedNotes.length - 1) {
            currentShelfIndex++; updateShelfLayout();
        } else if (direction < 0 && currentShelfIndex > 0) {
            currentShelfIndex--; updateShelfLayout();
        }
    }, 300);
}
function stopHoldScroll() {
    if (holdTimer) clearInterval(holdTimer);
    holdTimer = null;
}

let startY = 0;
function bindShelfScroll() {
    const container = document.getElementById('shelf-container');
    if (!container) return;

    // 鼠标滚轮
    container.onwheel = (e) => {
        e.preventDefault();
        if (e.deltaY > 0) {
            // 向上滚，看下一个
            if (currentShelfIndex < savedNotes.length - 1) {
                currentShelfIndex++;
                updateShelfLayout();
            }
        } else {
            // 向下滚，看上一个
            if (currentShelfIndex > 0) {
                currentShelfIndex--;
                updateShelfLayout();
            }
        }
    };

    // 触摸/拖拽
    container.onpointerdown = (e) => {
        if (e.target.closest('.delete-note-btn')) return;
        startY = e.clientY;
    };
    container.onpointerup = (e) => {
        if (e.target.closest('.delete-note-btn')) return;
        const deltaY = e.clientY - startY;
        if (Math.abs(deltaY) > 30) {
            shelfSwipeMoved = true;
            setTimeout(() => { shelfSwipeMoved = false; }, 0);
            if (deltaY < 0 && currentShelfIndex < savedNotes.length - 1) {
                currentShelfIndex++; // 往上滑，看下一篇
            } else if (deltaY > 0 && currentShelfIndex > 0) {
                currentShelfIndex--; // 往下滑，看上一篇
            }
            updateShelfLayout();
        }
    };
}

function deleteNote(e, id) {
    e.stopPropagation();
    openDialog({
        title: '删除便签',
        message: '确定将这张便签移入回收站吗？',
        confirmText: '移入回收站',
        danger: true,
        onConfirm: () => {
            closeDialog();
            const noteIndex = savedNotes.findIndex(n => n.id === id);
            if (noteIndex === -1) return;
            const note = savedNotes[noteIndex];

            // 将便签内容包装成虚拟贴纸存入回收站（src: 'note' 作为便签标记）
            trashData.push({
                src: 'note', // 标记这是一个便签，不是贴纸图片
                title: note.title || '无标题便签',
                html: note.html, // 存一下内容，方便以后扩展
                category: '便签',
                deletedAt: Date.now()
            });

            savedNotes.splice(noteIndex, 1);
            Platform.storage.set(NOTES_STORAGE_KEY, JSON.stringify(savedNotes));
            saveToStorage(); // 触发回收站同步

            renderNoteShelf();
            showToast('便签已移入回收站');
        }
    });
}

function openNoteShelf() {
    renderNoteShelf();
    document.getElementById('note-shelf-overlay').classList.add('show');
}

function closeNoteShelf() {
    stopHoldScroll();
    document.getElementById('note-shelf-overlay').classList.remove('show');
}

// 点击卡片：把内容与信纸样式塞回笔记本并打开
async function openNoteFromShelf(id) {
    const note = savedNotes.find(n => n.id === id);
    if (!note) return;

    closeNoteShelf();

    // 等花卉配置就绪，才能正确还原信纸风格
    await flowerStylesReady;
    const flowerKey = resolveFlowerKey(note.flowerStyle);
    // 旧版本笔记里的 vintage 已下线，统一回到基础信纸
    changePaperStyle(note.paperStyle === 'floral' ? 'floral-' + flowerKey : 'default');
    document.getElementById('notebook-title-input').value = note.title || '';
    notebookPaper.innerHTML = note.html;
    syncPaperPlaceholder();

    // 还原贴纸
    const layer = document.getElementById('note-sticker-layer');
    layer.innerHTML = '';
    if (note.stickers && Array.isArray(note.stickers)) {
        note.stickers.forEach(s => {
            const el = createStickerElement(s.src, s.left, s.top, s.zIndex, s.scale || 1, s.rotate || 0);
            layer.appendChild(el);
        });
    }

    editingNoteId = note.id;
    if (currentMode !== 'notebook') switchMode('notebook');
}

// ===== 便签贴纸：面板 / 拖出 / 拖拽 =====
let currentStickerTab = 'user'; // 当前选中的侧边栏 Tab

function renderStickerPanel() {
    const grid = document.getElementById('sticker-panel-grid');
    if (!grid) return;
    grid.innerHTML = '';
    // 花卉页要按分组纵向排列，不能沿用「自己」页的三列网格
    grid.style.display = currentStickerTab === 'user' ? '' : 'block';

    if (currentStickerTab === 'user') {
        // 渲染用户自己的贴纸
        getVisibleEntries().forEach(({ item }) => {
            const img = document.createElement('img');
            img.src = item.src;
            img.addEventListener('click', (e) => {
                e.preventDefault(); e.stopPropagation();
                if (Date.now() - Number(img.dataset.dragEndAt || 0) < 500) return;
                insertStickerToPaperCenter(item.src);
                document.getElementById('notebook-sticker-panel').classList.remove('show');
            });
            img.addEventListener('pointerdown', (e) => {
                startDragFromPanel(e, item.src);
            });
            grid.appendChild(img);
        });
    } else {
        // 渲染系统花卉素材
        for (let key in FLOWER_STYLES) {
            const styleData = FLOWER_STYLES[key];
            const allFlowers = [].concat(
                styleData.flowers || [],
                styleData.leaves || [],
                styleData.buds || [],
                styleData.branches || [],
                styleData.vines || [],
                styleData.petals || []
            );
            if (allFlowers.length === 0) continue;

            const groupDiv = document.createElement('div');
            groupDiv.className = 'sticker-flower-group';

            // 左上角名字
            const titleDiv = document.createElement('div');
            titleDiv.className = 'sticker-flower-title';
            titleDiv.innerText = styleData.name.replace(/^[^\u4e00-\u9fa5]+/, ''); // 过滤掉 emoji，只留文字
            groupDiv.appendChild(titleDiv);

            // 花卉图片网格
            const flowerGrid = document.createElement('div');
            flowerGrid.className = 'sticker-panel-grid'; // 复用原网格样式

            allFlowers.forEach(file => {
                const src = `assets/flower-materials/${key}/${file}`;
                const img = document.createElement('img');
                img.src = src;
                img.addEventListener('click', (e) => {
                    e.preventDefault(); e.stopPropagation();
                    if (Date.now() - Number(img.dataset.dragEndAt || 0) < 500) return;
                    insertStickerToPaperCenter(src);
                    document.getElementById('notebook-sticker-panel').classList.remove('show');
                });
                img.addEventListener('pointerdown', (e) => {
                    startDragFromPanel(e, src);
                });
                flowerGrid.appendChild(img);
            });

            groupDiv.appendChild(flowerGrid);

            // 淡淡的射线分割（除了最后一个）
            if (key !== Object.keys(FLOWER_STYLES).pop()) {
                const sep = document.createElement('div');
                sep.className = 'sticker-flower-sep';
                groupDiv.appendChild(sep);
            }

            grid.appendChild(groupDiv);
        }
    }
}

// 绑定侧边栏切换事件
document.addEventListener('DOMContentLoaded', () => {
    const tabs = document.querySelectorAll('.sidebar-tab');
    tabs.forEach(tab => {
        tab.addEventListener('click', (e) => {
            e.stopPropagation();
            tabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            currentStickerTab = tab.dataset.tab;
            renderStickerPanel(); // 重新渲染
        });
    });
});

// 按 dataset 里的缩放/旋转刷新外层的 transform
function applyStickerTransform(wrapper) {
    const s = parseFloat(wrapper.dataset.scale || '1');
    const r = parseFloat(wrapper.dataset.rotate || '0');
    wrapper.style.transform = `scale(${s}) rotate(${r}deg)`;
}

// 创建一张便签贴纸（外层容器 + 图片 + 删除按钮）
function createStickerElement(src, left, top, zIndex, scale = 1, rotate = 0, autoSelect = false) {
    const wrapper = document.createElement('div');
    wrapper.className = 'note-sticker-wrapper';
    wrapper.style.left = `${left}px`;
    wrapper.style.top = `${top}px`;
    wrapper.style.zIndex = zIndex || Date.now();
    // 缩放/旋转落到 dataset，方便手势和滚轮统一读写
    wrapper.dataset.scale = scale;
    wrapper.dataset.rotate = rotate;
    wrapper.style.transform = `scale(${scale}) rotate(${rotate}deg)`;

    const img = document.createElement('img');
    img.src = src;

    const delBtn = document.createElement('div');
    delBtn.className = 'sticker-del-btn';
    delBtn.innerHTML = '×';
    delBtn.onclick = (e) => {
        e.stopPropagation();
        wrapper.remove();
    };

    wrapper.appendChild(img);
    wrapper.appendChild(delBtn);
    bindNoteStickerDrag(wrapper); // 双击选中绑定在 wrapper 上

    // 新建的贴纸默认选中，方便直接拖动
    if (autoSelect) {
        clearStickerSelection();
        wrapper.classList.add('selected');
    }
    return wrapper;
}

// 点击面板贴纸：直接插入到纸张正中央（带弹入动画 + 音效）
function insertStickerToPaperCenter(src) {
    // 手账模式：转交给手账页，绝不写入便签 DOM
    if (window.isHandbookStickerMode) {
        if (window.HandbookManager) window.HandbookManager.addStickerFromLibrary(src);
        if (typeof closeStickerPanel === 'function') closeStickerPanel();
        return;
    }
    const layer = document.getElementById('note-sticker-layer');
    const paper = document.getElementById('paper-wrapper');
    if (!layer || !paper) return;

    const paperRect = paper.getBoundingClientRect();
    // 贴纸坐标现在相对纸张，直接用纸张尺寸算中心，不用减纸张偏移
    const centerX = paperRect.width / 2 - 50;
    const centerY = paperRect.height / 2 - 50;

    // 生成贴纸（宽度默认100，centerX/centerY 已减去 50 偏移），缩放/旋转显式给初值
    const wrapper = createStickerElement(src, centerX, centerY, Date.now(), 1, 0, true);

    // 弹入动画交给 CSS 类，避免和持久化的 transform 冲突
    wrapper.classList.add('sticker-pop-in');
    wrapper.addEventListener('animationend', () => {
        wrapper.classList.remove('sticker-pop-in');
    }, { once: true });

    layer.appendChild(wrapper);

    // 播放音效反馈
    playSound('pop');
}

// 从面板按住拖出贴纸：超过 10px 才算拖拽，松开处落贴纸，幽灵跟随手指
function startDragFromPanel(e, src) {
    // 手账模式禁用“拖出面板”，只保留点击插入
    if (window.isHandbookStickerMode) {
        e.preventDefault();
        e.stopPropagation();
        return;
    }
    const imgEl = e.currentTarget; // 记录来源图片，用于过滤拖拽结束后误触发的 click
    const startX = e.clientX;
    const startY = e.clientY;
    let isDragging = false;
    let decided = false;   // 是否已完成方向判定
    let ghost = null;

    // 统一解绑，避免手势结束后残留监听
    const unbind = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
    };

    const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;

        // 首次超过 8px 时判定方向：纵向优先让给面板原生滚动
        if (!decided) {
            if (Math.hypot(dx, dy) <= 8) return;
            decided = true;
            const isDraggingOut = Math.abs(dx) > Math.abs(dy);
            if (!isDraggingOut) {
                // 借用 500ms 防误触：滑动结束后浏览器顺带的 click 不再插入贴纸
                if (imgEl) imgEl.dataset.dragEndAt = Date.now();
                unbind(); // 放手让浏览器接管纵向滑动
                return;
            }
            ev.preventDefault();
            isDragging = true;
            ghost = document.createElement('img');
            ghost.src = src;
            ghost.style.cssText = `
                position: fixed; left: ${ev.clientX}px; top: ${ev.clientY}px;
                width: 100px; height: 100px; object-fit: contain;
                transform: translate(-50%, -50%);
                pointer-events: none; z-index: 9999; opacity: 0.85;
                filter: drop-shadow(0 10px 15px rgba(0,0,0,0.2));
            `;
            document.body.appendChild(ghost);
        }

        if (isDragging && ghost) {
            ev.preventDefault();
            ghost.style.left = `${ev.clientX}px`;
            ghost.style.top = `${ev.clientY}px`;
        }
    };

    const onUp = (ev) => {
        unbind();

        if (isDragging) {
            if (ghost) ghost.remove();
            ghost = null;
            isDragging = false;

            // 生成正式贴纸到当前落点（换算成相对纸张的坐标）
            const layer = document.getElementById('note-sticker-layer');
            const paper = document.getElementById('paper-wrapper');
            if (layer && paper) {
                const paperRect = paper.getBoundingClientRect();
                const x = ev.clientX - paperRect.left - 50;
                const y = ev.clientY - paperRect.top - 50;
                const wrapper = createStickerElement(src, x, y, Date.now(), 1, 0, true);
                layer.appendChild(wrapper);
                playSound('pop');
            }
            // 拖出后关闭面板
            document.getElementById('notebook-sticker-panel').classList.remove('show');

            // 标记拖拽结束时间，让紧随其后的 click 不再重复插入
            if (imgEl) imgEl.dataset.dragEndAt = Date.now();
        }
    };

    // pointermove 需要非 passive 才能 preventDefault
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
}

// ===== 贴纸选中：双击切换，全局只允许一个 =====
function clearStickerSelection() {
    document.querySelectorAll('.note-sticker-wrapper.selected').forEach(el => el.classList.remove('selected'));
}

// 贴纸自身的绑定只剩「双击切换选中」，拖拽/缩放/旋转全部交给全局手势
function bindNoteStickerDrag(wrapper) {
    wrapper.ondblclick = (e) => {
        e.stopPropagation();
        const wasSelected = wrapper.classList.contains('selected');
        clearStickerSelection();
        if (!wasSelected) {
            wrapper.classList.add('selected');
            wrapper.style.zIndex = Date.now(); // 选中即置顶
        }
        playSound('click');
    };
}

// ===== 全局贴纸手势：有选中贴纸时，纸张任意位置都能拖动/缩放/旋转它 =====
const stickerPointers = new Map(); // pointerId → {x, y}
let stickerGestureBase = null;     // 双指基准
let stickerDrag = null;            // 单指拖拽状态

document.addEventListener('pointerdown', (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;
    // 删除按钮只负责删除，不参与拖拽
    if (target.closest('.sticker-del-btn')) return;
    // 只在纸张区域内响应；工具栏、输入框等控件不触发拖拽
    if (!target.closest('#paper-wrapper')) return;
    if (target.closest('input, select, button, textarea')) return;

    const pressedSticker = target.closest('.note-sticker-wrapper');
    // 未选中的贴纸不响应拖动/缩放，防止误触（双击才会选中）
    if (pressedSticker && !pressedSticker.classList.contains('selected')) return;

    // 按在贴纸上就用那张；按在纸张空白处则用当前选中的那张
    const sticker = pressedSticker || document.querySelector('.note-sticker-wrapper.selected');

    stickerPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // 两指按下：记录初始距离与角度
    if (stickerPointers.size === 2) {
        if (!sticker) return;
        stickerDrag = null;
        const [p1, p2] = Array.from(stickerPointers.values());
        stickerGestureBase = {
            target: sticker,
            dist: Math.hypot(p2.x - p1.x, p2.y - p1.y),
            angle: Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180 / Math.PI,
            scale: parseFloat(sticker.dataset.scale || '1'),
            rotate: parseFloat(sticker.dataset.rotate || '0')
        };
        return;
    }
    if (stickerPointers.size > 2 || !sticker) return;

    // 单指：记录起点（坐标相对纸张）
    const rect = sticker.getBoundingClientRect();
    const paperEl = document.getElementById('paper-wrapper');
    const paperRect = paperEl ? paperEl.getBoundingClientRect() : { left: 0, top: 0 };
    stickerDrag = {
        target: sticker,
        startX: e.clientX,
        startY: e.clientY,
        initialLeft: parseFloat(sticker.style.left) || (rect.left - paperRect.left),
        initialTop: parseFloat(sticker.style.top) || (rect.top - paperRect.top),
        pressedSticker: !!pressedSticker, // 是否按在贴纸上，用于区分「点空白取消选中」
        moved: false
    };
    sticker.style.zIndex = Date.now(); // 置顶
    document.body.classList.add('dragging-sticker'); // 拖拽期间锁住纸张滚动
});

document.addEventListener('pointermove', (e) => {
    if (stickerPointers.has(e.pointerId)) {
        stickerPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // 双指：按距离比例缩放、按角度差旋转
    if (stickerPointers.size === 2 && stickerGestureBase) {
        e.preventDefault();
        const [p1, p2] = Array.from(stickerPointers.values());
        const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180 / Math.PI;
        const target = stickerGestureBase.target;

        const ratio = stickerGestureBase.dist > 0 ? dist / stickerGestureBase.dist : 1;
        target.dataset.scale = Math.min(3, Math.max(0.3, stickerGestureBase.scale * ratio));
        target.dataset.rotate = stickerGestureBase.rotate + (angle - stickerGestureBase.angle);
        applyStickerTransform(target);
        return;
    }

    // 单指：拖拽（不做边界夹取，允许拖出纸张）
    if (stickerDrag && stickerPointers.size === 1) {
        e.preventDefault(); // 阻止浏览器把手势判成滚动
        const dx = e.clientX - stickerDrag.startX;
        const dy = e.clientY - stickerDrag.startY;
        if (Math.hypot(dx, dy) > 3) stickerDrag.moved = true;
        stickerDrag.target.style.left = (stickerDrag.initialLeft + dx) + 'px';
        stickerDrag.target.style.top = (stickerDrag.initialTop + dy) + 'px';
    }
}, { passive: false });

const onStickerPointerUp = (e) => {
    stickerPointers.delete(e.pointerId);
    if (stickerPointers.size < 2) stickerGestureBase = null;
    // pointercancel 一定恢复滚动，防止手势被系统掐断后类名残留
    if (e.type === 'pointercancel') document.body.classList.remove('dragging-sticker');

    if (stickerPointers.size === 0) {
        // 松手后恢复纸张滚动
        document.body.classList.remove('dragging-sticker');
        // 在空白处轻点（没有拖动）→ 取消选中
        if (stickerDrag && !stickerDrag.pressedSticker && !stickerDrag.moved) {
            clearStickerSelection();
        }
        stickerDrag = null;
    }
};
document.addEventListener('pointerup', onStickerPointerUp);
document.addEventListener('pointercancel', onStickerPointerUp);

// 拖拽/缩放贴纸期间，强制拦截 touchmove，防止浏览器滚动触发 pointercancel 掐断拖拽
document.addEventListener('touchmove', (e) => {
    if (stickerDrag || stickerGestureBase) {
        if (e.cancelable) e.preventDefault();
    }
}, { passive: false });

// 滚轮缩放：只作用于当前选中的贴纸
document.addEventListener('wheel', (e) => {
    const target = e.target;
    if (!(target instanceof Element) || !target.closest('#paper-wrapper')) return;
    const sticker = document.querySelector('.note-sticker-wrapper.selected');
    if (!sticker) return;

    e.preventDefault();
    e.stopPropagation();

    // Shift + 滚轮：旋转选中贴纸（电脑端）
    if (e.shiftKey) {
        const currentRotate = parseFloat(sticker.dataset.rotate || '0');
        const deltaRotate = e.deltaY > 0 ? 5 : -5;
        sticker.dataset.rotate = Math.max(-180, Math.min(180, currentRotate + deltaRotate));
        applyStickerTransform(sticker);
        return;
    }

    const currentScale = parseFloat(sticker.dataset.scale || '1');
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    sticker.dataset.scale = Math.min(3, Math.max(0.3, currentScale + delta));
    applyStickerTransform(sticker);
}, { passive: false });

const notebookStickerBtn = document.getElementById('notebook-sticker-btn');
const notebookStickerPanel = document.getElementById('notebook-sticker-panel');

// 面板内“本地上传”：手账模式下转交手账的文件选择器
const stickerUploadBtn = document.getElementById('sticker-panel-upload-btn');
if (stickerUploadBtn) {
    stickerUploadBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const hbInput = document.getElementById('hb-file-input');
        if (hbInput) { hbInput.click(); return; }
        if (typeof showToast === 'function') showToast('请在便签模式使用上传');
    });
}

// ===== 贴纸面板：打开 / 关闭（手账模式共用同一套 UI） =====
function openStickerPanel() {
    renderStickerPanel();
    notebookStickerPanel.style.zIndex = '10050'; // 高于手账沉浸层、顶栏与所有浮层
    notebookStickerPanel.classList.add('show');
    // 首次打开贴纸库，自动弹一次操作说明（手账模式下不打扰）
    if (!window.isHandbookStickerMode && !Platform.storage.get(STICKER_HELP_SEEN_KEY)) showStickerHelp();
}
function closeStickerPanel() {
    notebookStickerPanel.classList.remove('show');
    window.isHandbookStickerMode = false; // 收尾时重置标记，防止状态污染
}

// ===== 贴纸按钮：内联在工具栏里，点击展开 / 收起便签面板 =====
notebookStickerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (notebookStickerPanel.classList.contains('show')) closeStickerPanel();
    else openStickerPanel();
});

// ===== 贴纸操作说明 =====
const STICKER_HELP_SEEN_KEY = 'mumu_sticker_help_seen';
function showStickerHelp() {
    openDialog({
        title: '贴纸操作说明',
        message: '· 双击贴纸：选中/取消选中\n· 选中后：在纸张任意位置拖动即可移动\n· 双指捏合：缩放与旋转\n· 右上角 ×：删除贴纸',
        confirmText: '知道啦',
        onConfirm: () => closeDialog()
    });
    Platform.storage.set(STICKER_HELP_SEEN_KEY, '1');
}
document.getElementById('sticker-help-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    showStickerHelp();
});

// 点击面板和按钮之外的区域，关闭面板
document.addEventListener('click', (e) => {
    if (!notebookStickerPanel.classList.contains('show')) return;
    if (notebookStickerPanel.contains(e.target) || notebookStickerBtn.contains(e.target)) return;
    closeStickerPanel();
});

// 点击封面也可以把书翻开
document.getElementById('book-cover').addEventListener('click', () => {
    if (currentMode === 'notebook') notebookContainer.classList.add('is-open');
});
