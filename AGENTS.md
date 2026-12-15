# BetterSave 维护交接说明

## 项目概览

BetterSave 是 Mindustry 的脚本模组，主要功能是：

- 将当前游戏存档、蓝图和必要的战役设置打包成 `.smsf` 备份，并提供快速存档 / 快速读档。
- 管理多个本地玩家档案。
- 使用 GitHub 或 Gitee 仓库作为云存档后端，实现覆盖式上传、覆盖式下载和清空云端。传输层会根据文件 hash 增量复用或下载文件。
- 提供「设置」对话框：最大存档数（超出后自动清理最旧备份）和自动保存间隔。
- 上传 / 下载前检查本地 / 云端时间和游戏版本，避免误覆盖。

代码入口是 `scripts/main.js`。模组加载后会注册 UI，并在启动和战役退出时根据配置询问是否执行云同步。

## 快速上手（新维护者）

- 运行环境：Mindustry 的 Rhino JS（`mod.json` 的 `minGameVersion: 136`；实测运行环境为 Steam 版 160.8）。脚本没有构建步骤，仓库根目录本身就是 mod 内容。
- 打包：把 mod 内容（`mod.json`、`scripts/`、`bundles/`、`sprites/`、`icon.png`）打成一个 zip（`mod.json` 在 zip 根），例如 `build/betterSave vX.Y.Z.zip`，放进 Mindustry 的 `mods` 目录。`build/` 已在 `.gitignore` 中。
- 仓库结构说明：为了让游戏内的 mod 浏览器能直接从 GitHub（zipball）导入，mod 内容必须在仓库根目录（`mod.json` 与 `scripts/` 等同层），不能放在 `src/` 之下。
- 改动节奏：小步提交，提交信息用中文，每完成一个功能点提交一次。
- 版本号：改 `mod.json` 的 `version`。新增功能升 minor，修复 / 微调升 patch。
- 提交前自检：所有 `scripts/**/*.js` 过 `node --check`；`require` 路径都能解析；无循环依赖（见文末「验证方式」）。
- 关键约定：
  - 依赖方向 `main.js → ui → cloud → archive/player/game → store → platform`，下层不能 require 上层。
  - 模块统一用 `exports.xxx = ...`；`require` 要写全，目录必须显式写 `.../index`（Rhino 不解析目录 index）。
  - 不要在模块顶层声明与 Java 类同名的变量（如 `Scl`、`Align`、`Version`），Rhino 会报 redeclaration / 命名冲突。
  - Arc 的 `Table` **没有** `pad()`；表格自身内边距用 `margin()`，`pad()` 只存在于 `Cell`（`add()` / `defaults()` 的返回值）上。写错会在运行时抛 `Cannot find function pad in object Table`，并中断 `register()` 导致整个菜单不显示。
  - 需要翻译的文本一律走 bundle key；默认存档名用 `@bundleKey` 形式，由 `saveArchive.displayName()` 在显示时按当前语言翻译。

## 当前文件结构

