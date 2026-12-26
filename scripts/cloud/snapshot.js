// 本地同步快照：收集上传文件，过滤敏感配置，并用远端文件替换本地副本。
const paths = require('bettersave/store/paths');
const store = require('bettersave/store/jsonStore');
const save = require('bettersave/archive/saveArchive');
const fs = require('bettersave/platform/file');
const localSyncState = require('bettersave/store/localSyncState');
const gameVersion = require('bettersave/cloud/gameVersion');
const options = require('bettersave/store/options');

const cloudConfigFile = 'cloudsave.json';
const syncConfigName = 'sync';
const syncConfigFile = 'sync.json';
const remoteSyncPath = 'meta/sync.json';
const archivedCloudConfigPath = '../bettersave/config/cloudsave.json';
// 永远不参与云同步的设备本地状态：本地 token、本地同步元数据、编辑器临时状态。
const ignoredConfigFiles = [cloudConfigFile, syncConfigFile, 'editor.json'];
const optionsConfigFile = 'options.json';

// 只有真正属于云存档的数据才参与上传和本地更新时间判断。
// options.json（模组设置）默认随云同步，可在设置里关闭 syncSettings；关闭后归入本地文件。
function isLocalOnlyConfig(fn) {
    if (ignoredConfigFiles.includes(fn)) return true;
    if (fn == optionsConfigFile && options.get('syncSettings') === false) return true;
    return false;
}

function shouldSyncLocalFile(prefix, fn) {
    if (prefix == 'config' && isLocalOnlyConfig(fn)) return false;
    return true;
}

function isSyncedPath(path) {
    return path.startsWith('config/') || path.startsWith('saves/') || path.startsWith('players/');
}

exports.isDownloadablePath = (path) => {
    return isSyncedPath(path) && !(path.startsWith('config/') && isLocalOnlyConfig(path.substring(7)));
};

function checkSafeRemotePath(path) {
    if (path.includes('..') || path.startsWith('/') || path.startsWith('\\')) {
        throw new Error('Unsafe remote path: ' + path);
    }
}

function readPreservedCloudConfig() {
    let path = paths.configDir + '/' + cloudConfigFile;
    if (!fs.pathExist(path)) return null;
    return fs.readFile(path);
}

function makeDeviceId() {
    return new Date().getTime().toString() + '-' + Math.floor(Math.random() * 1000000000).toString();
}

function checkCancelled(cancelToken) {
    if (!cancelToken) return;
    if (typeof cancelToken.throwIfCancelled == 'function') {
        cancelToken.throwIfCancelled();
        return;
    }
    if (cancelToken.cancelled) {
        let e = new Error('Cloud sync cancelled.');
        e.cancelled = true;
        throw e;
    }
}

function sha256(data) {
    let digest = java.security.MessageDigest.getInstance('SHA-256').digest(data);
    let ret = '';
    for (let i = 0; i < digest.length; i++) {
        let v = digest[i];
        if (v < 0) v += 256;
        let s = v.toString(16);
        if (s.length < 2) s = '0' + s;
        ret += s;
    }
    return ret;
}

function fileEntry(path, data, includeData) {
    let ret = {
        path: path,
        hash: sha256(data),
        size: data.length
    };
    if (includeData) ret.data = data;
    return ret;
}

function makeManifest(files) {
    let ret = {};
    for (let f of files) {
        ret[f.path] = {
            hash: f.hash || '',
            size: f.size || 0,
            blobSha: f.blobSha || ''
        };
    }
    return ret;
}

function hasFileManifest(meta) {
    return meta && meta.version >= 2 && meta.files;
}

function readLocalMeta() {
    if (!paths.isInited()) paths.init();
    return Object.assign({
        version: 2,
        updatedAt: '',
        localSyncedAt: '',
        localDirtyAt: '',
        deviceId: makeDeviceId(),
        deviceName: 'Mindustry',
        gameVersion: '',
        fileCount: 0,
        files: {}
    }, store.readConfig(syncConfigName));
}

function writeLocalMeta(meta) {
    if (!paths.isInited()) paths.init();
    meta.localSyncedAt = new Date().toISOString();
    meta.localDirtyAt = '';
    store.writeConfig(syncConfigName, meta);
}

function makeUploadMeta(files) {
    let old = readLocalMeta();
    let fileCount = files.length;
    return {
        version: 2,
        updatedAt: new Date().toISOString(),
        localSyncedAt: new Date().toISOString(),
        deviceId: old.deviceId || makeDeviceId(),
        deviceName: old.deviceName || 'Mindustry',
        gameVersion: gameVersion.current(),
        fileCount: fileCount,
        files: makeManifest(files)
    };
}

function restorePreservedCloudConfig(data) {
    if (data == null) return;
    fs.writeFile(paths.configDir + '/' + cloudConfigFile, data);
}

function sanitizePlayerData(path) {
    try {
        let obj = save.readFile(path);
        obj.readFiles();
        let files = [];
        for (let f of obj.files) {
            if (f.name == archivedCloudConfigPath) continue;
            files.push(f);
        }
        obj.files = files;
        return obj.makeData();
    } catch (e) {
        print(e);
        return fs.readFile(path);
    }
}

