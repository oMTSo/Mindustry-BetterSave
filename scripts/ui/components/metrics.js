// UI 尺寸计算：集中列表和按钮的响应式尺寸，避免魔法数字散落各处。
// 注意：不要在模块顶层声明与 Java 类同名的变量（例如 Scl），Rhino 会报 redeclaration。
function scl(v) {
    return Packages.arc.scene.ui.layout.Scl.scl(v);
}

exports.listRowHeight = () => 110;

exports.listItemWidth = () => {
    return Math.min(Core.graphics.getWidth() / scl(1.05), 520);
};

exports.listContentWidth = () => {
    return Math.min(Core.graphics.getWidth() / scl(0.9), 556);
};

exports.buttonWidth = () => 210;

// 一行放 count 个按钮时的宽度：放得下用默认宽度，放不下就按屏幕均分。
exports.fittingButtonWidth = (count) => {
    let s = scl(1.0);
    let screenW = Core.graphics.getWidth();
    let totalNeeded = count * exports.buttonWidth() * s;
    if (screenW < totalNeeded) return (screenW / s - 40) / count;
    return exports.buttonWidth();
};
