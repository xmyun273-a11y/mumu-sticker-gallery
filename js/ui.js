const muteBtn = document.getElementById('mute-btn');
function updateMuteBtn() {
    const icon = isMuted ? '🔇' : '🔊';
    // 左下角悬浮按钮（找不到就跳过，不抛错）
    if (muteBtn) {
        muteBtn.innerText = icon;
        muteBtn.classList.toggle('muted', isMuted);
    }
    // 抽屉内的“声音开关”图标同步
    const drawerEmoji = document.querySelector('#drawer-mute-btn .drawer-emoji');
    if (drawerEmoji) drawerEmoji.textContent = icon + ' ';
}
if (muteBtn) muteBtn.addEventListener('click', toggleMute);

function toggleMute() {
    isMuted = !isMuted;
    Platform.storage.set(SOUND_MUTED_KEY, isMuted ? '1' : '0');
    updateMuteBtn();
    showToast(isMuted ? '已静音' : '声音已开启');
}
updateMuteBtn();

// ===== 手机控制栏收起 / 展开 =====
const headerEl = document.querySelector('.header');
const headerCollapseBar = document.getElementById('header-collapse-bar');
const headerCollapseMq = window.matchMedia('(max-width: 768px), (max-height: 500px)');
let isHeaderCollapsed = false;

function toggleHeaderCollapse() {
    isHeaderCollapsed = !isHeaderCollapsed;
    headerEl.classList.toggle('header-collapsed', isHeaderCollapsed);
    headerCollapseBar.setAttribute('aria-expanded', String(!isHeaderCollapsed));
    headerCollapseBar.setAttribute('aria-label', isHeaderCollapsed ? '展开控制栏' : '收起控制栏');
    updateSafeArea();
    playSound('click');
}

function expandHeaderSilently() {
    if (!isHeaderCollapsed) return;
    isHeaderCollapsed = false;
    headerEl.classList.remove('header-collapsed');
    headerCollapseBar.setAttribute('aria-expanded', 'true');
    updateSafeArea();
}

headerCollapseMq.addEventListener('change', (e) => {
    if (!e.matches) expandHeaderSilently(); // 回到桌面尺寸时恢复控制栏
});
// 切换到桌面尺寸时同样恢复
window.addEventListener('orientationchange', () => {
    if (!headerCollapseMq.matches) expandHeaderSilently();
});

document.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.btn')) playSound('click');
}, { passive: true });

// ===== V1.5.7 版本更新公告 =====
const APP_VERSION = '1.7.6';
const VERSION_SEEN_KEY = 'mumu_seen_version';
const updateNoticeOverlay = document.getElementById('update-notice-overlay');
const updateCloseBtn = document.getElementById('update-close-btn');
const updateOpenManualBtn = document.getElementById('update-open-manual-btn');

function closeUpdateNotice() {
    updateNoticeOverlay.classList.remove('show');
    Platform.storage.set(VERSION_SEEN_KEY, APP_VERSION);
}

// 首次进入该版本：延迟 1 秒展示公告（优先于首次访问手册）
if (Platform.storage.get(VERSION_SEEN_KEY) !== APP_VERSION) {
    setTimeout(() => {
        if (Platform.storage.get(VERSION_SEEN_KEY) !== APP_VERSION) {
            updateNoticeOverlay.classList.add('show');
        }
    }, 1000);
}

updateCloseBtn.addEventListener('click', closeUpdateNotice);
updateOpenManualBtn.addEventListener('click', () => {
    closeUpdateNotice();
    openManual();
});
updateNoticeOverlay.addEventListener('click', (e) => {
    if (e.target === updateNoticeOverlay) closeUpdateNotice();
});

