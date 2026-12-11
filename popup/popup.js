const $ = (id) => document.getElementById(id);

let mode = "url";
let lastMatrix = [];
let activeTabUrl = "";
let preStripUrl = "";
let timestampMs = Date.now();
let toastTimer = null;

function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 1600);
}

function formatTimestamp(ms, fmt) {
  const d = new Date(ms);
  if (fmt === "unix_s") return String(Math.floor(ms / 1000));
  if (fmt === "unix_ms") return String(ms);
  if (fmt === "human") return d.toLocaleString();
  if (fmt === "local") {
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }
  return d.toISOString();
}

function getPayloadState() {
  if (mode === "wifi") {
    const ssid = $("wSsid").value;
    if (!ssid.trim()) {
      return { ready: false, message: "Enter a Wi-Fi Network Name (SSID) above to generate a Wi-Fi QR code." };
    }
    const auth = $("wAuth").value;
    const esc = (s) => s.replace(/([\\;,:"])/g, "\\$1");
    const passPart = auth === "nopass" ? "" : `P:${esc($("wPass").value)};`;
    const hiddenPart = $("wHidden").checked ? "H:true;" : "";
    return { ready: true, text: `WIFI:T:${auth};S:${esc(ssid)};${passPart}${hiddenPart};` };
  }
  if (mode === "time") {
    const val = formatTimestamp(timestampMs, $("tFmt").value);
    $("tPreview").value = val;
    return { ready: true, text: val };
  }
  const txt = $("txtInp").value.trim();
  if (!txt) {
    return { ready: false, message: "Enter a URL or text above to generate a QR code." };
  }
  return { ready: true, text: txt };
}

function drawQr() {
  const state = getPayloadState();
  const cv = $("qrCv");
  const errEl = $("qrErr");

  if (!state.ready) {
    lastMatrix = [];
    cv.style.display = "none";
    errEl.style.display = "block";
    errEl.textContent = state.message;
    $("qrMeta").textContent = "Waiting for input";
    return;
  }

  const res = window.generateQrMatrix(state.text, $("eccSel").value);
  if (!res.ok) {
    lastMatrix = [];
    cv.style.display = "none";
    errEl.style.display = "block";
    errEl.textContent = res.error;
    $("qrMeta").textContent = `Too large (${res.bytes}B / ${res.maxBytes}B max)`;
    return;
  }

  cv.style.display = "block";
  errEl.style.display = "none";
  lastMatrix = res.matrix;
  $("qrMeta").textContent = `V${res.version} · ECC-${res.ecc} · ${res.bytes} bytes`;

  const N = res.matrix.length;
  const qz = 4;
  const fg = $("fgCol").value || "#0F172A";
  const bg = $("bgCol").value || "#FFFFFF";
  $("qrStage").style.background = bg;

  const ctx = cv.getContext("2d");
  const cell = Math.max(1, Math.floor(cv.width / (N + qz * 2)));
  const total = cell * (N + qz * 2);
  const off = Math.floor((cv.width - total) / 2);

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = fg;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (res.matrix[r][c] === 1) {
        ctx.fillRect(off + (c + qz) * cell, off + (r + qz) * cell, cell, cell);
      }
    }
  }
}

function copyPng() {
  if (!lastMatrix.length) {
    toast("No valid QR to copy");
    return;
  }
  $("qrCv").toBlob(async (blob) => {
    if (!blob) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      toast("QR PNG copied!");
    } catch {
      toast("Clipboard blocked — use PNG or SVG download");
    }
  });
}

function downloadPng() {
  if (!lastMatrix.length) {
    toast("No valid QR to download");
    return;
  }
  const N = lastMatrix.length;
  const qz = 4;
  const scale = Math.max(6, Math.floor(640 / (N + qz * 2)));
  const size = (N + qz * 2) * scale;
  const offCv = document.createElement("canvas");
  offCv.width = size;
  offCv.height = size;
  const ctx = offCv.getContext("2d");
  ctx.fillStyle = $("bgCol").value || "#FFFFFF";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = $("fgCol").value || "#0F172A";
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (lastMatrix[r][c] === 1) ctx.fillRect((c + qz) * scale, (r + qz) * scale, scale, scale);
    }
  }
  offCv.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "quickmatrix-qr.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Downloaded PNG!");
  });
}

