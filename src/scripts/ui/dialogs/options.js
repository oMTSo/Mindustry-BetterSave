// 模组设置对话框：最大存档数与自动保存间隔。
const save = require('bettersave/archive/saveArchive');
const options = require('bettersave/store/options');

var optionsDialog = null;
var maxSlider = null;
var autoSlider = null;

function maxSavesText(v) {
    return (v <= 0) ? Core.bundle.get('options.unlimited') : v.toString();
}

function autoSaveText(v) {
    return (v <= 0) ? Core.bundle.get('options.off') : Core.bundle.format('options.minutes', v);
}

function addSliderRow(parent, titleKey, min, max, value, valueText) {
    let label = new Label('');
    let slider = new Slider(min, max, 1, false);
    slider.setValue(value);

    let update = () => {
        let v = Math.round(slider.getValue());
        label.setText(Core.bundle.get(titleKey) + ': ' + valueText(v));
    };
    slider.moved(v => update());
    slider.changed(() => update());
    update();

    parent.add(label).left().padTop(10).row();
    parent.add(slider).width(420).left().padBottom(6).row();
    return slider;
}

exports.init = () => {
    if (optionsDialog != null) return;
    let conf = options.read();

    optionsDialog = new Packages.mindustry.ui.dialogs.BaseDialog('@options.title');
    optionsDialog.cont.defaults().left();
    optionsDialog.cont.margin(14);

    maxSlider = addSliderRow(optionsDialog.cont, 'options.maxSaves', 0, 100, conf.maxSaves, maxSavesText);
    autoSlider = addSliderRow(optionsDialog.cont, 'options.autoSave', 0, 90, conf.autoSaveMinutes, autoSaveText);

    optionsDialog.buttons.button('@back', Icon.left, () => {
        optionsDialog.hide();
    }).size(240, 64);
    optionsDialog.addCloseListener();

    // 关闭时统一保存并生效，避免拖动过程中频繁写盘。
    optionsDialog.hidden(() => {
        let max = Math.round(maxSlider.getValue());
        let auto = Math.round(autoSlider.getValue());
        let cur = options.read();
        if (cur.maxSaves === max && cur.autoSaveMinutes === auto) return;
        options.write({
            maxSaves: max,
            autoSaveMinutes: auto
        });
        save.pruneOldSaves();
        save.applyAutoSave();
    });

    exports.dialog = optionsDialog;
};