// ===== 用户手册 / 模式设置：双 Tab + 红点状态 =====
const MANUAL_SEEN_KEY = 'mumu_seen_manual';         // 首次自动弹窗用
const TIP_SEEN_MANUAL_KEY = 'tip_seen_manual';       // 用户手册已读
const TIP_SEEN_SETTINGS_KEY = 'tip_seen_settings';   // 模式设置已读
const TIP_SEEN_BTN_KEY = 'tip_seen_btn';             // 提示按钮已点开
const TIP_ACTIVE_TAB_KEY = 'tip_active_tab';         // 上次停留的 Tab
const manualBtn = document.getElementById('manual-btn');
const manualOverlay = document.getElementById('manual-overlay');
const manualRedDot = document.getElementById('manual-red-dot');
const tabDotManual = document.getElementById('tab-dot-manual');
const tabDotSettings = document.getElementById('tab-dot-settings');
const tipTabs = Array.from(document.querySelectorAll('.tip-tab'));
const tipPanes = {
    manual: document.getElementById('tip-pane-manual'),
    settings: document.getElementById('tip-pane-settings')
};

// 统一维护按钮红点与两个 Tab 红点
function refreshTipDots() {
    const seenManual = !!Platform.storage.get(TIP_SEEN_MANUAL_KEY);
    const seenSettings = !!Platform.storage.get(TIP_SEEN_SETTINGS_KEY);
    const seenBtn = !!Platform.storage.get(TIP_SEEN_BTN_KEY);

    tabDotManual.classList.toggle('show', !seenManual);
    tabDotSettings.classList.toggle('show', !seenSettings);
    manualRedDot.classList.toggle('show', !(seenManual && seenSettings && seenBtn));
}

// 模式设置内容：便签模式下提供花卉密度与花叶比例
let currentSettingsStyleKey = 'meigui'; // 设置面板当前显示的花种

