// 云同步 UI 动作：统一加载/取消/进度显示，并提供上传、下载、清空、测试动作与按钮。
const cloud = require('bettersave/cloud/sync');
const gameVersion = require('bettersave/cloud/gameVersion');

var testLoadingId = 0;

function showLoading(key) {
    Vars.ui.loadfrag.show(Core.bundle.get(key));
}

function hideLoading() {
    Vars.ui.loadfrag.hide();
}

function progressText(key, progress) {
    if (!progress || !progress.total || progress.total <= 0) return Core.bundle.get(key);
    return Core.bundle.get(key) + ' ' + progress.current + '/' + progress.total;
}

function showCancelableLoading(key, cancelToken) {
    showLoading(key);
    Vars.ui.loadfrag.setButton(() => {
        cancelToken.cancel();
        hideLoading();
        showLoading('cloudSave.cancelling');
    });
}

function showCancelableProgress(key, cancelToken, progress) {
    Vars.ui.loadfrag.show(progressText(key, progress));
    Vars.ui.loadfrag.setButton(() => {
        cancelToken.cancel();
        hideLoading();
        showLoading('cloudSave.cancelling');
    });
}

function makeProgressHandler(key, cancelToken) {
    return (progress) => {
        if (cancelToken.isCancelled()) return;
        showCancelableProgress(key, cancelToken, progress);
    };
}

function handleCloudError(failKey, e) {
    hideLoading();
    if (cloud.isCancelled(e)) {
        Vars.ui.showInfoFade("@cloudSave.cancelled");
        return;
    }
    print(e);
    const detail = e.bundleKey ? Core.bundle.get(e.bundleKey) : String(e);
    Vars.ui.showOkText('@error', Core.bundle.get(failKey) + detail, () => { });
}

// 云同步确认框：用 @confirm 按钮（显示“确认”），避免全局 @ok（显示“完成”）。
function confirmCloud(title, text, onConfirm) {
    Vars.ui.showCustomConfirm(title, text, "@confirm", "@cancel", onConfirm, () => { });
}
exports.confirmCloud = confirmCloud;

// 提示下载（调用方负责判断是否该弹：启动时云端更新才弹）。
exports.promptDownload = (opts) => {
    opts = opts || {};
    confirmCloud("@cloudSave.title", "@cloudSave.syncFromComfirm", () => {
        cloud.init();
        exports.download({ onDone: opts.onDone });
    });
};

// 提示上传（调用方负责判断是否该弹：退出战役时本地有更新才弹）。
exports.promptUpload = (opts) => {
    opts = opts || {};
    confirmCloud("@cloudSave.title", "@cloudSave.syncToComfirm", () => {
        cloud.init();
        exports.upload({ onDone: opts.onDone });
    });
};

// 校验已保存的云配置是否可用于上传/下载。
exports.checkConfigured = (conf) => {
    let c = conf || cloud.getConfig();
    if (!cloud.isEnable()) {
        Vars.ui.showOkText('@error', '@cloudConfig.warn.cloudSaveIsDisabled', () => { });
        return false;
    }
    if (!c.token || c.token.trim() === '') {
        Vars.ui.showOkText('@error', '@cloudConfig.warn.missingToken', () => { });
        return false;
    }
    if (!c.owner || c.owner.trim() === '') {
        Vars.ui.showOkText('@error', '@cloudConfig.warn.missingOwner', () => { });
        return false;
    }
    if (!c.repo || c.repo.trim() === '') {
        Vars.ui.showOkText('@error', '@cloudConfig.warn.missingRepo', () => { });
        return false;
    }
    return true;
};

// 上传：默认先做冲突检查；force 为 true 时直接覆盖云端。
// 冲突原因可能是本地过期或版本不一致，组合成二次确认文案。
function conflictMessage(result, fallbackKey) {
    let reasons = (result && result.reasons) || [];
    let lines = [];
    if (reasons.indexOf('localExpired') !== -1) lines.push(Core.bundle.get('cloudSave.localExpired'));
    if (reasons.indexOf('remoteExpired') !== -1) lines.push(Core.bundle.get('cloudSave.remoteExpired'));
    if (reasons.indexOf('versionMismatch') !== -1) {
        let cloudVer = (result && result.state && result.state.remoteGameVersion) || Core.bundle.get('cloudConfig.test.none');
        lines.push(Core.bundle.format('cloudSave.versionMismatch', cloudVer, gameVersion.current()));
    }
    return lines.length > 0 ? lines.join('\n\n') : Core.bundle.get(fallbackKey);
}