```text
scripts/
  main.js                    组合根：注册 UI，并在启动和战役退出时触发云同步

  platform/                  纯基础设施，无业务、无 UI
    file.js                  文件读写工具
    http.js                  HTTP GET/POST 工具，POST 有 Java URLConnection fallback
    types.js                 UTF-8 字符串和 byte[] 转换
    version.js               版本信息读取

  store/                     路径与持久化
    paths.js                 BetterSave / Mindustry 目录定义与创建
    jsonStore.js             betterSave/config 下 JSON 文件读写
    localSyncState.js        本地同步脏标记（记录本地增删改）
    options.js               模组选项：最大存档数、自动保存间隔

  archive/                   存档领域
    smsf.js                  SMSF 二进制格式读写
    saveArchive.js           SMSF 备份创建/读取/应用/删除；显示名、清理旧备份、自动保存
    settingsArchive.js       战役相关 Core.settings 打包和恢复
    map.js                   地图文件名解析

  player/
    profiles.js              多玩家档案切换（通过 onChange 通知 UI）

  game/                      Mindustry 运行态桥接
    control.js               保存当前地图、关闭地图、监听退出、重载存档
    editor.js                地图编辑器桥接

  cloud/                     云同步
    sync.js                  对外入口，编排上传、下载、清空和测试
    config.js                云同步配置读写
    snapshot.js              本地同步快照收集、敏感配置过滤、本地替换
    gameVersion.js           当前游戏版本读取与远端版本比较
    providers/
      index.js               provider 分发
      github.js              GitHub blob/tree/commit/updateRef/download API
      gitee.js               Gitee tree/blob/read 和 commits actions 写入 API

  ui/
    register.js              UI 注册入口，也是唯一的对话框初始化入口
    cloudActions.js          loadfrag 加载/取消/进度 + 上传/下载/清空/测试动作
    dialogs/
      main.js                存档管理；快速存档 / 快速读档
      cloud.js               云同步设置
      player.js              玩家档案管理
      about.js               关于
      saveEdit.js            存档地图编辑
      options.js             模组设置（最大存档数、自动保存）
    components/
      listView.js            通用列表组件
      input.js               通用输入对话框
      icons.js               自定义图标注册
      metrics.js             响应式尺寸计算
      table.js               Arc 底层按钮/表格构建辅助

  debug/                     可一键关闭的调试工具
    index.js                 调试入口与开关（exports.enabled）
    iconViewer.js            全量图标网格查看器
```

`scripts/core/cloud.js` 已删除。所有云同步调用应直接引用：

```js
const cloud = require('bettersave/cloud/sync');
```

## 云同步设计

当前云同步保持全量覆盖语义，但传输层是增量的。

含义：

- 上传仍然表示“用当前本地同步内容覆盖云端”。
- 下载仍然表示“用当前云端同步内容覆盖本地”。
- 不做自动合并，也不做逐文件冲突合并。
- 增量只用于减少 Git blob 上传和下载：未变化文件复用远端 `blobSha` 或保留本地文件。

上传流程：

1. 主线程保存当前游戏状态并生成一份 `cloudsave` 本地 `.smsf` 备份。
2. 后台线程读取远端 `meta/sync.json`，如果远端比本地上次同步更新，则回主线程提示“本地过期”。
3. 用户确认覆盖后，后台线程扫描本地 `betterSave/config`、`betterSave/saves`、`betterSave/players`。
4. 过滤设备本地文件：`config/cloudsave.json`、`config/sync.json`、`config/editor.json`（若设置里关闭了 `syncSettings`，`config/options.json` 也在此列）。
5. 清洗玩家 `.smsf` 中历史残留的 `../bettersave/config/cloudsave.json`。
6. 对清洗后的上传数据计算 SHA-256，并读取远端 `meta/sync.json` 中的 `files` manifest。
7. 如果同路径文件 hash 未变化且远端 manifest 有 `blobSha`，复用该 blob；只有变化文件才需要上传。
8. 生成新版远端 `meta/sync.json`，其中记录每个同步文件的 `hash`、`size` 和 `blobSha`。
9. GitHub 创建新的 tree 和 commit，并用 GraphQL `updateRef` 将分支指向新 commit。
10. Gitee 生成 `create`、`update`、`delete` actions，并通过一次 `POST /commits` 提交。

下载流程：

1. 后台线程读取远端分支 tree。
2. 读取远端 `meta/sync.json`，并检查本地同步文件是否在上次同步后发生修改。
3. 如果本地更新，则回主线程提示“云端过期”。
4. 用户确认覆盖后，后台线程读取远端 manifest，并重新计算本地实际同步文件 hash。
5. 如果远端是新版 manifest，只下载新增或 hash 不同的 blob；hash 相同的本地文件保留不下载。
6. 如果远端没有 manifest 或是旧版 `version: 1`，退回全量下载。
7. 主线程关闭当前地图。
8. 替换下载到的本地 `config`、`saves`、`players` 文件，并删除远端 manifest 中不存在的本地同步文件。
9. 保留本地 `config/cloudsave.json`，避免下载覆盖或删除 token 配置。
10. 将远端 `meta/sync.json` 写入本地 `config/sync.json`。
11. 重载 Mindustry 存档状态。