function renderModeSettings(preferredKey) {
    const pane = document.getElementById('tip-pane-settings');
    if (!pane) return;

    // 只有便签模式才提供花卉设置
    if (currentMode !== 'notebook') {
        pane.innerHTML = '<div class="settings-empty">当前模式暂无可用设置</div>';
        return;
    }

    // 配置对象为空时才算“暂无设置”
    const styleKeys = Object.keys(FLOWER_STYLES || {});
    if (!styleKeys.length) {
        pane.innerHTML = '<div class="settings-empty">当前模式暂无可用设置</div>';
        return;
    }

    // 花种优先级：面板选中的花种 → 当前画布使用的花种 → 配置里的第一个花种
    const paperStyleKey = currentPaperValue.startsWith('floral')
        ? parsePaperStyleValue(currentPaperValue).flower
        : null;
    let styleKey;
    if (preferredKey && FLOWER_STYLES[preferredKey]) {
        styleKey = preferredKey;
    } else if (paperStyleKey && FLOWER_STYLES[paperStyleKey]) {
        styleKey = paperStyleKey;
    } else {
        styleKey = styleKeys[0];
    }
    currentSettingsStyleKey = styleKey;

    const weights = getFlowerWeights(styleKey);
    const density = getFlowerDensity(styleKey);
    const labels = {
        branch: '整枝', vine: '藤蔓', bud: '花苞',
        flower: '花朵', petal: '花瓣', leaf: '叶子'
    };

    // 可滚动区：花种选择 + 全部滑块；底部按钮单独固定在面板下方
    let html = '<div class="settings-scroll-area">';
    // 花种选择：直接作为标题，切换后立即换成该花种的配置
    html += '<select id="settings-style-select" style="width: 100%; text-align: center; text-align-last: center; font-size: 1.05rem; font-weight: 800; color: var(--d); background: transparent; border: none; outline: none; margin-bottom: 12px; cursor: pointer; appearance: none;">';
    Object.keys(FLOWER_STYLES).forEach(k => {
        const name = FLOWER_STYLES[k].name || k;
        html += `<option value="${k}"${k === styleKey ? ' selected' : ''}>${name}</option>`;
    });
    html += '</select>';
    html += '<div class="settings-block">';
    html += '<div class="settings-title">总密度</div>';
    html += `<div class="settings-row"><span>${Math.round(density)}%</span><input type="range" class="settings-slider" data-key="__density" min="50" max="150" value="${density}"></div>`;
    html += '</div><div class="settings-block"><div class="settings-title">花叶比例</div>';

    Object.keys(labels).forEach(k => {
        // 实际权重是 0-150，滑块只显示 0-100
        const sliderVal = Math.round((weights[k] || 0) / 1.5);
        html += `<div class="settings-row"><span>${labels[k]}</span><span class="settings-val">${sliderVal}</span><input type="range" class="settings-slider" data-key="${k}" min="0" max="100" value="${sliderVal}"></div>`;
    });

    html += '</div><div class="settings-block"><div class="settings-title">素材大小（rem）</div>';

    Object.keys(labels).forEach(k => {
        const sz = getFlowerSize(k, styleKey);
        html += `<div class="settings-row"><span>${labels[k]}</span><span class="settings-val">${sz.base.toFixed(1)}</span><input type="range" class="settings-size-slider" data-size-key="${k}" min="0.3" max="6" step="0.1" value="${sz.base}"></div>`;
    });

    html += '</div></div>'; // 结束「素材大小」块 + 结束可滚动区
    html += '<div class="settings-fixed-bottom">';
    html += '<div class="settings-actions-row" style="display: flex; gap: 10px; margin-top: 16px;">';
    html += '<button class="btn" id="settings-reset-btn" style="flex: 1; background: color-mix(in srgb, var(--p) 25%, #fff); color: var(--d); border: none;">恢复默认</button>';
    html += '<button class="btn" onclick="closeManual()" style="flex: 1; background: color-mix(in srgb, var(--p) 25%, #fff); color: var(--d); border: none;">退出</button>';
    html += '</div>';
    html += '<button class="btn btn-primary" id="settings-apply-btn" style="width: 100%; margin-top: 10px;">应用并退出</button>';
    html += '</div>'; // 结束固定底部

    pane.innerHTML = html;

    // 设置面板自带“退出”，隐藏手册面板共用的“我知道啦”
    const manualCloseBtn = document.getElementById('manual-close-btn');
    if (manualCloseBtn) manualCloseBtn.style.display = 'none';

    // 只在画布正使用该花种时重绘，避免切到别的花种配置也触发重绘
    const redrawIfCanvasStyle = () => {
        if (currentPaperValue.startsWith('floral') && parsePaperStyleValue(currentPaperValue).flower === styleKey) {
            generateFlowerGarden(styleKey);
        }
    };

    // 切换花种：记住选择并重新渲染滑块
    const styleSelectEl = document.getElementById('settings-style-select');
    if (styleSelectEl) {
        styleSelectEl.addEventListener('change', (e) => {
            currentSettingsStyleKey = e.target.value;
            renderModeSettings(currentSettingsStyleKey);
        });
    }

    // 滑块实时更新数值显示（不触发重绘）
    pane.querySelectorAll('.settings-slider').forEach(slider => {
        slider.addEventListener('input', () => {
            const key = slider.dataset.key;
            if (key === '__density') {
                slider.previousElementSibling.textContent = slider.value + '%';
            } else {
                const valEl = slider.previousElementSibling;
                if (valEl && valEl.classList.contains('settings-val')) valEl.textContent = slider.value;
            }
        });
    });

    // 尺寸滑块：数值保留一位小数
    pane.querySelectorAll('.settings-size-slider').forEach(slider => {
        slider.addEventListener('input', () => {
            const valEl = slider.previousElementSibling;
            if (valEl && valEl.classList.contains('settings-val')) {
                valEl.textContent = parseFloat(slider.value).toFixed(1);
            }
        });
    });

    const resetBtn = document.getElementById('settings-reset-btn');
    if (resetBtn) resetBtn.addEventListener('click', () => {
        Platform.storage.remove('mumu_flower_weights_v2_' + styleKey);
        Platform.storage.remove('mumu_flower_weights_' + styleKey); // 清掉可能残留的旧数据
        Platform.storage.remove('mumu_flower_density_' + styleKey);
        Platform.storage.remove('mumu_flower_size_' + styleKey);
        // 重置滑块显示（保持当前选中的花种）
        renderModeSettings(styleKey);
        redrawIfCanvasStyle();
        showToast('已恢复默认设置');
    });

    const applyBtn = document.getElementById('settings-apply-btn');
    if (applyBtn) applyBtn.addEventListener('click', () => {
        const newWeights = {};
        let newDensity = FLOWER_DENSITY_DEFAULT;
        pane.querySelectorAll('.settings-slider').forEach(slider => {
            const key = slider.dataset.key;
            const v = parseFloat(slider.value);
            if (key === '__density') newDensity = v;
            // 滑块 0-100 还原成实际权重 0-150
            else newWeights[key] = Math.round(v * 1.5);
        });
        Platform.storage.set('mumu_flower_weights_v2_' + styleKey, JSON.stringify(newWeights));
        Platform.storage.set('mumu_flower_density_' + styleKey, String(newDensity));

        // 尺寸配置：只保存默认大小，随机幅度沿用代码里的默认值
        const newSizes = {};
        pane.querySelectorAll('.settings-size-slider').forEach(slider => {
            newSizes[slider.dataset.sizeKey] = { base: parseFloat(slider.value) };
        });
        Platform.storage.set('mumu_flower_size_' + styleKey, JSON.stringify(newSizes));
        // 应用后立即重绘花框，再关闭面板
        redrawIfCanvasStyle();
        closeManual();
    });
}

