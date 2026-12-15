![7b5ceff2262bc296ac30a751a9cca9dd](https://raw.githubusercontent.com/oMTSo/images/main/img/20260705045622656.png)

# BetterSave

- Looking for the [Chinese manual](readme.md)?

BetterSave is a Mindustry script mod that enhances local save management and adds cloud save sync backed by GitHub or Gitee repositories.

It is adapted from SaveMaster. Cloud sync is "overwrite sync": upload overwrites the cloud with local content, download overwrites local with cloud content. There is no automatic merge; on multi-device conflicts, you choose which side to keep based on the prompts.

⚠️ **Warning: the project is still under development and may have issues. Back up your saves before use!**

## Features

- Package current saves, blueprints and campaign settings into `.smsf` backups you can create, restore, edit and delete in-game.
- One-click "Quick Save / Quick Load".
- Keep and switch between multiple local player profiles on the same device.
- Use a GitHub or Gitee repository as cloud storage: upload, download, clear cloud.
- Incremental transfer based on file changes — faster on slow devices.
- Background check at startup; prompts a download only when the cloud is newer.
- Checks local/cloud time and game version before overwriting.
- Settings for "Max Saves" and "Auto Save interval".

## Installation

1. Download or package this project.
2. Put the mod into Mindustry's `mods` directory.
3. Launch Mindustry.
4. Open `Settings -> Saves`.

## Quick Start

After opening `Settings -> Saves`:

| Entry | What it does |
| --- | --- |
| Quick Save | Back up the current save directly, no name prompt |
| Quick Load | Overwrite the current save with the latest backup |
| Upload / Download | Cloud sync shortcuts |
| Saves Manager | View, restore, edit and delete local backups |
| Cloud Save Options | Configure GitHub / Gitee and cloud sync |
| Players | Manage and switch local player profiles |
| Settings | Max saves, auto save |
| About | Version and info |

For the first run: click "Quick Save" to make a local backup, then configure cloud sync and click "Test".

## Local Save Management

`Settings -> Saves -> Saves Manager`

- **Back up current save**: click the down arrow next to the current save, enter a name and save.
- **Restore a backup**: click the up arrow on a list item and confirm.
- **Edit the map inside a backup**: click the pencil button, edit, and it is written back to the backup.
- **Delete a backup**: click the delete button.

A backup contains: the current save files, blueprints, and campaign-related settings.

## Quick Save / Quick Load

- **Quick Save**: creates a backup named "Quick Save" without asking for a name.
- **Quick Load**: overwrites the current save with the latest backup (with a confirmation).

## Settings

`Settings -> Saves -> Settings`

- **Max Saves**: slider 0–100. 0 means unlimited; default 20. When exceeded, the oldest backups are removed after each save.
- **Auto Save interval**: slider 0–90 minutes. 0 means off (default). When enabled, a backup named "Auto Save" is created every interval.

## Players

`Settings -> Saves -> Players`

Maintain multiple local player profiles on the same device. Each profile keeps its own current save. You can add, rename, switch and delete.

Switching replaces the current local save — back up or upload first if needed.

## Cloud Save

Both GitHub and Gitee are supported, with overwrite sync semantics.

### Prepare a repository

- **GitHub**: create a repository (private recommended) and make sure the target branch exists, e.g. `main`.
- **Gitee**: create a repository (private recommended) and make sure the target branch exists, e.g. `master` or `main`.

### Create a token

- **GitHub**: `Settings -> Developer settings -> Personal access tokens -> Tokens (classic) -> Generate new token (classic)`. For a private repo check `repo`; for a public repo check `public_repo`. The token is shown only once — copy it immediately.
- **Gitee**: avatar `->` Settings `->` Security `->` Private tokens `->` Generate, check `repo` (required), optionally `user_info`, then copy.

> ⚠️ Tokens are stored locally only. Never commit or share them. If leaked, revoke and regenerate.

### Configure

Open `Settings -> Saves -> Cloud Save Options` and fill in:

- **Token**: your GitHub or Gitee token.
- **Owner**: the owner in the repo URL. Gitee must be lowercase, e.g. `omtso` from `https://gitee.com/omtso/mindustry-saves`.
- **Repo**: the repo name in the URL, lowercase on Gitee, e.g. `mindustry-saves`.
- **Branch**: usually `main` on GitHub; `master` or `main` on Gitee.
- **Current provider**: click to switch between GitHub and Gitee.

Then: enable cloud save -> Save Config -> Test.

> If the repo belongs to an organization, use the organization path as the owner, not your personal nickname.

### Upload / Download

- **Upload**: overwrite the cloud with local content. It saves the current state first and creates a local backup named "Cloud Save".
- **Download**: overwrite local with cloud content.
- If the other side is newer or the game version differs, a confirmation appears; confirming still proceeds.
- Download does not overwrite your local token config.

### Startup check

When cloud save is enabled, the game checks the cloud in the background at startup and only prompts to download when the cloud is newer.

### Test

The "Test" button checks the repository connection and shows local/cloud time and the sync conclusion:

- **Local expired**: cloud is newer, download first.
- **Remote expired**: local is newer, upload.
- **Both changed**: decide manually which side to keep.
- **Synced**: no changes detected.

## FAQ

- **Why a private repo?** Cloud saves contain your game data. Tokens are never uploaded, but a private repo is still recommended.
- **Is my token uploaded?** No. The local token config file is skipped on upload.
- **Why "local/remote expired"?** It's overwrite protection based on local/cloud time. You can still confirm and continue.
- **Why is the first sync slow?** There is nothing reusable yet, so it transfers everything; later syncs are incremental.
- **Multi-device auto-merge?** Not supported. You are prompted to choose which side overwrites.

## Notes

- Upload and download are overwrite operations — read the prompts before confirming.
- On multiple devices, click "Test" first to check both sides.
- Make a manual backup before using cloud save for the first time.
- The project is still under development; keep extra backups of important saves.

## Credits & License

This mod is licensed under the **MIT License**.

It references and reuses core serialization/deserialization and basic file IO functions from [savemaster](https://github.com/DSFdsfWxp/savemaster/tree/main). Many thanks to the original author **Wxp** for the open-source contribution!

The original author's copyright notice is preserved below as required by the MIT License:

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