清空云端：

- 删除云端 `config/`、`saves/`、`players/` 和 `meta/sync.json` 这些 BetterSave 管理路径。
- 不主动删除仓库中其他文件，例如 `README.md`。

## 同步元数据

同步状态由两份文件维护：

```text
本地：betterSave/config/sync.json
远端：meta/sync.json
```

字段示例：

```json
{
  "version": 2,
  "updatedAt": "2026-07-05T12:30:00.000Z",
  "localSyncedAt": "2026-07-05T12:30:05.000Z",
  "localDirtyAt": "",
  "deviceId": "device-id",
  "deviceName": "Mindustry",
  "fileCount": 8,
  "files": {
    "saves/example.smsf": {
      "hash": "sha256",
      "size": 123456,
      "blobSha": "git-blob-sha"
    }
  }
}
```

判断规则：

- 上传前：如果远端 `updatedAt` 大于本地 `updatedAt`，提示“本地过期”。
- 下载前：如果本地 `updatedAt` 大于远端 `updatedAt`，或本地同步文件在 `localSyncedAt` 后被修改，或 `localDirtyAt` 晚于 `localSyncedAt`，提示“云端过期”。
- 启动时：后台读取远端 `meta/sync.json`，只有远端更新（`remoteTime > localBaseTime`）时才弹下载提示；一致或仅本地更新时不弹。
- 退出战役时：同样先做云端检查，只有本地有更新（结论不是 `synced` / `localExpired`）时才弹上传提示。
- `config/editor.json` 是地图编辑器临时文件清理状态，启动时可能被 `editor.removeFiles()` 重写，不应参与上传或本地更新时间判断。
- `files` manifest 只记录真正同步的 `config/`、`saves/`、`players/` 文件，不记录 `meta/sync.json` 自身。
- 旧版或缺失 `files` manifest 时必须走全量 fallback；成功上传后会写入新版 `version: 2` 元数据。
- 玩家 `.smsf` 的 hash 必须基于清洗 token 后的上传数据；下载覆盖判断则基于本地实际文件 hash，避免强制下载时误保留本地改动。
- `localDirtyAt` 是本地专用字段，删除备份、编辑备份、玩家档案增删改、玩家切换清空本地备份目录等本地操作会更新它；上传或下载成功后会清空它。

测试按钮调用 `cloud.inspectSyncAsync`。当前 provider 的 API 连通时显示“测试成功”，并展示本地存档时间、云端存档时间、本地设备、云端设备和结论；API 失败时仍显示“测试失败”。

测试结论：

- `本地过期`：云端 `updatedAt` 比本地 `updatedAt` 新。
- `云端过期`：本地 `updatedAt` 比云端新、本地同步文件在 `localSyncedAt` 后修改，或 `localDirtyAt` 晚于 `localSyncedAt`。
- `本地和云端都有更新`：云端比本地同步基准新，同时本地也检测到未上传修改。
- `本地和云端一致`：没有检测到任一侧更新。

## 本地存档、设置与调试

### 存档显示名

`archive/saveArchive.js` 的 `displayName(obj)`：

- `obj.name` 为空 → `saveMgr.untitled`（未命名）。
- 以 `@` 开头 → 视为 bundle key，用 `Core.bundle.get(name.slice(1))` 按当前语言翻译。
- 其它 → 原样返回。

约定的默认存档名（存进文件的是 `@key`，不是某一种语言的文字）：

- 快速存档：`@saveMgr.name.quickSave`
- 云同步本地备份：`@saveMgr.name.cloudSave`
- 自动保存：`@saveMgr.name.autoSave`

存档管理列表和各确认框都用 `displayName` 显示。

### 快速存档 / 快速读档

`ui/dialogs/main.js` 的 `quickSave()` / `quickLoad()`，由设置菜单顶部按钮调用。快速存档不再弹名字输入框。

