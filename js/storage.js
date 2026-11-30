/* ===== 本地存储：版本迁移、分类、回收站 ===== */
const STORAGE_KEY = 'mumu_sticker_gallery_physics';
const CATEGORY_KEY = 'mumu_sticker_categories'; // 旧版分类键，仅用于迁移读取
const SCHEMA_VERSION = '1.1';
const DEFAULT_CATEGORY = '默认';
const ALL_CATEGORY = '全部';
const TRASH_MAX_AGE = 7 * 24 * 3600 * 1000; // 回收站保留 7 天
const LOCAL_MODIFIED_KEY = 'mumu_local_modified_time'; // 本地最后修改时间戳（用于离线冲突判定）

// 新贴纸唯一 ID
function genStickerId() {
    return Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

// ===== 统一本地存储管理（数据版本号 + 迁移 + 回收站） =====
const StorageManager = {
    currentVersion: SCHEMA_VERSION,
    updatedAt: 0,

    // 读取数据：兼容旧版「纯数组」，统一返回 { version, images, categories, trash, updatedAt }
    loadData() {
        const empty = { version: this.currentVersion, images: [], categories: [], trash: [], handbooks: [], updatedAt: 0 };

        let raw = null;
        try { raw = JSON.parse(Platform.storage.get(STORAGE_KEY)); } catch (e) { raw = null; }

        // 旧版分类键（独立存储），仅用于迁移补全
        let legacyCategories = [];
        try {
            const saved = JSON.parse(Platform.storage.get(CATEGORY_KEY));
            if (Array.isArray(saved)) legacyCategories = saved.filter(c => typeof c === 'string' && c);
        } catch (e) {}

        // 情况一：没有任何数据
        if (raw == null) return empty;

        // 情况二：旧版格式（直接是数组）→ 自动转换并补全 version
        if (Array.isArray(raw)) {
            const migrated = {
                version: this.currentVersion,
                images: this.normalizeImages(raw),
                categories: legacyCategories,
                trash: [],
                handbooks: [],
                updatedAt: Date.now()
            };
            this.saveData(migrated.images, migrated.categories, migrated.trash); // 立即落盘迁移结果
            return migrated;
        }

        // 情况三：v1.0 / v1.1 对象格式
        if (typeof raw === 'object') {
            return {
                version: raw.version || this.currentVersion,
                images: this.normalizeImages(raw.images),
                categories: Array.isArray(raw.categories)
                    ? raw.categories.filter(c => typeof c === 'string' && c)
                    : legacyCategories,
                trash: this.cleanTrash(raw.trash),
                handbooks: this.normalizeHandbooks(raw.handbooks),
                updatedAt: Number(raw.updatedAt) || 0
            };
        }

        return empty;
    },

    // 兼容旧数据：字符串 → { src, category }；同一张图（src 相同）只保留一份
    normalizeImages(list) {
        if (!Array.isArray(list)) return [];
        const seen = new Set();
        const out = [];
        list.forEach(item => {
            if (!item) return;
            const src = typeof item === 'string' ? item : item.src;
            if (typeof src !== 'string') return;
            if (seen.has(src)) return;
            seen.add(src);
            out.push({
                id: (typeof item === 'object' && item.id) ? item.id : genStickerId(),
                src,
                category: typeof item === 'string' ? DEFAULT_CATEGORY : (item.category || DEFAULT_CATEGORY)
            });
        });
        return out;
    },

    // 手账多本：清洗字段，保证 id / title / pages / updatedAt 完整
    normalizeHandbooks(list) {
        if (!Array.isArray(list)) return [];
        return list.filter(item => item && Array.isArray(item.pages)).map(item => ({
            id: item.id || genStickerId(),
            title: typeof item.title === 'string' && item.title ? item.title : '我的手账',
            current: Number(item.current) || 0,
            pages: item.pages,
            updatedAt: Number(item.updatedAt) || Date.now()
        }));
    },

    // 回收站：格式化、补齐 id，并清理超过 7 天的项目
    cleanTrash(list) {
        if (!Array.isArray(list)) return [];
        const now = Date.now();
        return list
            .filter(item => item && typeof item.src === 'string')
            .map(item => {
                const entry = {
                    id: item.id || genStickerId(),
                    src: item.src,
                    category: item.category || DEFAULT_CATEGORY,
                    deletedAt: Number(item.deletedAt) || now
                };
                if (item.src === 'note') {
                    entry.title = item.title || '无标题便签';
                    entry.html = item.html || '';
                }
                return entry;
            })
            .filter(item => now - item.deletedAt <= TRASH_MAX_AGE);
    },

    // 给缺少 id 的旧贴纸就地补 id（保存前兜底）
    ensureIds(list) {
        if (!Array.isArray(list)) return;
        list.forEach(item => {
            if (item && !item.id) item.id = genStickerId();
        });
    },

    // 本地最后修改时间（用于判断是否存在未同步的离线修改）
    getLocalModifiedTime() {
        return Number(Platform.storage.get(LOCAL_MODIFIED_KEY) || 0) || 0;
    },

    // 与云端对齐后把本地修改时间重置为云端时间，避免下次误判为离线修改
    markSynced(time) {
        Platform.storage.set(LOCAL_MODIFIED_KEY, String(Number(time) || 0));
    },

    // 保存数据：自动附带版本号与最新时间戳，并立即推送云端（不再防抖）
    saveData(images, categories, trash, handbooks) {
        const now = Date.now();
        this.updatedAt = now;
        this.ensureIds(images);
        this.ensureIds(trash);
        const books = Array.isArray(handbooks)
            ? handbooks
            : (typeof handbookList !== 'undefined' && Array.isArray(handbookList) ? handbookList : []);
        const payload = {
            version: this.currentVersion,
            images: Array.isArray(images) ? images : [],
            categories: Array.isArray(categories) ? categories : [],
            trash: Array.isArray(trash) ? trash : [],
            handbooks: this.normalizeHandbooks(books),
            updatedAt: now
        };
        const ok = Platform.storage.set(STORAGE_KEY, JSON.stringify(payload));
        if (!ok) { showToast('存储满了！请删除一些贴纸。'); return false; }
        Platform.storage.set(LOCAL_MODIFIED_KEY, String(now)); // 记录本地修改时间
        if (!isOnline()) { notifyOffline(); return true; } // 离线：只落本地，联网后整份补同步
        // 云端绝对覆盖模式：每次落盘后立刻推一次，合并/拉取期间由 cloudSyncReady 闸门拦住
        if (cloudSyncReady && getToken()) {
            saveCloudData(payload).catch(() => {});
        }
        return true;
    }
};

const storedData = StorageManager.loadData();
StorageManager.updatedAt = storedData.updatedAt;
const imagesData = storedData.images;
let categories = storedData.categories;
let trashData = storedData.trash;
// 手账多本列表：与贴纸同载荷存储，随 saveData 一起走 LWW 云同步
let handbookList = storedData.handbooks || [];

// 旧版单本手账（mumu_handbook_draft）迁移为列表第一本书，迁移后删除旧 Key
(function migrateLegacyHandbook() {
    let raw = null;
    try { raw = Platform.storage.get('mumu_handbook_draft'); } catch (e) { return; }
    if (!raw) return;
    try {
        const data = JSON.parse(raw);
        if (data && Array.isArray(data.pages) && data.pages.length) {
            handbookList.push({
                id: genStickerId(),
                title: '我的手账',
                current: Number(data.current) || 0,
                pages: data.pages,
                updatedAt: Date.now()
            });
            StorageManager.saveData(imagesData, categories, trashData, handbookList);
        }
    } catch (e) {
        console.warn('旧手账迁移失败', e);
    }
    Platform.storage.remove('mumu_handbook_draft');
})();

function saveHandbookList() {
    saveToStorage();
}

let currentCategory = ALL_CATEGORY;

function syncCategories() {
    const merged = new Set([DEFAULT_CATEGORY, ...categories, ...imagesData.map(i => i.category)]);
    merged.delete(ALL_CATEGORY);
    categories = Array.from(merged);
}

function saveCategories() {
    StorageManager.saveData(imagesData, categories, trashData);
}

function isVisibleItem(item) {
    return currentCategory === ALL_CATEGORY || item.category === currentCategory;
}

function getVisibleEntries() {
    return imagesData
        .map((item, index) => ({ item, index }))
        .filter(entry => isVisibleItem(entry.item));
}

function saveToStorage() {
    StorageManager.saveData(imagesData, categories, trashData, handbookList);
}
