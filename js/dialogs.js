const categoryBtn = document.getElementById('category-btn');
const categoryMenuEl = document.getElementById('category-menu');

function closeCategoryMenu() {
    categoryMenuEl.classList.remove('show');
}

function selectCategory(name) {
    currentCategory = name;
    closeCategoryMenu();
    if (isOrganizeMode) toggleOrganizeMode();
    renderCategoryMenu();

    // 便签模式：只刷新贴纸面板，不动 notebook-paper，保护正在写的文字
    if (currentMode === 'notebook') {
        renderStickerPanel();
    } else {
        rerenderGallery();
    }
}

function renderCategoryMenu() {
    categoryMenuEl.innerHTML = '';

    [ALL_CATEGORY, ...categories].forEach(name => {
        const item = document.createElement('a');
        item.textContent = name;
        if (name === currentCategory) item.classList.add('active');
        item.addEventListener('click', () => selectCategory(name));
        categoryMenuEl.appendChild(item);
    });

    const sep = document.createElement('div');
    sep.className = 'menu-sep';
    categoryMenuEl.appendChild(sep);

    const addItem = document.createElement('a');
    addItem.textContent = '+ 新建分类';
    addItem.addEventListener('click', promptNewCategory);
    categoryMenuEl.appendChild(addItem);

    const delItem = document.createElement('a');
    delItem.className = 'menu-danger';
    delItem.textContent = '- 删除当前分类';
    delItem.addEventListener('click', promptDeleteCategory);
    categoryMenuEl.appendChild(delItem);
}

let dialogConfirmHandler = null;
let dialogCancelHandler = null;

function openDialog(options) {
    const overlay = document.getElementById('dialog-overlay');
    const input = document.getElementById('dialog-input');
    const msg = document.getElementById('dialog-msg');
    const confirmBtn = document.getElementById('dialog-confirm');
    const authForm = document.getElementById('auth-form');
    const trashView = document.getElementById('trash-view');
    const cancelBtn = document.getElementById('dialog-cancel');

    document.getElementById('dialog-title').innerText = options.title || '';
    if (authForm) authForm.style.display = 'none';
    if (trashView) trashView.style.display = 'none';
    document.querySelector('#dialog-overlay .dialog-box').classList.remove('trash-mode');
    msg.innerHTML = '';
    if (options.categories) {
        msg.style.display = 'block';
        const list = document.createElement('div');
        list.className = 'dialog-category-list';
        options.categories.forEach(name => {
            const item = document.createElement('button');
            item.type = 'button';
            item.textContent = name;
            if (name === currentCategory) item.classList.add('active');
            item.addEventListener('click', () => {
                if (options.onSelect) options.onSelect(name);
            });
            list.appendChild(item);
        });
        msg.appendChild(list);
    } else {
        msg.innerText = options.message || '';
        msg.style.display = options.message ? 'block' : 'none';
    }
    input.style.display = options.input ? 'block' : 'none';
    input.value = options.value || '';
    input.placeholder = options.placeholder || '';
    confirmBtn.innerText = options.confirmText || '确定';
    confirmBtn.className = options.danger ? 'btn btn-danger' : 'btn';
    confirmBtn.style.display = options.categories ? 'none' : '';
    document.getElementById('dialog-actions').style.display = 'flex';
    dialogConfirmHandler = options.onConfirm || null;
    dialogCancelHandler = options.onCancel || null;
    // 支持自定义取消按钮文案；未传时恢复默认，避免上一个弹窗的文案残留
    cancelBtn.innerText = options.cancelText || '取消';

    overlay.classList.add('show');
    if (options.input) setTimeout(() => input.focus(), 60);
}

function closeDialog() {
    document.getElementById('dialog-overlay').classList.remove('show');
    dialogConfirmHandler = null;
    dialogCancelHandler = null;
    const trashView = document.getElementById('trash-view');
    if (trashView) trashView.style.display = 'none';
    document.querySelector('#dialog-overlay .dialog-box').classList.remove('trash-mode');
}

function dialogError(message) {
    const msg = document.getElementById('dialog-msg');
    msg.innerText = message;
    msg.style.display = 'block';
}

