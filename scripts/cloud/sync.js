// 云同步入口：编排本地快照、Git API 和游戏重载流程。
const save = require('bettersave/archive/saveArchive');
const control = require('bettersave/game/control');
const cloudConfig = require('bettersave/cloud/config');
const localSnapshot = require('bettersave/cloud/snapshot');
const profiles = require('bettersave/player/profiles');
const gameVersion = require('bettersave/cloud/gameVersion');
const providers = require('bettersave/cloud/providers/index');

exports.init = () => {
    cloudConfig.init();
    save.init();
};

exports.getConfig = () => {
    return cloudConfig.read();
};

exports.setConfig = (obj) => {
    cloudConfig.write(obj);
};

exports.isEnable = () => {
    return cloudConfig.isEnable(cloudConfig.read());
};

exports.testAsync = (obj, onSuccess, onError) => {
    let conf = obj || cloudConfig.read();
    runBackground(() => {
        return providers.providerApi(conf).testRepository(conf);
    }, onSuccess, onError);
};

function makeCancelError() {
    let e = new Error('Cloud sync cancelled.');
    e.cancelled = true;
    return e;
}

function checkCancelled(cancelToken) {
    if (!cancelToken) return;
    if (typeof cancelToken.throwIfCancelled == 'function') {
        cancelToken.throwIfCancelled();
        return;
    }
    if (cancelToken.cancelled) throw makeCancelError();
}

function isTokenCancelled(cancelToken) {
    if (!cancelToken) return false;
    if (typeof cancelToken.isCancelled == 'function') return cancelToken.isCancelled();
    return cancelToken.cancelled === true;
}

exports.createCancelToken = () => {
    let cancelled = new java.util.concurrent.atomic.AtomicBoolean(false);
    let committed = new java.util.concurrent.atomic.AtomicBoolean(false);
    return {
        cancel: () => {
            cancelled.set(true);
        },
        isCancelled: () => {
            return cancelled.get();
        },
        markCommitted: () => {
            committed.set(true);
        },
        isCommitted: () => {
            return committed.get();
        },
        throwIfCancelled: () => {
            if (cancelled.get() && !committed.get()) throw makeCancelError();
        }
    };
};

exports.isCancelled = (e) => {
    return e && e.cancelled === true;
};

function concludeSyncState(state) {
    if (state.remoteTime > state.localBaseTime && state.localChanged) return 'bothChanged';
    if (state.remoteTime > state.localBaseTime) return 'localExpired';
    if (state.localChanged || state.localBaseTime > state.remoteTime) return 'remoteExpired';
    return 'synced';
}

exports.inspectSyncAsync = (obj, onSuccess, onError) => {
    let conf = obj || cloudConfig.read();
    runBackground(() => {
        let start = new Date().getTime();
        let ok = providers.providerApi(conf).testRepository(conf);
        let connectMs = new Date().getTime() - start;
        if (!ok) {
            print('Cloud test failed. Connect: ' + connectMs + ' ms');
            return { ok: false, connectMs: connectMs };
        }

        let state = syncState(conf);
        print('Cloud test ok. Connect: ' + connectMs + ' ms');
        return {
            ok: true,
            state: state,
            conclusion: concludeSyncState(state),
            connectMs: connectMs,
            gameVersion: gameVersion.current(),
            remoteGameVersion: gameVersion.of(state.remote),
            versionMatch: gameVersion.matches(state.remote)
        };
    }, onSuccess, onError);
};

function postMain(f, arg) {
    if (!f) return;
    Core.app.post(() => {
        f(arg);
    });
}

// 通知 UI 当前阶段：'checking' → 'transfer'。回调在主线程执行。
function notifyPhase(options, phase) {
    if (options && typeof options.onPhase == 'function') options.onPhase(phase);
}

// 后台线程只执行文件和网络任务；所有回调通过 Core.app.post 回到主线程。
function runBackground(task, onSuccess, onError) {
    Packages.arc.util.Threads.thread(() => {
        try {
            let result = task();
            postMain(onSuccess, result);
        } catch (e) {
            if (!exports.isCancelled(e)) print(e);
            postMain(onError, e);
        }
    });
}

function metaTime(meta) {
    if (!meta || !meta.updatedAt) return 0;
    let t = new Date(meta.updatedAt).getTime();
    if (isNaN(t)) return 0;
    return t;
}

function syncState(conf, cancelToken) {
    let api = providers.providerApi(conf);
    checkCancelled(cancelToken);
    let localMeta = localSnapshot.readLocalMeta();
    checkCancelled(cancelToken);
    let remoteMeta = api.readRemoteMeta(conf, cancelToken);
    checkCancelled(cancelToken);
    let localBaseTime = metaTime(localMeta);
    let localSyncedTime = metaTime({ updatedAt: localMeta.localSyncedAt });
    let localDirtyTime = metaTime({ updatedAt: localMeta.localDirtyAt });
    let latestLocalModifiedTime = localSnapshot.latestLocalModifiedTime();
    checkCancelled(cancelToken);
    let localChanged = localDirtyTime > localSyncedTime + 2000 || latestLocalModifiedTime > localSyncedTime + 2000;

    return {
        local: localMeta,
        remote: remoteMeta,
        localTime: localChanged ? Math.max(latestLocalModifiedTime, localDirtyTime) : localBaseTime,
        localBaseTime: localBaseTime,
        localChanged: localChanged,
        localDirtyTime: localDirtyTime,
        latestLocalModifiedTime: latestLocalModifiedTime,
        remoteTime: metaTime(remoteMeta),
        remoteGameVersion: gameVersion.of(remoteMeta),
        versionMismatch: !gameVersion.matches(remoteMeta)
    };
}