### 最大存档数

- 选项存在 `store/options.js`（`betterSave/config/options.json`）。
- `maxSaves` 为 0 表示不限制，默认 20。
- 所有会向 `betterSave/saves` 产生备份的路径都要调用 `save.pruneOldSaves()`（按时间删最旧）：
  - `saveArchive.writeToSavePath()`（快速存档 / 手动备份 / 自动保存 / 云上传前的本地备份）。
  - 云下载完成后（`cloud/sync.js`）。
  - 玩家切换恢复备份后（`player/profiles.js`）。
- `config/options.json` 默认随云同步，可在设置里关闭（`options.syncSettings`）。为避免云下载清空本机设置，若远端 manifest 里没有 `config/options.json`，下载时会保留本地文件（见 `cloud/snapshot.js`）。

### 自动保存

- `saveArchive.applyAutoSave()` 注册一个 `Events.run(Trigger.update, ...)` 监听，用墙钟（`new Date().getTime()`）累计，间隔为 `autoSaveMinutes` 分钟。
- `autoSaveMinutes` 为 0 表示关闭（默认关闭）。
- **不要用 `Time.run` 做长计时**：`Logic.reset()` 会调用 `Time.clear()` 清空所有延时任务，从菜单设好的计时器一进图就没了。
- 只在「地图内、非联机客户端」时计时与保存；不在图内时把下次时间顺延。

### 游戏版本检查

`cloud/gameVersion.js` 读取当前游戏版本（`Packages.mindustry.core.Version`），并与远端 `meta/sync.json` 的 `gameVersion` 严格比较。缺失或不同都视为不一致，由 `ui/cloudActions.js` 在覆盖前组合进确认文案。

### 调试模块

`debug/` 是可一键关闭的调试工具：

- `debug/index.js` 的 `exports.enabled`（默认 true），置 false 即关闭全部调试入口；也可以不调用 `debug.register()`（见 `main.js`）。
- `debug/iconViewer.js` 把 `Icon.icons` 全量图标列成网格，点击会打印名字。
- 显示在设置菜单的「调试」分类。

### UI 结构

`ui/register.js` 的 `@main.title` 分类下按钮顺序：

1. 快速存档 / 快速读档 / 上传 / 下载（快捷操作）
2. 存档管理 / 云存档选项 / 多玩家 / 设置 / 关于（对话框入口）

「设置」对话框（`ui/dialogs/options.js`）有两个滑块，在对话框关闭时统一保存并生效。

## 加载界面和取消按钮

Mindustry 自带的 `Vars.ui.loadfrag` 有加载动画、遮罩和内置按钮能力。云同步相关加载状态应优先使用它，不要用新的 `BaseDialog` 替代。

通用加载函数集中在 `ui/cloudActions.js`：

```js
function showLoading(key) {
    Vars.ui.loadfrag.show(Core.bundle.get(key));
}

function hideLoading() {
    Vars.ui.loadfrag.hide();
}
```

注意事项：

- `Vars.ui.loadfrag.show(text)` 每次都会重置加载层状态，并隐藏内置按钮。
- 如果需要取消按钮，必须先 `showLoading(...)`，再调用 `Vars.ui.loadfrag.setButton(...)`。
- `setButton` 显示的是 `loadfrag` 自带的 `@cancel` 按钮，按钮位于加载内容下方，不需要自己创建新 Dialog。
- 不要再创建单独的半透明 `BaseDialog` 覆盖加载层；之前这样会叠两层遮罩，并且取消按钮容易被挡住。
- 不要调用 `BaseDialog.setTitle(...)`；Mindustry 的 `BaseDialog` 没有这个函数，之前已经导致过 `Cannot find function setTitle in object BaseDialog` 崩溃。
- 如果需要把加载文字改成“正在取消”等状态，按当前约定先 `hideLoading()`，再 `showLoading(newKey)`，最后任务结束时仍然必须 `hideLoading()`。

云存档测试、上传、下载都使用 Mindustry 原生 `loadfrag` 取消按钮。

