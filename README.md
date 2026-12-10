# 五年級方塊教室

12/11（五）五年級代課用的互動教學網頁，方塊世界遊戲風。

- 網址：https://laierin615.github.io/grade5-block-classroom/
- 分頁：教案總覽、國語第十課〈山中寄情〉（王維〈送別〉、韋應物〈秋夜寄丘員外〉）、數學第八單元〈整數四則運算〉。
- 進度依 115 學年度康軒版五上教學計畫第 15 週。注釋、語譯、題目、曲子與生活題數字為自編；詩文為唐詩原文。

## 檔案

- `index.html`：整個網頁（樣式與程式都在裡面）。
- `vox.js`、`vendor/three.module.min.js`：3D 方塊場景（three.js，授權見 `vendor/THREE-LICENSE.txt`）。
- `qrcode/`：封面 QR code（SVG、PNG），內容是上面的網址。

## 作品牆

國語「全班最佳句子牆」與數學「例題試做牆」在這個網址是暫時模式：在教室電腦上貼的作品只顯示在那台電腦，重新整理就不見，不會上傳到網路。可以跨裝置共享的版本在 claude.ai 上（私人網頁）。

## 本機預覽

在這個資料夾執行 `python3 -m http.server`，再開 http://localhost:8000 。直接雙擊 index.html 時，3D 場景可能因瀏覽器限制無法載入。
