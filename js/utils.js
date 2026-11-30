/* ===== 通用工具：Toast、随机主题、装饰、下拉菜单 ===== */
let toastTimer = null;
function showToast(msg) {
    const overlay = document.getElementById('toast-overlay');
    const msgEl = document.getElementById('toast-msg');
    if (!overlay || !msgEl) return;
    
    // 确保每次调用都会强制触发浏览器重绘，防止动画卡死
    overlay.classList.remove('show');
    void overlay.offsetWidth; // 强制回流
    
    msgEl.innerText = msg;
    overlay.classList.add('show');
    
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        overlay.classList.remove('show');
    }, 2000);
}
function hideToast() {
    if (toastTimer) clearTimeout(toastTimer);
    document.getElementById('toast-overlay').classList.remove('show');
}

function applyRandomTheme() {
    const root = document.documentElement;
    const palette = colorPalettes[Math.floor(Math.random() * colorPalettes.length)];
    root.style.setProperty('--p', palette.p);
    root.style.setProperty('--d', palette.d);
    root.style.setProperty('--bg', `color-mix(in srgb, ${palette.p} 3%, white)`);
    document.getElementById('theme-icon').innerText = palette.icon;
    generateDecorations();
    // 换肤同时随机换一套图标包
    replaceIcons(IconPacks[Math.floor(Math.random() * IconPacks.length)]);
}

// ===== 主题切换：马卡龙随机 / 极简黑白线 =====
const MODE_ICONS = { exhibit: '🖼️', physics: '🏀', aquarium: '🌊', notebook: '📝', handbook: '📚' };

// 极简模式下清掉模式菜单与当前模式按钮的 Emoji
function setModeMenuIcons(minimal) {
    document.querySelectorAll('#mode-menu a').forEach(a => {
        const label = a.dataset.label || a.textContent.trim();
        const icon = MODE_ICONS[a.dataset.mode] || '';
        a.textContent = minimal || !icon ? label : icon + ' ' + label;
    });
    const modeIcon = document.getElementById('current-mode-icon');
    if (modeIcon) modeIcon.innerText = minimal ? '' : (MODE_ICONS[currentMode] || '');
}

function applyThemeMode(mode) {
    // 换肤期间冻结所有过渡与动画，避免移除类的一瞬间闪出旧轮廓线
    document.body.classList.add('no-transition');
    const root = document.documentElement;
    if (mode === 'line') {
        document.body.classList.add('theme-line');
        root.style.removeProperty('--p');
        root.style.removeProperty('--d');
        root.style.removeProperty('--bg');
        // 清除全站 Emoji 图标
        const emptyPack = { upload: '', shelf: '', organize: '', category: '', account: '', trash: '', logout: '' };
        replaceIcons(emptyPack);
        setModeMenuIcons(true); // 模式菜单 / 当前模式按钮去图标
        document.getElementById('theme-icon').style.display = 'none'; // 隐藏顶栏图标
    } else {
        // 先把马卡龙配色与图标恢复好，最后再摘掉极简类，
        // 避免移除类的一瞬间还用默认变量渲染，闪出一条突兀的轮廓线
        document.getElementById('theme-icon').style.display = '';
        setModeMenuIcons(false); // 恢复模式菜单图标
        applyRandomTheme(); // 恢复马卡龙主题（会自动恢复图标）
        document.body.classList.remove('theme-line');
    }
    // 等新样式完成两帧绘制后再恢复过渡，并关闭抽屉
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            document.body.classList.remove('no-transition');
            // 恢复过渡后，再关闭抽屉，确保有滑出动画
            if (typeof toggleDrawer === 'function') toggleDrawer(false);
        });
    });
}

// 替换界面图标：只改图标文字，不动点击事件与 DOM 结构
function replaceIcons(iconPack) {
    if (!iconPack) return;
    const targets = [
        ['dock-upload-btn', 'upload', '上传'],
        ['dock-third-btn', 'shelf', '书架'],
        ['organize-mode-btn', 'organize', '整理模式'],
        ['category-btn', 'category', '全部分类'],
        ['open-trash-item', 'trash', '我的回收站'],
        ['logout-item', 'logout', '退出登录']
    ];
    targets.forEach(([id, key, label]) => {
        const el = document.getElementById(id);
        if (!el || iconPack[key] === undefined) return;
        // 图标为空时只保留文字（极简模式无 Emoji）
        el.textContent = iconPack[key] ? iconPack[key] + ' ' + label : label;
    });
    // 账号按钮：图标单独放在 #login-icon，登录名由 updateLoginBtn 维护
    const loginIcon = document.getElementById('login-icon');
    if (loginIcon && iconPack.account !== undefined) loginIcon.textContent = iconPack.account;
    // Dock 第三个按钮：文案由当前模式决定（书架 / 便签本 / 手账簿）
    if (typeof syncDockShelfBtn === 'function') syncDockShelfBtn(currentMode);
}

function generateDecorations() {
    const decoContainer = document.getElementById('decorations');
    decoContainer.innerHTML = ''; 
    const symbols = ['✦', '✿', '❀', '☁', '♥', '✧'];
    for (let i = 0; i < 15; i++) {
        const el = document.createElement('div');
        el.className = 'deco-item';
        el.innerText = symbols[Math.floor(Math.random() * symbols.length)];
        el.style.left = `${Math.random() * 100}vw`;
        el.style.top = `${Math.random() * 100}vh`;
        el.style.fontSize = `${Math.random() * 2 + 1}rem`;
        el.style.animationDelay = `${Math.random() * -8}s`;
        el.style.opacity = (Math.random() * 0.1 + 0.1).toFixed(2);
        decoContainer.appendChild(el);
    }
}

function toggleDropdown(e) {
    e.stopPropagation();
    if (isOrganizeMode) return;
    document.getElementById('mode-menu').classList.toggle('show');
    document.getElementById('mode-toggle-btn').classList.toggle('open');
}
window.addEventListener('click', (e) => {
    const menu = document.getElementById('mode-menu');
    if (menu.classList.contains('show') && !e.target.closest('.dropdown')) {
        menu.classList.remove('show');
        document.getElementById('mode-toggle-btn').classList.remove('open');
    }
});

// ===== 侧边抽屉：整理 / 分类 / 账号 =====
function toggleDrawer(show) {
    const overlay = document.getElementById('drawer-overlay');
    const drawer = document.getElementById('side-drawer');
    if (!overlay || !drawer) return;
    const next = typeof show === 'boolean' ? show : !drawer.classList.contains('show');
    overlay.classList.toggle('show', next);
    drawer.classList.toggle('show', next);
    // 抽屉打开时锁住底层页面滚动，避免布局错位
    document.body.style.overflow = next ? 'hidden' : '';
    // 打开时刷新分类列表，抽屉里的分类菜单始终可见
    if (next && typeof renderCategoryMenu === 'function') renderCategoryMenu();
    // 打开时同步「手账簿选中方式」单选状态，防止初始同步时机错过
    if (next && typeof syncHandbookSelectRadios === 'function') syncHandbookSelectRadios();
}
