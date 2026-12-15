// 存档管理对话框：展示本地备份，提供备份、恢复、编辑和云同步入口。
const listView = require("bettersave/ui/components/listView");
const saveEditDialog = require("bettersave/ui/dialogs/saveEdit");
const inputDialog = require("bettersave/ui/components/input");
const cloudActions = require("bettersave/ui/cloudActions");
const metrics = require("bettersave/ui/components/metrics");
const cloud = require("bettersave/cloud/sync");
const save = require("bettersave/archive/saveArchive");

var mainDialog = null;

function formatNumStr(num, length) {
    const zero = "0";
    let ret = num.toString();
    let i = length - ret.length;
    if (i > 0) ret = zero.repeat(i) + ret;
    return ret;
}

function sortSaveDesc(lst) {
    return lst.sort((a, b) => {
        for (let i = 0; i < 6; i++) {
            if (a.time[i] !== b.time[i]) return b.time[i] - a.time[i];
        }
        return 0;
    });
}

// 快速存档：等同存档管理里的“保存存档”。
exports.quickSave = () => {
    inputDialog.begin(Core.bundle.get('saveMgr.backupSaveName'), "", Core.bundle.get('saveMgr.backupSaveName'), (v) => {
        Vars.ui.loadAnd("@saveMgr.backuping", () => {
            save.make(v).writeToSavePath();
            if (mainDialog != null) mainDialog.rebuild();
            Vars.ui.showInfoFade("@saveMgr.backuped");
        });
    });
};

// 快速读档：用最新保存的备份覆盖当前游戏内容。
exports.quickLoad = () => {
    let lst = sortSaveDesc(save.readAll());
    if (lst.length == 0) {
        Vars.ui.showOkText('@saveMgr.title', '@saveMgr.noAnyBackup', () => { });
        return;
    }
    let latest = lst[0];
    let saveName = (latest.name.length == 0) ? Core.bundle.get('saveMgr.untitled') : latest.name;
    Vars.ui.showConfirm("@saveMgr.restoreBackup", Core.bundle.format('saveMgr.restoreBackupComfirm', saveName), () => {
        Vars.ui.loadAnd("@saveMgr.restoring", () => {
            latest.apply();
            if (mainDialog != null) mainDialog.rebuild();
            Vars.ui.showInfoFade("@saveMgr.restored");
        });
    });
};

exports.init = () => {
    mainDialog = listView.init();
    mainDialog.setTitle('@saveMgr.title');

    cloud.init();
    save.init();
    saveEditDialog.init([Vars.ui.settings, mainDialog]);

    let rebuildAfterCloudSync = () => {
        cloud.init();
        mainDialog.rebuild();
    };

    let updateButtons = () => {
        mainDialog.dialog.buttons.clearChildren();

        let width = metrics.buttonWidth();
        if (cloud.isEnable()) {
            width = metrics.fittingButtonWidth(3);
        }

        mainDialog.dialog.buttons.button("@back", Icon.left, () => {
            mainDialog.dialog.hide();
        }).size(width, 64);

        if (cloud.isEnable()) {
            let guard = () => cloudActions.checkConfigured();
            cloudActions.uploadButton(mainDialog.dialog.buttons, { guard: guard, onDone: rebuildAfterCloudSync }).size(width, 64);
            cloudActions.downloadButton(mainDialog.dialog.buttons, { guard: guard, onDone: rebuildAfterCloudSync }).size(width, 64);
        }
    };

    updateButtons();

    exports.refresh = () => {
        cloud.init();
        updateButtons();
        mainDialog.rebuild();
    };

    saveEditDialog.dialog.hidden(() => {
        if (saveEditDialog.needRebuild() && saveEditDialog.modified()) mainDialog.rebuild();
    });

    mainDialog.shown(() => {
        // 每次打开都重新读盘，保证显示的是最新数据。
        cloud.init();
        save.init();
        updateButtons();
        mainDialog.rebuild();
    });

    mainDialog.render(() => {

        mainDialog.listCase('[accent]' + Core.bundle.get('saveMgr.currentSave'), '[lightgray]' + ((!cloud.isEnable()) ? Core.bundle.get('saveMgr.currentSave.local') : Core.bundle.get('saveMgr.currentSave.cloud')), Icon.save, () => { }, [
            {
                icon: Icon.downOpen,
                clicked: () => {
                    inputDialog.begin(Core.bundle.get('saveMgr.backupSaveName'), "", Core.bundle.get('saveMgr.backupSaveName'), (v) => {
                        Vars.ui.loadAnd("@saveMgr.backuping", () => {
                            save.make(v).writeToSavePath();
                            mainDialog.rebuild();
                            Vars.ui.showInfoFade("@saveMgr.backuped");
                        });
                    });
                }
            },
            {
                icon: Icon.pencil,
                clicked: () => {
                    saveEditDialog.setTargetPath(null);
                    saveEditDialog.show();
                }
            }
        ]);

        mainDialog.listLine();

        let saveLst = save.readAll();

        sortSaveDesc(saveLst);

        if (saveLst.length == 0) {
            mainDialog.text("@saveMgr.noAnyBackup").color(Packages.arc.graphics.Color.lightGray).pad(4);
        } else {
            for (let oo of saveLst) {
                let o = oo;
                let saveName = (o.name.length == 0) ? Core.bundle.get('saveMgr.untitled') : o.name;
                let statusTxt = o.time[0].toString() + "/" + o.time[1].toString() + "/" + o.time[2].toString() + " " + formatNumStr(o.time[3], 2) + ":" + formatNumStr(o.time[4], 2) + ":" + formatNumStr(o.time[5], 2);
                statusTxt += ("\n[lightgray]" + Core.bundle.format('saveMgr.fileNum', o.fileNum.toString()));
                mainDialog.listCase('[accent]' + saveName, '[lightgray]' + statusTxt, Icon.save, () => { }, [
                    {
                        icon: Icon.upOpen,
                        clicked: () => {
                            Vars.ui.showConfirm("@saveMgr.restoreBackup", Core.bundle.format('saveMgr.restoreBackupComfirm', saveName), () => {
                                Vars.ui.loadAnd("@saveMgr.restoring", () => {
                                    o.apply();
                                    mainDialog.rebuild();
                                    Vars.ui.showInfoFade("@saveMgr.restored");
                                });
                            });
                        }
                    },
                    {
                        icon: Icon.pencil,
                        clicked: () => {
                            saveEditDialog.setTargetPath(o.save.path);
                            saveEditDialog.show();
                        }
                    },
                    {
                        icon: Icon.trash,
                        clicked: () => {
                            Vars.ui.showConfirm("@saveMgr.deleteBackup", Core.bundle.format('saveMgr.deleteBackupComfirm', saveName), () => {
                                o.remove();
                                mainDialog.rebuild();
                                Vars.ui.showInfoFade("@saveMgr.deleted");
                            });
                        }
                    }
                ]);
            }
        }

    });

    exports.dialog = mainDialog;
};

