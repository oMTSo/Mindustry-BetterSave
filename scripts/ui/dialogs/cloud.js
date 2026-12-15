// 云存档设置对话框：编辑仓库配置并触发上传、下载、清空操作。
const cloud = require('bettersave/cloud/sync');
const myIcons = require('bettersave/ui/components/icons');
const cloudActions = require('bettersave/ui/cloudActions');

var cloudSaveDialog = null;
var conf = {};
var confModified = false;
var saveBtn = null;


function formatSyncTime(time) {
    if (!time || time <= 0) return Core.bundle.get('cloudConfig.test.none');
    return new Date(time).toLocaleString();
}

function formatDevice(meta) {
    if (!meta) return Core.bundle.get('cloudConfig.test.none');
    let name = meta.deviceName || '';
    let id = meta.deviceId || '';
    if (name.length == 0 && id.length == 0) return Core.bundle.get('cloudConfig.test.none');
    if (name.length == 0) return id;
    if (id.length == 0) return name;
    return name + ' (' + id + ')';
}

function syncConclusionText(key) {
    return Core.bundle.get('cloudConfig.test.result.' + key);
}

function makeTestReport(result) {
    let timing = Core.bundle.format('cloudConfig.test.connectTime', String(result.connectMs == null ? '-' : result.connectMs));

    if (!result.ok) return Core.bundle.get('cloudConfig.test.fail') + '\n\n' + timing;

    let state = result.state;
    let localTime = formatSyncTime(state.localTime);
    let remoteTime = formatSyncTime(state.remoteTime);
    // 设备信息暂时不显示，保留以便以后恢复：
    // let localDevice = formatDevice(state.local);
    // let remoteDevice = formatDevice(state.remote);
    let saveVersion = (result.remoteGameVersion && result.remoteGameVersion.length > 0)
        ? result.remoteGameVersion
        : Core.bundle.get('cloudConfig.test.none');
    return Core.bundle.get('cloudConfig.test.success') + '\n\n' +
        timing + '\n\n' +
        Core.bundle.format('cloudConfig.test.localTime', localTime) + '\n' +
        Core.bundle.format('cloudConfig.test.remoteTime', remoteTime) + '\n\n' +
        // Core.bundle.format('cloudConfig.test.localDevice', localDevice) + '\n' +
        // Core.bundle.format('cloudConfig.test.remoteDevice', remoteDevice) + '\n\n' +
        Core.bundle.format('cloudConfig.test.gameVersion', result.gameVersion || '-') + '\n' +
        Core.bundle.format('cloudConfig.test.saveVersion', saveVersion) + '\n' +
        Core.bundle.get(result.versionMatch ? 'cloudConfig.test.version.match' : 'cloudConfig.test.version.mismatch') + '\n\n' +
        Core.bundle.format('cloudConfig.test.result', syncConclusionText(result.conclusion));
}

