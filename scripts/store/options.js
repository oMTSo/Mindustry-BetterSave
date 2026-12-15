// 模组选项：最大存档数与自动保存间隔。
const paths = require('bettersave/store/paths');
const store = require('bettersave/store/jsonStore');

function defaultConfig() {
    return {
        maxSaves: 20,          // 0 表示无限制
        autoSaveMinutes: 0,    // 0 表示关闭自动保存
        syncSettings: true     // 是否把 options.json（本机设置）同步到云端
    };
}

var conf = defaultConfig();

function readConfig() {
    conf = Object.assign(defaultConfig(), store.readConfig('options'));
}

exports.init = () => {
    if (!paths.isInited()) paths.init();
    readConfig();
};

exports.read = () => {
    exports.init();
    return JSON.parse(JSON.stringify(conf));
};

exports.write = (obj) => {
    exports.init();
    conf = JSON.parse(JSON.stringify(Object.assign(conf, obj)));
    store.writeConfig('options', conf);
};

exports.get = (key) => {
    exports.init();
    return conf[key];
};
