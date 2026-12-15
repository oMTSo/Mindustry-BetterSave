// 表格/按钮构建辅助：用 Arc 底层 Button/Table 构造可自定义内容的控件。
exports.button = (parent, f, style, listener) => {
    let b = new Packages.arc.scene.ui.Button(style);
    b.clearChildren();
    b.clicked(listener);
    f(b);
    return parent.add(b);
};

exports.table = (parent, f) => {
    let t = new Packages.arc.scene.ui.layout.Table();
    t.clearChildren();
    f(t);
    return parent.add(t);
};
