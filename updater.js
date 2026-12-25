// 自動更新 (ippoan/claude-code-web-split-view の background.js の移植)。
// Chrome は Web Store 外の拡張を自動更新しないので、自前で 2 段に組む:
//   ① native messaging host (installer/host.ps1) が update.ps1 を走らせ、Release の新版でフォルダを差し替える
//   ② ディスク上の manifest.json の版が動いている版と違えば chrome.runtime.reload() する
// リロードすると開いているページの content script が切れて補助が効かなくなるため、
// 自動の更新は theearth-np.com のタブが無いときだけ行う。あるときはバッジ (UP) で知らせ、ポップアップのボタンに任せる。
const NATIVE_HOST = "jp.ohishi.dtako_chrome_ext";
const UPDATE_XML = "https://github.com/yhonda-ohishi-pub-dev/dtako_chrome_ext/releases/latest/download/update_manifest.xml";
const UPDATE_ALARM = "self-update-check";

const runningVersion = () => chrome.runtime.getManifest().version;

function compareVersion(a, b) {
    const x = a.split(".").map(Number), y = b.split(".").map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
        const d = (x[i] || 0) - (y[i] || 0);
        if (d) return d;
    }
    return 0;
}

async function diskVersion() {
    const r = await fetch(chrome.runtime.getURL("manifest.json"), { cache: "no-store" });
    return (await r.json()).version;
}

// ②: ディスク上の版が違えばリロードする。応答をポップアップへ返す間だけ待つ
async function reloadIfReplaced() {
    const onDisk = await diskVersion();
    if (onDisk === runningVersion()) return null;
    console.log("[updater] reload", runningVersion(), "->", onDisk);
    setTimeout(() => chrome.runtime.reload(), 1500);
    return onDisk;
}

// Release の新版の番号を返す (無ければ null)。取得に失敗したら throw
async function findNewer() {
    const r = await fetch(UPDATE_XML, { cache: "no-store" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    // <?xml version=...?> を拾わないよう updatecheck 要素だけを見る
    const m = (await r.text()).match(/<updatecheck\b[^>]*\sversion=['"]([0-9.]+)['"]/);
    if (!m) throw new Error("update_manifest.xml から版が読めません");
    const newer = compareVersion(m[1], runningVersion()) > 0 ? m[1] : null;
    await chrome.storage.local.set({ latestVersion: newer });
    await chrome.action.setBadgeBackgroundColor({ color: "#da7756" });
    await chrome.action.setBadgeText({ text: newer ? "UP" : "" });
    return newer;
}

// 戻り値の message はポップアップに出す
async function update(auto) {
    if (auto && (await chrome.tabs.query({ url: "https://theearth-np.com/*" })).length) {
        await findNewer();
        return { ok: true, message: "" };
    }
    const done = (v) => ({ ok: true, message: `v${v} に更新しました。開いているデジタコのページは再読み込みしてください` });

    const replaced = await reloadIfReplaced();
    if (replaced) return done(replaced);

    const newer = await findNewer();
    if (!newer) return { ok: true, message: "最新の版です" };

    let r;
    try {
        r = await chrome.runtime.sendNativeMessage(NATIVE_HOST, { cmd: "update" });
    } catch (e) {
        console.warn("[updater] native host", e);
        return { ok: false, message: `v${newer} があります。この PC には更新プログラムが無いため、Releases の MSI で入れ直してください` };
    }
    const updated = await reloadIfReplaced();
    if (updated) return done(updated);
    console.warn("[updater] update failed", r);
    const detail = String(r.error || r.output || "").trim().split("\n").pop();
    return { ok: false, message: `v${newer} に更新できませんでした\n${detail}` };
}

// 同時に 2 本走らせない
let updating = null;
function runUpdate(auto) {
    if (!updating) {
        updating = update(auto)
            .catch((e) => ({ ok: false, message: "更新を確認できませんでした: " + e.message }))
            .finally(() => { updating = null; });
    }
    return updating;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.command !== "update") return;
    // 自動の確認中に押されたら、終わるのを待ってから手動として実行する
    Promise.resolve(updating).then(() => runUpdate(false)).then(sendResponse);
    return true;
});

function startAutoUpdate() {
    chrome.alarms.create(UPDATE_ALARM, { periodInMinutes: 60 });
    runUpdate(true);
}
chrome.runtime.onInstalled.addListener(startAutoUpdate);
chrome.runtime.onStartup.addListener(startAutoUpdate);
chrome.alarms.onAlarm.addListener((a) => { if (a.name === UPDATE_ALARM) runUpdate(true); });
