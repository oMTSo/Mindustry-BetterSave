// 路径定义：集中管理 BetterSave 与 Mindustry 的目录，并负责创建目录。
const fs = require('bettersave/platform/file');

const dataDirName = 'betterSave';

exports.dataDir = Vars.saveDirectory.toString() + '/../' + dataDirName;

exports.gameSaveDir = Vars.saveDirectory.toString();

exports.gameMapDir = exports.gameSaveDir + '/../maps';

exports.saveDir = exports.dataDir + '/saves';
exports.archivedSavePrefix = '../' + dataDirName + '/saves/';

exports.bluepointDir = exports.gameSaveDir + '/../schematics';

exports.playerDir = exports.dataDir + '/players';

exports.tmpDir = exports.dataDir + '/tmp';

exports.configDir = exports.dataDir + '/config';

function checkDir(path) {
    fs.mkdir(path);
}

// 创建所有需要的目录。幂等，可安全重复调用。
exports.init = () => {
    checkDir(exports.dataDir);
    checkDir(exports.gameSaveDir);
    checkDir(exports.saveDir);
    checkDir(exports.bluepointDir);
    checkDir(exports.configDir);
    checkDir(exports.tmpDir);
    checkDir(exports.gameMapDir);
    checkDir(exports.playerDir);
};

exports.isInited = () => {
    // 以磁盘实际状态为准：目录被删除或首次运行时返回 false，调用方应重新 init。
    return fs.pathExist(exports.dataDir) && fs.pathExist(exports.configDir) && fs.pathExist(exports.saveDir) && fs.pathExist(exports.playerDir);
};
