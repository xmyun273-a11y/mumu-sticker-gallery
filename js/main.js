        function switchMode(mode) {
            if (isOrganizeMode) toggleOrganizeMode(); 
            
            const menu = document.getElementById('mode-menu');
            const btn = document.getElementById('mode-toggle-btn');
            menu.classList.remove('show'); btn.classList.remove('open');

            if (currentMode === mode) return;

            const overlay = document.getElementById('mode-transition-overlay');
            if (overlay && overlay.classList.contains('active')) return; // 过渡中忽略重复点击

            if (overlay) {
                overlay.classList.toggle('to-dark', mode === 'aquarium');
                overlay.classList.add('active');
            }

            setTimeout(() => {
                // 清理上一模式的状态
                if (dragConstraint) { Composite.remove(world, dragConstraint); dragConstraint = null; }
                isDragging = false;
                stopAquariumLoop();
                Runner.stop(runner);

                const leavingNotebook = currentMode === 'notebook';
                const leavingHandbook = currentMode === 'handbook';
                currentMode = mode;

                // 水族馆模式的全局深色主题适配
                if (mode === 'aquarium') {
                    document.body.classList.add('is-aquarium');
                } else {
                    document.body.classList.remove('is-aquarium');
                }

                const modeText = document.getElementById('current-mode-text');
                const modeIcon = document.getElementById('current-mode-icon');
                if (mode === 'exhibit') { modeIcon.innerText = '🖼️'; modeText.innerText = ' 展览'; }
                else if (mode === 'physics') { modeIcon.innerText = '🏀'; modeText.innerText = ' 丢丢'; }
                else if (mode === 'aquarium') { modeIcon.innerText = '🌊'; modeText.innerText = ' 水族馆'; }
                else if (mode === 'handbook') { modeIcon.innerText = '📚'; modeText.innerText = ' 手账'; }
                else { modeIcon.innerText = '📝'; modeText.innerText = ' 便签'; }
                // 极简模式下不带图标
                if (document.body.classList.contains('theme-line')) modeIcon.innerText = '';

                // Dock 第三个按钮随模式切换文案与点击行为
                if (typeof syncDockShelfBtn === 'function') syncDockShelfBtn(mode);

                // 顶栏下拉菜单随模块（展览 / 书架）重绘
                if (typeof renderModeMenu === 'function') renderModeMenu();

                // 手账簿空壳：仅在 handbook 模式显示
                const handbookShell = document.getElementById('handbook-shell');
                if (handbookShell) handbookShell.classList.toggle('show', mode === 'handbook');
                document.body.classList.toggle('is-handbook', mode === 'handbook');
                // 离开手账模式时清理手势状态，避免翻页拖动残留
                if (leavingHandbook && window.HandbookManager) window.HandbookManager.close();

                galleryEl.className = `gallery mode-${mode}`;
                // 手账模式下顶栏的缩放/皮筋滑条整体隐藏，避免留下空白
                document.body.classList.toggle('is-notebook', mode === 'notebook');
                // 首次进入书架（便签 / 手账）时，引导用户选一次选中方式
                if ((mode === 'handbook' || mode === 'notebook') && typeof maybeShowHandbookSelectGuide === 'function') {
                    maybeShowHandbookSelectGuide();
                }
                document.getElementById('slider-exhibit').classList.toggle('active', mode === 'exhibit');
                document.getElementById('slider-physics').classList.toggle('active', mode === 'physics');

                if (mode === 'exhibit') { renderExhibitMode(); }
                else if (mode === 'physics') { renderPhysicsMode(); Runner.run(runner, engine); }
                else if (mode === 'aquarium') { renderAquariumMode(); }
                else if (mode === 'handbook') {
                    // 手账簿：收起便签编辑器，展示 A5 手账本
                    galleryEl.style.display = 'none';
                    notebookContainer.classList.remove('is-open', 'show');
                    if (window.HandbookManager) window.HandbookManager.open();
                }
                else {
                    // 手账笔记：隐藏贴纸画布，展示书本并触发展开动画
                    galleryEl.style.display = 'none';
                    notebookContainer.classList.add('show');
                    // 花卉配置就绪后再渲染内容，避免信纸风格对不上
                    flowerStylesReady.then(() => {
                        // 编辑器还是空的，就尝试恢复上次暂存的草稿
                        if (!editingNoteId && !notebookPaper.innerText.trim() && loadDraft()) {
                            showToast('已为您恢复上次未保存的草稿');
                        }
                        checkCacheCleared();
                    });
                }

                // 从手账本切换到其它模式：先让书本合上，再收起容器
                let overlayDelay = 50;
                if (mode !== 'notebook') {
                    // 手账簿保持画布隐藏，避免占位壳下面透出贴纸区
                    if (mode !== 'handbook') galleryEl.style.display = '';
                    if (leavingNotebook) {
                        notebookContainer.classList.remove('is-open');
                        // 遮罩多停留一会儿，让“合书”动画播完再露出贴纸区
                        overlayDelay = 900;
                        setTimeout(() => {
                            if (currentMode !== 'notebook') notebookContainer.classList.remove('show');
                        }, 800);
                    }
                }

                setTimeout(() => {
                    if (mode === 'notebook') {
                        notebookContainer.classList.add('is-open');
                        // 花绘信纸：每次翻开书页重新生长一遍花卉
                        const paperWrapper = document.getElementById('paper-wrapper');
                        if (paperWrapper && paperWrapper.classList.contains('paper-floral')) generateFlowerGarden();
                    }
                    if (overlay) overlay.classList.remove('active');
                }, mode === 'notebook' ? 50 : overlayDelay);
            }, 300);
        }

        function rerenderGallery() {
            if (currentMode === 'exhibit') renderExhibitMode();
            else if (currentMode === 'physics') renderPhysicsMode();
            else if (currentMode === 'aquarium') renderAquariumMode();
        }

        // ===== 双击空白处换主题 =====
        window.addEventListener('dblclick', (e) => {
            // 极简模式下禁止双击换彩色主题
            if (document.body.classList.contains('theme-line')) return;
            // 手账模式内双击只用于文字编辑，不触发换主题
            if (document.body.classList.contains('is-handbook')) return;
            // 排除交互元素，防止误触（如果双击的是按钮、输入框、贴纸、下拉菜单、弹窗等，则不换主题）
            const isInteractive = e.target.closest('button, input, select, .sticker-wrapper, .sticker-item, .dropdown-content, .category-menu, .manual-box, #dialog-overlay, #toast-overlay, #manual-overlay, #update-notice-overlay, #note-shelf-overlay, #notebook-container');

            if (!isInteractive) {
                applyRandomTheme();
                playSound('success'); // 借用成功的音效，给一点“叮”的反馈
            }
        });

        syncCategories();
        renderCategoryMenu();
        applyRandomTheme();
        renderExhibitMode();
        updateLoginBtn();
        syncOnLoad();
