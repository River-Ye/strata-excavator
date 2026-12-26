import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BookOpen,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ChevronUp,
  RotateCw,
  Crosshair,
  Gauge,
  Container,
  Gamepad2,
  HardHat,
  Layers,
  Maximize,
  Minimize,
  Mouse,
  MoveVertical,
  Mountain,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Save,
  Settings2,
  SlidersHorizontal,
  Truck,
  Volume2,
  VolumeX,
  X,
  createElement,
  type IconNode,
} from 'lucide'
import { nextMission } from './gameAds'
import { type Settings, presets } from './save'
import { type Site, TX, TZ, TRUCK, CAP, clamp } from './sim'
export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const icon = (node: IconNode, n = 19) =>
  createElement(node, { width: n, height: n, 'stroke-width': 1.8, 'aria-hidden': 'true' }).outerHTML
const key = (k: string) => '<kbd>' + k + '</kbd>'
const symbol = (id: string, tip: string, node: IconNode) =>
  '<button id="' + id + '" title="' + tip + '" aria-label="' + tip + '">' + icon(node, 20) + '</button>'
export const views = ['第三人稱', '駕駛艙', '高空俯視'],
  modes = ['自由模式', '砂石車裝載', '開挖地基', '土地整平'],
  quality = ['低', '中', '高', '極致']
const glyphs = [Mountain, Truck, Container, Layers]
const hints = [
  '自由探索工地，練習挖土、搬運和回填。',
  '把泥土倒入砂石車，裝滿 4.80 m³。',
  '將標記範圍挖至地下 0.70 m。',
  '削平高處、填補低處，整平至 0.00 m。',
]
const brand =
  '<svg viewBox="0 0 42 36" width="38" height="33" fill="currentColor"><path d="M13 2h28l-5 8H8zm-6 12h28l-5 8H2zm-1 12h23l-5 8H1z"/></svg><b>STRATA</b>'
const guideLink = `<a class="fieldGuide" href="./guide.html" target="_blank" rel="noopener" title="在新分頁開啟三關施工攻略">${icon(BookOpen, 17)}施工攻略 ↗</a>`
const bucket =
  '<svg viewBox="0 0 28 24" width="23" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m5 5 10 4 3-5 4 1-1 10 5 3-11 3C7 22 3 16 5 5Z"/><path d="m9 7 4-6 7 2-3 5M8 11l2 5 3 1"/></svg>'