// 切换 Tab；markSeen=false 用于「打开面板恢复上次 Tab」时不写已读
function switchTipTab(tab, markSeen = true) {
    if (!tipPanes[tab]) tab = 'manual';
    tipTabs.forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tab));
    Object.keys(tipPanes).forEach(key => tipPanes[key].classList.toggle('active', key === tab));
    Platform.storage.set(TIP_ACTIVE_TAB_KEY, tab);

    // 切到模式设置时渲染设置内容（设置面板自带“退出”，隐藏共用的“我知道啦”）
    const manualCloseBtn = document.getElementById('manual-close-btn');
    if (manualCloseBtn) manualCloseBtn.style.display = tab === 'settings' ? 'none' : '';
    if (tab === 'settings') renderModeSettings();

    if (markSeen) {
        Platform.storage.set(tab === 'manual' ? TIP_SEEN_MANUAL_KEY : TIP_SEEN_SETTINGS_KEY, '1');
        refreshTipDots();
    }

    // 切换 Tab 后回到顶部
    const manualBox = manualOverlay.querySelector('.manual-box');
    if (manualBox) manualBox.scrollTop = 0;
}

tipTabs.forEach(btn => {
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        switchTipTab(btn.dataset.tab, true);
    });
});

function openManual() {
    manualOverlay.classList.add('show');
    // 打开时回到顶部
    const manualBox = manualOverlay.querySelector('.manual-box');
    if (manualBox) manualBox.scrollTop = 0;
    // 恢复上次停留的 Tab，首次默认用户手册（仅展示，不算已读）
    switchTipTab(Platform.storage.get(TIP_ACTIVE_TAB_KEY) || 'manual', false);
    // 打开面板只记录按钮已点，按钮红点要等两个 Tab 都读过才消失
    Platform.storage.set(TIP_SEEN_BTN_KEY, '1');
    refreshTipDots();
    playSound('click');
}

function closeManual() {
    manualOverlay.classList.remove('show');
    Platform.storage.set(MANUAL_SEEN_KEY, '1');
}

refreshTipDots();

manualBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openManual();
});
document.getElementById('manual-close-btn').addEventListener('click', closeManual);
manualOverlay.addEventListener('click', (e) => {
    if (e.target === manualOverlay) closeManual();
});

// 首次访问 1.5 秒后自动展示
if (!Platform.storage.get(MANUAL_SEEN_KEY)) {
    setTimeout(() => {
        // 版本公告正在展示时让位，避免两个弹窗叠加
        if (updateNoticeOverlay.classList.contains('show')) return;
        if (!Platform.storage.get(MANUAL_SEEN_KEY)) openManual();
    }, 1500);
}

