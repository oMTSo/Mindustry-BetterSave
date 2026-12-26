// 玩家档案对话框：管理多个本地玩家档案并执行切换。
const listView = require("bettersave/ui/components/listView");
const inputDialog = require("bettersave/ui/components/input");
const player = require("bettersave/player/profiles");

var playerDialog = null;

exports.init = () => {
    playerDialog = listView.init();
    playerDialog.setTitle("@multiplayer.title");

    player.init();

    playerDialog.button("@multiplayer.addPlayer", Icon.add, () => {
        inputDialog.begin(Core.bundle.get('multiplayer.newPlayerName'), '', Core.bundle.get('multiplayer.newPlayerName'), (v) => {
            if (v.trim().length == 0) {
                Vars.ui.showOkText('@error', '@multiplayer.nameCanNotBeEmpty', () => { });
                return;
            }
            player.add(v);
            playerDialog.rebuild();
        });
    }).size(210, 64);

    // 每次打开都从磁盘重新读取玩家档案，避免下载等外部改动后显示过期数据。
    playerDialog.shown(() => {
        player.init();
        playerDialog.rebuild();
    });

    playerDialog.render(() => {
        let lst = player.read();
        let current = player.current();

        let currentDisplayName = player.displayName(current.name);
        playerDialog.listCase("[accent]" + currentDisplayName, "[lightgray]" + Core.bundle.get('multiplayer.currentPlayer'), Icon.players, () => { }, [
            {
                icon: Icon.pencil,
                clicked: () => {
                    inputDialog.begin(Core.bundle.get('multiplayer.playerName'), currentDisplayName, Core.bundle.get('multiplayer.playerName'), (v) => {
                        if (v === currentDisplayName) return;
                        if (v.trim().length == 0) {
                            Vars.ui.showOkText('@error', '@multiplayer.nameCanNotBeEmpty', () => { });
                            return;
                        }
                        try {
                            current.rename(v);
                            playerDialog.rebuild();
                        } catch (e) {
                            print(e);
                            Vars.ui.showOkText('@error', Core.bundle.get('multiplayer.renameFail') + e.toString(), () => { });
                        }
                    });
                }
            }
        ]);

        playerDialog.listLine();

        if (lst.length <= 1) {
            playerDialog.text("@multiplayer.noAnyOtherPlayer").color(Packages.arc.graphics.Color.lightGray).pad(4);
        } else {
            for (let oo of lst) {
                let o = oo;
                if (o.name == current.name) continue;
                let displayName = player.displayName(o.name);
                playerDialog.listCase("[accent]" + displayName, '', Icon.players, () => { }, [
                    {
                        icon: Icon.upOpen,
                        clicked: () => {
                            Vars.ui.showConfirm("@multiplayer.switchPlayer", Core.bundle.format('multiplayer.switchPlayerComfirm', displayName), () => {
                                Vars.ui.loadAnd("@multiplayer.switchingPlayer", () => {
                                    try {
                                        o.switchTo();
                                    } catch (e) {
                                        print(e);
                                        Vars.ui.showOkText('@error', e.bundleKey ? Core.bundle.get(e.bundleKey) : String(e), () => { });
                                        return;
                                    }
                                    playerDialog.rebuild();
                                    Vars.ui.showInfoFade("@multiplayer.switchedToPlayer");
                                });
                            });
                        }
                    },
                    {
                        icon: Icon.pencil,
                        clicked: () => {
                            inputDialog.begin(Core.bundle.get('multiplayer.playerName'), displayName, Core.bundle.get('multiplayer.playerName'), (v) => {
                                if (v === displayName) return;
                                if (v.trim().length == 0) {
                                    Vars.ui.showOkText('@error', '@multiplayer.nameCanNotBeEmpty', () => { });
                                    return;
                                }
                                try {
                                    o.rename(v);
                                    playerDialog.rebuild();
                                } catch (e) {
                                    print(e);
                                    Vars.ui.showOkText('@error', Core.bundle.get('multiplayer.renameFail') + e.toString(), () => { });
                                }
                            });
                        }
                    },
                    {
                        icon: Icon.trash,
                        clicked: () => {
                            Vars.ui.showConfirm("@multiplayer.deletePlayer", Core.bundle.format('multiplayer.deletePlayerComfirm', displayName), () => {
                                o.remove();
                                playerDialog.rebuild();
                                Vars.ui.showInfoFade("@multiplayer.deletedPlayer");
                            });
                        }
                    }
                ]);
            }
        }

    });

    exports.dialog = playerDialog;
};

