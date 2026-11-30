/* handbook.js —— A5 手账本骨架：翻页 / 底纹 / 新建页（v1.7.2 beta1）
   全部逻辑封装在 window.HandbookManager 内，不污染全局作用域。 */
(function () {
    'use strict';

    const TEMPLATES = ['blank', 'lined', 'grid'];
    const SWIPE_THRESHOLD = 50;
    const SWIPE_GUARD = 8;

    // 数据模型：book 指向 handbookList 中的当前书（多本化）
    let book = null;
    let currentHandbookId = '';

    let maxZ = 1;
    let hbFileInput = null;

    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

    // 兼容旧数据：补齐 elements 并清洗字段
    function normalizeElements(list) {
        if (!Array.isArray(list)) return [];
        return list.filter(function (item) {
            return item && (item.type === 'text' || item.type === 'sticker');
        }).map(function (item) {
            const base = {
                id: item.id || ('el_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
                type: item.type,
                x: typeof item.x === 'number' ? item.x : 50,
                y: typeof item.y === 'number' ? item.y : 50,
                zIndex: typeof item.zIndex === 'number' ? item.zIndex : 1,
                rotate: typeof item.rotate === 'number' ? item.rotate : 0
            };
            if (item.type === 'text') {
                base.text = typeof item.text === 'string' ? item.text : '';
                base.fontSize = item.fontSize || 14;
                // 文字块缩放过：保留宽高，避免重载后被抹回默认
                if (typeof item.w === 'number' && item.w > 0) base.w = item.w;
                if (typeof item.h === 'number' && item.h > 0) base.h = item.h;
            } else {
                base.src = item.src || '';
                base.w = item.w || 100;
                base.h = item.h || 100;
            }
            return base;
        });
    }

    function nextZ(page) {
        let z = 0;
        (page.elements || []).forEach(function (item) { z = Math.max(z, item.zIndex || 0); });
        maxZ = z + 1;
        return maxZ;
    }

    let shell = null;
    let stage = null;
    let prevBtn = null;
    let nextBtn = null;
    let templateBtn = null;
    let addBtn = null;
    let indicator = null;
    let sheets = [];
    let built = false;

    /* ===== 手账列表（数据落在主站 StorageManager 载荷里） ===== */
    function getBooks() {
        return (typeof handbookList !== 'undefined' && Array.isArray(handbookList)) ? handbookList : [];
    }

    function normalizePages(pages) {
        const list = (Array.isArray(pages) && pages.length)
            ? pages
            : [{ template: 'blank' }, { template: 'lined' }];
        return list.map(function (p) {
            const tpl = p && p.template;
            return {
                template: TEMPLATES.indexOf(tpl) >= 0 ? tpl : 'blank',
                elements: normalizeElements(p && p.elements)
            };
        });
    }

    function createBook(title) {
        const now = Date.now();
        const nb = {
            id: 'hb_' + now + '_' + Math.random().toString(36).slice(2, 6),
            title: title || '我的手账',
            current: 0,
            pages: normalizePages(null),
            updatedAt: now
        };
        getBooks().push(nb);
        return nb;
    }

    function loadBook(bookId) {
        const list = getBooks();
        if (!list.length) createBook();

        const pool = getBooks();
        const target = bookId
            ? pool.find(function (b) { return b.id === bookId; })
            : pool.find(function (b) { return b.id === currentHandbookId; });

        book = target || pool[0];
        currentHandbookId = book.id;
        book.pages = normalizePages(book.pages);

        const c = parseInt(book.current, 10);
        book.current = (c >= 0 && c < book.pages.length) ? c : 0;
    }

    function saveBook() {
        if (!book) return;
        book.updatedAt = Date.now();
        if (typeof saveHandbookList === 'function') saveHandbookList();
    }

    // 键盘避让：输入框底部超出可视区时，整体上移舞台
    function ensureInputVisible(ta) {
        if (!stage) return;
        stage.style.transform = '';
        const vv = window.visualViewport;
        const viewH = vv ? vv.height : window.innerHeight;
        const over = ta.getBoundingClientRect().bottom - viewH + 24;
        if (over > 0) stage.style.transform = 'translateY(-' + Math.min(over, 220) + 'px)';
    }

    // 标题随当前书变化
    function syncTitle() {
        const el = shell && shell.querySelector('.hb-title');
        if (el && book) el.textContent = '✍️ ' + book.title;
    }

    /* ===== DOM 构建（只做一次） ===== */
    function build() {
        if (built) return;
        shell = document.getElementById('handbook-shell');
        if (!shell) return;

        shell.innerHTML =
            '<div class="hb-head">' +
                '<button class="hb-mini-btn" id="hb-books-btn" type="button">📚 书单</button>' +
                '<span class="hb-title">✍️ 沐沐的手账本</span>' +
                '<button class="hb-mini-btn" id="hb-newbook-btn" type="button">➕ 新建</button>' +
                '<span class="hb-sub">A5 · 轻手账</span>' +
            '</div>' +
            '<div class="hb-stage" id="hb-stage"></div>' +
            '<div class="hb-dock">' +
                '<div class="hb-group">' +
                    '<button class="hb-btn hb-nav" id="hb-prev" type="button" aria-label="上一页">‹</button>' +
                    '<span class="hb-indicator" id="hb-indicator">1 / 1</span>' +
                    '<button class="hb-btn hb-nav" id="hb-next" type="button" aria-label="下一页">›</button>' +
                '</div>' +
                '<span class="hb-divider"></span>' +
                '<div class="hb-group">' +
                    '<button class="hb-btn" id="hb-text-btn" type="button" aria-label="文字块" title="文字块">T</button>' +
                    '<button class="hb-btn" id="hb-sticker-btn" type="button" aria-label="贴纸" title="贴纸"><i class="hb-ico-sticker"></i></button>' +
                    '<button class="hb-btn" id="hb-template" type="button" aria-label="切换底纹" title="切换底纹">▤</button>' +
                    '<button class="hb-btn" id="hb-add" type="button" aria-label="新建页" title="新建页">＋</button>' +
                '</div>' +
            '</div>' +
            '<input type="file" id="hb-file-input" accept="image/*" hidden>';

        stage = document.getElementById('hb-stage');
        prevBtn = document.getElementById('hb-prev');
        nextBtn = document.getElementById('hb-next');
        templateBtn = document.getElementById('hb-template');
        addBtn = document.getElementById('hb-add');
        indicator = document.getElementById('hb-indicator');

        sheets = [0, 1, 2].map(function () {
            const el = document.createElement('section');
            el.className = 'hb-sheet tpl-blank pos-hidden';
            const folio = document.createElement('span');
            folio.className = 'hb-folio';
            el.appendChild(folio);
            stage.appendChild(el);
            return el;
        });

        prevBtn.addEventListener('click', goPrev);
        nextBtn.addEventListener('click', goNext);
        templateBtn.addEventListener('click', cycleTemplate);
        addBtn.addEventListener('click', addPage);
        document.getElementById('hb-text-btn').addEventListener('click', addTextBlock);
        document.getElementById('hb-sticker-btn').addEventListener('click', function (e) {
            // 阻止冒泡，避免被全局“点外关闭”立刻收掉面板
            e.stopPropagation();
            if (typeof openStickerPanel !== 'function') { hbFileInput.click(); return; }
            window.isHandbookStickerMode = true;
            openStickerPanel();
        });

        // 编辑页头部：书单 / 新建
        document.getElementById('hb-books-btn').addEventListener('click', function () {
            if (typeof openHandbookList === 'function') openHandbookList();
        });
        document.getElementById('hb-newbook-btn').addEventListener('click', function () {
            // 新建前先问书名，取消则不创建
            openDialog({
                title: '起个名字',
                input: true,
                value: '我的新手账',
                placeholder: '我的新手账',
                confirmText: '创建',
                onConfirm: function () {
                    const name = document.getElementById('dialog-input').value;
                    closeDialog();
                    const title = (name || '').trim() || '我的新手账';
                    const nb = createBook(title);
                    saveBook();
                    loadBook(nb.id);
                    syncTitle();
                    render();
                }
            });
        });
        // 点击标题改名
        const titleEl = shell.querySelector('.hb-title');
        if (titleEl) {
            titleEl.addEventListener('click', function () {
                if (!book) return;
                openDialog({
                    title: '起个名字',
                    input: true,
                    value: book.title || '我的手账',
                    confirmText: '保存',
                    onConfirm: function () {
                        const name = document.getElementById('dialog-input').value;
                        closeDialog();
                        const title = (name || '').trim();
                        if (!title) return;
                        book.title = title;
                        saveBook();
                        syncTitle();
                    }
                });
            });
        }

        hbFileInput = document.getElementById('hb-file-input');
        hbFileInput.addEventListener('change', handleStickerPick);

        bindGestures();
        bindStageGestures();   // 选中态的整纸手势（单指空白拖 / 双指缩放旋转）
        // 点击空白处：取消所有选中态（手势刚补发的 click 要吞掉）
        stage.addEventListener('click', function (e) {
            if (Date.now() - lastGestureTs < 350) return;
            if (e.target.closest('.hb-element, .text-block, .sticker, .hb-del-btn, .hb-resize-handle')) return;
            clearSelection();
        });
        // 手账内部双击不冒泡到主站（避免触发换主题）
        shell.addEventListener('dblclick', function (e) { e.stopPropagation(); });
        built = true;
    }

    /* ===== 渲染：DOM 只保留前 / 当前 / 后三页轮转 ===== */
    function render() {
        if (!stage || !book) return;
        const total = book.pages.length;

        indicator.textContent = (book.current + 1) + ' / ' + total;
        prevBtn.disabled = book.current <= 0;
        nextBtn.disabled = book.current >= total - 1;

        const roles = [
            { offset: -1, pos: 'pos-prev' },
            { offset: 0, pos: 'pos-current' },
            { offset: 1, pos: 'pos-next' }
        ];

        roles.forEach(function (role) {
            const el = sheets[role.offset + 1];
            const idx = book.current + role.offset;
            const visible = idx >= 0 && idx < total;
            const nextPos = visible ? role.pos : 'pos-hidden';
            const prevPos = el.dataset.pos || '';

            // 从最左跨到最右（跨越两张纸）时不做动画，避免纸片横穿屏幕
            const jump = (prevPos === 'pos-prev' && nextPos === 'pos-next') ||
                         (prevPos === 'pos-next' && nextPos === 'pos-prev');

            el.className = 'hb-sheet tpl-' + (visible ? book.pages[idx].template : 'blank') +
                           ' ' + nextPos + (jump ? ' no-anim' : '');
            el.dataset.pos = nextPos;
            el.querySelector('.hb-folio').textContent = visible ? String(idx + 1) : '';
            renderElements(el, visible ? book.pages[idx] : null);

            if (jump) {
                void el.offsetWidth; // 强制回流后再恢复过渡
                requestAnimationFrame(function () { el.classList.remove('no-anim'); });
            }
        });
    }

    /* ===== 操作 ===== */
    function goPrev() {
        if (book.current <= 0) return;
        clearSelection(true);   // 翻页即退出操作锁，避免 selectedEl 指向已销毁的节点
        if (typeof playSound === 'function') playSound('swish', 0.7);
        book.current -= 1;
        saveBook();
        render();
    }

    function goNext() {
        if (book.current >= book.pages.length - 1) return;
        clearSelection(true);   // 翻页即退出操作锁，避免 selectedEl 指向已销毁的节点
        if (typeof playSound === 'function') playSound('swish', 0.7);
        book.current += 1;
        saveBook();
        render();
    }

    // 当前页底纹：空白 → 横线 → 方格 → 空白
    function cycleTemplate() {
        const page = book.pages[book.current];
        if (!page) return;
        page.template = TEMPLATES[(TEMPLATES.indexOf(page.template) + 1) % TEMPLATES.length];
        saveBook();
        render();
    }

    // 在当前页后插入一张空白页并跳过去
    function addPage() {
        book.pages.splice(book.current + 1, 0, { template: 'blank', elements: [] });
        book.current += 1;
        saveBook();
        render();
    }

    /* ===== 页内元素：文字块 / 贴纸 ===== */
    function renderElements(sheetEl, page) {
        const old = sheetEl.querySelector('.hb-layer');
        if (old) old.remove();
        if (!page) return;

        const layer = document.createElement('div');
        layer.className = 'hb-layer';

        (page.elements || []).forEach(function (item) {
            layer.appendChild(item.type === 'text' ? buildTextEl(item) : buildStickerEl(item));
        });
        sheetEl.appendChild(layer);
    }

    function buildTextEl(item) {
        // 统一外层容器：定位、拖拽、选中都作用在 .hb-element 上
        const el = document.createElement('div');
        el.className = 'hb-element hb-element-text';
        el.dataset.id = item.id;   // v1.7.5：新增元素后按 id 找回 DOM 节点并自动选中
        el.style.left = item.x + '%';
        el.style.top = item.y + '%';
        el.style.zIndex = item.zIndex;
        if (item.rotate) el.style.transform = 'rotate(' + item.rotate + 'deg)';
        if (item.w) el.style.width = item.w + 'px';
        if (item.h) el.style.height = item.h + 'px';

        const block = document.createElement('div');
        block.className = 'text-block';

        const ta = document.createElement('textarea');
        ta.className = 'text-input';
        ta.value = item.text || '';
        ta.style.fontSize = item.fontSize + 'px';
        ta.addEventListener('focus', function () {
            item.zIndex = nextZFor(item);   // 聚焦置顶
            el.style.zIndex = item.zIndex;
            // 键盘弹起时把舞台整体上移，保证输入框不被遮挡
            setTimeout(function () { ensureInputVisible(ta); }, 260);
            if (window.visualViewport) {
                ta._vvHandler = function () { ensureInputVisible(ta); };
                window.visualViewport.addEventListener('resize', ta._vvHandler);
                window.visualViewport.addEventListener('scroll', ta._vvHandler);
            }
        });
        ta.addEventListener('input', function () {
            item.text = ta.value;
            ta.style.height = 'auto';
            ta.style.height = ta.scrollHeight + 'px';
        });
        ta.addEventListener('blur', function () {
            if (ta._vvHandler && window.visualViewport) {
                window.visualViewport.removeEventListener('resize', ta._vvHandler);
                window.visualViewport.removeEventListener('scroll', ta._vvHandler);
                ta._vvHandler = null;
            }
            if (stage) stage.style.transform = '';
            saveBook();
        });

        block.appendChild(ta);
        el.appendChild(block);
        bindElementDrag(el, item);
        return el;
    }

    function buildStickerEl(item) {
        const el = document.createElement('div');
        el.className = 'hb-element hb-element-sticker';
        el.dataset.id = item.id;   // v1.7.5：新增元素后按 id 找回 DOM 节点并自动选中
        el.style.left = item.x + '%';
        el.style.top = item.y + '%';
        el.style.width = item.w + 'px';
        el.style.height = item.h + 'px';
        el.style.zIndex = item.zIndex;
        if (item.rotate) el.style.transform = 'rotate(' + item.rotate + 'deg)';

        const img = document.createElement('img');
        img.className = 'sticker';
        img.src = item.src;
        img.alt = '';
        img.draggable = false; // 交给自定义拖拽，避免浏览器原生图片拖影

        el.appendChild(img);
        bindElementDrag(el, item);
        return el;
    }

    function nextZFor(item) {
        const page = book.pages[book.current];
        const z = nextZ(page);
        item.zIndex = z;
        return z;
    }

    function addTextBlock() {
        const page = book.pages[book.current];
        if (!page) return;
        if (!Array.isArray(page.elements)) page.elements = [];

        const item = {
            id: 'el_' + Date.now(),
            type: 'text',
            x: 30,
            y: 30,
            text: '',
            fontSize: 14,
            rotate: 0,
            zIndex: nextZ(page)
        };
        page.elements.push(item);
        saveBook();
        render();
        selectNewElement(item.id);   // 新建即选中（不自动聚焦，避免键盘顶飞舞台）
    }

    function handleStickerPick(e) {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!file) return;

        compressImageBlob(file, 1080)
            .then(function (blob) {
                if (typeof uploadImageFile !== 'function') throw new Error('上传模块未加载');
                return uploadImageFile(blob);
            })
            .then(function (url) {
                // 统一入口插入当前页，并收起素材库
                window.HandbookManager.addStickerFromLibrary(url);
                if (typeof closeStickerPanel === 'function') closeStickerPanel();
            })
            .catch(function (err) {
                if (window.showToast) showToast(err && err.message ? err.message : '贴纸上传失败');
            });
    }

    // canvas 压缩：长边不超过 max，导出 webp Blob（不再存 Base64）
    function compressImageBlob(file, max) {
        return new Promise(function (resolve, reject) {
            const reader = new FileReader();
            reader.onerror = reject;
            reader.onload = function () {
                const img = new Image();
                img.onerror = reject;
                img.onload = function () {
                    let w = img.width;
                    let h = img.height;
                    if (w > max || h > max) {
                        const ratio = Math.min(max / w, max / h);
                        w = Math.round(w * ratio);
                        h = Math.round(h * ratio);
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
                    canvas.toBlob(function (blob) {
                        blob ? resolve(blob) : reject(new Error('图片压缩失败'));
                    }, 'image/webp', 0.85);
                };
                img.src = reader.result;
            };
            reader.readAsDataURL(file);
        });
    }

    /* ===== 选中 = 操作锁（v1.7.5 beta3）：整张纸都是操作区 ===== */
    let selectedEl = null;        // 当前选中元素的 DOM 节点
    let selectedItem = null;      // 对应的数据对象
    let lastGestureTs = 0;        // 手势结束时间戳，用于吞掉浏览器补发的 click

    /* ===== 选中与删除（双击选中，空白处取消） ===== */
    function clearSelection(silent) {
        const had = !!selectedEl;
        document.querySelectorAll('#handbook-shell .hb-selected').forEach(function (n) {
            n.classList.remove('hb-selected');
            const b = n.querySelector('.hb-del-btn');
            if (b) b.remove();
            n.querySelectorAll('.hb-resize-handle, .hb-rotate-handle').forEach(function (h) { h.remove(); });
        });
        selectedEl = null;
        selectedItem = null;
        if (had && !silent && typeof playSound === 'function') playSound('puff', 0.85);
    }

    // 四角缩放手柄：Pointer Events + 指针捕获，与元素拖拽、翻页手势彻底隔离
    function bindResize(handle, el, item) {
        // 松手/点击也不能冒泡到舞台，否则会触发 clearSelection 丢选中态
        ['mousedown', 'touchstart', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel',
         'mousemove', 'touchmove', 'mouseup', 'touchend', 'click'].forEach(function (type) {
            handle.addEventListener(type, function (e) { e.stopPropagation(); }, { passive: false });
        });
        handle.addEventListener('pointerdown', onDown);

        function onDown(ev) {
            ev.stopPropagation();
            if (ev.cancelable) ev.preventDefault();
            handle.setPointerCapture(ev.pointerId);
            handle.classList.add('hb-handle-active');

            const startX = ev.clientX;
            const startY = ev.clientY;
            const startW = el.offsetWidth;   // 未旋转的真实宽高，避免 transform 干扰
            const startH = el.offsetHeight;
            const dir = handle.dataset.dir || 'br';
            // 左上角漂移补偿需要：纸张尺寸 + 元素起始 px 坐标
            const sheet = el.closest('.hb-sheet');
            const box = sheet ? sheet.getBoundingClientRect() : null;
            const startLeftPx = el.offsetLeft;
            const startTopPx = el.offsetTop;
            const startFontSize = item.fontSize || 14;
            let done = false;

            function onMove(e) {
                e.stopPropagation();
                if (e.cancelable) e.preventDefault();
                const dx = e.clientX - startX;
                const dy = e.clientY - startY;
                if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return; // 跳过第一帧抖动

                // 等比缩放：按拖拽主方向取比例（横向看宽、纵向看高），保证放大缩小同向
                const rawW = startW + (dir.indexOf('r') >= 0 ? dx : -dx);
                const rawH = startH + (dir.indexOf('b') >= 0 ? dy : -dy);
                let scale = Math.abs(dx) > Math.abs(dy) ? rawW / startW : rawH / startH;
                scale = Math.max(scale, 20 / startW, 20 / startH); // 宽高都不小于 20px
                const w = startW * scale;
                const h = startH * scale;

                if (item.type === 'text') {
                    el.style.width = w + 'px';
                    item.w = Math.round(w);
                    delete item.h;                  // 文字块高度永远由内容撑开
                    el.style.height = '';
                    item.fontSize = Math.max(8, Math.round(startFontSize * scale));
                    const ta = el.querySelector('.text-input');
                    if (ta) ta.style.fontSize = item.fontSize + 'px';
                } else {
                    el.style.width = w + 'px';
                    el.style.height = h + 'px';
                    item.w = Math.round(w);
                    item.h = Math.round(h);
                }

                if (!box) return;
                // 向左 / 向上拉：同步补偿 left、top，避免锚点漂移
                const leftPx = dir.indexOf('l') >= 0 ? startLeftPx + (startW - w) : startLeftPx;
                const newH = item.type === 'text' ? el.offsetHeight : h;
                const topPx = dir.indexOf('t') >= 0 ? startTopPx + (startH - newH) : startTopPx;
                const xPct = clamp((leftPx / box.width) * 100, 0, 100);
                const yPct = clamp((topPx / box.height) * 100, 0, 100);
                el.style.left = xPct + '%';
                el.style.top = yPct + '%';
                item.x = Math.round(xPct * 100) / 100;
                item.y = Math.round(yPct * 100) / 100;
            }

            function onUp() {
                if (done) return;
                done = true;
                handle.removeEventListener('pointermove', onMove);
                handle.removeEventListener('pointerup', onUp);
                handle.removeEventListener('pointercancel', onUp);
                handle.removeEventListener('lostpointercapture', onUp);
                handle.classList.remove('hb-handle-active');
                saveBook();
            }

            handle.addEventListener('pointermove', onMove, { passive: false });
            handle.addEventListener('pointerup', onUp);
            handle.addEventListener('pointercancel', onUp);
            handle.addEventListener('lostpointercapture', onUp);
        }
    }

    function deleteElement(item) {
        const page = book.pages[book.current];
        if (!page || !Array.isArray(page.elements)) return;
        const idx = page.elements.findIndex(function (it) { return it.id === item.id; });
        if (idx < 0) return;
        page.elements.splice(idx, 1);
        if (typeof playSound === 'function') playSound('puff', 0.8);
        saveBook();
        render();
    }

    // 新建元素后自动选中：按 id 找回刚渲染出来的 DOM 节点
    function selectNewElement(id) {
        if (!book || !stage || !id) return;
        const page = book.pages[book.current];
        if (!page || !Array.isArray(page.elements)) return;
        const item = page.elements.find(function (it) { return it.id === id; });
        if (!item) return;
        const sheet = sheets[1];   // render() 里当前页固定落在 sheets[1]
        const node = sheet ? sheet.querySelector('[data-id="' + id + '"]') : null;
        if (node) selectElement(node, item);
    }

    function selectElement(el, item) {
        clearSelection(true);   // 静默清除，音效在下方统一播放
        selectedEl = el;        // 选中 = 操作锁：整张纸都归这个元素
        selectedItem = item;
        el.classList.add('hb-selected');
        if (typeof playSound === 'function') playSound('bubble', 0.9);
        const btn = document.createElement('button');
        btn.className = 'hb-del-btn';
        btn.type = 'button';
        btn.textContent = '×';
        // 删除按钮完全隔离：不触发拖拽、不触发翻页
        ['mousedown', 'touchstart', 'dblclick'].forEach(function (type) {
            btn.addEventListener(type, function (e) { e.stopPropagation(); }, { passive: false });
        });
        btn.addEventListener('click', function (e) {
            e.stopPropagation();
            deleteElement(item);
        });
        el.appendChild(btn);

        // 左下角旋转手柄（兼作视觉锚点），右上角留给删除按钮
        const rot = document.createElement('div');
        rot.className = 'hb-rotate-handle';
        rot.dataset.dir = 'bl';
        rot.textContent = '↻';
        el.appendChild(rot);
        bindRotate(rot, el, item);

        // 左上 / 右下两个等比缩放手柄
        ['tl', 'br'].forEach(function (dir) {
            const h = document.createElement('div');
            h.className = 'hb-resize-handle';
            h.dataset.dir = dir;
            bindResize(h, el, item);
            el.appendChild(h);
        });
    }

    // 旋转手柄：Pointer Events + 指针捕获，围绕元素中心旋转
    function bindRotate(handle, el, item) {
        // 起始事件同样封死，防止穿透到纸张舞台触发翻页/取消选中
        ['mousedown', 'touchstart', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel',
         'mousemove', 'touchmove', 'mouseup', 'touchend', 'click'].forEach(function (type) {
            handle.addEventListener(type, function (e) { e.stopPropagation(); }, { passive: false });
        });
        handle.addEventListener('pointerdown', onDown);

        function onDown(ev) {
            ev.stopPropagation();
            if (ev.cancelable) ev.preventDefault();
            handle.setPointerCapture(ev.pointerId);
            handle.classList.add('hb-handle-active');

            // 用相对纸张的未旋转坐标算中心点，旋转后包围盒变化也不影响
            const parent = el.offsetParent || stage;
            const prect = parent.getBoundingClientRect();
            const cx = prect.left + el.offsetLeft + el.offsetWidth / 2;
            const cy = prect.top + el.offsetTop + el.offsetHeight / 2;
            const startAngle = Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI;
            const startRotate = item.rotate || 0;
            let done = false;

            function onMove(e) {
                e.stopPropagation();
                if (e.cancelable) e.preventDefault();
                const angle = Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI;
                item.rotate = Math.round(startRotate + angle - startAngle);
                el.style.transform = 'rotate(' + item.rotate + 'deg)';
            }

            function onUp() {
                if (done) return;
                done = true;
                handle.removeEventListener('pointermove', onMove);
                handle.removeEventListener('pointerup', onUp);
                handle.removeEventListener('pointercancel', onUp);
                handle.removeEventListener('lostpointercapture', onUp);
                handle.classList.remove('hb-handle-active');
                saveBook();
            }

            handle.addEventListener('pointermove', onMove, { passive: false });
            handle.addEventListener('pointerup', onUp);
            handle.addEventListener('pointercancel', onUp);
            handle.addEventListener('lostpointercapture', onUp);
        }
    }

    // ===== v1.7.5 beta3：选中态 = 操作锁。整张纸都是操作区，翻页全部让位 =====
    function bindStageGestures() {
        if (!stage) return;
        let blank = null;   // 单指空白拖动（作用于选中元素）
        let pinch = null;   // 双指缩放 + 旋转

        function sheetRect() {
            const sheet = sheets[1];
            return sheet ? sheet.getBoundingClientRect() : null;
        }

        function beginBlank(ev, box) {
            const p = ev.touches[0];
            const rect = selectedEl.getBoundingClientRect();
            blank = {
                box: box,
                grabDX: p.clientX - rect.left,
                grabDY: p.clientY - rect.top,
                startX: p.clientX,
                startY: p.clientY,
                moved: false
            };
        }

        function beginPinch(ev, box) {
            const t1 = ev.touches[0], t2 = ev.touches[1];
            const w0 = selectedEl.offsetWidth;
            const h0 = selectedEl.offsetHeight;
            pinch = {
                box: box,
                d0: Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1,
                a0: Math.atan2(t2.clientY - t1.clientY, t2.clientX - t1.clientX) * 180 / Math.PI,
                w0: w0,
                h0: h0,
                // 锚点 = 元素中心：手指在纸面哪儿都行，元素原地缩放旋转，不乱飞
                cx: selectedItem.x / 100 * box.width + w0 / 2,
                cy: selectedItem.y / 100 * box.height + h0 / 2,
                r0: selectedItem.rotate || 0,
                f0: selectedItem.fontSize || 14
            };
            selectedEl._pinch = true;
            blank = null;
        }

        function onStart(ev) {
            if (!selectedEl || !book) return;
            if (!selectedEl.isConnected) { selectedEl = null; selectedItem = null; return; }
            const box = sheetRect();
            if (!box) return;
            if (ev.target.closest('.hb-resize-handle, .hb-rotate-handle')) return;   // 手柄优先

            if (ev.touches.length >= 2) {
                ev.stopPropagation();                       // 抢在元素拖拽之前接管
                if (ev.cancelable) ev.preventDefault();
                beginPinch(ev, box);
                return;
            }
            if (ev.touches.length !== 1) return;
            if (ev.target.closest('.hb-element')) return;    // 落在元素上：交回元素自己拖
            ev.stopPropagation();                            // 掐断翻页
            beginBlank(ev, box);
        }

        function onMove(ev) {
            if (pinch) {
                if (ev.cancelable) ev.preventDefault();
                const t1 = ev.touches[0], t2 = ev.touches[1];
                if (!t1 || !t2) return;

                const d = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1;
                const a = Math.atan2(t2.clientY - t1.clientY, t2.clientX - t1.clientX) * 180 / Math.PI;

                let k = Math.max(0.2, Math.min(5, d / pinch.d0));
                if (pinch.w0 * k < 20) k = 20 / pinch.w0;
                const delta = ((a - pinch.a0) % 360 + 540) % 360 - 180;

                const w = pinch.w0 * k;
                const h = pinch.h0 * k;
                const item = selectedItem;

                if (item.type === 'text') {
                    selectedEl.style.width = w + 'px';
                    item.w = Math.round(w);
                    delete item.h;                  // 文字块高度永远由内容撑开
                    selectedEl.style.height = '';
                    item.fontSize = Math.max(8, Math.round(pinch.f0 * k));
                    const ta = selectedEl.querySelector('.text-input');
                    if (ta) ta.style.fontSize = item.fontSize + 'px';
                } else {
                    selectedEl.style.width = w + 'px';
                    selectedEl.style.height = h + 'px';
                    item.w = Math.round(w);
                    item.h = Math.round(h);
                }

                // 反解 left/top，保证元素中心原地不动
                const newH = item.type === 'text' ? selectedEl.offsetHeight : h;
                const xPct = clamp((pinch.cx - w / 2) / pinch.box.width * 100, 0, 100);
                const yPct = clamp((pinch.cy - newH / 2) / pinch.box.height * 100, 0, 100);
                selectedEl.style.left = xPct + '%';
                selectedEl.style.top = yPct + '%';
                item.x = Math.round(xPct * 100) / 100;
                item.y = Math.round(yPct * 100) / 100;

                item.rotate = Math.round(((pinch.r0 + delta) % 360 + 540) % 360 - 180);
                selectedEl.style.transform = 'rotate(' + item.rotate + 'deg)';
                return;
            }

            if (!blank) return;
            if (ev.cancelable) ev.preventDefault();
            const p = ev.touches ? ev.touches[0] : ev;
            if (!p) return;

            const dx = p.clientX - blank.startX;
            const dy = p.clientY - blank.startY;
            if (!blank.moved) {
                if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return;   // 纯点击不算拖动
                blank.moved = true;
            }

            const leftPx = p.clientX - blank.grabDX - blank.box.left;
            const topPx = p.clientY - blank.grabDY - blank.box.top;
            const xPct = clamp(leftPx / blank.box.width * 100, 2, 98);
            const yPct = clamp(topPx / blank.box.height * 100, 2, 98);
            selectedEl.style.left = xPct + '%';
            selectedEl.style.top = yPct + '%';
            selectedItem.x = Math.round(xPct * 100) / 100;
            selectedItem.y = Math.round(yPct * 100) / 100;
        }

        function onEnd(ev) {
            if (!pinch && !blank) return;
            if (ev.touches && ev.touches.length >= 2) return;   // 还有两指按着

            const wasPinch = !!pinch;
            const wasBlank = !!(blank && blank.moved);
            pinch = null;
            blank = null;

            if (wasPinch || wasBlank) {
                lastGestureTs = Date.now();   // 吞掉浏览器补发的 click，避免刚捏完就丢选中
                saveBook();
            }
            if (wasPinch && selectedEl) {
                // 让元素自身的 onUp 先看到标志、跳过聚焦，再统一清掉
                setTimeout(function () { if (selectedEl) selectedEl._pinch = false; }, 0);
            }
        }

        stage.addEventListener('touchstart', onStart, { capture: true, passive: false });
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('touchend', onEnd);
        window.addEventListener('touchcancel', onEnd);
    }

    function bindElementDrag(el, item) {
        let dragId = null;
        let startX = 0;
        let startY = 0;
        let grabDX = 0;   // 按下点相对元素左上角的偏移，保证“按住哪儿从哪儿拖”
        let grabDY = 0;
        let elW = 0;
        let elH = 0;
        let moved = false;
        let lastTap = 0;   // 移动端双击判定用
        let lastTouchTs = 0;   // 触摸后 700ms 内的 mousedown 直接忽略，防手机单击误选中

        function onMove(ev) {
            if (dragId === null) return;
            if (el._pinch) return;
            const p = ev.touches ? ev.touches[0] : ev;

            // 位移小于 3px 视为纯点击，交给 textarea 聚焦
            if (!moved) {
                if (Math.abs(p.clientX - startX) < 3 && Math.abs(p.clientY - startY) < 3) return;
                moved = true;
            }

            ev.stopPropagation();
            if (ev.cancelable) ev.preventDefault();
            const sheet = el.closest('.hb-sheet');
            if (!sheet) return;
            const box = sheet.getBoundingClientRect();

            // 元素左上角 = 指针位置 - 按下时的抓取偏移（外层容器统一左上角定位）
            const leftPx = p.clientX - grabDX - box.left;
            const topPx = p.clientY - grabDY - box.top;

            item.x = clamp((leftPx / box.width) * 100, 2, 98);
            item.y = clamp((topPx / box.height) * 100, 2, 98);
            el.style.left = item.x + '%';
            el.style.top = item.y + '%';
        }

        function onUp() {
            if (dragId === null) return;
            dragId = null;
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
            window.removeEventListener('touchmove', onMove);
            window.removeEventListener('touchend', onUp);
            if (el._pinch) { el._pinch = false; return; }   // 双指刚结束：不保存、不抢焦点

            if (moved) { saveBook(); return; }

            // 已选中元素上的纯点击：聚焦文字块内部输入框，唤起键盘
            const ta = el.querySelector ? el.querySelector('.text-input') : null;
            const target = el.classList.contains('hb-element-text') ? ta : null;
            if (target) target.focus();
        }

        function onDown(ev) {
            // 触摸刚触发过，浏览器补发的 mousedown 不再处理（防止单击被算成两次）
            if (ev.type === 'mousedown' && Date.now() - lastTouchTs < 700) return;
            if (ev.type === 'touchstart') lastTouchTs = Date.now();
            // 未选中：禁止拖拽、不拦默认行为，只做 320ms 双击判定
            if (!el.classList.contains('hb-selected')) {
                const now = Date.now();
                // v1.7.5：控制台可选「单击 / 双击」进入选中态，默认双击
                const singleTap = (typeof getHandbookSelectMode === 'function' && getHandbookSelectMode() === 'single');
                if (singleTap || now - lastTap < 320) {
                    lastTap = 0;
                    selectElement(el, item);
                } else {
                    lastTap = now;
                }
                return;
            }

            ev.stopPropagation();
            // 只在拖拽阶段 preventDefault，点击不拦截，保证输入框可聚焦
            const p = ev.touches ? ev.touches[0] : ev;
            dragId = 1;
            moved = false;
            startX = p.clientX;
            startY = p.clientY;

            // 记录抓取偏移与元素尺寸，拖动时不瞬移
            const rect = el.getBoundingClientRect();
            grabDX = p.clientX - rect.left;
            grabDY = p.clientY - rect.top;
            elW = rect.width;
            elH = rect.height;

            // 拖拽中的元素自动置顶
            item.zIndex = nextZFor(item);
            el.style.zIndex = item.zIndex;

            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
            window.addEventListener('touchmove', onMove, { passive: false });
            window.addEventListener('touchend', onUp);
        }

        el.addEventListener('mousedown', onDown);
        el.addEventListener('touchstart', onDown, { passive: false });
        el.addEventListener('dblclick', function (ev) {
            ev.stopPropagation();
            selectElement(el, item);
        });
    }

    /* ===== 拖动翻页：触摸 + 鼠标共用一套判定 ===== */
    let dragStartX = 0;
    let dragStartY = 0;
    let pointerActive = false;
    let horizontalIntent = false;

    function resetDrag() {
        if (!stage) return;
        stage.classList.remove('is-dragging');
        stage.style.setProperty('--hb-drag-x', '0px');
    }

    // 跟手位移上限 ±110px，首 / 末页给一点橡皮筋阻力
    function dragOffset(dx) {
        const atStart = book.current <= 0 && dx > 0;
        const atEnd = book.current >= book.pages.length - 1 && dx < 0;
        let offset = Math.max(-110, Math.min(110, dx * 0.6));
        if (atStart || atEnd) offset *= 0.28;
        return offset;
    }

    function dragMove(dx, dy, ev) {
        if (!pointerActive) return;
        if (Math.abs(dx) <= Math.abs(dy)) return;   // 纵向为主：交给浏览器
        if (Math.abs(dx) < SWIPE_GUARD) return;

        horizontalIntent = true;
        if (ev && ev.cancelable) ev.preventDefault();

        stage.classList.add('is-dragging');
        stage.style.setProperty('--hb-drag-x', dragOffset(dx) + 'px');
    }

    function dragEnd(dx, dy) {
        const wasHorizontal = horizontalIntent;
        horizontalIntent = false;
        resetDrag();

        if (!wasHorizontal) return;                     // 纯点击
        if (Math.abs(dx) < SWIPE_THRESHOLD) return;     // 距离不够：回弹
        if (Math.abs(dx) <= Math.abs(dy)) return;

        if (dx < 0) goNext(); else goPrev();            // 左滑下一页，右滑上一页
    }

    function bindGestures() {
        stage.addEventListener('touchstart', function (e) {
            if (selectedEl) return;                               // 选中态：翻页让位
            if (e.target.closest('.text-block, .sticker')) return; // 页内元素不触发翻页
            if (e.touches.length !== 1) return;
            dragStartX = e.touches[0].clientX;
            dragStartY = e.touches[0].clientY;
            pointerActive = true;
            horizontalIntent = false;
        }, { passive: true });

        stage.addEventListener('touchmove', function (e) {
            if (!pointerActive || e.touches.length !== 1) return;
            dragMove(e.touches[0].clientX - dragStartX, e.touches[0].clientY - dragStartY, e);
        }, { passive: false });

        stage.addEventListener('touchend', function (e) {
            if (!pointerActive) return;
            pointerActive = false;
            const t = e.changedTouches[0];
            dragEnd(t.clientX - dragStartX, t.clientY - dragStartY);
        });

        stage.addEventListener('touchcancel', function () {
            pointerActive = false;
            horizontalIntent = false;
            resetDrag();
        });

        stage.addEventListener('mousedown', function (e) {
            if (selectedEl) return;                               // 选中态：翻页让位
            if (e.target.closest('.text-block, .sticker')) return; // 页内元素不触发翻页
            if (e.button !== 0) return;
            dragStartX = e.clientX;
            dragStartY = e.clientY;
            pointerActive = true;
            horizontalIntent = false;

            function onMove(ev) {
                dragMove(ev.clientX - dragStartX, ev.clientY - dragStartY, ev);
            }
            function onUp(ev) {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
                if (!pointerActive) return;
                pointerActive = false;
                dragEnd(ev.clientX - dragStartX, ev.clientY - dragStartY);
            }
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
        });
    }

    /* ===== 折叠横条：手账模式下切换顶栏唤出 / 收起 ===== */
    const collapseBar = document.getElementById('header-collapse-bar');
    if (collapseBar) {
        collapseBar.onclick = function () {
            if (document.body.classList.contains('is-handbook')) {
                document.body.classList.toggle('header-pinned');
                return;
            }
            if (typeof toggleHeaderCollapse === 'function') toggleHeaderCollapse();
        };
    }

    /* ===== 底部横条把手：滚筒切换主站 Dock / 手账 Dock ===== */
    const dockHandle = document.getElementById('dock-handle');
    if (dockHandle) {
        dockHandle.addEventListener('click', function () {
            document.body.classList.toggle('dock-swapped');
        });
    }

    /* ===== 对外接口 ===== */
    window.HandbookManager = {
        open: function (bookId) {
            build();
            if (!built) return;
            loadBook(bookId);
            syncTitle();
            render();
        },
        openBook: function (bookId) {
            loadBook(bookId);
            syncTitle();
            render();
        },
        createBook: function (title) {
            const nb = createBook(title);
            saveBook();
            loadBook(nb.id);
            syncTitle();
            render();
            return nb.id;
        },
        // 便签素材库 → 手账当前页（绝不触碰便签 DOM）
        addStickerFromLibrary: function (src) {
            if (!book) return;
            const page = book.pages[book.current];
            if (!page) return;
            if (!Array.isArray(page.elements)) page.elements = [];
            const item = {
                id: 'st_' + Date.now(),
                type: 'sticker',
                x: 50, y: 50, w: 120, h: 120,
                rotate: 0,
                zIndex: nextZ(page),
                src: src
            };
            page.elements.push(item);
            saveBook();
            render();
            selectNewElement(item.id);   // 新建即选中
        },
        deleteBook: function (bookId) {
            const list = getBooks();
            const idx = list.findIndex(function (b) { return b.id === bookId; });
            if (idx < 0) return;
            list.splice(idx, 1);
            if (!list.length) createBook();
            if (currentHandbookId === bookId) {
                loadBook();
                syncTitle();
                render();
            }
            saveHandbookList();
        },
        getBooks: getBooks,
        close: function () {
            pointerActive = false;
            horizontalIntent = false;
            resetDrag();
            // 退出时恢复默认滚筒状态，并还原主站顶栏
            document.body.classList.remove('dock-swapped');
            document.body.classList.remove('header-pinned');
            // 清理素材库共用的状态标记与面板
            window.isHandbookStickerMode = false;
            if (typeof closeStickerPanel === 'function') closeStickerPanel();
        }
    };
})();
