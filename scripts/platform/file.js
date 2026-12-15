// 文件工具：封装 Mindustry 脚本环境中的文件读写、建目录和删除操作。
exports.readFile = (path) => {
    return java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(path));
};

exports.readDir = (path) => {
    let dir = new java.io.File(path);
    let lst = dir.listFiles();
    let out = [];
    if (lst == null) return out;
    lst.forEach(c => out.push(c.getName()));
    return out;
};

exports.writeFile = (path, data) => {
    let v = data;
    if (typeof data.getClass == 'undefined') {
        v = java.nio.ByteBuffer.allocate(data.length);
        v.put(data);
        v = v.array();
    }
    let f = new Fi(path);
    // 父目录不存在时自动创建，避免目录缺失导致写入报错。
    let parent = f.parent();
    if (parent != null && !parent.exists()) parent.mkdirs();
    if (f.exists()) f['delete']();
    let w = new java.io.FileOutputStream(path);
    w.write(v);
    w.close();
};

exports.removeFile = (path) => {
    let f = new Fi(path);
    if (f.exists()) f['delete']();
};

exports.pathExist = (path) => {
    let f = new Fi(path);
    return f.exists();
};

exports.mkdir = (path) => {
    let f = new Fi(path);
    if (!f.exists()) f.mkdirs();
};

exports.removeFilesInDir = (path) => {
    if (path.endsWith('/') || path.endsWith('\\')) path = path.slice(0, path.length - 1);
    if (!exports.pathExist(path)) return;
    let lst = exports.readDir(path);
    for (let i of lst) {
        try {
            exports.removeFile(path + '/' + i);
        } catch (e) {
            print(e);
        }
    }
};

exports.isDir = (path) => {
    let f = new Fi(path);
    return f.isDirectory();
};
