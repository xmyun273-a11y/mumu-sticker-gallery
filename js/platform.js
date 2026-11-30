// ===== 平台抽象层：统一存储与网络请求 =====
const Platform = {
    // 后续接入 Capacitor 时，只需在此处判断环境并切换实现
    isNative: () => false, // 预留判断
    
    storage: {
        get: (key) => {
            try { return localStorage.getItem(key); } 
            catch (e) { console.warn('Storage get error:', e); return null; }
        },
        set: (key, value) => {
            try { localStorage.setItem(key, value); return true; } 
            catch (e) { console.warn('Storage set error:', e); return false; }
        },
        remove: (key) => {
            try { localStorage.removeItem(key); } 
            catch (e) { console.warn('Storage remove error:', e); }
        }
    },

    request: async (url, options = {}) => {
        // 预留：如果是原生环境，这里可以替换为原生 HTTP 请求（如 CapacitorHttp）
        // 目前 Web 环境下依然使用 fetch
        return fetch(url, options);
    }
};