document.getElementById('dialog-cancel').addEventListener('click', () => {
    const handler = dialogCancelHandler;
    closeDialog();
    if (handler) handler();
});
document.getElementById('dialog-confirm').addEventListener('click', () => {
    if (dialogConfirmHandler) dialogConfirmHandler();
});
document.getElementById('dialog-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && dialogConfirmHandler) dialogConfirmHandler();
});

// ===== 登录 / 注册弹窗 =====
let authMode = 'login';

function openAuthDialog(mode = 'login') {
    authMode = mode;
    const overlay = document.getElementById('dialog-overlay');
    const msg = document.getElementById('dialog-msg');
    const confirmBtn = document.getElementById('dialog-confirm');
    const authForm = document.getElementById('auth-form');
    const switchEl = document.getElementById('auth-switch');

    document.getElementById('dialog-title').innerText = mode === 'login' ? '登录账号' : '注册账号';
    msg.innerText = '';
    msg.style.display = 'none';
    document.getElementById('dialog-input').style.display = 'none';
    authForm.style.display = 'block';
    document.getElementById('auth-username').value = '';
    document.getElementById('auth-password').value = '';
    switchEl.innerHTML = mode === 'login'
        ? '没有账号？<span>点击注册</span>'
        : '已有账号？<span>点击登录</span>';
    confirmBtn.innerText = mode === 'login' ? '登录' : '注册';
    confirmBtn.className = 'btn';
    confirmBtn.style.display = '';
    document.getElementById('dialog-actions').style.display = 'flex';
    document.getElementById('dialog-cancel').innerText = '取消'; // 复位取消文案，避免沿用上一个弹窗的自定义文案
    dialogConfirmHandler = submitAuth;
    dialogCancelHandler = null;

    overlay.classList.add('show');
    setTimeout(() => document.getElementById('auth-username').focus(), 60);
}

async function submitAuth() {
    const username = document.getElementById('auth-username').value.trim();
    const password = document.getElementById('auth-password').value;
    if (!username || !password) { dialogError('请输入用户名和密码'); return; }
    try {
        if (authMode === 'login') await login(username, password);
        else await register(username, password);
    } catch (e) {
        dialogError(e.message || '请求失败，请稍后再试');
    }
}

document.getElementById('auth-switch').addEventListener('click', () => {
    openAuthDialog(authMode === 'login' ? 'register' : 'login');
});
['auth-username', 'auth-password'].forEach(id => {
    document.getElementById(id).addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && dialogConfirmHandler) dialogConfirmHandler();
    });
});

// ===== 登录按钮状态 / 账号与同步弹窗 =====
const loginBtn = document.getElementById('login-btn');

function updateLoginBtn() {
    const token = getToken();
    const name = Platform.storage.get(USERNAME_KEY);
    const isLoggedIn = !!token;
    const loginText = document.getElementById('login-text');
    if (loginText) loginText.textContent = isLoggedIn ? ` ${name || '已登录'}` : ' 点击登录';
    loginBtn.classList.toggle('logged-in', isLoggedIn);
    loginBtn.title = isLoggedIn ? '账号与同步' : '点击登录';

    // 游客模式没有云端回收站，隐藏回收站入口
    const trashItem = document.getElementById('open-trash-item');
    if (trashItem) trashItem.style.display = isLoggedIn ? 'block' : 'none';

    // 新用户引导红点：未登录且从未看过引导时显示
    const showGuideDot = !isLoggedIn && !Platform.storage.get('has_seen_guide');
    const drawerDot = document.getElementById('drawer-red-dot');
    const loginDot = document.getElementById('login-red-dot');
    if (drawerDot) drawerDot.style.display = showGuideDot ? 'block' : 'none';
    if (loginDot) loginDot.style.display = showGuideDot ? 'block' : 'none';

    updateAccountModalStats(); // 顺带刷新弹窗内的数量与同步时间
}

function hideDrawerRedDot() {
    const el = document.getElementById('drawer-red-dot');
    if (el) el.style.display = 'none';
}

function hideLoginRedDot() {
    const el = document.getElementById('login-red-dot');
    if (el) el.style.display = 'none';
}