function readLocalFilesInDir(dir, prefix, options, cancelToken) {
    let ret = [];
    if (!fs.pathExist(dir)) return ret;

    options = Object.assign({
        includeData: true,
        sanitizePlayers: true
    }, options || {});

    let lst = fs.readDir(dir);
    for (let fn of lst) {
        checkCancelled(cancelToken);
        if (!shouldSyncLocalFile(prefix, fn)) continue;

        let abs = dir + '/' + fn;
        if (fs.isDir(abs)) continue;

        let data = prefix == 'players' && options.sanitizePlayers ? sanitizePlayerData(abs) : fs.readFile(abs);
        ret.push(fileEntry(prefix + '/' + fn, data, options.includeData));
    }
    return ret;
}

function writeDownloadedFile(remotePath, data) {
    checkSafeRemotePath(remotePath);
    if (!exports.isDownloadablePath(remotePath)) return;

    if (remotePath.startsWith('config/')) {
        fs.writeFile(paths.configDir + '/' + remotePath.substring(7), data);
    } else if (remotePath.startsWith('saves/')) {
        fs.writeFile(paths.saveDir + '/' + remotePath.substring(6), data);
    } else if (remotePath.startsWith('players/')) {
        fs.writeFile(paths.playerDir + '/' + remotePath.substring(8), data);
    }
}

function latestModifiedInDir(dir, prefix) {
    if (!fs.pathExist(dir)) return 0;
    let latest = 0;
    let lst = fs.readDir(dir);
    for (let fn of lst) {
        if (!shouldSyncLocalFile(prefix, fn)) continue;

        let abs = dir + '/' + fn;
        if (fs.isDir(abs)) continue;

        let m = new java.io.File(abs).lastModified();
        if (m > latest) latest = m;
    }
    return latest;
}

function removeLocalFilesNotInManifest(dir, prefix, manifest) {
    if (!fs.pathExist(dir)) return;
    let lst = fs.readDir(dir);
    for (let fn of lst) {
        if (!shouldSyncLocalFile(prefix, fn)) continue;

        let abs = dir + '/' + fn;
        if (fs.isDir(abs)) continue;

        let remotePath = prefix + '/' + fn;
        if (typeof manifest[remotePath] == 'undefined') {
            // 远端从未包含过 options.json 时保留本地设置，避免云下载清空本机设置。
            if (prefix == 'config' && fn == optionsConfigFile) continue;
            fs.removeFile(abs);
        }
    }
}

exports.collectUploadFiles = (cancelToken) => {
    if (!paths.isInited()) paths.init();
    save.init();

    let files = [];
    files = files.concat(readLocalFilesInDir(paths.configDir, 'config', { includeData: true, sanitizePlayers: true }, cancelToken));
    files = files.concat(readLocalFilesInDir(paths.saveDir, 'saves', { includeData: true, sanitizePlayers: true }, cancelToken));
    files = files.concat(readLocalFilesInDir(paths.playerDir, 'players', { includeData: true, sanitizePlayers: true }, cancelToken));
    return files;
};

exports.collectLocalFileManifest = (cancelToken) => {
    if (!paths.isInited()) paths.init();

    let files = [];
    files = files.concat(readLocalFilesInDir(paths.configDir, 'config', { includeData: false, sanitizePlayers: false }, cancelToken));
    files = files.concat(readLocalFilesInDir(paths.saveDir, 'saves', { includeData: false, sanitizePlayers: false }, cancelToken));
    files = files.concat(readLocalFilesInDir(paths.playerDir, 'players', { includeData: false, sanitizePlayers: false }, cancelToken));
    return makeManifest(files);
};

exports.replaceLocalFiles = (remoteFiles, remoteMeta) => {
    if (!paths.isInited()) paths.init();

    let preservedCloudConfig = readPreservedCloudConfig();

    if (hasFileManifest(remoteMeta)) {
        removeLocalFilesNotInManifest(paths.configDir, 'config', remoteMeta.files);
        removeLocalFilesNotInManifest(paths.saveDir, 'saves', remoteMeta.files);
        removeLocalFilesNotInManifest(paths.playerDir, 'players', remoteMeta.files);
    } else {
        fs.removeFilesInDir(paths.configDir);
        fs.removeFilesInDir(paths.saveDir);
        fs.removeFilesInDir(paths.playerDir);
    }

    for (let f of remoteFiles) {
        writeDownloadedFile(f.path, f.data);
        if (isSyncedPath(f.path) && f.path != 'config/' + cloudConfigFile) {
            print('Downloaded: ' + f.path);
        }
    }

    restorePreservedCloudConfig(preservedCloudConfig);
};

exports.makeMetaFile = (files) => {
    let manifestFiles = files.slice();
    let meta = makeUploadMeta(files);
    let ret = {
        path: remoteSyncPath,
        meta: meta
    };
    ret.makeData = () => {
        ret.meta.fileCount = manifestFiles.length;
        ret.meta.files = makeManifest(manifestFiles);
        ret.data = new java.lang.String(JSON.stringify(ret.meta)).getBytes('UTF-8');
        ret.hash = sha256(ret.data);
        ret.size = ret.data.length;
        return ret.data;
    };
    ret.makeData();
    return ret;
};

exports.readLocalMeta = readLocalMeta;
exports.writeLocalMeta = writeLocalMeta;
exports.markLocalChanged = localSyncState.markLocalChanged;
exports.remoteSyncPath = remoteSyncPath;
exports.hasFileManifest = hasFileManifest;
exports.makeManifest = makeManifest;

exports.latestLocalModifiedTime = () => {
    if (!paths.isInited()) paths.init();
    return Math.max(
        latestModifiedInDir(paths.configDir, 'config'),
        latestModifiedInDir(paths.saveDir, 'saves'),
        latestModifiedInDir(paths.playerDir, 'players')
    );
};