function remoteManifest(meta) {
    if (!localSnapshot.hasFileManifest(meta)) return {};
    return meta.files;
}

function applyReusableBlobShas(localFiles, remoteMeta) {
    let files = remoteManifest(remoteMeta);
    for (let f of localFiles) {
        let old = files[f.path];
        if (!old) continue;
        if (old.hash !== f.hash) continue;
        if (!old.blobSha) continue;
        f.blobSha = old.blobSha;
    }
}

function changedRemotePaths(remoteMeta, localManifest) {
    let paths = [];
    if (!localSnapshot.hasFileManifest(remoteMeta)) return null;

    let files = remoteMeta.files;
    for (let path in files) {
        if (!localSnapshot.isDownloadablePath(path)) continue;
        let remote = files[path];
        let local = localManifest[path];
        if (!local || local.hash !== remote.hash) paths.push(path);
    }
    return paths;
}

function uploadProgressTotal(files) {
    let total = 0;
    for (let f of files) {
        if (f.path === localSnapshot.remoteSyncPath) continue;
        if (f.blobSha) continue;
        total++;
    }
    return total;
}

function remoteDataPaths(tree) {
    let paths = [];
    for (let item of tree.tree) {
        if (item.type !== 'blob') continue;
        if (!localSnapshot.isDownloadablePath(item.path)) continue;
        paths.push(item.path);
    }
    return paths;
}

function makeProgressReporter(onProgress, phase, cancelToken) {
    return (progress) => {
        if (!onProgress || isTokenCancelled(cancelToken)) return;
        progress.phase = phase;
        postMain(onProgress, progress);
    };
}

function applyLatestLocalSave() {
    let saves = save.readAll();
    if (saves.length == 0) return false;

    saves.sort(save.compareTimeDesc);
    let latest = saves[0];
    latest.apply();
    print('Applied latest downloaded save: ' + latest.save.name);
    return true;
}

exports.checkRemoteUpdateAsync = (onSuccess, onError) => {
    let conf = cloudConfig.read();
    if (!cloudConfig.isEnable(conf)) {
        if (onSuccess) onSuccess({ hasRemoteUpdate: false });
        return;
    }

    runBackground(() => {
        let state = syncState(conf);
        state.hasRemoteUpdate = state.remoteTime > state.localBaseTime;
        state.conclusion = concludeSyncState(state);
        return state;
    }, onSuccess, onError);
};

exports.uploadSavesAsync = (options, onSuccess, onError, onConflict) => {
    if (typeof options == 'function') {
        onConflict = onError;
        onError = onSuccess;
        onSuccess = options;
        options = {};
    }
    options = options || {};
    let cancelToken = options.cancelToken;
    let onProgress = options.onProgress;

    let conf = cloudConfig.read();
    if (!cloudConfig.isEnable(conf)) {
        if (onSuccess) onSuccess(0);
        return;
    }

    runBackground(() => {
        checkCancelled(cancelToken);
        if (!options.force) {
            let state = syncState(conf, cancelToken);
            checkCancelled(cancelToken);
            let reasons = [];
            if (state.remoteTime > state.localBaseTime) reasons.push('localExpired');
            if (state.versionMismatch) reasons.push('versionMismatch');
            if (reasons.length > 0) {
                return {
                    reasons: reasons,
                    state: state
                };
            }
            return {
                reasons: null,
                remoteMeta: state.remote
            };
        }
        checkCancelled(cancelToken);
        return { reasons: null };
    }, (check) => {
        if (isTokenCancelled(cancelToken)) {
            if (onError) onError(makeCancelError());
            return;
        }
        if (check.reasons && check.reasons.length > 0) {
            if (onConflict) onConflict(check);
            return;
        }

        notifyPhase(options, 'transfer');
        try {
            checkCancelled(cancelToken);
            save.make('@saveMgr.name.cloudSave').writeToSavePath();
            checkCancelled(cancelToken);
        } catch (e) {
            if (!exports.isCancelled(e)) print(e);
            if (onError) onError(e);
            return;
        }

        runBackground(() => {
            checkCancelled(cancelToken);
            let localFiles = localSnapshot.collectUploadFiles(cancelToken);
            checkCancelled(cancelToken);
            let api = providers.providerApi(conf);
            let remoteMeta = check.remoteMeta || api.readRemoteMeta(conf, cancelToken);
            checkCancelled(cancelToken);
            applyReusableBlobShas(localFiles, remoteMeta);
            let metaFile = localSnapshot.makeMetaFile(localFiles);
            let progressTotal = uploadProgressTotal(localFiles);
            localFiles.push(metaFile);
            checkCancelled(cancelToken);

            api.replaceBranchTree(conf, localFiles, 'Full cloud sync via bettersave', cancelToken, {
                current: 0,
                total: progressTotal,
                onProgress: makeProgressReporter(onProgress, 'upload', cancelToken)
            });
            metaFile.makeData();
            localSnapshot.writeLocalMeta(metaFile.meta);
            cloudConfig.updateLastSaveTime();
            print('Upload Sync Complete. Files: ' + localFiles.length);
            return localFiles.length;
        }, onSuccess, onError);
    }, onError);
};

