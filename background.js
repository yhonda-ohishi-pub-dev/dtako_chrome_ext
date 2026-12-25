
importScripts("updater.js");

console.log(new Date())

// グローバル変数を宣言
let popup_back;
let OperationBack;
let DispConfigBack;
let GeneralBack;
let OpeWorkEditBack;
let OperationExpenseEdit;

const SITE = "https://theearth-np.com/";
const LOGIN_PAGE = "F-OES1010[Login].aspx";
const OPERATION_PAGE = "F-DES1010[OperationEdit].aspx";
const CSV_PAGE = "F-NOS3010[GeneralCsv].aspx";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// [ ] は %5B %5D で入っていることもある
const isPage = (url, page) => (url || "").replace(/%5B/gi, "[").replace(/%5D/gi, "]").startsWith(SITE + page);

// ページを開き、表示されるまで待つ。ログイン画面に回されたら、ログインが済むのを待って開き直す
async function openPage(page, active) {
    const { id } = await chrome.tabs.create({ url: SITE + page, active });
    const deadline = Date.now() + 90 * 1000;
    let reopened = 0;
    while (Date.now() < deadline) {
        await sleep(300);
        const tab = await chrome.tabs.get(id).catch(() => null);
        if (!tab) return false; // 閉じられた
        if (tab.status !== "complete" || tab.pendingUrl || isPage(tab.url, LOGIN_PAGE)) continue;
        if (isPage(tab.url, page)) return true;
        // ログイン後はメニューに着くので、目的のページへ移る
        if (reopened++ >= 3) return false;
        await chrome.tabs.update(id, { url: SITE + page });
    }
    return false;
}

// 開いていないページを 1 つずつ開く。同時に開くと、両方がログイン画面になって互いのログイン情報を消し合う
async function openMissingPages() {
    const tabs = await chrome.tabs.query({});
    const missing = [OPERATION_PAGE, CSV_PAGE].filter((page) => !tabs.some((tab) => isPage(tab.url, page)));
    for (const [i, page] of missing.entries()) {
        if (!(await openPage(page, i === 0))) return false;
    }
    // 開いたページの content script がつながるのを待つ
    for (let i = 0; i < 20 && missing.length && !(OperationBack && GeneralBack); i++) await sleep(200);
    return true;
}

let opening = null;
function openTabs() {
    if (!opening) opening = openMissingPages().finally(() => { opening = null; });
    return opening;
}


async function sendCarInput(car_input) {
    console.log("sendCarInput called with:", car_input);
    if (OperationBack) {
        OperationBack.postMessage({ carinput: car_input });
        console.log("Sent to OperationBack:", car_input);
    } else {
        console.log("OperationBack not connected yet");
    }
};


chrome.runtime.onConnect.addListener(async (port) => {
    // console.assert(port.name === "knockknock");
    if (port.name === "popup_back") {
        popup_back = port
        popup_back.onMessage.addListener(async (msg) => {
            if (msg.event) {
                switch (msg.event) {
                    case "startdownload":
                        if (GeneralBack) {

                            GeneralBack.postMessage({ event: "startdownload" })
                        }
                        break
                }
            }
            if (msg.carinput) {
                console.log("Background received carinput:", msg.carinput);
                if (!(await openTabs())) return;
                console.log("Tabs opened, now sending car input...");
                await sendCarInput(msg.carinput);
            }
        })
    }
    if (port.name === "OperationBack") {
        OperationBack = port;
        port.onDisconnect.addListener(() => { if (OperationBack === port) OperationBack = null; });
        console.log("OperationBack connected");
        // 接続時には車番が不明なので、送信しない
    }
    if (port.name === "DispConfigBack") {
        DispConfigBack = port
        DispConfigBack.onMessage.addListener(async (msg) => {
            if (msg.event) {
                switch (msg.event) {
                    case "DataDisplayConfigSet":
                        if (GeneralBack) {
                            GeneralBack.postMessage({ event: "DataDisplayConfigSet" })
                        }
                        break
                }
            }
        })
        // await sendCarInput()
    }
    if (port.name === "GeneralBack") {
        GeneralBack = port
        port.onDisconnect.addListener(() => { if (GeneralBack === port) GeneralBack = null; });
        // await sendCarInput()
    }
    if (port.name === "OpeWorkEditBack") {
        OpeWorkEditBack = port
        OpeWorkEditBack.onMessage.addListener(async (msg) => {
            if (msg.event) {
                switch (msg.event) {
                    case "startdownload":
                        console.log("back start download")
                        if (GeneralBack) {
                            GeneralBack.postMessage({ event: "startdownload" })
                        }
                        break
                }
            }
        })
        // await sendCarInput()
    }
    if (port.name === "OperationExpenseEdit") {
        OperationExpenseEdit = port
        OperationExpenseEdit.onMessage.addListener(async (msg) => {
            if (msg.event) {
                switch (msg.event) {
                    case "startdownload":
                        console.log("back start download")
                        if (GeneralBack) {
                            GeneralBack.postMessage({ event: "startdownload" })
                        }
                        break
                }
            }
        })
        // await sendCarInput()
    }
});