测试按钮的取消只取消当前 UI 等待，不会真正中断已经发出的 HTTP 请求。加载与取消按钮的实现集中在 `ui/cloudActions.js` 的 `test()` 中：先 `loadfrag.show`，再 `loadfrag.setButton`，取消时只隐藏加载层并置忽略标记。

测试取消的性质：

- 取消按钮只取消当前 UI 等待，不会真正中断已经发出的 HTTP 请求。
- 后台线程结束后会回调到主线程，但 `ui/cloudActions.js` 用 `testLoadingId` 和 `cancelled` 标记忽略过期回调，因此不会再弹“测试成功/测试失败”。
- 连续点击测试时，旧请求返回也会被 `testLoadingId` 忽略，避免旧结果覆盖新结果。

上传和下载取消通过 `cloud.createCancelToken()` 实现。不能只隐藏 UI，因为上传/下载会修改本地或云端状态。取消检查边界包括：

- 上传：保存本地 `cloudsave` 前、扫描本地文件前、每次实际上传或准备文件前后、创建 tree/commit 前、GitHub `updateRef` 前、Gitee `POST /commits` 前。
- 下载：读取远端 tree 前、每次下载 blob 前后、关闭地图前、替换本地文件前。
- 一旦进入本地替换阶段，取消策略要非常谨慎，避免只替换了一半导致本地状态损坏。
- 上传一旦执行到 GitHub `updateRef` 成功或 Gitee `POST /commits` 成功，云端已经整体切换到新 commit，之后只能视为上传成功或提示用户重新同步。

如果以后增加上传/下载进度显示，可以复用增量同步已经计算出的传输列表：

- 上传进度总数应统计本次需要传输或提交变化的数据文件数，不应把复用 blob 的文件计入总数。
- 下载进度总数应统计需要下载的远端 blob 数；新版 manifest 下是 changed paths 数，旧版 fallback 下是全量文件数。
- 不建议把 `meta/sync.json` 计入用户可见的 `x/y` 文件进度；tree、commit、updateRef 或 Gitee 提交阶段可显示为“正在提交”类状态。
- `Vars.ui.loadfrag.show(text)` 会重置内置按钮；如果通过重复 `show(...)` 更新进度，必须每次重新 `setButton(...)`，否则取消按钮会消失。
- 进度回调必须从后台线程通过 `Core.app.post` 回主线程；取消后要忽略过期进度，避免取消界面被旧进度刷新回来。

## Git 后端 API 注意事项

当前支持 GitHub 和 Gitee。`cloud/sync.js` 通过 `providers.providerApi(conf)`（定义在 `cloud/providers/index.js`）分发到对应 provider，provider 需要实现同一组函数：

```js
testRepository(conf)
readRemoteMeta(conf, cancelToken)
readBranchState(conf, cancelToken)
readBranchFiles(conf, paths, cancelToken, tree, progress)
replaceBranchTree(conf, localFiles, message, cancelToken, progress)
```

使用到的 GitHub API：

- `GET /repos/{owner}/{repo}`
- `GET /repos/{owner}/{repo}/git/ref/heads/{branch}`
- `GET /repos/{owner}/{repo}/git/commits/{sha}`
- `POST /repos/{owner}/{repo}/git/blobs`
- `POST /repos/{owner}/{repo}/git/trees`
- `POST /repos/{owner}/{repo}/git/commits`
- `POST https://api.github.com/graphql`，用于 `updateRef`
- `GET /repos/{owner}/{repo}/git/trees/{sha}?recursive=1`
- `GET /repos/{owner}/{repo}/git/blobs/{sha}`

使用到的 Gitee API：

- `GET /v5/repos/{owner}/{repo}`
- `GET /v5/repos/{owner}/{repo}/branches/{branch}`
- `GET /v5/repos/{owner}/{repo}/commits/{sha}`
- `GET /v5/repos/{owner}/{repo}/git/trees/{sha}?recursive=1`
- `GET /v5/repos/{owner}/{repo}/git/blobs/{sha}`
- `POST /v5/repos/{owner}/{repo}/commits`，用于一次提交多文件 `actions`

