// 存档归档：创建、读取、应用和删除 BetterSave 的 SMSF 备份文件。
const paths = require('bettersave/store/paths');
const fs = require('bettersave/platform/file');
const smsf = require('bettersave/archive/smsf');
const setting = require('bettersave/archive/settingsArchive');
const control = require('bettersave/game/control');
const localSyncState = require('bettersave/store/localSyncState');
const options = require('bettersave/store/options');

const archivedSavePrefix = paths.archivedSavePrefix.toLowerCase();

exports.init = () => {
    if (!paths.isInited()) paths.init();
};

// 存档显示名：空名显示“未命名”；以 @ 开头的名字（如快速存档、云存档）视为 bundle key，按当前语言翻译。
// 这样默认名不写死语言，随游戏语言变化。
exports.displayName = (obj) => {
    let n = obj.name;
    if (n == null || n.length == 0) return Core.bundle.get('saveMgr.untitled');
    if (n.charAt(0) == '@') return Core.bundle.get(n.substring(1));
    return n;
};

// 按“最大存档数”清理最旧的备份；0 表示无限制。
exports.compareTimeDesc = (a, b) => {
    for (let i = 0; i < 6; i++) {
        if (a.time[i] !== b.time[i]) return b.time[i] - a.time[i];
    }
    return saveFileSequence(b.save.name, b.time.join('-')) - saveFileSequence(a.save.name, a.time.join('-'));
};

exports.pruneOldSaves = () => {
    let max = options.get('maxSaves');
    if (max == null || max <= 0) return;
    let lst = exports.readAll();
    if (lst.length <= max) return;
    lst.sort(exports.compareTimeDesc);
    for (let i = max; i < lst.length; i++) {
        lst[i].remove();
    }
};

// 自动保存：按设置的分钟数定期备份；0 表示关闭。
// 不用 Time.run：Mindustry 在 Logic.reset() 里会 Time.clear() 清空全部延时任务，
// 从菜单里设好的计时器一进图就没了。改用每帧 Trigger.update + 墙钟计时，跨地图/状态切换都不会丢。
var autoSaveEnabled = false;
var autoSaveIntervalMs = 0;
var autoSaveNextAt = 0;
var autoSaveListenerRegistered = false;

function registerAutoSaveListener() {
    if (autoSaveListenerRegistered) return;
    autoSaveListenerRegistered = true;
    Events.run(Trigger.update, () => {
        if (!autoSaveEnabled) return;
        let now = new Date().getTime();
        // 只在图内、非联机客户端计时；否则把下次时间顺延。
        if (!control.isInMap() || control.isNetClient()) {
            autoSaveNextAt = now + autoSaveIntervalMs;
            return;
        }
        if (now < autoSaveNextAt) return;
        autoSaveNextAt = now + autoSaveIntervalMs;
        try {
            exports.make('@saveMgr.name.autoSave').writeToSavePath();
            print('bettersave auto save complete.');
        } catch (e) {
            print(e);
        }
    });
}

exports.applyAutoSave = () => {
    registerAutoSaveListener();
    let minutes = options.get('autoSaveMinutes');
    if (minutes == null || minutes <= 0) {
        autoSaveEnabled = false;
        autoSaveIntervalMs = 0;
        return;
    }
    autoSaveIntervalMs = minutes * 60 * 1000;
    autoSaveNextAt = new Date().getTime() + autoSaveIntervalMs;
    autoSaveEnabled = true;
};

function isBetterSavePath(path, dir) {
    if (path == null) return false;
    let p = path.replace(/[\\]/g, '/');
    let d = dir.replace(/[\\]/g, '/');
    return p.startsWith(d + '/');
}