exports.upload = (opts) => {
    opts = opts || {};
    let cancelToken = cloud.createCancelToken();
    showCancelableLoading('cloudSave.checking', cancelToken);
    cloud.uploadSavesAsync({
        force: opts.force,
        cancelToken: cancelToken,
        onPhase: (phase) => {
            if (phase === 'transfer') showCancelableProgress('cloudSave.syncingTo', cancelToken, null);
        },
        onProgress: makeProgressHandler('cloudSave.syncingTo', cancelToken)
    }, () => {
        hideLoading();
        if (opts.onDone) opts.onDone();
        Vars.ui.showOkText("@cloudSave.title", "@cloudSave.syncToSuccess", () => { });
    }, (e) => {
        handleCloudError('cloudSave.syncToFail', e);
    }, (result) => {
        hideLoading();
        confirmCloud("@cloudSave.title", conflictMessage(result, 'cloudSave.localExpired'), () => {
            exports.upload({ force: true, onDone: opts.onDone });
        });
    });
};

// 下载：默认先做冲突检查；force 为 true 时直接覆盖本地。
exports.download = (opts) => {
    opts = opts || {};
    let cancelToken = cloud.createCancelToken();
    showCancelableLoading('cloudSave.checking', cancelToken);
    cloud.downloadSavesAsync({
        force: opts.force,
        cancelToken: cancelToken,
        onPhase: (phase) => {
            if (phase === 'transfer') showCancelableProgress('cloudSave.syncingFrom', cancelToken, null);
        },
        onProgress: makeProgressHandler('cloudSave.syncingFrom', cancelToken)
    }, () => {
        hideLoading();
        if (opts.onDone) opts.onDone();
        Vars.ui.showOkText("@cloudSave.title", "@cloudSave.syncFromSuccess", () => { });
    }, (e) => {
        handleCloudError('cloudSave.syncFromFail', e);
    }, (result) => {
        hideLoading();
        confirmCloud("@cloudSave.title", conflictMessage(result, 'cloudSave.remoteExpired'), () => {
            exports.download({ force: true, onDone: opts.onDone });
        });
    });
};

// 清空云端：调用方需保证配置已保存且可用。
exports.clearCloud = (onDone) => {
    showLoading('cloudConfig.clear.desc');
    cloud.clearCloudAsync(() => {
        hideLoading();
        Vars.ui.showOkText('@cloudConfig.clear.desc', '@cloudConfig.clear.done', () => { });
        if (onDone) onDone();
    }, (e) => {
        hideLoading();
        print(e);
        Vars.ui.showOkText('@error', e.toString(), () => { });
    });
};

// 测试：只取消当前 UI 等待，不中断已经发出的 HTTP 请求。
exports.test = (conf, onReport) => {
    let loadingId = ++testLoadingId;
    let cancelled = false;

    showLoading('cloudConfig.test');
    Vars.ui.loadfrag.setButton(() => {
        hideLoading();
        cancelled = true;
        testLoadingId++;
    });

    cloud.inspectSyncAsync(conf, (result) => {
        if (cancelled || loadingId !== testLoadingId) return;
        hideLoading();
        onReport(result);
    }, (e) => {
        if (cancelled || loadingId !== testLoadingId) return;
        hideLoading();
        print(e);
        Vars.ui.showOkText('@cloudConfig.test', '@cloudConfig.test.fail', () => { });
    });
};

exports.uploadButton = (parent, opts) => {
    opts = opts || {};
    let listener = () => {
        if (opts.guard && !opts.guard()) return;
        confirmCloud("@cloudSave.title", "@cloudSave.syncToComfirm", () => {
            cloud.init();
            exports.upload({ onDone: opts.onDone });
        });
    };
    let label = opts.label || "@cloudConfig.upload";
    return opts.style
        ? parent.button(label, Icon.upload, opts.style, listener)
        : parent.button(label, Icon.upload, listener);
};

exports.downloadButton = (parent, opts) => {
    opts = opts || {};
    let listener = () => {
        if (opts.guard && !opts.guard()) return;
        confirmCloud("@cloudSave.title", "@cloudSave.syncFromComfirm", () => {
            cloud.init();
            exports.download({ onDone: opts.onDone });
        });
    };
    let label = opts.label || "@cloudConfig.download";
    return opts.style
        ? parent.button(label, Icon.download, opts.style, listener)
        : parent.button(label, Icon.download, listener);
};

exports.showLoading = showLoading;
exports.hideLoading = hideLoading;
