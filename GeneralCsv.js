// 汎用CSV: 一覧の更新と、運行の CSV ダウンロード
function startDownload() {
    chrome.storage.sync.get(["opeNum"], ({ opeNum }) => {
        if (!opeNum) return;
        console.log("general:Openum:", opeNum)
        $("table.gtable tr td:nth-child(1)").each((tr, element) => {
            const cell = element.children[0];
            if (cell && $("#" + cell.id).text() === opeNum) {
                $("#" + cell.id).parent().click()
                $("#btnCsv").click()
            }
        })
    })
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    switch (msg && msg.event) {
        case "startdownload":
            startDownload();
            sendResponse({ ok: true });
            break;
        case "refreshList": {
            // 返事をしてから更新する (更新するとこのページは読み込み直される)
            const update = document.querySelector("#MainContent_ucDataSelect_btnUpdate, #btnUpdate, [id$='_btnUpdate']");
            sendResponse({ ok: !!update });
            if (update) setTimeout(() => update.click(), 0);
            break;
        }
    }
});
