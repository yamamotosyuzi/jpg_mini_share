const imageInput = document.getElementById("imageInput");
const statusDiv = document.getElementById("status");
const resultArea = document.getElementById("resultArea");
const exifText = document.getElementById("exifText");
const previewContainer = document.getElementById("previewContainer");
const copyBtn = document.getElementById("copyBtn");
const shareBtn = document.getElementById("shareBtn");

let resizedFiles = [];

imageInput.addEventListener("change", async (e) => {
  const files = Array.from(e.target.files);
  if (files.length === 0) return;

  statusDiv.textContent = "写真を処理中...";
  resultArea.classList.add("hidden");
  previewContainer.innerHTML = "";
  resizedFiles = [];

  try {
    // 1. 1枚目の写真からExif情報を取得
    const firstFile = files[0];
    const infoText = await extractExifInfo(firstFile);
    exifText.value = infoText;

    // 2. すべての写真を長辺1000pxに縮小
    for (let i = 0; i < files.length; i++) {
      statusDiv.textContent = `リサイズ処理中 (${i + 1}/${files.length}枚目)...`;
      const resizedFile = await resizeImage(files[i], 1000);
      resizedFiles.push(resizedFile);

      // プレビュー表示
      const img = document.createElement("img");
      img.src = URL.createObjectURL(resizedFile);
      previewContainer.appendChild(img);
    }

    statusDiv.textContent = `${files.length}枚の準備が完了しました！`;
    resultArea.classList.remove("hidden");
  } catch (err) {
    console.error(err);
    statusDiv.textContent = "エラーが発生しました: " + err.message;
  }
});

// Exif取得と住所変換関数
async function extractExifInfo(file) {
  // GPSと日時情報を解析
  const exif = await exifr.parse(file, { gps: true, tiff: true, exif: true });
  if (!exif) return "Exif情報が見つかりませんでした。";

  let lines = [];

  // 撮影日時
  if (exif.DateTimeOriginal) {
    const d = new Date(exif.DateTimeOriginal);
    const dateStr = `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    lines.push(`📅 日時: ${dateStr}`);
  }

  // 座標・住所・標高
  if (exif.latitude && exif.longitude) {
    const lat = exif.latitude.toFixed(6);
    const lon = exif.longitude.toFixed(6);
    lines.push(`📍 座標: ${lat}, ${lon}`);

    // 国土地理院の逆ジオコーディングAPIで住所取得（日本国内向け・無料）
    try {
      const res = await fetch(`https://gsi.go.jp{lat}&lon=${lon}`);
      const data = await res.json();
      if (data.results && data.results.lv01Nm) {
        // 都道府県コード変換は省略し、市区町村名＋町字名を表示
        lines.push(`🏠 住所: ${data.results.lv01Nm}`);
      }
    } catch (e) {
      console.warn("住所の取得に失敗しました", e);
    }
  }

  if (exif.GPSAltitude !== undefined) {
    lines.push(`⛰️ 標高: 約${Math.round(exif.GPSAltitude)}m`);
  }

  return lines.length > 0
    ? lines.join("\n")
    : "日時や位置情報のExifが含まれていません。";
}

// 長辺指定リサイズ関数
function resizeImage(file, maxSide) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let width = img.width;
      let height = img.height;

      // 長辺がmaxSideより大きい場合のみ縮小計算
      if (width > maxSide || height > maxSide) {
        if (width > height) {
          height = Math.round((height * maxSide) / width);
          width = maxSide;
        } else {
          width = Math.round((width * maxSide) / height);
          height = maxSide;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);

      // JPEG形式で書き出し（品質0.85）
      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error("画像の変換に失敗しました"));
          const newFileName =
            file.name.replace(/\.[^/.]+$/, "") + "_resized.jpg";
          const newFile = new File([blob], newFileName, { type: "image/jpeg" });
          resolve(newFile);
        },
        "image/jpeg",
        0.85,
      );
    };
    img.onerror = () => reject(new Error("画像の読み込みに失敗しました"));
    img.src = URL.createObjectURL(file);
  });
}

// テキストコピーボタン（Instagramなどテキスト共有非対応SNS用）
copyBtn.addEventListener("click", async () => {
  await navigator.clipboard.writeText(exifText.value);
  const originalText = copyBtn.textContent;
  copyBtn.textContent = "コピーしました！";
  setTimeout(() => (copyBtn.textContent = originalText), 2000);
});

// OS標準の共有シート呼び出し
shareBtn.addEventListener("click", async () => {
  if (!navigator.canShare) {
    alert("お使いのブラウザは共有機能に対応していません。");
    return;
  }

  const shareData = {
    text: exifText.value,
    files: resizedFiles,
  };

  if (navigator.canShare(shareData)) {
    try {
      await navigator.share(shareData);
    } catch (err) {
      if (err.name !== "AbortError") {
        alert("共有に失敗しました: " + err.message);
      }
    }
  } else {
    alert("このファイル形式や枚数の共有に対応していません。");
  }
});
