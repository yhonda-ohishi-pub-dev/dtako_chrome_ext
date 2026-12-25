// 運行編集: 表示条件 (F-GOS0030) に車番を適用して一覧を更新する。
// 表示条件のウィンドウは開かない (操作なしに開くとポップアップとして止められる)。フォームを取得して「適用」を送る。
// 手順は ohishi-exp/nuxt-dtako-admin の dtako-scraper-relay (withDisplayNarrow) と同じ。
const CONFIG_URL = "https://theearth-np.com/F-GOS0030[DataDisplayConfig].aspx";

function showError(text) {
  $("#dtakoExtError").remove();
  $("<div id='dtakoExtError'>").text("デジタコ取込補助: " + text).css({
    position: "fixed", top: 0, left: 0, right: 0, zIndex: 99999, padding: "10px 16px",
    background: "#b00020", color: "#fff", fontSize: "15px", cursor: "pointer"
  }).on("click", (e) => e.target.remove()).appendTo("body");
}

async function loadPage(options) {
  const r = await fetch(CONFIG_URL, { cache: "no-store", ...options });
  if (!r.ok) throw new Error(`表示条件の画面が HTTP ${r.status} を返しました`);
  const html = await r.text();
  return { html, doc: new DOMParser().parseFromString(html, "text/html") };
}

async function applyFilter(input) {
  const carNumber = input.normalize("NFKC").trim();
  if (!/^\d{1,8}$/.test(carNumber)) throw new Error(`車番は 8 桁以内の数字で入れてください: ${input}`);

  const { doc } = await loadPage();
  if (doc.querySelector("#txtPass")) return { expired: true };
  const from = doc.querySelector("#txtSVehicle"), to = doc.querySelector("#txtEVehicle"), ok = doc.querySelector("#btnOK");
  const update = document.querySelector("#btnUpdate, [id$='_btnUpdate']");
  if (!from || !to || !ok || !update) throw new Error("表示条件の画面の作りが変わったため、絞り込めませんでした");

  // ほかの条件を既定値に戻さないよう、フォームの全項目をそのまま送る
  const body = new URLSearchParams(new FormData(ok.form));
  body.set(from.name, carNumber);
  body.set(to.name, carNumber);
  body.set(ok.name, ok.value || "適用");
  const result = await loadPage({ method: "POST", body });
  if (result.doc.querySelector("#txtPass")) return { expired: true };
  // 適用できると、親の画面へ知らせる Return(...) が返る
  if (!/\bReturn\(/.test(result.html)) throw new Error(`車番 ${carNumber} で絞り込めませんでした`);

  // 返事をしてから一覧を更新する (更新するとこのページは読み込み直される)
  setTimeout(() => update.click(), 0);
  return { ok: true };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.event !== "applyFilter") return;
  applyFilter(msg.carNumber).then(sendResponse, (e) => {
    showError(e.message);
    sendResponse({ ok: false });
  });
  return true;
});
