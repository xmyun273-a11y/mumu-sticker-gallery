/* ===== 云端 API：token、统一请求、登录注册、数据同步 ===== */
let cloudSyncReady = false; // 初始拉取完成前不触发自动同步
let offlineNotified = false; // 离线提示只在每次断网时提示一次
let forceOffline = false; // 因请求失败（假在线/突然断网）触发的强制离线熔断

function isOnline() {
    if (forceOffline) return false; // 如果已熔断，直接判定离线
    return typeof navigator === 'undefined' || navigator.onLine !== false;
}

// 离线提示：仅登录用户提示一次，避免刷屏
function notifyOffline() {
    if (!isOnline() && getToken() && !offlineNotified) {
        offlineNotified = true;
        showToast('当前离线，数据暂存本地');
    }
}

function clearOfflineFlag() {
    offlineNotified = false;
    forceOffline = false; // 网络恢复事件触发时，解除熔断
}

function getToken() {
    return Platform.storage.get(TOKEN_KEY) || '';
}

// 令牌失效（401）：清掉本地令牌并提示一次。
// 不处理的话，saveData 里的 .catch(()=>{}) 会把 401 吞掉，同步静默失效，用户以为数据丢了。
let tokenExpiredNotified = false;
function handleTokenExpired() {
    if (!getToken()) return;
    Platform.storage.remove(TOKEN_KEY);
    Platform.storage.remove(USERNAME_KEY);
    if (tokenExpiredNotified) return;
    tokenExpiredNotified = true;
    showToast('登录已过期，请重新登录（贴纸仍保存在本地）');
}

function authHeaders() {
    return { 'Authorization': `Bearer ${getToken()}` };
}

// 统一 fetch：解析 JSON，非 2xx 抛出可读错误
async function requestJSON(url, options) {
    let res;
    try {
        res = await Platform.request(url, options);
    } catch (err) {
        // 捕获到网络层异常（如假在线、突然断网），触发强制离线
        forceOffline = true;
        notifyOffline();
        throw err;
    }

    // 如果拿到了响应（哪怕是 500/404，说明网络是通的），立刻解除强制离线
    if (forceOffline) {
        forceOffline = false;
    }

    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    // 带令牌的请求被 401 拒绝 = 令牌失效；登录/注册接口不带 Authorization，不会误判
    if (res.status === 401 && options && options.headers && options.headers.Authorization) {
        handleTokenExpired();
    }
    if (!res.ok) {
        const rawDetail = data && typeof data === 'object' ? (data.detail || data.message) : '';
        const detail = typeof rawDetail === 'string' ? rawDetail : (rawDetail ? JSON.stringify(rawDetail) : '');
        throw new Error(detail || `请求失败（${res.status}）`);
    }
    return data;
}

async function login(username, password) {
    const body = new URLSearchParams();
    body.append('username', username);
    body.append('password', password);
    const data = await requestJSON(`${API_BASE}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body
    });
    if (!data || !data.access_token) throw new Error('登录失败：未返回 access_token');
    Platform.storage.set(TOKEN_KEY, data.access_token);
    Platform.storage.set(USERNAME_KEY, username);
    closeDialog();
    location.reload();
}

async function register(username, password) {
    const body = new URLSearchParams();
    body.append('username', username);
    body.append('password', password);
    const data = await requestJSON(`${API_BASE}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body
    });
    // 后端若直接返回 token 则复用，否则注册成功后自动登录
    if (data && data.access_token) {
        Platform.storage.set(TOKEN_KEY, data.access_token);
        Platform.storage.set(USERNAME_KEY, username);
        closeDialog();
        location.reload();
        return;
    }
    await login(username, password);
}

async function fetchCloudData() {
    return requestJSON(`${API_BASE}/api/data`, { headers: authHeaders() });
}

async function saveCloudData(data) {
    if (!isOnline()) { notifyOffline(); return null; } // 离线时不发请求，联网后整份补同步
    return requestJSON(`${API_BASE}/api/data`, {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    });
}

// 图片上传：FormData 提交，成功返回云端 URL
async function uploadImageFile(fileBlob) {
    if (!isOnline()) { notifyOffline(); throw new Error('当前处于离线状态，无法上传图片'); }
    const form = new FormData();
    form.append('file', fileBlob, 'upload.webp');
    const data = await requestJSON(`${API_BASE}/api/upload`, {
        method: 'POST',
        headers: authHeaders(), // 不手动设 Content-Type，交给浏览器带 boundary
        body: form
    });
    const url = data && (data.url || data.data && data.data.url);
    if (!url) throw new Error('上传失败：未返回图片地址');
    return url;
}
