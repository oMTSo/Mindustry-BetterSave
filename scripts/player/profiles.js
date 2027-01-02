// 玩家档案管理：保存当前玩家状态，并在多个本地玩家档案之间切换。
const paths = require('bettersave/store/paths');
const store = require('bettersave/store/jsonStore');
const fs = require('bettersave/platform/file');
const save = require('bettersave/archive/saveArchive');
const setting = require('bettersave/archive/settingsArchive');
const control = require('bettersave/game/control');
const localSyncState = require('bettersave/store/localSyncState');

var changeListeners = [];

// 玩家状态变化通知：UI 层通过 onChange 订阅，避免核心模块反向依赖 UI。
exports.onChange = (f) => {
    changeListeners.push(f);
};

function emitChange(name) {
    for (let f of changeListeners) {
        try {
            f(name);
        } catch (e) {
            print(e);
        }
    }
}

const defaultName = '@multiplayer.defaultPlayer';

exports.displayName = (name) => {
    // 旧版直接保存默认名；若已有新版默认档案，保留其他玩家的自定义名称。
    if (name === defaultName || (!conf.player[defaultName] && (name === '默认玩家' || name === 'Default Player'))) {
        return String(Core.bundle.get('multiplayer.defaultPlayer'));
    }
    return name;
};

var currentPlayer = {
    name: defaultName,
    save: {
        name: null,
        path: null
    }
};

var conf = {
    currentName: defaultName,
    player: {}
};
conf.player[defaultName] = currentPlayer;

function checkExist(obj) {
    return (typeof conf.player[obj.name] != 'undefined');
}

exports.init = () => {
    if (!paths.isInited()) paths.init();
    save.init();

    conf = Object.assign(conf, store.readConfig('player'));
    for (let i in conf.player) conf.player[i].save.path = (conf.player[i].save.name == null ? null : paths.playerDir + '/' + conf.player[i].save.name);

    if (typeof conf.player[conf.currentName] != 'undefined') {
        currentPlayer = makeObj(conf.player[conf.currentName]);
    } else {
        conf.player[currentPlayer.name] = JSON.parse(JSON.stringify(currentPlayer));
        conf.currentName = currentPlayer.name;
        currentPlayer = makeObj(currentPlayer);
    }

    emitChange(currentPlayer.name);
};

function writeConfig() {
    var obj = JSON.parse(JSON.stringify(conf));
    for (let i in obj.player) delete obj.player[i].save.path;
    store.writeConfig('player', obj);
}

function markLocalChanged() {
    localSyncState.markLocalChanged();
}

function makeObj(obj) {
    let ret = JSON.parse(JSON.stringify(obj));
    ret.isCurrent = () => {
        return ret.name == currentPlayer.name;
    };
    ret.rename = (n) => {
        if (n == null || n == undefined || n == ret.name) return;
        if (!checkExist(ret)) return;
        if (typeof conf.player[n] != 'undefined') throw new Error('name already existed');
        let wasCurrent = ret.isCurrent();
        conf.player[n] = conf.player[ret.name];
        delete conf.player[ret.name];
        ret.name = n;
        conf.player[n].name = n;
        if (wasCurrent) {
            conf.currentName = n;
            currentPlayer.name = n;
        }
        writeConfig();
        markLocalChanged();
        emitChange(currentPlayer.name);
    };
    ret.switchTo = () => {
        if (ret.isCurrent()) return;
        if (!checkExist(ret)) return;

        let current = save.make(ret.name);

        let lst = fs.readDir(paths.saveDir);
        for (let fn of lst) {
            current.files.push({
                name: paths.archivedSavePrefix + fn,
                data: fs.readFile(paths.saveDir + '/' + fn)
            });
        }

        current.writeNew(paths.playerDir);
        let currentPath = current.save.path;

        fs.removeFilesInDir(paths.saveDir);
        markLocalChanged();

        currentPlayer.save.path = currentPath;
        currentPlayer.save.name = current.save.name;
        if (typeof conf.player[currentPlayer.name] != 'undefined') {
            conf.player[currentPlayer.name].save.name = current.save.name;
            conf.player[currentPlayer.name].save.path = currentPath;
        } else {
            print('bettersave player switchto warning currentPlayer ' + currentPlayer.name + ' is not in conf list');
        }

        if (ret.save.path == null) {
            save.reset();
            setting.reset();
            control.reloadSave();
        } else {
            let self = save.readFile(ret.save.path);
            self.readFiles();
            self.apply();
            self.remove();
            // 目标玩家的备份已恢复到 saves 目录，按最大存档数清理一次。
            save.pruneOldSaves();
        }

        ret.save.path = null;
        ret.save.name = null;
        if (typeof conf.player[ret.name] != 'undefined') {
            conf.player[ret.name].save.name = ret.save.name;
            conf.player[ret.name].save.path = ret.save.path;
        } else {
            print('bettersave player switchto warning ret ' + ret.name + ' is not in conf list');
        }

        conf.currentName = ret.name;

        writeConfig();
        markLocalChanged();

        currentPlayer = ret;
        emitChange(currentPlayer.name);
    };
    ret.remove = () => {
        if (ret.isCurrent()) return;
        if (!checkExist(ret)) return;
        delete conf.player[ret.name];
        writeConfig();
        markLocalChanged();
        if (ret.save.path == null) return;
        fs.removeFile(ret.save.path);
        markLocalChanged();
    };
    return ret;
}

exports.read = () => {
    let ret = [];
    for (let i in conf.player) {
        ret.push(makeObj(conf.player[i]));
    }
    return ret;
};

exports.add = (name) => {
    if (typeof conf.player[name] != 'undefined') throw new Error('player already existed');
    conf.player[name] = {
        name: name,
        save: {
            name: null,
            path: null
        }
    };
    writeConfig();
    markLocalChanged();
};

exports.current = () => {
    return currentPlayer;
};
