// 调试：把所有游戏图标（Icon.icons 全量）列成网格；点击打印名字。
// 上线前不需要的话，删掉这个文件或让 debug/index.js 的 register() 不调用即可。
var dialog = null;

function allIconNames() {
    return Icon.icons.keys().toSeq();
}

function rebuild(t) {
    t.clear();
    t.defaults().size(48);
    let names = allIconNames();
    for (let i = 0; i < names.size; i++) {
        let name = names.items[i];
        t.button(Icon.icons.get(name), Packages.mindustry.ui.Styles.flati, () => {
            print('[icon] ' + name);
            Vars.ui.showInfoFade(name);
        });
        if ((i + 1) % 12 == 0) t.row();
    }
}

exports.show = () => {
    if (dialog == null) {
        dialog = new Packages.mindustry.ui.dialogs.BaseDialog('@debug.iconViewer');
        dialog.addCloseButton();
        dialog.cont.pane(t => {
            rebuild(t);
        }).size(640, 480);
    }
    dialog.show();
};