function setMode(nextMode) {
  mode = nextMode;
  document.querySelectorAll("#modeGroup .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.mode === nextMode);
  });
  $("urlBox").style.display = nextMode === "url" ? "flex" : "none";
  $("wifiBox").style.display = nextMode === "wifi" ? "flex" : "none";
  $("timeBox").style.display = nextMode === "time" ? "flex" : "none";
  drawQr();
}

document.querySelectorAll("#modeGroup .seg-btn").forEach((b) => {
  b.addEventListener("click", () => setMode(b.dataset.mode));
});

const TRACKER_RE = /^(utm_[a-z0-9_]+|fbclid|gclid|dclid|gbraid|wbraid|mc_cid|mc_eid|igshid|yclid|_hsenc|_hsmi|mkt_tok|si|ref|ref_src|spm|oly_enc_id|oly_anon_id|vero_id)$/i;

$("cleanBtn").addEventListener("click", () => {
  const raw = $("txtInp").value.trim();
  try {
    const u = new URL(raw);
    let removed = 0;
    [...u.searchParams.keys()].forEach((k) => {
      if (TRACKER_RE.test(k)) {
        u.searchParams.delete(k);
        removed++;
      }
    });
    if (!removed) {
      toast("No tracking params found");
      return;
    }
    preStripUrl = raw;
    $("txtInp").value = u.toString();
    $("undoStripBtn").style.display = "inline-flex";
    drawQr();
    toast(`Stripped ${removed} tracker param(s)!`);
  } catch {
    toast("Enter a valid URL to strip trackers");
  }
});

$("undoStripBtn").addEventListener("click", () => {
  if (!preStripUrl) return;
  $("txtInp").value = preStripUrl;
  preStripUrl = "";
  $("undoStripBtn").style.display = "none";
  drawQr();
  toast("Restored original URL");
});

$("clearTxtBtn").addEventListener("click", () => {
  $("txtInp").value = "";
  $("undoStripBtn").style.display = "none";
  drawQr();
});

$("wAuth").addEventListener("change", () => {
  $("wPassRow").style.display = $("wAuth").value === "nopass" ? "none" : "flex";
  drawQr();
});

$("togglePassBtn").addEventListener("click", () => {
  const inp = $("wPass");
  const show = inp.type === "password";
  inp.type = show ? "text" : "password";
  $("togglePassBtn").textContent = show ? "Hide" : "Show";
});

$("tNowBtn").addEventListener("click", () => {
  timestampMs = Date.now();
  drawQr();
  toast("Updated timestamp");
});

$("resetTabBtn").addEventListener("click", async () => {
  if (!activeTabUrl) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTabUrl = tab?.url || "";
  }
  $("txtInp").value = activeTabUrl;
  $("undoStripBtn").style.display = "none";
  $("eccSel").value = "L";
  $("fgCol").value = "#0F172A";
  $("bgCol").value = "#FFFFFF";
  setMode("url");
  toast("Reset to active tab URL");
});

$("copyBtn").addEventListener("click", copyPng);
$("dlPngBtn").addEventListener("click", downloadPng);
$("svgBtn").addEventListener("click", () => {
  if (!lastMatrix.length) {
    toast("No valid QR to export");
    return;
  }
  const N = lastMatrix.length;
  const qz = 4;
  const sz = N + qz * 2;
  const fg = $("fgCol").value || "#0F172A";
  const bg = $("bgCol").value || "#FFFFFF";
  let rects = "";
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (lastMatrix[r][c] === 1) rects += `<rect x="${c + qz}" y="${r + qz}" width="1" height="1"/>`;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sz} ${sz}" shape-rendering="crispEdges"><rect width="${sz}" height="${sz}" fill="${bg}"/><g fill="${fg}">${rects}</g></svg>`;
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "quickmatrix-qr.svg";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("Downloaded SVG!");
});

["txtInp", "wSsid", "wPass"].forEach((id) => $(id).addEventListener("input", drawQr));
["wHidden", "tFmt", "eccSel", "fgCol", "bgCol"].forEach((id) => $(id).addEventListener("change", drawQr));
["fgCol", "bgCol"].forEach((id) => $(id).addEventListener("input", drawQr));

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTabUrl = tab?.url || "";
  $("txtInp").value = activeTabUrl;
  drawQr();
})();