Gitee 没有使用 GitHub 的 `createBlob/createTree/updateRef` 流程。`giteeGitApi.js` 会读取远端 tree，对当前同步路径生成 `create`、`update`、`delete` actions，通过一次 commit 实现覆盖式同步。Gitee 写入后不会逐个返回 blob sha，因此本地会按 Git blob SHA 规则计算 `blobSha` 写入 `meta/sync.json`，供下一次增量复用。

Gitee 上传进度表示“本次准备提交的新增或变化数据文件数”。真正的 `POST /commits` 是一个整体请求，提交阶段不能再提供逐文件进度。

不要再引入 `DELETE` 或 `PATCH` 作为核心同步依赖。Mindustry/Arc/Rhino 环境对这些请求方法兼容性较差。

## 线程模型

耗时操作必须避免阻塞 Mindustry 主线程，否则窗口会显示未响应。

当前云同步线程边界：

- 主线程：
  - UI 显示和提示
  - 保存当前游戏状态
  - 关闭当前地图
  - 替换本地后调用 `control.reloadSave()`
- 后台线程：
  - GitHub/Gitee HTTP 请求
  - 读取远端 blob
  - 计算本地同步文件 hash
  - 创建需要上传的 blob/tree/commit
  - 扫描本地同步文件

`cloud/sync.js` 中通过 `Packages.arc.util.Threads.thread` 执行后台任务，并用 `Core.app.post` 回到主线程调用 UI 回调。

UI 调用应使用异步 API：

```js
cloud.uploadSavesAsync({ force: false }, onSuccess, onError, onConflict);
cloud.downloadSavesAsync({ force: false }, onSuccess, onError, onConflict);
cloud.clearCloudAsync(onSuccess, onError);
cloud.testAsync(conf, onSuccess, onError);
cloud.inspectSyncAsync(conf, onSuccess, onError);
cloud.checkRemoteUpdateAsync(onSuccess, onError);
```

不要在 UI 中直接调用旧同步接口，也不要在 `Vars.ui.loadAnd(...)` 回调中执行网络请求。

## 敏感配置处理

用户输入的云存档 token 存在本地：

```text
<Vars.saveDirectory>/../betterSave/config/cloudsave.json
```

这个文件必须保留在本地，不能上传到云端仓库。

已实现的防护：

- `cloud/snapshot.js` 跳过设备本地文件：`config/cloudsave.json`（token）、`config/sync.json`、`config/editor.json`；上传、本地更新时间判断、下载写入都跳过。
- `config/options.json` 默认参与同步；设置里关闭 `syncSettings` 后归入本地文件。远端 manifest 没有 `config/options.json` 时，下载保留本地文件而不是删除。
- 上传玩家 `.smsf` 前会过滤历史残留的 `../bettersave/config/cloudsave.json`。
- 下载替换本地配置时会保留本机的 `config/cloudsave.json`。

如果之后修改玩家档案或本地快照逻辑，必须继续保证 token 不进入远端 blob，否则 GitHub Secret Scanning 可能返回 `422 Secret detected in content`。

## HTTP 层注意事项

`platform/http.js` 当前只保留 GET 和 POST。

POST 逻辑：

1. 先尝试 Arc HTTP。
2. 如果 Arc 返回状态码 `0` 或抛错，使用 Java `URLConnection` fallback。
3. fallback 通过公开父类反射调用方法，避免 Rhino 访问 `sun.net.www.protocol.https.HttpsURLConnectionImpl` 触发 Java 模块访问错误。

不要随意改回 `contentStream`，之前 GitHub POST 会出现 `status 0`。

## 已删除的旧文件

以下重复或旧版 UI 文件已删除：

```text
scripts/ui/main.js
scripts/ui/cloudSetting.js
scripts/ui/player.js
scripts/ui/about.js
```

以下兼容门面已删除：

```text
scripts/core/cloud.js
```

