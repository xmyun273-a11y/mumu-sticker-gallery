/**
 * 一键扫描花卉素材，生成 assets/flower-materials/styles.json
 * 用法：node update-styles.js（或双击 一键更新素材.bat）
 *
 * 映射关系保存在 assets/flower-materials/styles-mapping.json：
 *   { "meigui": "🌹 玫瑰花", "mudan": "🌸 牡丹花" }
 * 每次运行会自动发现新增的文件夹，并逐个询问展示名称。
 *
 * 目录结构（两种都支持）：
 *   1) 子文件夹分类：meigui/flower/*.png、meigui/leaf/*.png ...
 *   2) 老版本平铺 + 文件名前缀：meigui/flower1.png、meigui/leaf1.png ...
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const MATERIAL_DIR = path.join(__dirname, 'assets', 'flower-materials');
const OUTPUT_FILE = path.join(MATERIAL_DIR, 'styles.json');
const MAPPING_FILE = path.join(MATERIAL_DIR, 'styles-mapping.json');

// 终端彩色文本
const RESET = '\x1b[0m';
const RED = '\x1b[31m';
const GREEN = '\x1b[32m';

// 子文件夹名 → 输出字段名
const TYPE_MAPPING = {
    'flower': 'flowers',
    'leaf': 'leaves',
    'bud': 'buds',
    'branch': 'branches',
    'vine': 'vines',
    'petal': 'petals'
};

// ===== 映射文件读写 =====
function readMapping() {
    if (!fs.existsSync(MAPPING_FILE)) {
        // 不存在则自动创建空映射
        fs.writeFileSync(MAPPING_FILE, '{}\n', 'utf8');
        return {};
    }
    try {
        const raw = fs.readFileSync(MAPPING_FILE, 'utf8').trim();
        return raw ? JSON.parse(raw) : {};
    } catch (err) {
        console.log(RED + 'styles-mapping.json 解析失败，将按空映射重新开始：' + err.message + RESET);
        return {};
    }
}

function saveMapping(mapping) {
    fs.writeFileSync(MAPPING_FILE, JSON.stringify(mapping, null, 2) + '\n', 'utf8');
}

function ask(rl, question) {
    return new Promise(resolve => rl.question(question, answer => resolve(answer.trim())));
}

// 遍历子文件夹，补齐展示名映射（逐个交互询问）
async function syncMapping() {
    const mapping = readMapping();

    if (!fs.existsSync(MATERIAL_DIR)) {
        console.log('未找到素材目录：' + MATERIAL_DIR);
        return mapping;
    }

    const folders = fs.readdirSync(MATERIAL_DIR, { withFileTypes: true })
        .filter(e => e.isDirectory())
        .map(e => e.name)
        .sort();

    let rl = null;
    let hasNew = false;

    for (const key of folders) {
        if (mapping[key]) {
            console.log(GREEN + `[OK] 已存在：${key} -> ${mapping[key]}` + RESET);
            continue;
        }

        hasNew = true;
        console.log(RED + `[NEW] 发现新文件夹：${key}` + RESET);
        if (!rl) {
            rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        }
        const input = await ask(rl, `请输入「${key}」的展示名称（直接回车则使用文件夹名）：`);
        mapping[key] = input || key;
        saveMapping(mapping);
        console.log(GREEN + `[OK] 已保存：${key} -> ${mapping[key]}` + RESET);
    }

    if (rl) rl.close();
    if (!hasNew) console.log('没有新文件夹，直接生成 styles.json。');

    return mapping;
}

function getDisplayName(key, mapping) {
    if (mapping[key]) return mapping[key];
    const capitalized = key.charAt(0).toUpperCase() + key.slice(1);
    return '🌸 ' + capitalized;
}

function scanStyles(mapping) {
    const result = {};

    // 目录不存在：直接返回空对象，不抛错
    if (!fs.existsSync(MATERIAL_DIR)) {
        console.log('未找到素材目录：' + MATERIAL_DIR);
        return result;
    }

    let entries = [];
    try {
        entries = fs.readdirSync(MATERIAL_DIR, { withFileTypes: true });
    } catch (err) {
        console.log('读取素材目录失败：' + err.message);
        return result;
    }

    entries.filter(e => e.isDirectory()).forEach(dir => {
        const styleKey = dir.name;
        const styleDir = path.join(MATERIAL_DIR, styleKey);

        const styleData = {
            name: getDisplayName(styleKey, mapping),
            flowers: [],
            leaves: [],
            buds: [],
            branches: [],
            vines: [],
            petals: []
        };

        let subDirs = [];
        try {
            subDirs = fs.readdirSync(styleDir, { withFileTypes: true });
        } catch (err) {
            console.log('跳过无法读取的文件夹：' + styleKey + '（' + err.message + '）');
            return;
        }

        // 1. 优先扫描 6 个子文件夹（branch, bud, flower, leaf, petal, vine）
        let hasSubDirs = false;
        subDirs.filter(sd => sd.isDirectory() && TYPE_MAPPING[sd.name]).forEach(subDir => {
            hasSubDirs = true;
            const typeKey = TYPE_MAPPING[subDir.name];
            const typeDir = path.join(styleDir, subDir.name);

            let files = [];
            try {
                files = fs.readdirSync(typeDir).filter(f => /\.(png|webp)$/i.test(f));
            } catch (err) {
                console.log('跳过无法读取的子文件夹：' + styleKey + '/' + subDir.name + '（' + err.message + '）');
                return;
            }

            // 保存路径时带上子文件夹名，如 "flower/1.png"
            styleData[typeKey] = files.map(f => `${subDir.name}/${f}`).sort();
        });

        // 2. 如果没有子文件夹，回退到按文件名前缀匹配（兼容老版本）
        if (!hasSubDirs) {
            const files = subDirs.filter(f => f.isFile() && /\.(png|webp)$/i.test(f.name)).map(f => f.name);
            styleData.flowers = files.filter(n => /flower/i.test(n)).sort();
            styleData.leaves = files.filter(n => /leaf/i.test(n)).sort();
            styleData.buds = files.filter(n => /bud/i.test(n)).sort();
            styleData.branches = files.filter(n => /branch/i.test(n)).sort();
            styleData.vines = files.filter(n => /vine/i.test(n)).sort();
            styleData.petals = files.filter(n => /petal/i.test(n)).sort();
        }

        // 只有当这 6 个分类里至少有一个有图片时，才保存这个风格
        const total = styleData.flowers.length + styleData.leaves.length +
                      styleData.buds.length + styleData.branches.length +
                      styleData.vines.length + styleData.petals.length;

        if (total > 0) {
            result[styleKey] = styleData;
            console.log(`✔ ${styleKey}: 花 ${styleData.flowers.length}, 叶 ${styleData.leaves.length}, 苞 ${styleData.buds.length}, 枝 ${styleData.branches.length}, 藤 ${styleData.vines.length}, 瓣 ${styleData.petals.length}`);
        } else {
            console.log(`跳过（无有效图片）：${styleKey}`);
        }
    });

    return result;
}

async function main() {
    console.log('正在扫描 ' + MATERIAL_DIR + ' ...');

    // 先整理展示名映射（可能需要用户输入）
    const mapping = await syncMapping();

    // 再按原逻辑生成 styles.json
    const styles = scanStyles(mapping);

    try {
        fs.writeFileSync(OUTPUT_FILE, JSON.stringify(styles, null, 2) + '\n', 'utf8');
    } catch (err) {
        console.log('写入 styles.json 失败：' + err.message);
        process.exitCode = 1;
        return;
    }

    console.log(GREEN + '扫描完成！已生成 styles.json' + RESET);
    console.log('输出路径：' + OUTPUT_FILE);
}

main().catch(err => {
    console.log(RED + '执行失败：' + err.message + RESET);
    process.exitCode = 1;
});