// 首次登录后自动弹出同步面板（等同步完成后再弹，保证数据最新）
function maybeShowLoginGuide() {
    if (!getToken()) return;
    if (offlineConflictPending) return; // 冲突选择弹窗优先，避免两个弹窗叠加
    if (Platform.storage.get('has_shown_login_modal')) return;
    Platform.storage.set('has_shown_login_modal', '1');
    setTimeout(() => {
        hideLoginRedDot();
        openAccountModal();
    }, 600);
}

// 打开控制台即视为看过引导，红点永久消失
const drawerOpenBtn = document.querySelector('.controls button[onclick="toggleDrawer(true)"]');
if (drawerOpenBtn) {
    drawerOpenBtn.addEventListener('click', () => {
        hideDrawerRedDot();
        Platform.storage.set('has_seen_guide', '1');
    });
}

// 上次同步时间的可读文案
function formatSyncTime(ts) {
    const diff = Date.now() - ts;
    if (diff < 60 * 1000) return '刚刚';
    if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)} 分钟前`;
    if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)} 小时前`;
    return `${Math.floor(diff / 86400000)} 天前`;
}

// 刷新弹窗内的统计数据
function updateAccountModalStats() {
    const nameEl = document.getElementById('account-modal-name');
    const stickerEl = document.getElementById('sync-stat-stickers');
    const noteEl = document.getElementById('sync-stat-notes');
    const timeEl = document.getElementById('sync-last-time');

    if (nameEl) nameEl.textContent = Platform.storage.get(USERNAME_KEY) || '账号信息';
    if (stickerEl) stickerEl.textContent = String(imagesData.length);
    if (noteEl) {
        let notes = [];
        try { notes = JSON.parse(Platform.storage.get(NOTES_STORAGE_KEY) || '[]'); } catch (e) { notes = []; }
        noteEl.textContent = String(Array.isArray(notes) ? notes.length : 0);
    }
    if (timeEl) {
        if (!isOnline()) { timeEl.textContent = '离线模式'; return; }
        const ts = Number(Platform.storage.get('last_sync_time')) || 0;
        timeEl.textContent = ts ? formatSyncTime(ts) : '尚未同步';
    }
}

function openAccountModal() {
    const overlay = document.getElementById('account-sync-overlay');
    if (!overlay) return;
    updateAccountModalStats();
    overlay.style.display = 'flex';
    void overlay.offsetWidth; // 强制回流，保证淡入动画生效
    overlay.classList.add('show');
}

function closeAccountModal() {
    const overlay = document.getElementById('account-sync-overlay');
    if (!overlay) return;
    overlay.classList.remove('show');
    setTimeout(() => {
        if (!overlay.classList.contains('show')) overlay.style.display = 'none';
    }, 300);
}

// 手动同步：立即合并云端，成功后记录时间并刷新界面
async function manualSync() {
    if (!isOnline()) { showToast('当前离线，数据暂存本地'); return; }
    if (!getToken()) { showToast('请先登录账号'); return; }
    await syncOnLoad();
    Platform.storage.set('last_sync_time', String(Date.now()));
    updateLoginBtn();
    showToast('已同步到云端');
}

loginBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    hideLoginRedDot(); // 点过账号按钮后红点不再出现
    Platform.storage.set('has_seen_guide', '1'); // 引导已读，刷新后不再出现
    if (!getToken()) { openAuthDialog('login'); return; }
    openAccountModal();
});

const accountOverlayEl = document.getElementById('account-sync-overlay');
if (accountOverlayEl) {
    accountOverlayEl.addEventListener('click', (e) => {
        if (e.target === accountOverlayEl) closeAccountModal(); // 点空白处关闭
    });
}

document.getElementById('logout-item').addEventListener('click', () => {
    Platform.storage.remove(TOKEN_KEY);
    Platform.storage.remove(USERNAME_KEY);
    location.reload();
});

document.getElementById('open-trash-item').addEventListener('click', () => {
    closeAccountModal();
    openTrashDialog();
});