exports.downloadSavesAsync = (options, onSuccess, onError, onConflict) => {
    if (typeof options == 'function') {
        onConflict = onError;
        onError = onSuccess;
        onSuccess = options;
        options = {};
    }
    options = options || {};
    let cancelToken = options.cancelToken;
    let onProgress = options.onProgress;

    let conf = cloudConfig.read();
    if (!cloudConfig.isEnable(conf)) {
        if (onSuccess) onSuccess(0);
        return;
    }

    runBackground(() => {
        checkCancelled(cancelToken);
        if (!options.force) {
            let state = syncState(conf, cancelToken);
            checkCancelled(cancelToken);
            let reasons = [];
            if (state.localChanged || state.localBaseTime > state.remoteTime) reasons.push('remoteExpired');
            if (state.versionMismatch) reasons.push('versionMismatch');
            if (reasons.length > 0) {
                return {
                    reasons: reasons,
                    state: state
                };
            }
            return { reasons: null };
        }
        checkCancelled(cancelToken);
        return { reasons: null };
    }, (check) => {
        if (isTokenCancelled(cancelToken)) {
            if (onError) onError(makeCancelError());
            return;
        }
        if (check.reasons && check.reasons.length > 0) {
            if (onConflict) onConflict(check);
            return;
        }

        // 检查已通过（或为强制覆盖）：立即切到下载阶段，避免停留在“检查中”。
        notifyPhase(options, 'transfer');

        runBackground(() => {
            checkCancelled(cancelToken);
            let api = providers.providerApi(conf);
            let remoteState = api.readBranchState(conf, cancelToken);
            checkCancelled(cancelToken);
            let availablePaths = remoteDataPaths(remoteState.tree);
            // 增量同步可能没有差异；仅配置文件或清单外的旧备份不能触发覆盖。
            let manifest = localSnapshot.hasFileManifest(remoteState.meta) ? remoteState.meta.files : null;
            let hasBackup = availablePaths.some(path =>
                /^(saves|players)\/[^/]+\.smsf$/.test(path) && (!manifest || manifest[path]));
            if (!hasBackup) {
                let error = new Error('No cloud save found.');
                error.bundleKey = 'cloudSave.noData';
                throw error;
            }
            let localManifest = localSnapshot.collectLocalFileManifest(cancelToken);
            let paths = changedRemotePaths(remoteState.meta, localManifest) || availablePaths;
            checkCancelled(cancelToken);
            return {
                remoteFiles: api.readBranchFiles(conf, paths, cancelToken, remoteState.tree, {
                    current: 0,
                    total: paths.length,
                    onProgress: makeProgressReporter(onProgress, 'download', cancelToken)
                }),
                remoteMeta: remoteState.meta
            };
        }, (result) => {
            if (isTokenCancelled(cancelToken)) {
                if (onError) onError(makeCancelError());
                return;
            }

            try {
                checkCancelled(cancelToken);
                control.closeCurrentMap(false);
                checkCancelled(cancelToken);
                localSnapshot.replaceLocalFiles(result.remoteFiles, result.remoteMeta);
                // 下载可能带来大量备份，按最大存档数立即清理一次。
                save.pruneOldSaves();
                if (result.remoteMeta) {
                    // 下载到本地的存档按当前游戏版本标记；该游戏新版本兼容旧存档。
                    result.remoteMeta.gameVersion = gameVersion.current();
                    localSnapshot.writeLocalMeta(result.remoteMeta);
                }
                // 下载替换了本地 config/players，需要让内存中的玩家档案重新读取磁盘。
                profiles.init();
                if (!applyLatestLocalSave()) control.reloadSave();
                print('Download Sync Complete. Files: ' + result.remoteFiles.length);
                if (onSuccess) onSuccess(result.remoteFiles.length);
            } catch (e) {
                if (!exports.isCancelled(e)) print(e);
                if (onError) onError(e);
            }
        }, onError);
    }, onError);
};

exports.clearCloudAsync = (onSuccess, onError) => {
    let conf = cloudConfig.read();
    if (!cloudConfig.isEnable(conf)) {
        if (onSuccess) onSuccess(0);
        return;
    }

    runBackground(() => {
        providers.providerApi(conf).replaceBranchTree(conf, [], 'Clear cloud save via bettersave');
        cloudConfig.clearLastSaveTime();
        print('Cloud Clear Complete.');
        return 0;
    }, onSuccess, onError);
};
