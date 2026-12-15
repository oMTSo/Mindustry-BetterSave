// 游戏版本工具：读取当前游戏版本，并判断云端存档版本是否与当前一致。
// 注意：必须用完整的 Packages.mindustry.core.Version，裸 Version 可能与 arc.util.Version 冲突。
function current() {
    try {
        return Packages.mindustry.core.Version.buildString();
    } catch (e) {
        return '';
    }
}

// 从同步元数据里取存档版本，缺失返回空串。
function of(meta) {
    if (!meta) return '';
    return meta.gameVersion || '';
}

// 严格全等；云端没有版本记录时视为不一致（需要提示）。
function matches(meta) {
    let cloud = of(meta);
    return cloud !== '' && cloud === current();
}

exports.current = current;
exports.of = of;
exports.matches = matches;