// ===== 回收站 =====
function openTrashDialog() {
    closeCategoryMenu();
    const overlay = document.getElementById('dialog-overlay');
    const box = overlay.querySelector('.dialog-box');

    document.getElementById('dialog-title').innerText = '🗑️ 我的回收站';
    document.getElementById('dialog-msg').style.display = 'none';
    document.getElementById('dialog-input').style.display = 'none';
    document.getElementById('auth-form').style.display = 'none';
    document.getElementById('dialog-actions').style.display = 'none';
    document.getElementById('trash-view').style.display = 'block';
    box.classList.add('trash-mode');
    dialogConfirmHandler = null;
    dialogCancelHandler = null;

    renderTrash();
    overlay.classList.add('show');
}

function renderTrash() {
    const grid = document.getElementById('trash-grid');
    const empty = document.getElementById('trash-empty');
    grid.innerHTML = '';

    if (trashData.length === 0) {
        empty.style.display = 'block';
        return;
    }
    empty.style.display = 'none';

    trashData.forEach((item, index) => {
        const cell = document.createElement('div');
        cell.className = 'trash-item';

        if (item.src === 'note') {
            // 便签条目：不渲染图片，改渲染带图标和标题的占位卡
            const noteBox = document.createElement('div');
            noteBox.className = 'trash-note';

            const icon = document.createElement('div');
            icon.className = 'trash-note-icon';
            icon.textContent = '📝';
            noteBox.appendChild(icon);

            const titleEl = document.createElement('div');
            titleEl.className = 'trash-note-title';
            titleEl.textContent = item.title || '无标题便签';
            noteBox.appendChild(titleEl);

            cell.appendChild(noteBox);
        } else {
            const img = document.createElement('img');
            img.src = item.src;
            img.alt = '回收站贴纸';
            img.onerror = () => { img.style.display = 'none'; }; // 裂图隐藏
            cell.appendChild(img);
        }

        const actions = document.createElement('div');
        actions.className = 'trash-actions';

        const restoreBtn = document.createElement('button');
        restoreBtn.type = 'button';
        restoreBtn.className = 'trash-restore';
        restoreBtn.textContent = '♻️ 复原';
        restoreBtn.addEventListener('click', () => restoreTrashItem(index));
        actions.appendChild(restoreBtn);

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'trash-delete';
        deleteBtn.textContent = '❌ 删除';
        deleteBtn.addEventListener('click', () => permanentlyDeleteTrashItem(index));
        actions.appendChild(deleteBtn);

        cell.appendChild(actions);
        grid.appendChild(cell);
    });
}

function restoreTrashItem(index) {
    const item = trashData[index];
    if (!item) return;

    if (item.src === 'note') {
        // 便签条目：还原回便签架，而不是贴纸墙
        savedNotes.unshift({
            id: Date.now(),
            title: item.title || '',
            html: item.html || '',
            paperStyle: 'default',
            flowerStyle: null,
            stickers: [],
            updatedAt: Date.now()
        });
        Platform.storage.set(NOTES_STORAGE_KEY, JSON.stringify(savedNotes));
        renderNoteShelf();
    } else {
        imagesData.push({ id: item.id || genStickerId(), src: item.src, category: item.category || DEFAULT_CATEGORY });
    }

    trashData.splice(index, 1);
    syncCategories();
    saveCategories();
    renderCategoryMenu();
    rerenderGallery();
    renderTrash();
    playSound('success');
    showToast(item.src === 'note' ? '已复原到便签本' : '已复原到贴纸墙');
}

function permanentlyDeleteTrashItem(index) {
    const item = trashData[index];
    if (!item) return;
    openDialog({
        title: '彻底删除',
        message: '⚠️ 彻底删除后将无法找回，确定要永久销毁这张贴纸吗？',
        confirmText: '彻底删除',
        danger: true,
        onConfirm: () => {
            closeDialog();
            trashData.splice(index, 1);
            saveToStorage(); // 落盘即立刻推送云端
            playSound('click');
            openTrashDialog();
        }
    });
}

// 一键清空回收站
function emptyAllTrash() {
    if (!Array.isArray(trashData) || trashData.length === 0) {
        showToast('回收站已经是空的');
        return;
    }
    openDialog({
        title: '清空回收站',
        message: '⚠️ 将永久删除回收站中的全部贴纸，无法找回，确定吗？',
        confirmText: '全部清空',
        danger: true,
        onConfirm: () => {
            closeDialog();
            trashData = [];
            saveToStorage(); // 落盘即立刻推送云端
            playSound('click');
            openTrashDialog();
            rerenderGallery();
        }
    });
}

