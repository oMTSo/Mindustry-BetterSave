// UI 总入口：向 Mindustry 设置菜单注册 BetterSave 的各个对话框入口。
const mainDialog = require('bettersave/ui/dialogs/main');
const playerDialog = require('bettersave/ui/dialogs/player');
const cloudSettingDialog = require('bettersave/ui/dialogs/cloud');
const aboutDialog = require('bettersave/ui/dialogs/about');
const optionsDialog = require('bettersave/ui/dialogs/options');
const inputDialog = require('bettersave/ui/components/input');
const cloudActions = require('bettersave/ui/cloudActions');
const profiles = require('bettersave/player/profiles');

exports.register = () => {
    profiles.onChange(setupPlayerFade);

    inputDialog.init();
    cloudSettingDialog.init();
    mainDialog.init();
    playerDialog.init();
    aboutDialog.init();
    optionsDialog.init();

    // 云设置对话框关闭后刷新存档管理界面的云同步按钮。
    cloudSettingDialog.dialog.hidden(() => {
        mainDialog.refresh();
    });

    Vars.ui.settings.addCategory('@main.title', Icon.download, (t) => {
        t.table(Tex.button, tt => {
            tt.defaults().size(280, 60).left();
            let style = Styles.flatt;
            let guard = () => cloudActions.checkConfigured();

            // 快速操作
            tt.button('@menu.quickSave', Icon.folder, style, () => {
                mainDialog.quickSave();
            }).marginLeft(4);

            tt.row();

            tt.button('@menu.quickLoad', Icon.folderOpen, style, () => {
                mainDialog.quickLoad();
            }).marginLeft(4);

            tt.row();

            cloudActions.uploadButton(tt, { label: '@menu.upload', style: style, guard: guard }).marginLeft(4);

            tt.row();

            cloudActions.downloadButton(tt, { label: '@menu.download', style: style, guard: guard }).marginLeft(4);

            tt.row();

            // 对话框入口
            tt.button('@menu.saveMgr', Icon.save, style, () => {
                mainDialog.dialog.show();
            }).marginLeft(4);

            tt.row();

            tt.button('@cloudConfig.title', Icon.cloud, style, () => {
                cloudSettingDialog.dialog.show();
            }).marginLeft(4);

            tt.row();

            tt.button('@menu.multiplayer', Icon.players, style, () => {
                playerDialog.dialog.show();
            }).marginLeft(4);

            tt.row();

            tt.button('@menu.options', Icon.settings, style, () => {
                optionsDialog.dialog.show();
            }).marginLeft(4);

            tt.row();

            tt.button('@menu.about', Icon.info, style, () => {
                aboutDialog.dialog.show();
            }).marginLeft(4);
        });
    });
};

var currentPlayer = Core.bundle.get("multiplayer.defaultPlayer");
var playerFadeRegistered = false;

// 玩家状态变化时更新星球界面提示；由 register() 订阅。
function setupPlayerFade(name) {
    currentPlayer = name;
    if (!playerFadeRegistered) {
        Vars.ui.planet.shown(() => {
            Time.run(10, () => {
                Vars.ui.showInfoFade(Core.bundle.get("multiplayer.currentPlayer") + ': ' + profiles.displayName(currentPlayer));
            });
        });
        playerFadeRegistered = true;
    }
}
