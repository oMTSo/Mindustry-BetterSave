// 模组入口：注册 UI，并在游戏启动和战役退出时触发云同步。
const save = require('bettersave/archive/saveArchive');
const cloud = require('bettersave/cloud/sync');
const version = require('bettersave/platform/version');
const ui = require('bettersave/ui/register');
const cloudActions = require('bettersave/ui/cloudActions');
const editor = require('bettersave/game/editor');
const control = require('bettersave/game/control');
const debug = require('bettersave/debug/index');

print('bettersave v' + version.major.toString() + '.' + version.minor.toString() + '.' + version.bugFix.toString());

Events.on(ClientLoadEvent, () => {
    editor.removeFiles();
    Time.run(10, () => {
        ui.register();
        debug.register();
        save.init();
        save.applyAutoSave();
        control.onCampaignQuit(() => {
            editor.removeFiles();
            cloud.init();
            if (cloud.isEnable() && !control.isNetClient()) {
                cloudActions.confirmCloud("@cloudSave.title", "@cloudSave.syncToComfirm", () => {
                    cloudActions.upload({});
                });
            }
        });
        control.listen();
        cloud.init();
        if (cloud.isEnable() && !control.isNetClient()) {
            cloud.checkRemoteUpdateAsync((state) => {
                if (!state.hasRemoteUpdate) return;
                cloudActions.confirmCloud("@cloudSave.title", "@cloudSave.syncFromComfirm", () => {
                    cloudActions.download({});
                });
            }, (e) => {
                print(e);
            });
        }
    });
});