const emptyTrashBtn = document.getElementById('empty-trash-btn');
if (emptyTrashBtn) emptyTrashBtn.addEventListener('click', emptyAllTrash);

// ===== 登录后数据同步（云端绝对覆盖 LWW） =====
function getLocalPayload() {
    return {
        version: StorageManager.currentVersion,
        images: imagesData,
        categories: categories,
        trash: trashData,
        updatedAt: StorageManager.updatedAt
    };
}

function applyCloudToLocal(cloudImages, cloudCategories, cloudTrash) {
    const normalized = StorageManager.normalizeImages(cloudImages);
    imagesData.length = 0;
    imagesData.push(...normalized);
    categories = Array.isArray(cloudCategories)
        ? cloudCategories.filter(c => typeof c === 'string' && c)
        : [];
    trashData = StorageManager.cleanTrash(cloudTrash);
    currentCategory = ALL_CATEGORY;
    syncCategories();
    StorageManager.saveData(imagesData, categories, trashData);
    renderCategoryMenu();
    rerenderGallery();
}

// 极简同步：云端是唯一真相，拉取后直接覆盖本地
let offlineConflictPending = false; // 本地离线修改冲突弹窗是否正在等待用户选择

async function syncOnLoadCore() {
    if (!getToken()) { cloudSyncReady = true; return; }

    // 离线：只保留本地数据，联网后由 online 监听重新拉取
    if (!isOnline()) { notifyOffline(); cloudSyncReady = true; return; }

    let cloud = null;
    let cloudMissing = false; // 云端明确「没有任何数据记录」
    try {
        cloud = await fetchCloudData();
        if (cloud == null) cloudMissing = true;
    } catch (e) {
        const msg = String((e && e.message) || '');
        // 仅当后端明确表示没有数据记录时，才认为需要上传本地；其余异常一律保留本地
        cloudMissing = /没有数据|无数据|未找到|不存在|not\s*found|no\s*data|404/i.test(msg);
        if (!cloudMissing) { cloudSyncReady = true; return; }
    }

    const isArray = Array.isArray(cloud);
    const cloudImages = isArray ? cloud : (cloud && Array.isArray(cloud.images) ? cloud.images : []);
    const cloudCategories = (!isArray && cloud && Array.isArray(cloud.categories)) ? cloud.categories : [];
    const cloudTrash = (!isArray && cloud && Array.isArray(cloud.trash)) ? cloud.trash : [];
    const cloudUpdatedAt = (!isArray && cloud && Number(cloud.updatedAt)) ? Number(cloud.updatedAt) : 0;

    // 云端从未存过数据（首次登录）：把本地整份推上去
    if (cloudMissing) {
        cloudSyncReady = true;
        if (imagesData.length > 0 || trashData.length > 0 || categories.length > 0) {
            saveCloudData(getLocalPayload()).catch(() => {});
            StorageManager.markSynced(StorageManager.updatedAt);
        }
        return;
    }

    // 本地存在更晚的离线修改：让用户决定谁覆盖谁
    const localModified = StorageManager.getLocalModifiedTime();
    const localHasData = imagesData.length > 0 || trashData.length > 0;
    if (localHasData && localModified > cloudUpdatedAt) {
        offlineConflictPending = true;
        openDialog({
            title: '发现本地离线修改',
            message: '检测到本地有离线修改，是否覆盖云端？',
            confirmText: '覆盖云端',
            cancelText: '保持云端数据',
            onConfirm: () => {
                closeDialog();
                offlineConflictPending = false;
                cloudSyncReady = true;
                const payload = getLocalPayload();
                const stamp = StorageManager.updatedAt;
                saveCloudData(payload)
                    .then((res) => {
                        // 离线时 saveCloudData 会提前返回 null，不能当作成功
                        if (res == null && !isOnline()) {
                            showToast('同步失败，请检查网络');
                            return;
                        }
                        StorageManager.markSynced(stamp);
                    })
                    .catch(() => {
                        showToast('同步失败，请检查网络');
                    });
            },
            onCancel: () => {
                closeDialog();
                offlineConflictPending = false;
                cloudSyncReady = false;
                applyCloudToLocal(cloudImages, cloudCategories, cloudTrash);
                StorageManager.markSynced(cloudUpdatedAt);
                cloudSyncReady = true;
                showToast('已以云端数据为准');
            }
        });
        return;
    }

    // 云端优先：直接覆盖本地（即使云端数组为空也照做，代表用户清空了数据）
    cloudSyncReady = false; // 应用期间关闸，避免 saveData 把中间态推回云端
    applyCloudToLocal(cloudImages, cloudCategories, cloudTrash);
    StorageManager.markSynced(cloudUpdatedAt);
    cloudSyncReady = true;
}