本次结构重构后，旧的 `core/`、`tools/`、`ui/tools/` 目录已不存在，对应模块迁到 `platform/`、`store/`、`archive/`、`player/`、`game/`、`cloud/providers/`、`ui/dialogs/`、`ui/components/`。如果之后看到旧文档提到这些路径，应以当前结构为准。

## 验证方式

语法检查（bash，推荐）：

```bash
find scripts -name '*.js' | while read f; do node --check "$f" || echo "FAIL $f"; done
```

PowerShell 等价：

```powershell
Get-ChildItem -Path scripts -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }
```

`require` 路径检查：Rhino 不解析目录 index，每个 `require('bettersave/xxx')` 都必须指向真实存在的 `.js` 文件（目录要写成 `.../index`）。新增或重命名文件后列出全部 require，逐个核对：

```bash
rg -o "require\('bettersave/[^']+'\)" scripts | sort -u
```

旧引用检查（预期无输出）：

```bash
rg "bettersave/core/cloud" scripts
rg "cloud\.writeSave|cloud\.getSave|cloud\.removeSave|cloud\.test\(" scripts
```

运行时手动验证建议：

1. 打开 Mindustry，进入 BetterSave 云存档设置。
2. 填入 GitHub 或 Gitee token、owner、repo、branch，并确认 provider 选择正确。
3. 点击测试。
4. 点击上传，确认窗口不再长时间未响应。
5. 查看云端仓库是否出现 `config/`、`saves/`、`players/`。
6. 确认仓库中没有 `config/cloudsave.json`。
7. 确认 `meta/sync.json` 为 `version: 2`，并包含 `files` manifest。
8. 第二次不修改文件直接上传，应复用未变化 blob，不应逐个重新创建所有数据文件 blob。
9. 只修改一个备份后上传，应只新建变化文件对应的 blob。
10. 在另一个本地环境或清空本地同步目录后测试下载。
11. 第二次不修改文件直接下载，应不重复下载所有 blob。

测试按钮取消的手动验证建议：

1. 打开云存档设置并点击“测试”。
2. 加载界面应继续显示 Mindustry 原生 `loadfrag` 动画。
3. 加载内容下方应出现原生 `取消` 按钮。
4. 点击取消后加载界面应关闭。
5. 如果后台测试稍后返回，不应再弹出“测试成功”或“测试失败”。

新功能相关的手动验证：

1. 设置菜单顶部四个快捷按钮：快速存档直接生成名为「快速存档」的备份；快速读档用最新备份覆盖当前存档。
2. `设置 -> 存档 -> 设置`：把最大存档数调小，保存后做一次备份，确认最旧的备份被删除。
3. `设置 -> 存档 -> 设置`：打开自动保存（例如 1 分钟），确认间隔后生成「自动存档」；调回 0 能关闭。
4. 云存档下载：在警告框点确认后应立即切到「正在从云存档下载」，不再长时间停在「检查中」。

Git 状态注意事项：

- 这个仓库在 Windows 下可能出现 `LF will be replaced by CRLF` 或工作区 `mixed` 换行提示。
- 如果 `git status` 显示多个文件被修改，但 `git diff --stat` 只显示少数文件，应以实际 diff 为准，不要因为状态噪声直接重置文件。
- 提交前建议同时看：

```powershell
git diff --stat
git diff --name-only
git diff --check
```

## 后续重构建议

结构分层已经落地，依赖方向为 `main.js → ui → cloud → archive/player/game → store → platform`，下层不允许 require 上层。后续建议：

1. 增加设备名称等可配置项（可放在 `store/options.js` 或设置对话框）。
2. 增加更细粒度的 GitHub/Gitee API 错误解释。
3. 如继续扩展 UI，可为对话框引入 `create()` 工厂，彻底去掉模块级单例和 `init()`。
4. 自动保存的打包阶段目前仍在主线程；若大存档卡顿，可考虑把「读文件 + 打包」挑到后台线程（游戏自身那次保存无法挑）。

改动涉及云同步、存档替换、token 过滤时，每一步都应进游戏验证上传和下载。不要一次性大改全部 require。
