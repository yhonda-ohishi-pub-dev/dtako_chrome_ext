importScripts("updater.js");

const SITE = "https://theearth-np.com/";
const LOGIN_PAGE = "F-OES1010[Login].aspx";
const OPERATION_PAGE = "F-DES1010[OperationEdit].aspx";
const CSV_PAGE = "F-NOS3010[GeneralCsv].aspx";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// [ ] は %5B %5D で入っていることもある
const isPage = (url, page) => (url || "").replace(/%5B/gi, "[").replace(/%5D/gi, "]").startsWith(SITE + page);

async function findTab(page) {
    return (await chrome.tabs.query({ url: SITE + "*" })).find((tab) => isPage(tab.url, page));
}

// タブに目的のページが表示されるまで待つ。ログイン画面に回されたら、ログインが済むのを待って開き直す
async function waitForPage(id, page) {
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

// ページへ送って返事を受け取る。拡張の更新前から開いていた・ログインが切れていた場合は、読み込み直して 1 度だけやり直す
// (接続を持ち続けると、service worker が休んだときに切れて届かなくなるので、毎回タブを探して送る)
async function send(id, page, message) {
    for (let reloaded = false; ; reloaded = true) {
        for (let i = 0; i < 5; i++) {
            const reply = await chrome.tabs.sendMessage(id, message).catch(() => null);
            if (reply && !reply.expired) return reply;
            if (reply) break;
            await sleep(300);
        }
        if (reloaded) return null;
        await chrome.tabs.reload(id);
        if (!(await waitForPage(id, page))) return null;
    }
}

// 運行編集と汎用CSVを開き、車番で絞り込む
async function search(carNumber) {
    // 1 つずつ開く。同時に開くと、両方がログイン画面になって互いのログイン情報を消し合う
    const ids = {};
    for (const page of [OPERATION_PAGE, CSV_PAGE]) {
        let tab = await findTab(page);
        if (!tab) {
            tab = await chrome.tabs.create({ url: SITE + page, active: !Object.keys(ids).length });
            if (!(await waitForPage(tab.id, page))) return;
        }
        ids[page] = tab.id;
    }

    const { filterEnabled } = await chrome.storage.sync.get("filterEnabled");
    if (filterEnabled === false) return;

    // 表示条件はアカウント共通なので、1 度適用すれば、もう片方は一覧の更新だけでよい
    const applied = await send(ids[OPERATION_PAGE], OPERATION_PAGE, { event: "applyFilter", carNumber });
    if (!applied || !applied.ok) return;
    await send(ids[CSV_PAGE], CSV_PAGE, { event: "refreshList" });
}

let searching = Promise.resolve();

chrome.runtime.onMessage.addListener((msg) => {
    switch (msg && msg.event) {
        case "search":
            // 続けて押されても 1 つずつ処理する
            searching = searching.then(() => search(msg.carNumber)).catch((e) => console.error("search", e));
            break;
        case "startdownload":
            findTab(CSV_PAGE).then((tab) => tab && send(tab.id, CSV_PAGE, { event: "startdownload" }));
            break;
    }
});

// ショートカットキー: 車番の入力欄を開く。ポップアップを出せないときは小さなウィンドウで開く
const SEARCH_WINDOW = chrome.runtime.getURL("html/index.html") + "#window";

async function openSearch() {
    const popups = () => chrome.runtime.getContexts({ contextTypes: ["POPUP"] });
    if ((await popups()).length) return;
    await chrome.action.openPopup().catch((e) => console.warn("openPopup", e));
    await sleep(300);
    if ((await popups()).length) return;

    const [opened] = await chrome.runtime.getContexts({ contextTypes: ["TAB"], documentUrls: [SEARCH_WINDOW] });
    if (opened) await chrome.windows.update(opened.windowId, { focused: true });
    else await chrome.windows.create({ url: SEARCH_WINDOW, type: "popup", width: 360, height: 420, focused: true });
}

chrome.commands.onCommand.addListener((command) => {
    if (command === "open-search") openSearch().catch((e) => console.error("openSearch", e));
});

// 更新でコマンドが変わると、前のコマンドが使っていたキーは次の読み込みまで割り当てられない。
// 外れていたら 1 つの版につき 1 度だけ読み込み直す
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
    if (reason !== "update") return;
    const command = (await chrome.commands.getAll()).find((c) => c.name === "open-search");
    const { shortcutRetried } = await chrome.storage.local.get("shortcutRetried");
    const { version } = chrome.runtime.getManifest();
    if (command.shortcut || shortcutRetried === version) return;
    await chrome.storage.local.set({ shortcutRetried: version });
    chrome.runtime.reload();
});
