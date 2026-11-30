/* ===== 全局配置：配色、API 地址、存储键、音效状态 ===== */
const colorPalettes = [
    { p: '#FF9BBD', d: '#B54A6C', icon: '🌸' }, { p: '#F7E7CE', d: '#9A7652', icon: '🧁' }, 
    { p: '#CFF2F7', d: '#4A8894', icon: '🫧' }, { p: '#B48EB1', d: '#5D385A', icon: '🪻' }, 
    { p: '#FFFACD', d: '#948B35', icon: '🍋' }, { p: '#FFAA99', d: '#AB4533', icon: '🍑' }, 
    { p: '#D4E2D4', d: '#526D52', icon: '🌿' }, { p: '#E8E2F2', d: '#6A5A82', icon: '🔮' }  
];

// ===== 图标包：换主题时随机抽一套，让界面图标也换风格 =====
const IconPacks = [
    { upload: '🌸', shelf: '📚', organize: '✨', category: '📁', account: '👤', trash: '🗑️', logout: '🚪' }, // 可爱风
    { upload: '🌊', shelf: '🐚', organize: '🫧', category: '🐟', account: '🧜‍♀️', trash: '♻️', logout: '🚪' }, // 海洋风
    { upload: '➕', shelf: '📝', organize: '🗂️', category: '📂', account: '👥', trash: '🗑️', logout: '🚪' }  // 极简风
];


// ===== 云端 API 配置与请求封装 =====
const API_BASE = (location.hostname === '127.0.0.1' || location.hostname === 'localhost')
    ? 'http://127.0.0.1:8000'
    : '';
const TOKEN_KEY = 'mumu_token';
const USERNAME_KEY = 'mumu_username';

// ===== AI 抠图资源地址（@imgly/background-removal）=====
// 默认走同源：把官方包的构建产物放到 web 根目录下的 assets/lib 与 assets/dist（见 README「可选功能」）。
// 想换成 CDN 或自己的对象存储，只改这两行即可。
const AI_REMBG_LIB_URL = '/assets/lib/index.mjs';
const AI_REMBG_ASSET_PATH = '/assets/dist/';


// ===== 音效状态与基础变量 =====
const SOUND_MUTED_KEY = 'mumu_sound_muted';
let isMuted = Platform.storage.get(SOUND_MUTED_KEY) === '1';
let audioCtx = null;
let lastThudTime = 0;
