// ログインページ: 保存した認証情報を入れてログインする
const RETRY_INTERVAL_MS = 30 * 1000;

function login() {
  // 複数のタブが同時にログインしないよう、タブをまたいで 1 つずつ処理する
  return navigator.locks.request("dtako-login", async () => {
    const { txtID2, txtID1, txtPass } = await chrome.storage.sync.get(["txtID2", "txtID1", "txtPass"]);
    if (txtID2) $("#txtID2").val(txtID2);
    if (txtID1) $("#txtID1").val(txtID1);
    if (txtPass) $("#txtPass").val(txtPass);
    if (!txtID2 || !txtID1 || !txtPass) return;

    // OK / キャンセルの確認 (ログインの重複など) は OK で進める
    if ($("#popup_2").length) {
      $("#popup_1")[0].click();
      return;
    }

    // 直前に試したばかりなら止める (パスワード違いで繰り返さない。サイトのメッセージもそのまま見せる)
    const { lastLoginAt = 0 } = await chrome.storage.local.get("lastLoginAt");
    if (Date.now() - lastLoginAt < RETRY_INTERVAL_MS) return;
    await chrome.storage.local.set({ lastLoginAt: Date.now() });

    // 「ログイン情報が消失しました」などのメッセージを閉じてからログインを押す
    $("#popup_1").each((_, e) => e.click());
    $("#imgLogin")[0].click();
  });
}

$(document).ready(login);

// ポップアップで設定を保存したら、開いているログインページにも効かせる
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && (changes.txtID2 || changes.txtID1 || changes.txtPass)) login();
});