function touchControls() {
  const stick = (id: string, title: string) =>
    '<button class="stick" id="' +
    id +
    '" aria-label="' +
    title +
    '搖桿">' +
    [ChevronUp, ChevronRight, ChevronDown, ChevronLeft].map((a) => icon(a, 19)).join('') +
    '<span>' +
    title +
    '</span></button>'
  return `
    <section id="touchControls" aria-label="觸控操作">
      <div class="pad travel">
        <div class="pair">
          <button id="touchLeft" aria-label="往左迴轉">${icon(RotateCcw, 16)}左轉</button>
          <button id="touchRight" aria-label="往右迴轉">右轉${icon(RotateCw, 16)}</button>
        </div>
        ${stick('travelStick', '行走')}
      </div>
      <div class="pad boom">
        <div class="pair">
          <button id="touchCurl">收斗</button>
          <button id="touchDump">翻斗</button>
        </div>
        ${stick('armStick', '機臂')}
      </div>
      <div class="touchActions">
        <button id="touchSlow" aria-pressed="false" aria-label="切換慢速精修">${icon(Gauge)}精修</button>
        <button id="touchAssist" aria-label="長按輔助挖掘或卸土">${bucket}<span>按住挖土</span></button>
        <div id="touchManual" hidden><b>擬真</b><span>↕ 大臂　↔ 小臂</span></div>
        <button id="touchReset" aria-label="鏡頭歸位">${icon(Crosshair)}歸位</button>
      </div>
    </section>`
}
export function setup() {
  document.body.insertAdjacentHTML(
    'beforeend',
    `
 <div class="shade"></div>
 <header>
  <div class="group brand"><div class="word">${brand}</div><i></i><button id="jobs" title="選擇工地與任務"><span id="mode"></span>${icon(ChevronDown, 16)}</button>${guideLink}</div>
  <div class="navigation">
   <div class="group choices"><button id="camera" title="切換視角（C）">${icon(Camera)}<span id="view"></span>${key('C')}</button><i></i><button id="control" title="切換操控（M）">${icon(Gamepad2)}<span id="controlLabel"></span>${key('M')}</button></div>
   <div class="group tools">${symbol('sound', '靜音（B）', Volume2)}${symbol('help', '操作說明（H）', CircleHelp)}${symbol('options', '遊戲設定與存檔', Settings2)}${symbol('pause', '暫停（Esc）', Pause)}</div>
  </div>
 </header>
 <div id="mission" class="glass" hidden></div>
 <div class="compass"><canvas id="bearing" width="600" height="100"></canvas></div>
 <aside id="bucket" class="glass">
  <div class="bucketTitle">${bucket} 鏟斗載量 <strong id="percent"></strong></div>
  <div class="quantity"><b id="amount"></b> <span>/ 1.20</span> m³</div>
  <div class="bar"><div id="filled"></div></div>
  <div class="values"><span>${icon(MoveVertical, 16)}斗齒離地 <b id="lift"></b></span><span>${icon(Orbit, 16)}迴轉 <b id="swing"></b></span></div>
 </aside>
 <section id="mapBox" title="工地俯視圖"><canvas width="380" height="380" id="radar"></canvas><span>N</span></section>
 <div id="keys"></div>
 ${touchControls()}
 <div id="notice" role="status" aria-live="polite"></div>
 <div id="taskTip"></div>
 <dialog id="panel"></dialog>
 <input hidden type="file" id="loadFile" accept=".json,.strata,application/json">
 `
  )
}
export function setSoundIcon(level: number) {
  const button = $('sound')
  button.title = level ? '靜音（B）・音量 ' + level + '%' : '開啟音效（B）'
  button.setAttribute('aria-label', button.title)
  button.setAttribute('aria-keyshortcuts', 'B')
  button.classList.toggle('muted', !level)
  button.innerHTML = icon(level ? Volume2 : VolumeX, 20)
}
export function setLabels(id: number, cfg: Settings) {
  $('touchAssist').hidden = cfg.manual
  $('touchManual').hidden = !cfg.manual
  $('mode').textContent = modes[id]
  $('view').textContent = views[cfg.view]
  $('controlLabel').textContent = cfg.manual ? '擬真操控' : '簡易操控'
  const help = cfg.manual
    ? [
        ['I K', '大臂'],
        ['J L', '小臂'],
        ['U O', '鏟斗'],
      ]
    : [
        ['拖曳', '機臂'],
        ['R F', '鏟斗'],
        ['空白鍵', '輔助挖卸'],
      ]
  $('keys').innerHTML = [['W A S D', '行走'], ['Q E', '迴轉'], ...help]
    .map(
      ([k, t]) =>
        '<div>' +
        (k === '拖曳' ? icon(Mouse, 19) + k : k.split(' ').map(key).join('')) +
        '<span>' +
        t +
        '</span></div>'
    )
    .join('')
  $('keys').hidden = !cfg.hints
  $('mapBox').hidden = !cfg.hints
  $('mission').hidden = !id
  $('mission').innerHTML =
    '<div class="flex">' +
    icon(glyphs[id]) +
    '<b>' +
    modes[id] +
    '</b><strong id="progress"></strong></div><div class="bar"><div id="taskBar"></div></div><p id="target"></p>'
}
let messageTimer = 0
export function notify(message: string, ms = 2300) {
  clearTimeout(messageTimer)
  $('notice').textContent = message
  messageTimer = window.setTimeout(() => {
    $('notice').textContent = ''
  }, ms)
}
const rad = Math.PI / 180
export function hud(s: Site, cfg: Settings) {
  const m = s.m,
    t = s.tip,
    ratio = m.load / CAP
  const assistLabel = $('touchAssist').querySelector('span')!
  const operation = s.assist ? '按住挖卸' : m.load > 0.005 ? '按住卸土' : '按住挖土'
  if (assistLabel.textContent !== operation) assistLabel.textContent = operation
  $('percent').textContent = Math.round(ratio * 100) + '%'
  $('amount').textContent = m.load.toFixed(2)
  $('lift').textContent = (t.y - s.at(t.x, t.z)).toFixed(2) + ' m'
  $('swing').textContent = Math.round(m.swing / rad) + '°'
  $('filled').style.width = ratio * 100 + '%'
  if (s.id) {
    $('progress').textContent = m.done ? '已完成' : Math.floor(s.progress * 100) + '%'
    $('taskBar').style.width = s.progress * 100 + '%'
    $('target').textContent =
      s.id === 1
        ? '裝載量 ' + m.truck.toFixed(2) + ' / ' + TRUCK.toFixed(2) + ' m³'
        : (s.id === 2 ? '坑底 −0.70 m' : '整平 0.00 m') + '　橘挖・藍填・綠合格'
  }
  $('taskTip').textContent = s.blocked
    ? '遇到阻擋，請先抬高機臂'
    : s.assist ||
      (s.id === 1 && m.load > 0.005 && s.aimedAtTruck(cfg.manual)
        ? '已對準車斗'
        : s.progress >= 0.99999 && !m.done
          ? '等待土方穩定…'
          : '')
  if (cfg.hints) radar(s)
  const ct = $<HTMLCanvasElement>('bearing').getContext('2d')!
  ct.clearRect(0, 0, 600, 100)
  ct.save()
  ct.scale(2, 2)
  ct.textAlign = 'center'
  ct.fillStyle = 'white'
  const heading = (90 - s.angle / rad + 720) % 360
  for (let i = Math.ceil((heading - 57) / 5) * 5; i <= heading + 57; i += 5) {
    const x = 150 + (i - heading) * 2.72,
      cardinal = i % 45 === 0
    ct.globalAlpha = clamp((150 - Math.abs(x - 150)) / 40, 0, 1)
    ct.fillRect(x, 23, cardinal ? 1.7 : 1, cardinal ? 9 : 5)
    if (cardinal) {
      ct.font = 'bold 13px Barlow, sans-serif'
      ct.fillText(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][(i / 45 + 8) % 8], x, 17)
    }
  }
  ct.restore()
  ct.fillStyle = '#ffc02d'
  ct.beginPath()
  ct.moveTo(300, 65)
  ct.lineTo(310, 79)
  ct.lineTo(290, 79)
  ct.fill()
}
function radar(s: Site) {
  const c = $<HTMLCanvasElement>('radar').getContext('2d')!
  const m = s.m
  c.save()
  c.scale(2, 2)
  c.clearRect(0, 0, 190, 190)
  c.translate(95, 95)
  c.fillStyle = '#202626'
  c.beginPath()
  c.arc(0, 0, 94, 0, Math.PI * 2)
  c.fill()
  c.save()
  c.beginPath()
  c.arc(0, 0, 87, 0, 2 * Math.PI)
  c.clip()
  c.fillStyle = '#3f4036'
  c.fillRect(-90, -90, 180, 180)
  c.translate(-m.x * 5, -m.z * 5)
  c.scale(5, 5)
  c.strokeStyle = '#1b2424'
  c.lineWidth = 1
  c.strokeRect(-15, -15, 30, 30)
  for (let a = -20; a < 20; a += 0.5)
    for (let b = -20; b < 20; b += 0.5) {
      const h = s.at(a, b)
      if (Math.abs(h) < 0.08) continue
      c.fillStyle = h > 0 ? '#b69762' : '#000'
      c.globalAlpha = 0.2 + Math.min(0.5, Math.abs(h) / 4)
      c.fillRect(a, b, 0.55, 0.55)
    }
  c.globalAlpha = 1
  c.strokeStyle = '#ffffff24'
  c.lineWidth = 0.1
  for (let i = -20; i <= 20; i += 5) {
    c.beginPath()
    c.moveTo(i, -20)
    c.lineTo(i, 20)
    c.moveTo(-20, i)
    c.lineTo(20, i)
    c.stroke()
  }
  if (s.id > 1) {
    c.strokeStyle = '#53dfc8'
    c.lineWidth = 0.24
    c.strokeRect(4, -1.5, 2.5, 3)
  }
  c.fillStyle = '#bfc6c6'
  c.fillRect(TX - 2.45, TZ - 1.25, 4.95, 2.5)
  c.fillStyle = '#202724'
  c.fillRect(TX - 2.15, TZ - 1, 4.3, 2)
  c.fillStyle = '#f5f3ed'
  c.fillRect(TX + 2.65, TZ - 1.35, 2, 2.7)
  c.restore()
  c.strokeStyle = '#ffca49ac'
  c.lineWidth = 1
  c.beginPath()
  c.arc(0, 0, 38, 0, 2 * Math.PI)
  c.setLineDash([3, 4])
  c.stroke()
  c.setLineDash([])
  c.save()
  c.rotate(-m.yaw)
  c.fillStyle = '#171b1b'
  c.fillRect(-12, -9, 24, 18)
  c.fillStyle = '#727776'
  for (const z of [-8, 4]) c.fillRect(-11, z, 22, 4)
  c.restore()
  c.save()
  c.rotate(-s.angle)
  c.fillStyle = '#ffc437'
  c.fillRect(-9, -6, 15, 12)
  c.fillRect(1, -1.6, s.pin.r * 5, 3.2)
  c.fillRect(s.pin.r * 5 - 1, -3.8, 5, 7.6)
  c.fillStyle = '#222'
  c.fillRect(0, 1, 5, 4)
  c.restore()
  for (let i = 0; i < 60; i++) {
    c.rotate(Math.PI / 30)
    c.fillStyle = i % 5 ? '#75817b' : '#fff'
    c.fillRect(-0.6, -92, 1.2, i % 5 ? 2 : 4)
  }
  c.restore()
}
export type Page = 'jobs' | 'pause' | 'settings' | 'files' | 'help' | 'reset' | 'restore' | 'win'
const button = (id: string, title: string, node: IconNode, sub = '') =>
  '<button class="row" data-action="' +
  id +
  '">' +
  icon(node, 22) +
  '<div>' +
  title +
  (sub ? '<small>' + sub + '</small>' : '') +
  '</div>' +
  icon(ChevronRight, 16) +
  '</button>'
