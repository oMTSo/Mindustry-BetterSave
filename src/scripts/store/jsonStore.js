// JSON 配置存储：读写 betterSave/config 下的 JSON 配置文件。
const fs = require('bettersave/platform/file');
const types = require('bettersave/platform/types');
const paths = require('bettersave/store/paths');

// 读写前确保 betterSave 目录存在，目录缺失时自动创建而不是报错。
function ensure() {
    if (!paths.isInited()) paths.init();
}

exports.readConfig = (name) => {
    ensure();
    if (!fs.pathExist(paths.configDir + '/' + name + '.json')) return {};
    return JSON.parse(types.toString(fs.readFile(paths.configDir + '/' + name + '.json')));
};

exports.writeConfig = (name, obj) => {
    ensure();
    fs.writeFile(paths.configDir + '/' + name + '.json', types.getString(JSON.stringify(obj)));
};
