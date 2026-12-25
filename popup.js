console.log("popup.js")
var port = chrome.runtime.connect({ name: "popup_back" });
port.onMessage.addListener(function (msg) {
    if (msg.event === "Who's there?") {

        console.log("event:", msg.event)
    }
});

// ページ読み込み時に保存済みの設定を読み込む
$(document).ready(() => {
    chrome.storage.sync.get(['txtID2', 'txtID1', 'txtPass'], (result) => {
        if (result.txtID2) {
            $("#txtID2Input").val(result.txtID2);
        }
        if (result.txtID1) {
            $("#txtID1Input").val(result.txtID1);
        }
        if (result.txtPass) {
            $("#txtPassInput").val(result.txtPass);
        }

        // すべての設定が保存されている場合は設定セクションを非表示にして、更新ボタンを表示
        if (result.txtID2 && result.txtID1 && result.txtPass) {
            $("#settingsSection").addClass("hidden");
            $("#updateSettings").show();
        } else {
            // 設定が不完全な場合は設定セクションを表示
            $("#settingsSection").removeClass("hidden");
            $("#updateSettings").hide();
        }
    });
});

// 車番フィルターのオン/オフ (未設定はオン)
function showFilter(on) {
    $("#filterToggle").prop("checked", on);
    $("#filterState").text(on ? "オン" : "オフ");
}
chrome.storage.sync.get(["filterEnabled"], (result) => showFilter(result.filterEnabled !== false));
$(document).on("change", "#filterToggle", (e) => {
    showFilter(e.target.checked);
    chrome.storage.sync.set({ filterEnabled: e.target.checked });
});

// 拡張の更新 (実体は updater.js)
$("#versionText").text("v" + chrome.runtime.getManifest().version);
chrome.storage.local.get(["latestVersion"], ({ latestVersion }) => {
    if (latestVersion) {
        $("#updateMessage").text(`新しい版 v${latestVersion} があります`);
        $("#checkUpdate").text("今すぐ更新");
    }
});
$(document).on("click", "#checkUpdate", async () => {
    $("#checkUpdate").prop("disabled", true);
    $("#updateMessage").text("確認中…");
    try {
        const r = await chrome.runtime.sendMessage({ command: "update" });
        $("#updateMessage").text(r.message);
    } catch (e) {
        $("#updateMessage").text("更新を確認できませんでした: " + e.message);
    }
    $("#checkUpdate").prop("disabled", false);
});

// 更新ボタンをクリックしたら設定セクションを表示
$(document).on("click", "#updateSettings", () => {
    $("#settingsSection").removeClass("hidden");
    $("#updateSettings").hide();
});

// 開いたらすぐ車番を打てるようにする
$("#carInput").trigger("focus").trigger("select");

// ほかの拡張とキーが重なると Chrome は割り当てを外すので、そのときは設定画面へ案内する
chrome.commands.getAll((commands) => {
    const action = commands.find((c) => c.name === "_execute_action");
    if (!action || !action.shortcut) $("#shortcutHelp").show();
});
$(document).on("click", "#shortcutHelp", () => {
    chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
});

// 設定を保存
$(document).on("click", "#saveSettings", () => {
    const txtID2 = $("#txtID2Input").val();
    const txtID1 = $("#txtID1Input").val();
    const txtPass = $("#txtPassInput").val();

    // 直前の失敗から間が無くても、保存した設定ですぐログインできるようにする
    chrome.storage.local.remove("lastLoginAt");
    chrome.storage.sync.set({
        txtID2: txtID2,
        txtID1: txtID1,
        txtPass: txtPass
    }, () => {
        // 保存完了メッセージを表示
        const statusMsg = $("#statusMessage");
        statusMsg.addClass("success");
        statusMsg.text("設定を保存しました");

        // 1秒後に設定セクションを非表示にして更新ボタンを表示
        setTimeout(() => {
            statusMsg.removeClass("success");
            statusMsg.text("");
            $("#settingsSection").addClass("hidden");
            $("#updateSettings").show();
        }, 1000);
    });
});

console.log("popup.js loaded")
$(document).on("keydown", "#carInput", (e) => {
    if (e.keyCode == 13) {
        const carInputValue = $("#carInput").val();
        console.log("Enter pressed, car input:", carInputValue);

        chrome.storage.sync.set(
            { searchVal: carInputValue },
            () => {
                console.log("Saved searchVal:", carInputValue);
            }
        );

        port.postMessage({ carinput: carInputValue });
        console.log("Sent message to background:", carInputValue);
    }
});

$(document).on("click", "#testBtn", () => {
    // console.log("testBtn")
    alert("test")
    chrome.storage.sync.set(
        { opeNum: "2410140643300000003792" }
    );


    port.postMessage({ event: "startdownload" });
})

// $("#OpenBtn").click(() => {
//     chrome.runtime.sendMessage({ event: "openTabs" });
// })