function makeObj(obj) {
    let ret = obj;
    ret.save = {
        name: null,
        path: null,
        data: null
    };
    ret.readFiles = () => {
        if (ret.save.path == null && ret.save.data == null) return;
        let data = ret.save.data;
        if (ret.save.data == null) data = fs.readFile(ret.save.path);
        let stream = new java.io.DataInputStream(new java.io.ByteArrayInputStream(data));
        let c = smsf.read(stream);
        ret.files = c.files;
        ret.save.data = null;
    };
    ret.remove = () => {
        if (ret.save.path == null) return;
        fs.removeFile(ret.save.path);
        localSyncState.markLocalChanged();
    };
    ret.apply = () => {
        if (typeof ret.files == 'undefined') ret.readFiles();
        control.closeCurrentMap();
        exports.reset();
        for (let f of ret.files) {
            if (f.name == '$setting') {
                setting.unpack(f.data);
                continue;
            }
            // 兼容旧玩家档案中的小写 bettersave 路径。
            let prefix = f.name.slice(0, archivedSavePrefix.length).toLowerCase();
            let path = prefix === archivedSavePrefix
                ? paths.saveDir + '/' + f.name.slice(archivedSavePrefix.length)
                : paths.gameSaveDir + '/' + f.name;
            fs.writeFile(path, f.data);
        }
        control.reloadSave();
    };
    ret.makeData = () => {
        let byteStream = new java.io.ByteArrayOutputStream();
        let stream = new java.io.DataOutputStream(byteStream);
        smsf.make(ret, stream);
        return byteStream.toByteArray();
    };
    ret.write = (path) => {
        if (typeof path == 'undefined') path = ret.save.path;
        if (path == null) print('Waring: empty path in save write.');
        fs.writeFile(path, ret.makeData());
        if (isBetterSavePath(path, paths.saveDir) || isBetterSavePath(path, paths.playerDir)) {
            localSyncState.markLocalChanged();
        }
    };
    ret.writeNew = (dir) => {
        let stamp = ret.time.join('-');
        let name = stamp + '.smsf';
        let nextSequence = fs.pathExist(dir + '/' + name) ? 1 : 0;
        for (let fileName of fs.readDir(dir)) {
            let sequence = saveFileSequence(fileName, stamp);
            if (sequence > 0) nextSequence = Math.max(nextSequence, sequence + 1);
        }
        if (nextSequence > 0) name = stamp + '-' + nextSequence + '.smsf';
        let path = dir + '/' + name;
        ret.write(path);
        ret.save.path = path;
        ret.save.name = name;
    };
    ret.writeToSavePath = () => {
        ret.writeNew(paths.saveDir);
        exports.pruneOldSaves();
    };
    return ret;
}

function saveFileSequence(name, stamp) {
    if (name == null || !name.startsWith(stamp + '-') || !name.endsWith('.smsf')) return 0;
    let suffix = name.slice(stamp.length + 1, -5);
    let sequence = Number(suffix);
    return /^[1-9]\d*$/.test(suffix) && Number.isSafeInteger(sequence) ? sequence : 0;
}

exports.readData = (data) => {
    let stream = new java.io.DataInputStream(new java.io.ByteArrayInputStream(data));
    let ret = makeObj(smsf.readMeta(stream));
    ret.save.data = data;
    return ret;
};

exports.readFile = (path) => {
    let data = fs.readFile(path);
    let ret = exports.readData(data);
    ret.save = {
        name: path.replace(/[\\]/g, '/').split('/').pop(),
        path: path
    };
    return ret;
};

exports.readAll = () => {
    if (!paths.isInited()) paths.init();
    let ret = [];
    let lst = fs.readDir(paths.saveDir);
    for (let fn of lst) {
        try {
            ret.push(exports.readFile(paths.saveDir + '/' + fn));
        } catch (e) {
            print(e);
        }
    }
    return ret;
};

exports.reset = () => {
    fs.removeFilesInDir(paths.gameSaveDir);
    fs.removeFilesInDir(paths.bluepointDir);
};

exports.make = (name) => {
    if (!control.saveCurrentMap()) {
        let error = new Error('Could not save the current map.');
        error.bundleKey = 'savefail';
        throw error;
    }
    let d = new Date();
    let o = {
        name: name,
        time: [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()],
        files: []
    };
    let lst = fs.readDir(paths.gameSaveDir);
    for (let fn of lst) {
        o.files.push({
            name: fn,
            data: fs.readFile(paths.gameSaveDir + '/' + fn)
        });
    }
    lst = fs.readDir(paths.bluepointDir);
    for (let fn of lst) {
        o.files.push({
            name: '../schematics/' + fn,
            data: fs.readFile(paths.bluepointDir + '/' + fn)
        });
    }
    o.files.push({
        name: '$setting',
        data: setting.pack()
    });
    return makeObj(o);
};

