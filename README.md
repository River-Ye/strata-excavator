# STRATA 挖土機模擬器

**[直接在瀏覽器遊玩](https://strata.riverye.com/)**　支援手機、平板與電腦。點一下工地即可啟用音效，從問號或暫停選單查看操作說明。

用觸控雙搖桿或鍵盤滑鼠駕駛履帶式挖土機，在自由工地練習挖土與回填，或挑戰砂石車裝載、開挖地基和土地整平。遊戲支援簡易與擬真操控，可切換第三人稱、駕駛艙和俯視視角。

![STRATA 第三人稱實機畫面，履帶式挖土機在砂石車旁挖土](public/gameplay.png)

[三關施工攻略](https://strata.riverye.com/guide.html)整理了裝車角度、開挖順序、整地技巧和各裝置的按鍵對照。遊戲中的工地選單、暫停選單與完工畫面也能開啟攻略。看完請切回原分頁繼續玩。

## 手機與平板

直向、橫向都能玩。左搖桿上下行走、左右轉向，旁邊的「左轉／右轉」讓上車體迴轉。右搖桿控制機臂，搭配「收斗／翻斗」作業。單指拖曳工地環視，兩指開合縮放，按「歸位」重設鏡頭。「精修」會切換慢速操作。

第一次可選「砂石車裝載」和簡易操控。按住黃色挖土鈕直到鏟斗抬高，放開後按住「左轉」到約 52°。看到「已對準車斗」再按住卸土鈕。轉回土堆重複操作，裝滿 4.80 m³ 並等土方穩定即可完工。切到擬真操控時，右搖桿上下控制大臂，左右控制小臂。

## 在本機遊玩

使用 Node.js 24 和支援 WebGL 2 的桌面瀏覽器。

```bash
git clone https://github.com/River-Ye/strata-excavator.git
cd strata-excavator
npm ci
npm run dev
```

開啟終端機顯示的本機網址。選擇「砂石車裝載」後，按住空白鍵挖土，等機臂抬高後放開。按 Q 迴轉到「已對準車斗」，再按住空白鍵卸土。按 H 查看完整操作。

遊戲所需的模型、材質、音效和字型都隨專案提供。素材與第三方套件的授權資訊見 [CREDITS.txt](public/CREDITS.txt)。

## 使用 Docker 遊玩

安裝 Docker 和 Docker Compose 後，在專案根目錄執行下列指令。第一次建置需要連網下載映像檔和套件，主機不必安裝 Node.js。

```bash
docker compose up -d --build --wait
```

服務只接受本機連線。啟動後開啟 [http://127.0.0.1:8080/](http://127.0.0.1:8080/)。若 8080 已被占用，可改用 `STRATA_PORT=18080 docker compose up -d --build --wait`，再開啟 [http://127.0.0.1:18080/](http://127.0.0.1:18080/)。

更新程式碼後，重新執行相同的啟動指令。結束時執行 `docker compose down`。進度保存在瀏覽器，移除容器不會刪除存檔。切換網址或連接埠前，請先在「存檔管理」匯出備份。

## 工地音效

點一下工地或按操作鍵後開始播放。右上角喇叭或 B 可靜音和恢復音量，遊戲設定的「影音」頁可調整音效音量，預設為 65%。開啟選單、切換分頁或視窗失去焦點時會淡出。回到遊戲後若瀏覽器暫停音訊，點一下畫面即可。音量與靜音保存在瀏覽器的 localStorage，獨立於工地進度。載入 1.0 版進度或匯入遊戲備份都不會改變本機音量。

public/audio/ 內含六個單聲道 PCM WAV 檔，部署時須保留相對路徑，建議使用 audio/wav。引擎依操作負荷改變轉速，履帶和液壓依實際移動混音，鏟斗依土量變化發聲。車斗只在確實接到土時發出撞擊聲。駕駛艙有隔音效果，俯視時降低整體音量。無法啟用 Web Audio 時仍可遊玩。

## 開發

在含有 package.json 的資料夾執行。已驗證 Node.js 24.18.0 和 npm 11.16.0，初次安裝開發套件需連網。

```bash
npm ci
npm run check
npm run dev
```

開發伺服器只監聽本機，網址依終端輸出為準。正式版使用本機啟動器或將 dist 裡的內容放在靜態網站。使用 http 或 https，讓貼圖、字型和模組都能正常載入。

## 攻略與廣告

一般 AdSense 展示廣告只放在正式站的 [施工攻略](https://strata.riverye.com/guide.html)。遊戲內使用獨立的 [H5 Games Ads](https://developers.google.com/ad-placement/docs/placement-types)，預設關閉。[隱私權說明](https://strata.riverye.com/privacy.html)、嵌入頁面、本機開發與 Docker 不會請求廣告。若自行部署，請移除或改用自己的 `public/ads.txt`，並更新網頁的正式網址與網站地圖。

- 玩家按下暫停、Esc 或 P 時才有 `pause` 廣告機會。關閉後仍停在暫停選單。
- 完工先顯示結果並儲存進度。按「下一個任務」進入尚未完成的工地時才有 `next` 廣告機會。繼續施工、重新挑戰與一般切換工地都不會叫出廣告。
- 前景遊玩滿 45 秒才開始，播放後至少再玩 180 秒。廣告顯示時凍結模擬、暫停操控並靜音。未就緒、無廣告、被阻擋或瀏覽器進入全螢幕時直接略過。

### 啟用與停用遊戲廣告

1. 取得 [Google H5 Games Ads 核准](https://developers.google.com/ad-placement/docs/signup)。一般 AdSense 內容廣告核准不代表遊戲廣告也已核准。
2. 在 AdSense 自動廣告中將 `https://strata.riverye.com/` 設為[僅排除此網頁](https://support.google.com/adsense/answer/9262311?hl=zh-Hant)，等設定生效。核對同意管理訊息涵蓋此站。程式只在這個精確路徑、頂層視窗載入 H5 程式。
3. 在原始 GitHub 儲存庫的 Settings → Secrets and variables → Actions → Variables 將 `STRATA_H5_GAMES` 設為 `approved`，再於 `main` 手動執行 Pages 工作流程或推送新版。如需強制停用，將變數改為 `disabled` 再部署。網址參數不能開啟廣告。

### 追蹤本次 H5 申請

原始儲存庫的 [H5 審核排程](https://github.com/River-Ye/strata-excavator/actions/workflows/h5-watch.yml) 由 GitHub 託管的 Linux 執行器在 2026/12/29 至 2027/01/11 每日台灣時間 21:39 查詢一次，實際執行時間受排隊影響。僅在原儲存庫 `main` 執行，開始日前手動執行只會檢查連線。排程結束時只停用本項工作流程。

- Google Apps Script 使用 Gmail v1 和 AdSense v2 唯讀權限，檢查申請後的 Google 通知及本網域 H5 插頁曝光。只傳回狀態，金鑰錯誤或逾期即停止讀取。發布腳本前需將 `Code.gs` 的 `__KEY_SHA256__` 替換為隨機 64 位小寫十六進位金鑰的 SHA-256 摘要。網址與原金鑰分別保存在 Actions secrets `STRATA_H5_ENDPOINT` 與 `STRATA_H5_KEY`，不要把實值放進儲存庫。
- 通知需能核實寄件人、郵件驗證結果、遊戲網域或發布商 ID，以及明確的核准語句。未知格式、轉寄或互相矛盾的通知須人工確認。只在明確核准後建立 `automation/h5/approved.txt` 並手動觸發 Pages 工作流程。此檔讓往後的 main 部署延續啟用狀態，非空的 `STRATA_H5_GAMES` 變數優先。日後如要撤回，設 `disabled` 並重跑 Pages。
- `deployed` 表示線上程式已啟用，`served` 才表示報表出現對應的插頁曝光。曝光資料可能延遲。驗證不會點擊廣告或製造測試曝光。追蹤期限結束後可封存 Apps Script 網頁應用程式，撤銷授權並刪除兩個排程密鑰，不影響已部署的遊戲。

本機可執行 `node --test automation/h5/*.test.mjs` 測試通知判定、放送歸屬、期限及部署條件。

在本機執行 `npm run build` 和 `npx playwright install --only-shell chromium` 後，以 `npm run test:guide` 驗證正式站、封鎖廣告、嵌入與本機情境。另執行 `npm run test:game-ads` 檢查暫停、靜音、廣告關閉和無廣告的操作。測試會在離線環境中模擬廣告程式，不會產生真實廣告曝光。請勿點擊自己的廣告來測試。

## GitHub Actions 與 Pages

每次推送任一分支或建立、更新 PR 時，[CI 工作流程](.github/workflows/pages.yml) 會自動執行下列檢查。可在 [Actions](https://github.com/River-Ye/strata-excavator/actions/workflows/pages.yml) 查看結果或手動重跑。

1. 使用鎖定的套件版本執行 Prettier、Oxlint、TypeScript、單元測試與 Vite 正式建置。
2. 用 Docker Compose 啟動遊戲，比對首頁與引擎音效，確認無法透過網站讀取原始碼。
3. 讓兩個獨立的 Chromium 工作分別用桌機鍵盤滑鼠和手機觸控模擬，操作同一份 `dist/`，完成砂石車裝載並重新載入確認進度。第三個工作獨立執行攻略頁與遊戲廣告離線測試。通關失敗時可下載當次的畫面截圖。

推送到 `main` 或手動執行 `main` 的工作流程，全部檢查通過後才會自動發布到 [strata.riverye.com](https://strata.riverye.com/)。發布前會再次核對 `main` 的最新提交，避免較早的流程蓋過新版。其他分支、PR 或測試未通過時，都不會更新正式站。

線上版與本機版分別保存進度。要接續原本的工地，請在本機版的「存檔管理」匯出備份，再到線上版匯入。

## macOS 打包

在已安裝 Xcode Command Line Tools 的 Mac 編譯 Apple Silicon 版本。先執行 npm run build，接著執行下列命令。目的路徑須尚未存在。

```bash
bash mac/package.sh "STRATA 挖土機模擬器.app"
```

mac/Launcher.m 使用 Cocoa 建立本機視窗，在 127.0.0.1 的 47835 連接埠提供打包好的資源。關閉視窗即停止本機服務。產物採本機 ad hoc 簽章，沒有 Apple 公證。若要另行散布，請自行處理簽章與公證。

## 測試

安裝套件後，在專案根目錄執行以下指令。第二行會自行啟動並關閉本機預覽伺服器，預設使用已安裝的 Google Chrome，測試存檔與日常使用的瀏覽器分開。

```bash
npm run check
npm run test:e2e
```

| 指令 | 檢查項目 |
| --- | --- |
| `npm run check` | 依序執行格式、靜態分析、測試及建置 |
| `npm run format:check` | 檢查 Prettier 格式。需要自動整理時執行 `npm run format` |
| `npm run lint` | 以 Oxlint 檢查遊戲、測試和瀏覽器腳本，警告也會使檢查失敗 |
| `npm test` | 檢查測試型別，驗證土量守恆、對準提示、三項任務、存檔、音效、觸控和網站資訊，輸出單元測試載入模組的覆蓋率 |
| `npm run build` | 檢查遊戲 TypeScript，再以相對路徑建置 `dist/` |
| `npm run test:e2e -- desktop` | 只跑桌機通關流程，包含調整解析度和長按中切換鏡頭 |
| `npm run test:e2e -- phone` | 只跑手機觸控通關流程，包含轉向橫螢幕、設定捲動和精修模式 |

若要重現 CI 的軟體繪圖環境，執行 `npx playwright install --only-shell chromium`，再執行 `RENDERER=software OUT=qa npm run test:e2e`。可使用 `GAME=http://127.0.0.1:8080/ npm run test:e2e` 在本機 Chrome 測試已啟動的 Docker 版。

### 進階操作、音效與效能檢查

以下是可單獨執行的 Chrome 測試。建置完成後，第一個終端在專案根目錄執行下列命令，測試伺服器只監聽本機。

```bash
node checks/bench-host.mjs
```

另一個終端在相同目錄執行下列命令。使用隔離的測試環境，截圖及範例存檔位於 qa。第二行量測瀏覽器中的音效輸出，第三行使用觸控模擬驗證手機和平板，第四行的效能測試約四分半鐘，指標輸出至第一個終端。完成後在第一個終端按 Control-C 停止測試伺服器。

```bash
npm run check:chrome
npm run check:audio
npm run check:touch
node checks/bench-chrome.mjs
```

測試伺服器以 /strata/ 提供實際遊戲，根路徑為四段畫質循環測試頁。瀏覽器測試可透過 GAME 環境變數覆寫遊戲網址、OUT 指定輸出目錄。測試工具只用於開發，不屬於網站部署檔案。

## 目錄與資料流

| 路徑 | 職責 |
| --- | --- |
| src/main.ts | 啟動、按鍵與滑鼠事件、固定每秒 60 次模擬更新、暫停與儲存 |
| src/touch.ts、src/touch.css | 雙搖桿、多點觸控手勢、橫直向配置 |
| src/sound.ts | 音效混音、鏡頭方位和裝置音量偏好 |
| src/sim.ts | 雙連桿反向運動學、關節限制、25 公分地形網格、挖土與卸土、完工判定 |
| src/save.ts | 存檔版本、欄位檢查、IndexedDB 與匯入／匯出 |
| src/scene.ts | 3D 鏡頭、陰影、可變地表、土壤混合材質、履帶壓痕與揚塵 |
| src/machine.ts、src/truck.ts | 程序化機械模型、液壓關節、車斗與駕駛艙 |
| src/world*.ts | 天空、山景、植被與工地設施 |
| src/ui.ts、src/style.css | 繁體中文介面、按鍵說明、小地圖與操作面板 |
| public/CREDITS.txt | 第三方素材和執行時套件的授權及來源 |

模擬資料使用公尺、立方公尺與弧度。地形、斗內、空中及車斗共同決定土方總量。鏡頭、畫質和視覺粒子不影響施工進度。若調整地形尺寸或存檔欄位，請先更新讀取驗證與相容性測試。

## 操作

自由模式開始後，按 H 看操作說明。按 M 切換簡易和擬真，C 切換鏡頭，V 讓鏡頭歸位，Esc 暫停。簡易模式下按住空白鍵完成一次挖掘或卸土，放開後才能再次發動。Q／E 左右迴轉，Shift 降低操作速度。匯入備份會整批覆蓋四個場地與設定，建議先匯出原進度。
