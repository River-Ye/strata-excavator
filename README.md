# STRATA 挖土機模擬器

**[直接在瀏覽器遊玩](https://river-ye.github.io/strata-excavator/)**　建議使用支援 WebGL 2 的電腦和鍵盤滑鼠。點一下工地即可啟用音效，按 `H` 查看操作說明。

用鍵盤和滑鼠駕駛履帶式挖土機，在自由工地練習挖土與回填，或挑戰砂石車裝載、開挖地基和土地整平。遊戲支援簡易與擬真操控，可切換第三人稱、駕駛艙和俯視視角。

![STRATA 第三人稱實機畫面，履帶式挖土機在砂石車旁挖土](docs/gameplay.png)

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

## 工地音效

點一下工地或按操作鍵後開始播放。右上角喇叭或 B 可靜音和恢復音量，遊戲設定的「影音」頁可調整音效音量，預設為 65%。開啟選單、切換分頁或視窗失去焦點時會淡出。回到遊戲後若瀏覽器暫停音訊，點一下畫面即可。音量與靜音保存在瀏覽器的 localStorage，獨立於工地進度。載入 1.0 版進度或匯入遊戲備份都不會改變本機音量。

public/audio/ 內含六個單聲道 PCM WAV 檔，部署時須保留相對路徑，建議使用 audio/wav。引擎依操作負荷改變轉速，履帶和液壓依實際移動混音，鏟斗依土量變化發聲。車斗只在確實接到土時發出撞擊聲。駕駛艙有隔音效果，俯視時降低整體音量。無法啟用 Web Audio 時仍可遊玩。

## 開發

在含有 package.json 的資料夾執行。已驗證 Node.js 24.18.0 和 npm 11.16.0，初次安裝開發套件需連網。

```bash
npm ci
npm test
npm run build
npm run dev
```

開發伺服器只監聽本機，網址依終端輸出為準。正式版使用本機啟動器或將 dist 裡的內容放在靜態網站。使用 http 或 https，讓貼圖、字型和模組都能正常載入。

## GitHub Pages

每次推送至 `main`，[發布流程](.github/workflows/pages.yml) 會執行測試與建置，成功後只發布 `dist/`。線上版與本機版分別保存進度。要接續原本的工地，請在本機版的「存檔管理」匯出備份，再到線上版匯入。

## macOS 打包

在已安裝 Xcode Command Line Tools 的 Mac 編譯 Apple Silicon 版本。先執行 npm run build，接著執行下列命令。目的路徑須尚未存在。

```bash
bash mac/package.sh "STRATA 挖土機模擬器.app"
```

mac/Launcher.m 使用 Cocoa 建立本機視窗，在 127.0.0.1 的 47835 連接埠提供打包好的資源。關閉視窗即停止本機服務。產物採本機 ad hoc 簽章，沒有 Apple 公證。若要另行散布，請自行處理簽章與公證。

## 測試

- npm test 驗證挖掘、土量守恆、碰撞、切換限位、三項任務通關和存檔相容性。所有模擬測試以固定時間步進。
- npm run build 先檢查 TypeScript，再輸出使用相對資源路徑的 dist。
- 瀏覽器測試需要本機安裝 Google Chrome。建置完成後，第一個終端在專案根目錄執行下列命令，測試伺服器只監聽本機。

```bash
node checks/bench-host.mjs
```

另一個終端在相同目錄執行下列命令。使用隔離的測試環境，截圖及範例存檔位於 qa。第二行量測瀏覽器中的音效輸出，第三行的效能測試約四分半鐘，指標輸出至第一個終端。完成後在第一個終端按 Control-C 停止測試伺服器。

```bash
npm run check:chrome
npm run check:audio
node checks/bench-chrome.mjs
```

測試伺服器以 /strata/ 提供實際遊戲，根路徑為四段畫質循環測試頁。瀏覽器測試可透過 GAME 環境變數覆寫遊戲網址、OUT 指定輸出目錄。測試工具只用於開發，不屬於網站部署檔案。

## 目錄與資料流

| 路徑 | 職責 |
| --- | --- |
| src/main.ts | 啟動、按鍵與滑鼠事件、固定每秒 60 次模擬更新、暫停與儲存 |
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
