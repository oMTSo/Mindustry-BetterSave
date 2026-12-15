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
            if (!cloud.isEnable() || control.isNetClient()) return;
            // 退出战役：先做云端检查，只有本地有更新时才提示上传；一致或仅云端更新时不弹窗。
            cloud.checkRemoteUpdateAsync((state) => {
                if (state.conclusion === 'synced' || state.conclusion === 'localExpired') return;
                cloudActions.promptUpload({});
            }, (e) => {
                print(e);
            });
        });
        control.listen();
        cloud.init();
        if (cloud.isEnable() && !control.isNetClient()) {
            // 启动：先做云端检查，只有云端更新时才提示下载；一致或仅本地更新时不弹窗。
            cloud.checkRemoteUpdateAsync((state) => {
                if (!state.hasRemoteUpdate) return;
                cloudActions.promptDownload({});
            }, (e) => {
                print(e);
            });
        }
    });
});