// Update the existing controls so a range drag, keyboard focus and mobile scroll
// position all survive a quality change.
export function syncGraphics(cfg: Settings) {
  const custom = Object.entries(presets[cfg.quality]).some(([k, v]) => cfg[k as keyof Settings] !== v)
  $('qualityTitle').textContent = custom ? '畫質預設・已自訂' : '畫質預設'
  document.querySelectorAll('.presets button').forEach((button, i) => {
    const active = !custom && i === cfg.quality
    button.classList.toggle('selected', active)
    button.setAttribute('aria-pressed', String(active))
  })
  $<HTMLInputElement>('resolution').value = String(cfg.scale)
  $('scale').textContent = cfg.scale + '%'
  for (const key of ['shadow', 'reflection', 'particles'] as const) {
    document.querySelector<HTMLSelectElement>(`select[data-opt="${key}"]`)!.value = String(cfg[key])
  }
  $<HTMLInputElement>('hints').checked = cfg.hints
}

export function contents(page: Page, sites: Site[], id: number, saved: string, restoreTime = '') {
  const heading = {
    jobs: '選擇工地',
    pause: '遊戲暫停',
    settings: '遊戲設定',
    files: '存檔管理',
    help: '操作說明',
    reset: '重設目前工地？',
    restore: '匯入備份？',
    win: '施工完成',
  }
  const top =
    '<div class="dialogTitle"><h2>' +
    heading[page] +
    '</h2><button class="close" data-action="close" aria-label="關閉">' +
    icon(X, 21) +
    '</button></div>'
  const tab = (n: string, t: string) =>
    '<button data-action="' + n + '" class="' + (page === n ? 'selected' : '') + '">' + t + '</button>'
  const tabs = '<nav>' + tab('settings', '影音') + tab('files', '存檔') + tab('help', '操作') + '</nav>'
  const primary = (a: string, t: string) =>
    '<button class="primary" data-action="' + a + '">' + t + '</button>'
  if (page === 'jobs')
    return (
      top +
      '<p>自由工地與三項施工任務會分開保存進度。</p>' +
      modes
        .map((title, i) =>
          button(
            'site' + i,
            title + (id === i ? '　<em>目前工地</em>' : sites[i].m.done ? '　<em>已完成</em>' : ''),
            glyphs[i],
            hints[i]
          )
        )
        .join('') +
      guideLink
    )
  if (page === 'win') {
    const next = nextMission(
      id,
      sites.map((s) => s.m.done)
    )
    return (
      top +
      '<p>' +
      modes[id] +
      '已達到施工要求。你可以留在目前工地繼續操作。</p>' +
      (next ? button('next', '下一個任務', glyphs[next], modes[next]) : '') +
      button('jobs', '選擇其他工地', HardHat) +
      button('reset', '重新挑戰', RotateCcw) +
      primary('close', '繼續操作') +
      guideLink
    )
  }
  if (page === 'reset')
    return (
      top +
      '<p>將清除「' +
      modes[id] +
      '」的地形與進度。其他工地和設定會保留。</p>' +
      primary('restart', '確認重設') +
      button('close', '取消', ChevronLeft)
    )
  if (page === 'restore')
    return (
      top +
      '<p>備份時間為 ' +
      restoreTime +
      '。匯入會取代四個工地、任務進度、畫質及操控設定。</p>' +
      button('export', '先匯出現有進度', ArrowUpFromLine) +
      primary('commit', '確認匯入並覆寫') +
      button('files', '取消', ChevronLeft)
    )
  if (page === 'pause')
    return (
      top +
      button('close', '繼續遊戲', Play, modes[id]) +
      button('jobs', '切換工地', HardHat) +
      (document.body.classList.contains('touch') ? button('help', '觸控說明', CircleHelp) : '') +
      button('settings', '遊戲設定', SlidersHorizontal) +
      button('files', '存檔管理', Save, saved) +
      button('reset', '重設目前工地', RotateCcw) +
      button(
        'full',
        document.fullscreenElement ? '結束全螢幕' : '全螢幕',
        document.fullscreenElement ? Minimize : Maximize
      ) +
      guideLink
    )
  if (page === 'files')
    return (
      top +
      tabs +
      '<p id="saved">' +
      saved +
      '</p>' +
      button('save', '立即儲存', Save) +
      button('export', '匯出備份', ArrowUpFromLine, '下載所有工地、機具狀態與設定') +
      button('import', '匯入備份', ArrowDownToLine, '從此裝置選擇 STRATA 存檔') +
      button('reset', '重設目前工地', RotateCcw) +
      '<p>進度儲存在這個瀏覽器。換裝置、換網址或清除網站資料前，請先匯出備份。</p>'
    )
  if (page === 'help' && document.body.classList.contains('touch'))
    return (
      top +
      tabs +
      '<p><b>第一次挖土</b>　切到簡易操控，按住黃色按鈕，等鏟斗抬高再放開。按住「左轉」至約 52°，對準車斗再長按黃色按鈕卸土。用「右轉」轉回土堆。</p><div class="guide">' +
      [
        ['左搖桿', '上下行走，左右轉向'],
        ['左轉／右轉', '上車體迴轉'],
        ['右搖桿・簡易', '上下升降，左右伸縮'],
        ['右搖桿・擬真', '上下大臂，左右小臂'],
        ['收斗／翻斗', '按住調整鏟斗角度'],
        ['精修', '點一下切換慢速操作'],
        ['拖曳／雙指開合', '旋轉鏡頭／縮放'],
        ['歸位', '恢復預設鏡頭'],
        ['相機／手把圖示', '切換視角／操控模式'],
      ]
        .map(([k, v]) => '<div><span>' + k + '</span><b>' + v + '</b></div>')
        .join('') +
      '</div><p>可同時使用兩支搖桿與按鈕。地基與整平任務中，橘色要挖、藍色要填，綠色為合格。啟用精修可限制目標區的開挖深度。</p>'
    )
  if (page === 'help')
    return (
      top +
      tabs +
      '<p><b>第一次挖土</b>　簡易模式下，對準前方土堆按住空白鍵，直到鏟斗抬高後放開。按 Q 往左迴轉約 52°，對準車斗再按住空白鍵卸土。按 E 轉回土堆。</p><div class="guide">' +
      [
        ['行走／轉向', 'W S ／ A D'],
        ['左右迴轉', 'Q E'],
        ['簡易・機臂升降與伸縮', '左鍵拖曳或方向鍵'],
        ['簡易・收斗／翻斗', 'R F'],
        ['簡易・輔助挖掘或卸土', '按住空白鍵'],
        ['擬真・大臂／小臂／鏟斗', 'I K ／ J L ／ U O'],
        ['慢速微調', '按住 Shift'],
        ['環視／縮放', '右鍵拖曳／滾輪'],
        ['切換視角／操控', 'C ／ M'],
        ['鏡頭歸位／隱藏介面', 'V ／ Tab'],
        ['靜音／開啟音效', 'B'],
        ['操作說明／暫停', 'H ／ Esc'],
      ]
        .map((x) => '<div><span>' + x[0] + '</span><b>' + x[1] + '</b></div>')
        .join('') +
      '</div><p>地基與整平任務中，橘色要挖、藍色要填，綠色為合格。按住 Shift 精修時，鏟斗會限制挖掘深度。</p>'
    )
  const select = (k: keyof Settings, t: string, items: string[]) =>
    '<label>' +
    t +
    '<select data-opt="' +
    k +
    '">' +
    items.map((a, i) => '<option value="' + i + '">' + a + '</option>').join('') +
    '</select></label>'
  return (
    top +
    tabs +
    '<label class="audio-row">' +
    icon(Volume2, 17) +
    '音效音量<input id="volume" aria-label="音效音量" type="range" min="0" max="100" step="1"><b id="volumeValue"></b></label>' +
    '<h3 id="qualityTitle"></h3><div class="presets">' +
    quality.map((t, i) => '<button data-action="quality' + i + '">' + t + '</button>').join('') +
    '</div><label>渲染解析度 <input id="resolution" type="range" min="50" max="160" step="5"><b id="scale"></b></label>' +
    select('shadow', '陰影', ['關閉', '低', '高', '極致']) +
    select('reflection', '環境反射', ['關閉', '標準', '增強']) +
    select('particles', '粒子與揚塵', ['精簡', '低', '高', '極致']) +
    '<label>操作提示、落點與小地圖<input id="hints" type="checkbox"></label>' +
    primary('close', '返回工地')
  )
}