// 对外入口：同步结束后再判断是否需要弹出首次引导面板
async function syncOnLoad() {
    await syncOnLoadCore();
    maybeShowLoginGuide();
}

// ===== 网络恢复：自动补一次静默合并同步 =====
window.addEventListener('online', () => {
    clearOfflineFlag();
    if (getToken()) syncOnLoad();
});
window.addEventListener('offline', notifyOffline);

function promptNewCategory() {
    closeCategoryMenu();
    openDialog({
        title: '新建分类',
        input: true,
        placeholder: '例如：二次元、便签',
        confirmText: '创建',
        onConfirm: () => {
            const name = document.getElementById('dialog-input').value.trim();
            if (!name) { dialogError('分类名称不能为空'); return; }
            if (name === ALL_CATEGORY || categories.includes(name)) { dialogError('该分类已存在'); return; }

            categories.push(name);
            saveCategories();
            currentCategory = name;
            if (isOrganizeMode) toggleOrganizeMode();
            closeDialog();
            renderCategoryMenu();
            rerenderGallery();
        }
    });
}

function promptDeleteCategory() {
    closeCategoryMenu();
    if (currentCategory === ALL_CATEGORY) { showToast('「全部」是筛选视图，不能删除'); return; }
    if (currentCategory === DEFAULT_CATEGORY) { showToast('「默认」分类不能删除'); return; }

    const target = currentCategory;
    openDialog({
        title: '删除分类',
        message: `确定删除「${target}」吗？该分类下的贴纸会移入「默认」。`,
        confirmText: '删除',
        danger: true,
        onConfirm: () => {
            categories = categories.filter(c => c !== target);
            imagesData.forEach(item => {
                if (item.category === target) item.category = DEFAULT_CATEGORY;
            });
            currentCategory = ALL_CATEGORY;
            saveCategories();
            saveToStorage();
            if (isOrganizeMode) toggleOrganizeMode();
            closeDialog();
            renderCategoryMenu();
            rerenderGallery();
            showToast('分类已删除，贴纸已移入默认');
        }
    });
}

function promptMoveCategory() {
    if (selectedForDeletion.size === 0) {
        showToast('请先选择要移动的贴纸');
        return;
    }

    const targets = categories;
    if (targets.length === 0) {
        showToast('暂无分类，请先新建分类');
        return;
    }

    openDialog({
        title: '移至分类',
        categories: targets,
        onSelect: (name) => {
            selectedForDeletion.forEach(index => {
                if (imagesData[index]) imagesData[index].category = name;
            });
            syncCategories();
            saveCategories();
            saveToStorage();
            selectedForDeletion.clear();
            updateSelectedCount();
            closeDialog();
            if (isOrganizeMode) toggleOrganizeMode();
            renderCategoryMenu();
            rerenderGallery();
            showToast(`已移动到「${name}」`);
            playSound('success');
        }
    });
}

categoryBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (categoryMenuEl.classList.contains('show')) {
        closeCategoryMenu();
    } else {
        renderCategoryMenu();
        categoryMenuEl.classList.add('show');
    }
});

window.addEventListener('click', (e) => {
    if (!categoryMenuEl.classList.contains('show')) return;
    if (e.target.closest('#category-menu') || e.target.closest('#category-btn')) return;
    closeCategoryMenu();
});
