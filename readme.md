![7b5ceff2262bc296ac30a751a9cca9dd](https://raw.githubusercontent.com/oMTSo/images/main/img/20260705045622656.png)

# BetterSave

- English manual: [README_EN.md](README_EN.md)

BetterSave 是一个 Mindustry 脚本模组，用于增强本地存档管理，并提供基于 GitHub / Gitee 仓库的云存档同步。

本模组由 SaveMaster 改造而来。云存档采用「覆盖式同步」：上传用本地覆盖云端，下载用云端覆盖本地，不做自动合并；多设备冲突时由你根据提示选择保留哪一边。

⚠️ **注意：项目仍在开发中，可能存在问题，使用前请先备份存档！**

## 主要功能

- 把当前存档、蓝图和战役设置打包成 `.smsf` 备份，可在游戏内创建、恢复、编辑、删除。
- 一键「快速存档 / 快速读档」。
- 在同一台设备上维护多个玩家档案，随时切换。
- 用 GitHub 或 Gitee 仓库做云存档，支持上传、下载、清空云端。
- 上传 / 下载按文件变化增量传输，慢设备上更快。
- 启动时后台检查云端是否更新，需要时才提示下载。
- 覆盖前检查本地 / 云端时间与游戏版本，避免误覆盖。
- 可设置「最大存档数」和「自动保存间隔」。

## 安装

1. 下载或打包本项目。
2. 把模组放入 Mindustry 的 `mods` 目录。
3. 启动 Mindustry。
4. 打开 `设置 -> 存档`。

## 快速上手

进入 `设置 -> 存档` 后：

| 入口 | 作用 |
| --- | --- |
| 快速存档 | 不用输入名称，直接备份当前存档 |
| 快速读档 | 用最新的一份备份覆盖当前存档 |
| 上传 / 下载 | 云同步快捷入口 |
| 存档管理 | 查看、恢复、编辑、删除本地备份 |
| 云存档选项 | 配置 GitHub / Gitee 与云同步 |
| 多玩家 | 管理并切换本地玩家档案 |
| 设置 | 最大存档数、自动保存 |
| 关于 | 版本与说明 |

第一次使用建议：先点「快速存档」做一份本地备份，再配置云存档并点「测试」确认连接正常。

## 本地存档管理

`设置 -> 存档 -> 存档管理`

- **备份当前存档**：点当前存档条目旁的向下按钮，输入名称后保存。
- **恢复备份**：在列表中点向上按钮，确认后用该备份覆盖当前存档。
- **编辑备份中的地图**：点铅笔按钮进入地图编辑，保存后写回备份。
- **删除备份**：点删除按钮。

备份内容包括：当前存档文件、蓝图、与战役进度相关的设置。

## 快速存档 / 快速读档

- **快速存档**：无需输入名称，直接以「快速存档」为名新建一份备份。
- **快速读档**：用最新的一份备份覆盖当前存档（会有确认提示）。

## 设置

`设置 -> 存档 -> 设置`

- **最大存档数**：滑块 0–100。滑到 0 表示不限制；默认 20。超过上限时，每次保存后会自动删除最旧的备份。
- **自动保存时间**：滑块 0–90 分钟。滑到 0 表示关闭（默认关闭）。开启后每隔设定时间自动备份一次，名字为「自动存档」。

## 多玩家

`设置 -> 存档 -> 多玩家`

用于在同一台设备上维护多个本地玩家档案，每个档案保存各自的当前存档。可添加、重命名、切换、删除。

切换玩家会替换当前本地存档，切换前建议先备份或上传。

## 云存档

支持 GitHub 与 Gitee，语义都是覆盖式同步。

### 准备仓库

- **GitHub**：新建一个仓库（建议私有），确认存在目标分支，例如 `main`。
- **Gitee**：新建一个仓库（建议私有），确认存在目标分支，例如 `master` 或 `main`。

### 生成 Token

- **GitHub**：`Settings -> Developer settings -> Personal access tokens -> Tokens (classic) -> Generate new token (classic)`。私有仓库勾选 `repo`，公开仓库勾选 `public_repo`。Token 只显示一次，请立即复制保存。
- **Gitee**：头像 `->` 设置 `->` 安全设置 `->` 私人令牌 `->` 生成新令牌，勾选 `repo`（必需），可选 `user_info`，按提示完成验证后复制。

> ⚠️ Token 只保存在本地，请勿提交到仓库或分享给他人。若泄露请立即删除并重新生成。

### 配置

打开 `设置 -> 存档 -> 云存档选项`，填写：

- **令牌**：GitHub 或 Gitee 的 token。
- **用户名**：仓库地址里的 owner。Gitee 必须小写，例如 `https://gitee.com/omtso/mindustry-saves` 填 `omtso`。
- **仓库名称**：仓库地址里的 repo。Gitee 必须小写，例如上例填 `mindustry-saves`。
- **分支**：GitHub 常见 `main`，Gitee 可能是 `master` 或 `main`。
- **当前仓库**：点击按钮在 GitHub 和 Gitee 之间切换。

然后：启用云存档 -> 保存配置 -> 测试。

> 如果仓库属于组织 / 企业空间，「用户名」要填地址里的组织 path，而不是个人昵称。

### 上传 / 下载

- **上传**：用本地内容覆盖云端。上传前会自动保存当前状态，并生成一份名为「云存档」的本地备份。
- **下载**：用云端内容覆盖本地。
- 上传 / 下载前若检测到另一边更新或游戏版本不一致，会弹出确认，确认后仍然继续。
- 下载不会替换本机的 token 配置。

### 启动检查

启用云存档后，游戏启动时会在后台检查云端是否有更新，只有云端更新时才提示下载。

### 测试

「测试」按钮会检查仓库连接，并显示本地 / 云端时间与同步结论：

- **本地过期**：云端更新，建议先下载。
- **云端过期**：本地更新，建议上传。
- **两边都有更新**：需手动判断保留哪一边。
- **一致**：没有检测到更新。

## 常见问题

- **为什么建议用私有仓库？** 云存档包含你的游戏数据，虽然不会上传 token，但仍建议私有。
- **Token 会上传到云端吗？** 不会。上传会跳过本地 token 配置文件。
- **为什么会提示本地 / 云端过期？** 这是防止误覆盖的保护。比较了本地与云端时间，确认后仍可继续覆盖。
- **为什么第一次同步比较慢？** 第一次没有可复用的记录，需要完整传输；之后才会增量。
- **支持多设备自动合并冲突吗？** 暂不支持，只提示由你选择覆盖哪一边。

## 注意事项

- 上传和下载都是覆盖操作，确认前请看清提示。
- 多设备使用时，建议先点「测试」查看两边状态。
- 首次使用云存档前，建议先手动备份一次。
- 项目仍在开发中，重要存档请额外保留备份。

## 致谢与开源许可 (Credits & License)

本模组整体基于 **MIT License** 开源。

同时，本模组在开发过程中参考并复用了项目 [savemaster](https://github.com/DSFdsfWxp/savemaster/tree/main) 的核心序列化、反序列化以及基础文件读写函数。非常感谢原作者 **Wxp** 的开源贡献！

根据 MIT 开源协议的要求，以下保留原作者的版权声明：

```text
MIT License

Copyright (c) 2024 Wxp

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