// ===== 书架默认模式偏好（便签 / 手账） =====
const SHELF_DEFAULT_KEY = 'mumu_shelf_default_mode';

function getShelfDefaultMode() {
    const saved = Platform.storage.get(SHELF_DEFAULT_KEY);
    return saved === 'handbook' ? 'handbook' : 'notebook'; // 默认进入便签本
}

function setShelfDefaultMode(mode) {
    if (mode !== 'notebook' && mode !== 'handbook') return;
    Platform.storage.set(SHELF_DEFAULT_KEY, mode);
    syncShelfModeRadios();
    showToast(mode === 'handbook' ? '已设置为默认进入手账簿' : '已设置为默认进入便签本');
}

function syncShelfModeRadios() {
    const current = getShelfDefaultMode();
    document.querySelectorAll('input[name="shelf-default-mode"]').forEach(input => {
        input.checked = input.value === current;
    });
}

// ===== 手账簿元素选中方式：单击 / 双击（仅作用于书架模块） =====
const HB_SELECT_KEY = 'mumu_handbook_select_mode';

function getHandbookSelectMode() {
    const saved = Platform.storage.get(HB_SELECT_KEY);
    return saved === 'single' ? 'single' : 'double'; // 默认双击，防误触
}

function setHandbookSelectMode(mode) {
    if (mode !== 'single' && mode !== 'double') return;
    Platform.storage.set(HB_SELECT_KEY, mode);
    syncHandbookSelectRadios();
    showToast(mode === 'single' ? '已改为单击选中' : '已改为双击选中');
}

function syncHandbookSelectRadios() {
    const cur = getHandbookSelectMode();
    document.querySelectorAll('input[name="hb-select-mode"]').forEach(input => {
        input.checked = input.value === cur;
    });
}

syncHandbookSelectRadios();

// ===== v1.7.6：首次进入书架时，让用户自己选一次（自定义弹窗，不用原生 confirm） =====
function maybeShowHandbookSelectGuide() {
    try {
        if (Platform.storage.get(HB_SELECT_KEY)) return;   // 已经选过，永不再弹
    } catch (e) { return; }
    const box = document.getElementById('hb-select-guide');
    if (!box) return;
    setTimeout(function () { box.classList.add('show'); }, 420);
}

function chooseHandbookSelectMode(mode) {
    setHandbookSelectMode(mode);
    const box = document.getElementById('hb-select-guide');
    if (box) box.classList.remove('show');
}

// 点击“📚 书架”：按用户偏好决定进入便签还是手账
function handleShelfClick() {
    switchMode(getShelfDefaultMode());
}