function rebuild() {
    cloud.init();
    conf = cloud.getConfig();
    confModified = false;
    cloudSaveDialog.cont.clear();

    cloudSaveDialog.cont.pane((pane) => {
        pane.add("@cloudConfig.token").padRight(8).left();
        pane.field(conf.token || "", {
            get: (v) => {
                conf.token = v;
                confModified = true;
                updateSaveBtn();
            }
        }).size(400, 55).maxTextLength(2048).get();
        pane.row();
        pane.add("@cloudConfig.owner").padRight(8).left();
        pane.field(conf.owner || "", {
            get: (v) => {
                conf.owner = v;
                confModified = true;
                updateSaveBtn();
            }
        }).size(400, 55).maxTextLength(2048).get();
        pane.row();
        pane.add("@cloudConfig.repo").padRight(8).left();
        pane.field(conf.repo || "", {
            get: (v) => {
                conf.repo = v;
                confModified = true;
                updateSaveBtn();
            }
        }).size(400, 55).maxTextLength(2048).get();
        pane.row();
        pane.add("@cloudConfig.branch").padRight(8).left();
        pane.field(conf.branch || "main", {
            get: (v) => {
                conf.branch = v;
                confModified = true;
                updateSaveBtn();
            }
        }).size(400, 55).maxTextLength(2048).get();
    });

    cloudSaveDialog.cont.row();

    let b = cloudSaveDialog.cont.button('enableCloudSave', Icon.cancel, () => {
        conf.enable = !conf.enable;
        confModified = true;
        updateSaveBtn();
        bUpdate();
    }).margin(14).width(240).height(64).pad(24).center().get();

    let bUpdate = () => {
        let icon = conf.enable ? Icon.ok : Icon.cancel;
        b.getChildren().each(e => {
            if (e instanceof Packages.arc.scene.ui.Image) {
                e.setDrawable(icon);
            }
        });

        if (conf.enable) {
            b.setText('@cloudConfig.cloudSaveEnabled');
        } else {
            b.setText('@cloudConfig.cloudSaveDisabled');
        }
    };
    cloudSaveDialog.cont.row();

    cloudActions.uploadButton(cloudSaveDialog.cont, { guard: checkConf }).margin(14).width(240).height(64).pad(4).center().get();

    cloudSaveDialog.cont.row();

    cloudActions.downloadButton(cloudSaveDialog.cont, { guard: checkConf }).margin(14).width(240).height(64).pad(4).center().get();

    cloudSaveDialog.cont.row();

    cloudSaveDialog.cont.button("@cloudConfig.test", Icon.play, () => {
        cloudActions.test(conf, (result) => {
            Vars.ui.showOkText('@cloudConfig.test', makeTestReport(result), () => { });
        });
    }).margin(14).width(240).height(64).pad(4).center().get();

    cloudSaveDialog.cont.row();

    cloudSaveDialog.cont.button("@cloudConfig.clear", Icon.trash, () => {
        if (!checkConf()) return;
        Vars.ui.showConfirm('@cloudConfig.clear.desc', Core.bundle.format('cloudConfig.clear.comfirm', conf.repo), () => {
            try {
                cloud.setConfig(conf);
            } catch (e) {
                Vars.ui.showOkText('@error', '@cloudConfig.warn.saveNameTooLong', () => { });
                return;
            }
            cloudActions.clearCloud();
        });
    }).margin(14).width(240).height(64).pad(4).center().get();

    cloudSaveDialog.cont.row();

    let btnProvider = cloudSaveDialog.cont.button('provider', Icon.refresh, () => {
        if (!conf.provider || conf.provider === 'github') {
            conf.provider = 'gitee';
        } else {
            conf.provider = 'github';
        }
        confModified = true;
        updateSaveBtn();
        updateProviderBtn();
    }).margin(14).width(240).height(64).pad(4).center().get();

    let updateProviderBtn = () => {
        let icon = (conf.provider === 'gitee') ? Icon.icons.get("giteeIcon") : Icon.icons.get("githubIcon");
        btnProvider.getChildren().each(e => {
            if (e instanceof Packages.arc.scene.ui.Image) {
                e.setDrawable(icon);
            }
        });

        if (conf.provider === 'gitee') {
            btnProvider.setText("@cloudConfig.provider.gitee");
        } else {
            btnProvider.setText("@cloudConfig.provider.github");
        }
    };

    updateProviderBtn();
    updateSaveBtn();
    bUpdate();
}

// 检查当前配置是否可以执行云端操作。未保存的修改需要先保存。
const checkConf = () => {
    if (confModified) {
        Vars.ui.showOkText('@error', '@cloudConfig.warn.saveConfigFirst', () => { });
        return false;
    }
    return cloudActions.checkConfigured(conf);
};

// 根据配置是否修改更新保存按钮状态。
const updateSaveBtn = () => {
    if (!saveBtn) return;
    let btn = saveBtn.get();
    if (confModified) {
        btn.setText("@cloudConfig.save");
        btn.getChildren().each(e => {
            if (e instanceof Packages.arc.scene.ui.Image) {
                e.setDrawable(Icon.save);
            }
        });
    } else {
        btn.setText("@cloudConfig.saved");
        btn.getChildren().each(e => {
            if (e instanceof Packages.arc.scene.ui.Image) {
                e.setDrawable(Icon.ok);
            }
        });
    }
};

exports.init = () => {

    cloudSaveDialog = new Packages.mindustry.ui.dialogs.BaseDialog('@cloudConfig.title');
    exports.dialog = cloudSaveDialog;

    cloud.init();
    myIcons.init();
    conf = cloud.getConfig();

    cloudSaveDialog.buttons.defaults().size(210, 64);
    cloudSaveDialog.addCloseButton();
    saveBtn = cloudSaveDialog.buttons.button("@cloudConfig.saved", Icon.ok, () => {
        try {
            cloud.setConfig(conf);
            confModified = false;
            updateSaveBtn();
            Vars.ui.showOkText('@tip', '@cloudConfig.save.success', () => { });
        } catch (e) {
            Vars.ui.showOkText('@error', '@cloudConfig.warn.saveNameTooLong', () => { });
            return;
        }
    });

    cloudSaveDialog.addCloseListener();
    cloudSaveDialog.shown(rebuild);

    updateSaveBtn();
};
