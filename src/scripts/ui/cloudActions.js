// 云同步 UI 动作：统一加载/取消/进度显示，并提供上传、下载、清空、测试动作与按钮。
const cloud = require('bettersave/cloud/sync');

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
    Vars.ui.showOkText('@error', Core.bundle.get(failKey) + e.toString(), () => { });
}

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
exports.upload = (opts) => {
    opts = opts || {};
    let cancelToken = cloud.createCancelToken();
    showCancelableLoading('cloudSave.syncingTo', cancelToken);
    cloud.uploadSavesAsync({
        force: opts.force,
        cancelToken: cancelToken,
        onProgress: makeProgressHandler('cloudSave.syncingTo', cancelToken)
    }, () => {
        hideLoading();
        if (opts.onDone) opts.onDone();
        Vars.ui.showOkText("@cloudSave.title", "@cloudSave.syncToSuccess", () => { });
    }, (e) => {
        handleCloudError('cloudSave.syncToFail', e);
    }, () => {
        hideLoading();
        Vars.ui.showConfirm("@cloudSave.title", "@cloudSave.localExpired", () => {
            exports.upload({ force: true, onDone: opts.onDone });
        });
    });
};

// 下载：默认先做冲突检查；force 为 true 时直接覆盖本地。
exports.download = (opts) => {
    opts = opts || {};
    let cancelToken = cloud.createCancelToken();
    showCancelableLoading('cloudSave.syncingFrom', cancelToken);
    cloud.downloadSavesAsync({
        force: opts.force,
        cancelToken: cancelToken,
        onProgress: makeProgressHandler('cloudSave.syncingFrom', cancelToken)
    }, () => {
        hideLoading();
        if (opts.onDone) opts.onDone();
        Vars.ui.showOkText("@cloudSave.title", "@cloudSave.syncFromSuccess", () => { });
    }, (e) => {
        handleCloudError('cloudSave.syncFromFail', e);
    }, () => {
        hideLoading();
        Vars.ui.showConfirm("@cloudSave.title", "@cloudSave.remoteExpired", () => {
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
    return parent.button("@cloudConfig.upload", Icon.upload, () => {
        if (opts.guard && !opts.guard()) return;
        Vars.ui.showConfirm("@cloudSave.title", "@cloudSave.syncToComfirm", () => {
            cloud.init();
            exports.upload({ onDone: opts.onDone });
        });
    });
};

exports.downloadButton = (parent, opts) => {
    opts = opts || {};
    return parent.button("@cloudConfig.download", Icon.download, () => {
        if (opts.guard && !opts.guard()) return;
        Vars.ui.showConfirm("@cloudSave.title", "@cloudSave.syncFromComfirm", () => {
            cloud.init();
            exports.download({ onDone: opts.onDone });
        });
    });
};

exports.showLoading = showLoading;
exports.hideLoading = hideLoading;