// 手账书架：毛玻璃列表弹窗（新建 / 打开 / 删除）
function openHandbookList() {
    const old = document.getElementById('hb-shelf-overlay');
    if (old) old.remove();

    const overlay = document.createElement('div');
    overlay.id = 'hb-shelf-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:1200;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(60,50,70,.28);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);';
    overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.remove(); });

    const panel = document.createElement('div');
    panel.style.cssText = 'width:100%;max-width:380px;max-height:70vh;overflow:auto;padding:16px;border-radius:22px;background:rgba(255,255,255,.86);box-shadow:0 24px 60px rgba(120,100,150,.24);font-family:inherit;';

    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;font-size:.95rem;font-weight:800;color:var(--text-main);';
    head.innerHTML = '<span>📚 我的手账</span>';
    panel.appendChild(head);

    const books = (typeof handbookList !== 'undefined' && Array.isArray(handbookList)) ? handbookList.slice().sort(function (a, b) {
        return (b.updatedAt || 0) - (a.updatedAt || 0); // 最新修改的排最前
    }) : [];
    if (!books.length) {
        const tip = document.createElement('div');
        tip.style.cssText = 'padding:24px 8px;text-align:center;font-size:.8rem;color:rgba(0,0,0,.45);';
        tip.textContent = '还没有手账，点右上角新建一本吧 ✍️';
        panel.appendChild(tip);
    }

    books.forEach(function (bk) {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:10px 12px;margin-bottom:8px;border-radius:16px;background:rgba(255,255,255,.7);box-shadow:inset 0 0 0 1px rgba(0,0,0,.05);cursor:pointer;';

        const info = document.createElement('div');
        info.style.cssText = 'flex:1;min-width:0;';
        const date = new Date(bk.updatedAt || Date.now());
        info.innerHTML =
            '<div style="font-size:.86rem;font-weight:800;color:var(--text-main);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + (bk.title || '我的手账') + '</div>' +
            '<div style="margin-top:2px;font-size:.68rem;color:rgba(0,0,0,.42);">' + (bk.pages ? bk.pages.length : 0) + ' 页 · ' +
            (date.getMonth() + 1) + '/' + date.getDate() + ' ' + String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0') + '</div>';

        const del = document.createElement('button');
        del.textContent = '🗑';
        del.style.cssText = 'border:none;background:transparent;font-size:.9rem;cursor:pointer;opacity:.45;padding:4px;';
        del.addEventListener('click', function (e) {
            e.stopPropagation();
            const title = bk.title || '我的手账';
            openDialog({
                title: '删除确认',
                message: '删除《' + title + '》？此操作不可恢复。',
                confirmText: '删除',
                cancelText: '取消',
                danger: true,
                onConfirm: function () {
                    closeDialog();
                    if (window.HandbookManager) HandbookManager.deleteBook(bk.id);
                    overlay.remove();
                    openHandbookList();
                }
            });
        });

        row.appendChild(info);
        row.appendChild(del);
        row.addEventListener('click', function () {
            overlay.remove();
            if (window.HandbookManager) HandbookManager.openBook(bk.id);
            showToast('已打开《' + (bk.title || '我的手账') + '》');
        });
        panel.appendChild(row);
    });

    overlay.appendChild(panel);
    document.body.appendChild(overlay);
}

// Dock 第三个按钮：随当前模式联动文案与点击行为
function syncDockShelfBtn(mode) {
    const btn = document.getElementById('dock-third-btn');
    if (!btn) return;
    // 极简模式下去掉 Emoji，与其余 Dock 按钮保持一致
    const minimal = document.body.classList.contains('theme-line');

    if (mode === 'notebook') {
        btn.textContent = minimal ? '便签本' : '📝 便签本';
        btn.onclick = function () { openNoteShelf(); };
    } else if (mode === 'handbook') {
        btn.textContent = minimal ? '手账簿' : '📚 手账簿';
        btn.onclick = function () { openHandbookList(); };
    } else {
        btn.textContent = minimal ? '书架' : '📚 书架';
        btn.onclick = function () { handleShelfClick(); };
    }

    // 当前所在模块按钮加激活态，胶囊跟随
    const exhibitBtn = document.getElementById('dock-exhibit-btn');
    const inShelf = mode === 'notebook' || mode === 'handbook';
    if (exhibitBtn) exhibitBtn.classList.toggle('active', !inShelf);
    btn.classList.toggle('active', inShelf);
    updateDockPill();
}

// ===== Dock 滑动胶囊 =====
// 胶囊当前指向的按钮（用于判断选中态图标）
let dockPillTargetId = '';

// 按选中态切换 Dock 按钮的图标与文案
function updateDockLabels() {
    const minimal = document.body.classList.contains('theme-line');
    const uploadBtn = document.getElementById('dock-upload-btn');
    const exhibitBtn = document.getElementById('dock-exhibit-btn');
    const thirdBtn = document.getElementById('dock-third-btn');

    const apply = (btn, selected, idleIcon, activeIcon, text) => {
        if (!btn) return;
        btn.textContent = minimal ? text : (selected ? activeIcon : idleIcon) + ' ' + text;
    };

    apply(uploadBtn, dockPillTargetId === 'dock-upload-btn', '⬆️', '🚀', '上传');
    apply(exhibitBtn, dockPillTargetId === 'dock-exhibit-btn', '🎨', '🖼️', '展览');

    // 第三个按钮按当前模式决定基础文案
    let text = '书架', idleIcon = '📚', activeIcon = '📖';
    if (currentMode === 'notebook') { text = '便签本'; idleIcon = '📝'; activeIcon = '✍️'; }
    else if (currentMode === 'handbook') { text = '手账簿'; idleIcon = '📚'; activeIcon = '📖'; }
    apply(thirdBtn, dockPillTargetId === 'dock-third-btn', idleIcon, activeIcon, text);
}

