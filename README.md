# 沐沐的贴纸展览馆 · Tz

![界面预览](docs/screenshot.png)

一个用物理引擎和手势驱动的「情绪化相册」。贴纸不是躺在瀑布流里，而是能被拖、被甩、被捏合、被旋转，像真的贴在手账本上。

当前版本：**v1.7.6**

## 功能

| 模块 | 说明 |
|---|---|
| 🖼️ 展览模式 | 贴纸以 3D 悬浮感排布，可拖拽查看 |
| 🏀 丢丢模式 | 抓住贴纸甩出去，Matter.js 负责碰撞、皮筋回弹与惯性 |
| 🌊 水族馆模式 | 贴纸像鱼一样游动，指针靠近会自动避让，含 5 档速度 |
| 📝 便签本 | 带贴纸层的便签，支持拖拽、缩放、旋转与草稿保存 |
| 📚 手账簿 | A5 多页手账，元素可拖拽 / 等比缩放 / 旋转，**整张纸都是操作区** |
| ✂️ 智能抠图 | 纯前端去背 + 白边扩展（可选功能，需自备模型） |
| ☁️ 云同步 | 本地优先 + LWW（最后写入覆盖），可选账号系统 |

音效全部由 Web Audio API 实时合成（正弦波 + 指数衰减包络），仓库内没有任何音频素材。

## 技术栈

- **前端**：原生 HTML / CSS / JavaScript（ES6+）。传统 `<script src>` 顺序加载，无构建步骤，改完刷新即可。
- **物理**：Matter.js，已本地化到 `js/lib/matter.min.js`，不依赖 CDN。
- **后端**：FastAPI + SQLAlchemy + SQLite，单文件 `main.py`。
- **手势**：Pointer Events + 指针捕获（元素手柄）、Touch Events（整纸双指）、两套坐标系隔离。
- **部署**：Nginx 托管静态资源并反代 `/api/`，后端由 systemd 常驻。

## 目录结构

```
index.html           主页面（只留 DOM 结构）
css/                 base / layout / components / handbook
js/                  按顺序加载，全局作用域，便于内联事件
  config.js          全局配置：配色、API 地址、AI 抠图资源地址
  platform.js        平台抽象层：localStorage 读写统一入口
  api.js             网络请求，含离线熔断
  storage.js         数据管理 + 云同步（LWW）
  physics.js         丢丢模式
  gallery-modes.js   展览 / 水族馆
  notebook.js        便签
  handbook.js        手账簿（含手势、手柄、翻页）
  audio.js           Web Audio 音效合成
assets/              花卉素材
builder/             Capacitor 打包脚手架
main.py              后端服务
```

## 快速开始

### 方式一：只跑前端（零依赖）

```bash
python -m http.server 5500
```

打开 <http://127.0.0.1:5500> 即可。数据存在浏览器 localStorage，后端不启动也能完整使用，云同步会自动跳过。

### 方式二：前后端一起跑

```bash
pip install -r requirements.txt
cp .env.example .env      # Windows: copy .env.example .env
# 编辑 .env，把 SECRET_KEY 换成一串随机字符
uvicorn main:app --reload --port 8000
```

前端通过 `localhost` / `127.0.0.1` 访问时，`js/config.js` 会自动把 API 指向 `http://127.0.0.1:8000`；其它域名下走同源 `/api`。所以生产环境用 Nginx 把 `/api/` 反代到 8000 端口即可，前端不需要改配置。

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `SECRET_KEY` | 每次启动随机生成 | JWT 签名密钥。**生产环境必须显式配置**，否则每次重启旧令牌全部失效 |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080` | 令牌有效期（分钟），默认 7 天 |
| `CORS_ORIGINS` | `*` | 允许跨域的前端来源，逗号分隔；填了具体域名才会开启携带凭证 |
| `DATABASE_URL` | `sqlite:///./sticker_gallery.db` | 数据库连接串，非 SQLite 时不传 `check_same_thread` |

## 可选功能：AI 智能抠图

仓库**不包含**模型文件（体积大，且需要自行构建）。想启用：

1. `npm i @imgly/background-removal`
2. 把包里的 `dist/index.mjs` 放到 `assets/lib/index.mjs`，模型文件放到 `assets/dist/`
3. 若放在别处，修改 `js/config.js` 中的 `AI_REMBG_LIB_URL` 与 `AI_REMBG_ASSET_PATH`

不配置也能正常使用，只是点「一键智能抠图」时会提示资源加载失败。

## 数据与隐私

- 默认所有数据只存在浏览器 localStorage，不上传任何东西；
- 登录后启用云同步：每次保存立即 `POST` 到后端，刷新时以云端数据为准；
- 后端把每个用户的完整数据以单个 JSON 字段存入 SQLite，结构简单，便于自行替换存储层；
- 仓库不含任何真实用户数据，`*.db` 已在 `.gitignore` 中忽略。

## 已知限制

- 云同步是「最后写入覆盖」，多设备同时编辑会丢掉较晚的那份；
- 手账输入依赖 `visualViewport` 处理键盘遮挡，较老的浏览器可能错位；
- v1.7.5 之前的手账角度数据曾被 `normalizeElements` 误清空，旧数据无法恢复。

## 许可

本项目（代码与素材）以 **MIT** 协议开源，详见 [LICENSE](LICENSE)。

> `assets/flower-materials/` 下的花卉素材由作者使用 AI 生成，再经超分与抠图二次处理得到，随项目一并提供，可自由使用。
