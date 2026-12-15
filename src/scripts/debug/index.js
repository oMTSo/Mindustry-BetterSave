// 调试工具入口。
//
// 开关：把下面的 enabled 改成 false，即可关闭所有调试入口（菜单里不再出现“调试”分类）。
// 也可以直接不调用 debug.register()（见 main.js）。
const iconViewer = require('bettersave/debug/iconViewer');

exports.enabled = false;

exports.register = () => {
    if (!exports.enabled) return;

    Vars.ui.settings.addCategory('@debug.title', Icon.settings, (t) => {
        t.table(Tex.button, tt => {
            tt.defaults().size(280, 60).left();
            tt.button('@debug.iconViewer', Icon.hammer, Styles.flatt, () => {
                iconViewer.show();
            }).marginLeft(4);
        });
    });
};