function updateDockPill(targetBtn = null) {
    const dock = document.getElementById('bottom-dock');
    const pill = document.getElementById('dock-pill');
    if (!dock || !pill) return;

    let btn = targetBtn;
    if (!btn) btn = dock.querySelector('.dock-btn.active');
    if (!btn) btn = document.getElementById('dock-exhibit-btn');
    if (!btn) return;

    // 先切换图标文案，再测量尺寸，避免胶囊宽度与文字不同步
    dockPillTargetId = btn.id;
    updateDockLabels();

    const dockRect = dock.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();

    pill.style.top = (btnRect.top - dockRect.top) + 'px';
    pill.style.height = btnRect.height + 'px';
    pill.style.width = btnRect.width + 'px';
    pill.style.transform = `translateX(${btnRect.left - dockRect.left}px)`;

    updateDockLabels();
}

// 上传按钮：点击时胶囊先滑过去，选完 / 取消后滑回当前模块
const dockUploadBtnEl = document.getElementById('dock-upload-btn');
const dockFileInputEl = document.getElementById('file-input');

if (dockUploadBtnEl) {
    dockUploadBtnEl.addEventListener('click', function () {
        updateDockPill(dockUploadBtnEl);
    });
}
if (dockFileInputEl) {
    dockFileInputEl.addEventListener('change', function () { setTimeout(() => updateDockPill(), 120); });
    dockFileInputEl.addEventListener('cancel', function () { setTimeout(() => updateDockPill(), 120); });
}

window.addEventListener('resize', function () { updateDockPill(); });

// ===== v1.7.3 beta3：抽屉“设置与帮助”代理点击左下悬浮按钮 =====
const drawerManualBtn = document.getElementById('drawer-manual-btn');
const drawerMuteBtn = document.getElementById('drawer-mute-btn');

if (drawerManualBtn) {
    drawerManualBtn.addEventListener('click', function () {
        toggleDrawer(false);
        openManual();
    });
}
if (drawerMuteBtn) {
    drawerMuteBtn.addEventListener('click', function () {
        toggleMute();
    });
}

// ===== 顶栏模式下拉：展览模块 / 书架模块各一套菜单 =====
const EXHIBIT_MENU_ITEMS = [
    { mode: 'exhibit', icon: '🖼️', label: '展览模式' },
    { mode: 'physics', icon: '🏀', label: '丢丢模式' },
    { mode: 'aquarium', icon: '🌊', label: '水族馆' }
];
const SHELF_MENU_ITEMS = [
    { mode: 'notebook', icon: '📝', label: '便签模式' },
    { mode: 'handbook', icon: '📚', label: '手账模式' }
];

function renderModeMenu() {
    const menu = document.getElementById('mode-menu');
    if (!menu) return;

    // 当前处于书架模块（便签 / 手账）时用书架菜单，其余情况用展览菜单
    const inShelf = currentMode === 'notebook' || currentMode === 'handbook';
    const items = inShelf ? SHELF_MENU_ITEMS : EXHIBIT_MENU_ITEMS;
    const minimal = document.body.classList.contains('theme-line');

    menu.innerHTML = items.map(item => {
        const text = (minimal || !item.icon) ? item.label : item.icon + ' ' + item.label;
        return `<a data-mode="${item.mode}" data-label="${item.label}" onclick="switchMode('${item.mode}')">${text}</a>`;
    }).join('');
}

syncShelfModeRadios();
renderModeMenu();
// 初始化 Dock 激活态与胶囊位置（字体加载完再校准一次）
syncDockShelfBtn(currentMode);
window.addEventListener('load', function () { updateDockPill(); });
