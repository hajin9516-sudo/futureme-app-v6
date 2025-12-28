/* =========================
   FutureME+ v4.3
   ✅ Timetable current-time highlight (numbers stay visible)
   ✅ Calendar today highlight + long title ellipsis (no column expand)
   ✅ Integrated search + jump + 1.5s flash highlight
   ✅ Replace "alert" with "오늘 할 일" flag
   ✅ Dashboard: Today's tasks list + view-only modal
   ✅ Timetable filter toggle: "할 일만"
========================= */

const V42 = "fme_v42_";

/* ===== Settings Keys ===== */
const K = {
  themeLight: V42+"theme_light",
  showMonth:  V42+"show_month",
  showYear:   V42+"show_year",
  full30:     V42+"full30",
  tableView:  V42+"table_view",
  goal:       V42+"goal",
  future:     V42+"future_msgs",
  presets:    V42+"presets",

  // ✅ Day copy/paste (timetable)
  dayClip:    V42+"day_clip",

  // ✅ Todo completion per date
  todoDone:   V42+"todo_done_", // todo_done_YYYY-MM-DD_<day>_<start>_<sigHash>

  // ✅ Timetable filter
  todoOnly:   V42+"todo_only_view",

  // ✅ flash
  flash:      V42+"flash_tmp"
};

/* Weekly slots prefix */
const WEEK_PREFIX  = V42+"week_";     // week_<day>_<slot>

/* Calendar event prefix (1 per date) */
const EVENT_PREFIX = V42+"event_";    // event_YYYY-MM-DD

/* ===== Helpers ===== */
const $ = (id)=>document.getElementById(id);

function pad(n){ return String(n).padStart(2,"0"); }
function clamp01(x){ return Math.max(0, Math.min(1, x)); }
function pct(x){ return Math.round(clamp01(x)*100); }
function weekdayKor(i){ return ["일","월","화","수","목","금","토"][i]; }

function toast(msg, ms=1800){
  const t = $("toast");
  t.innerHTML = msg;
  t.style.display = "block";
  clearTimeout(toast._t);
  toast._t = setTimeout(()=> t.style.display="none", ms);
}

/* Double-tap zoom prevent */
let lastTouchEnd = 0;
document.addEventListener('touchend', (e) => {
  const now = Date.now();
  if (now - lastTouchEnd <= 300) e.preventDefault();
  lastTouchEnd = now;
}, { passive:false });

/* ===== Defaults ===== */
function initDefaults(){
  if(localStorage.getItem(K.themeLight)===null) localStorage.setItem(K.themeLight,"0");
  if(localStorage.getItem(K.showMonth)===null) localStorage.setItem(K.showMonth,"0");
  if(localStorage.getItem(K.showYear)===null) localStorage.setItem(K.showYear,"0");
  if(localStorage.getItem(K.full30)===null) localStorage.setItem(K.full30,"0");
  if(localStorage.getItem(K.tableView)===null) localStorage.setItem(K.tableView,"0");
  if(localStorage.getItem(K.todoOnly)===null) localStorage.setItem(K.todoOnly,"0");

  if(localStorage.getItem(K.presets)===null) {
    const arr = [];
    for(let i=1;i<=5;i++){
      arr.push({ id:i, name:"", code:"", has:false });
    }
    localStorage.setItem(K.presets, JSON.stringify(arr));
  }
}
initDefaults();

/* ===== Screens ===== */
const screens = {
  home: $("screenHome"),
  timetable: $("screenTimetable"),
  calendar: $("screenCalendar"),
  summary: $("screenSummary"),
  self: $("screenSelf")
};
function setSubTitle(txt){ $("subTitle").textContent = txt; }

function showScreen(name){
  Object.values(screens).forEach(s=>s.classList.remove("active"));
  screens[name].classList.add("active");

  if(name==="home") setSubTitle("Dashboard");
  if(name==="timetable") setSubTitle("Timetable");
  if(name==="calendar") setSubTitle("Calendar");
  if(name==="summary") setSubTitle("Summary");
  if(name==="self") setSubTitle("Self");

  if(name==="home"){
    updateHomeNowNext();
    updateProgressBars();
    renderTodoToday();
    if(document.getElementById('futureSummary')) checkFutureDue(false);
  }
  if(name==="timetable"){
    drawTimetableAll();
  }
  if(name==="calendar"){
    renderCalendar();
    renderSelectedEventCard();
  }
  if(name==="summary"){
    renderDailySummaryScreen();
  }
  if(name==="self"){
    // nothing heavy on open
  }
}

/* Top buttons */
$("btnHomeTop").onclick = ()=> showScreen("home");

/* ===== Settings Modal + Toggles ===== */
const modalSettings = $("modalSettings");
$("btnSettings").onclick = ()=> { syncTogglesFromStorage(); openModal(modalSettings); };
$("btnCloseSettings").onclick = ()=> closeModal(modalSettings);
$("btnSaveSettings").onclick = ()=> { closeModal(modalSettings); applySettings(); toast("<b>설정 적용됨</b>"); };

function openModal(el){ el.style.display="flex"; }
function closeModal(el){ el.style.display="none"; }

modalSettings.addEventListener("click",(e)=>{ if(e.target===modalSettings) closeModal(modalSettings); });

function getToggleEl(key){
  return document.querySelector(`.toggle[data-toggle="${key}"]`);
}
function setToggle(key, on){
  const el = getToggleEl(key);
  if(!el) return;
  el.classList.toggle("on", !!on);
}
function isToggleOn(key){
  const el = getToggleEl(key);
  return !!(el && el.classList.contains("on"));
}
document.querySelectorAll(".toggle").forEach(t=>{
  t.addEventListener("click", ()=> t.classList.toggle("on"));
});

/* Help modal */
const HELP_TEXT = {
  themeLight: { title:"화이트 모드", body:"활성화하면 테마가 밝은(화이트) 모드로 바뀜."},
  showMonth: { title:"한달 진행률", body:"활성화하면 홈에 “한달 진행률” 바가 추가됨."},
  showYear: { title:"일년 진행률", body:"활성화하면 홈에 “일년 진행률” 바가 추가됨."},
  full30: { title:"30분 보기(전체)", body:"시간표를 30분 단위로 쪼개서 표시함."},
  tableView: { title:"표 보기", body:"원형 대신 리스트 형태로 표시함."},
};

const modalHelp = $("modalHelp");
$("btnCloseHelp").onclick = ()=> closeModal(modalHelp);
$("btnHelpOk").onclick = ()=> closeModal(modalHelp);
document.querySelectorAll(".helpBtn").forEach(b=>{
  b.addEventListener("click", ()=>{
    const key = b.getAttribute("data-help");
    const info = HELP_TEXT[key] || {title:"도움말", body:"설명이 없어."};
    $("helpTitle").textContent = info.title;
    $("helpBody").textContent = info.body;
    openModal(modalHelp);
  });
});
modalHelp.addEventListener("click",(e)=>{ if(e.target===modalHelp) closeModal(modalHelp); });

function syncTogglesFromStorage(){
  setToggle("themeLight", localStorage.getItem(K.themeLight)==="1");
  setToggle("showMonth", localStorage.getItem(K.showMonth)==="1");
  setToggle("showYear",  localStorage.getItem(K.showYear)==="1");
  setToggle("full30",    localStorage.getItem(K.full30)==="1");
  setToggle("tableView", localStorage.getItem(K.tableView)==="1");
}

function applySettings(){
  const light = isToggleOn("themeLight");
  localStorage.setItem(K.themeLight, light ? "1":"0");
  document.body.classList.toggle("light", light);

  localStorage.setItem(K.showMonth, isToggleOn("showMonth") ? "1":"0");
  localStorage.setItem(K.showYear,  isToggleOn("showYear") ? "1":"0");
  localStorage.setItem(K.full30,    isToggleOn("full30") ? "1":"0");
  localStorage.setItem(K.tableView, isToggleOn("tableView") ? "1":"0");

  $("pMonthBlock").style.display = localStorage.getItem(K.showMonth)==="1" ? "block":"none";
  $("pYearBlock").style.display  = localStorage.getItem(K.showYear)==="1"  ? "block":"none";

  drawTimetableAll();
}

/* Settings code buttons */
$("btnExportFromSettings").onclick = ()=> exportWeeklyCodeToClipboard();
$("btnImportFromSettings").onclick = ()=> importWeeklyCodePrompt();

/* ===== Home time + progress + goal + future ===== */
function updateClock(){
  const now = new Date();
  $("homeDate").textContent = `${now.getFullYear()}.${pad(now.getMonth()+1)}.${pad(now.getDate())}`;
  $("homeWeekday").textContent = `${weekdayKor(now.getDay())}요일`;
  $("homeTime").textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  $("homeSec").textContent = `초: ${pad(now.getSeconds())}`;
}
setInterval(updateClock, 1000);
updateClock();

/* Progress */
function daysInMonth(y,m0){ return new Date(y,m0+1,0).getDate(); }
function isLeapYear(y){ return (y%4===0 && y%100!==0) || (y%400===0); }
function dayOfYear(now){
  const start = new Date(now.getFullYear(),0,1);
  return Math.floor((now-start)/(1000*60*60*24))+1;
}
function updateProgressBars(){
  const now = new Date();
  const secToday = now.getHours()*3600 + now.getMinutes()*60 + now.getSeconds();
  const dayRatio = secToday/86400;
  $("pDayFill").style.width = (clamp01(dayRatio)*100).toFixed(2)+"%";
  $("pDayText").textContent = `${pct(dayRatio)}% · ${pad(now.getHours())}:${pad(now.getMinutes())}`;

  const y = now.getFullYear();
  const m0 = now.getMonth();
  const d = now.getDate();
  const dim = daysInMonth(y,m0);
  const monthRatio = ((d-1)+dayRatio)/dim;
  $("pMonthFill").style.width = (clamp01(monthRatio)*100).toFixed(2)+"%";
  $("pMonthText").textContent = `${pct(monthRatio)}% · ${m0+1}월 ${d}일 / ${dim}일`;

  const doy = dayOfYear(now);
  const total = isLeapYear(y) ? 366 : 365;
  const yearRatio = ((doy-1)+dayRatio)/total;
  $("pYearFill").style.width = (clamp01(yearRatio)*100).toFixed(2)+"%";
  $("pYearText").textContent = `${pct(yearRatio)}% · ${y}년 ${doy}일째 / ${total}일`;
}
setInterval(updateProgressBars, 1000);
updateProgressBars();

/* Goal */
$("goalInput").value = localStorage.getItem(K.goal) || "";
$("goalInput").addEventListener("input", ()=> localStorage.setItem(K.goal, $("goalInput").value));
$("btnSaveGoal").onclick = ()=>{
  localStorage.setItem(K.goal, $("goalInput").value);
  $("goalSaved").style.display="block";
  setTimeout(()=> $("goalSaved").style.display="none", 900);
  toast("<b>목표 저장됨</b>");
};

/* ===== Future messages ===== */
const modalFuture = $("modalFuture");
if($("btnOpenFuture")) $("btnOpenFuture").onclick = ()=> {
  const now = new Date();
  $("futureDate").value = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;
  $("futureTime").value = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  $("futureText").value = "";
  renderFutureList();
  openModal(modalFuture);
};
if($("btnCloseFuture")) $("btnCloseFuture").onclick = ()=> closeModal(modalFuture);
if($("btnFutureClose2")) $("btnFutureClose2").onclick = ()=> closeModal(modalFuture);
if(modalFuture) modalFuture.addEventListener("click",(e)=>{ if(e.target===modalFuture) closeModal(modalFuture); });

function loadFuture(){
  const raw = localStorage.getItem(K.future);
  if(!raw) return [];
  try{
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  }catch{ return []; }
}
function saveFutureArr(arr){ localStorage.setItem(K.future, JSON.stringify(arr)); }

if($("btnFutureSave")) $("btnFutureSave").onclick = ()=>{
  const d = $("futureDate").value;
  const t = $("futureTime").value || "00:00";
  const txt = $("futureText").value.trim();
  if(!d || !txt){ alert("날짜랑 메시지는 꼭 넣어줘"); return; }
  const when = new Date(`${d}T${t}:00`).getTime();
  if(Number.isNaN(when)){ alert("날짜/시간이 이상해"); return; }

  const arr = loadFuture();
  arr.push({ when, text: txt, seen: false });
  saveFutureArr(arr);
  renderFutureList();
  renderFutureSummary();
  toast("<b>미래 메시지 저장됨</b>");
};

if($("btnFutureClear")) $("btnFutureClear").onclick = ()=>{
  if(!confirm("미래 메시지 전부 삭제할까?")) return;
  saveFutureArr([]);
  renderFutureList();
  renderFutureSummary();
  toast("<b>미래 메시지 전체삭제</b>");
};

function renderFutureSummary(){
  const box = $("futureSummary");
  if(!box) return;
  const arr = loadFuture().sort((a,b)=>a.when-b.when);
  const now = Date.now();
  const upcoming = arr.filter(x=>x.when>now);
  box.textContent = upcoming.length
    ? `예정 ${upcoming.length}개 · 다음: ${new Date(upcoming[0].when).toLocaleString()}`
    : "아직 메시지 없음";
}
function renderFutureList(){
  const arr = loadFuture().sort((a,b)=>a.when-b.when);
  const box = $("futureListText");
  if(!box) return;
  if(!arr.length){ box.textContent = "저장된 메시지 없음"; return; }
  const lines = arr.slice(-8).map(x=>{
    const dt = new Date(x.when);
    return `• ${dt.toLocaleString()} : ${String(x.text).slice(0,26)}${String(x.text).length>26?'…':''}`;
  });
  box.textContent = lines.join("\n");
}
function checkFutureDue(showToast){
  const arr = loadFuture();
  if(!arr.length) return;

  const now = Date.now();
  let changed = false;
  const due = [];
  for(const m of arr){
    if(!m.seen && m.when <= now){
      m.seen = true;
      due.push(m);
      changed = true;
    }
  }
  if(changed) saveFutureArr(arr);

  if(due.length && showToast){
    const latest = due[due.length-1];
    toast(`📩 <b>미래 메시지</b> : ${String(latest.text).slice(0,60)}`, 3200);
  }
  renderFutureSummary();
}
if(document.getElementById('futureSummary')){
  setInterval(()=>checkFutureDue(true), 15000);
  renderFutureSummary();
}


/* ===== Timetable data model ===== */
const DAYS = ["월","화","수","목","금","토","일"];
const SLOT_COUNT = 48;               // 30분 단위 슬롯
const SLOT_DEG = 360 / SLOT_COUNT;
const R = 140;

const COLOR_PALETTE = [
  {name:"초록",  val:"rgba(76,175,80,0.60)"},
  {name:"파랑",  val:"rgba(33,150,243,0.60)"},
  {name:"주황",  val:"rgba(255,152,0,0.60)"},
  {name:"빨강",  val:"rgba(244,67,54,0.60)"},
  {name:"보라",  val:"rgba(156,39,176,0.60)"},
  {name:"핑크",  val:"rgba(233,30,99,0.60)"},
  {name:"민트",  val:"rgba(0,188,212,0.60)"},
  {name:"라임",  val:"rgba(205,220,57,0.60)"},
  {name:"회색",  val:"rgba(158,158,158,0.60)"},
  {name:"남색",  val:"rgba(63,81,181,0.60)"},
  {name:"갈색",  val:"rgba(121,85,72,0.60)"},
  {name:"검정",  val:"rgba(0,0,0,0.40)"},
];
function colorByIndex(i){ return COLOR_PALETTE[i]?.val || COLOR_PALETTE[0].val; }

function weekKey(day, slot){ return `${WEEK_PREFIX}${day}_${slot}`; }
function getSlot(day, slot){
  const raw = localStorage.getItem(weekKey(day,slot));
  if(!raw) return null;
  try{ return JSON.parse(raw); }catch{ return null; }
}
function setSlot(day, slot, obj){ localStorage.setItem(weekKey(day,slot), JSON.stringify(obj)); }
function delSlot(day, slot){ localStorage.removeItem(weekKey(day,slot)); }
function getSlots(day){
  const arr = new Array(SLOT_COUNT).fill(null);
  for(let i=0;i<SLOT_COUNT;i++) arr[i] = getSlot(day,i);
  return arr;
}

/* schedule signature (for segment merge) */
function sig(d){
  if(!d) return "";
  return `${d.title||""}|||${d.memo||""}|||${String(d.colorIndex??0)}|||${d.todoOn?1:0}`;
}
function same(a,b){ return !!(a && b && sig(a)===sig(b)); }

/* segments */
function segments(day){
  const slots = getSlots(day);
  const segs = [];
  let i=0;
  while(i<SLOT_COUNT){
    const d = slots[i];
    if(!d){ i++; continue; }
    let j=i+1;
    while(j<SLOT_COUNT && slots[j] && same(d, slots[j])) j++;
    segs.push({start:i, endEx:j, data:d});
    i=j;
  }
  return segs;
}
function findSegmentContaining(day, slot){
  const segs = segments(day);
  for(const seg of segs){
    if(slot>=seg.start && slot<seg.endEx) return seg;
  }
  return null;
}

function slotToTime(slot){
  const m = slot*30;
  const h = Math.floor(m/60);
  const mm = m%60;
  return `${pad(h)}:${pad(mm)}`;
}
function slotRangeText(s,eEx){ return `${slotToTime(s)}~${slotToTime(eEx)}`; }

function todayDateStr(){
  const n = new Date();
  return `${n.getFullYear()}-${pad(n.getMonth()+1)}-${pad(n.getDate())}`;
}
function todayScheduleDay(){
  const now = new Date();
  const kor = weekdayKor(now.getDay());
  return ({월:"월",화:"화",수:"수",목:"목",금:"금",토:"토",일:"일"})[kor] || "월";
}
function currentSlotIndex(){
  const now = new Date();
  const mins = now.getHours()*60 + now.getMinutes();
  return Math.floor(mins/30);
}

/* ===== Timetable state ===== */
let currentDay = "월";
let toggle30 = localStorage.getItem(K.full30)==="1";
let tableOn  = localStorage.getItem(K.tableView)==="1";
let todoOnlyView = localStorage.getItem(K.todoOnly)==="1";

/* ✅ flash state */
let flashTT = null;   // {day,start,endEx,until}
let flashCAL = null;  // {dateStr, until}

/* Days row */
function drawDaysRow(){
  const box = $("daysRow");
  box.innerHTML = "";
  DAYS.forEach(d=>{
    const b = document.createElement("button");
    b.className = "dayBtn" + (d===currentDay ? " active":"");
    b.textContent = d;
    b.onclick = ()=>{
      currentDay = d;
      drawDaysRow();
      drawTimetableAll();
      updateHomeNowNext();
    };
    box.appendChild(b);
  });
}

/* ===== “할 일만” 버튼 ===== */
function syncTodoOnlyBtn(){
  const btn = $("btnTodoOnly");
  btn.classList.toggle("active", todoOnlyView);
}
$("btnTodoOnly").onclick = ()=>{
  todoOnlyView = !todoOnlyView;
  localStorage.setItem(K.todoOnly, todoOnlyView ? "1":"0");
  syncTodoOnlyBtn();
  drawTimetableAll();
  toast(todoOnlyView ? "<b>할 일만 보기 ON</b>" : "<b>할 일만 보기 OFF</b>");
};

/* SVG helpers */

function isLightTheme(){
  return document.body.classList.contains("light");
}
function ttColor(kind){
  const light = isLightTheme();
  const mapDark = {
    div: "rgba(255,255,255,.08)",
    outline: "rgba(255,255,255,.18)",
    hourText: "rgba(255,255,255,.82)",
    nowStroke: "rgba(255,255,255,.65)",
    flashStroke: "rgba(255,255,255,.92)"
  };
  const mapLight = {
    div: "rgba(0,0,0,.10)",
    outline: "rgba(0,0,0,.22)",
    hourText: "rgba(0,0,0,.72)",
    nowStroke: "rgba(0,0,0,.55)",
    flashStroke: "rgba(0,0,0,.82)"
  };
  return (light ? mapLight : mapDark)[kind] || (light ? "rgba(0,0,0,.22)" : "rgba(255,255,255,.18)");
}
function polar(r, angleDeg){
  const rad = (angleDeg - 90) * Math.PI / 180;
  return { x: r * Math.cos(rad), y: r * Math.sin(rad) };
}
function sectorPath(startAngle, endAngle, radius){
  const p1 = polar(radius, startAngle);
  const p2 = polar(radius, endAngle);
  const largeArc = (endAngle-startAngle) > 180 ? 1 : 0;
  return `M 0 0 L ${p1.x} ${p1.y} A ${radius} ${radius} 0 ${largeArc} 1 ${p2.x} ${p2.y} Z`;
}
function drawDivisionLines(svg, divisions){
  const stroke = ttColor("div");
  for(let i=0;i<divisions;i++){
    const angle = (360/divisions)*i;
    const p = polar(R, angle);
    const line = document.createElementNS("http://www.w3.org/2000/svg","line");
    line.setAttribute("x1",0); line.setAttribute("y1",0);
    line.setAttribute("x2",p.x); line.setAttribute("y2",p.y);
    line.setAttribute("stroke", stroke);
    svg.appendChild(line);
  }
}
function drawOutline(svg){
  const c = document.createElementNS("http://www.w3.org/2000/svg","circle");
  c.setAttribute("cx",0); c.setAttribute("cy",0); c.setAttribute("r",R);
  c.setAttribute("fill","none");
  c.setAttribute("stroke", ttColor("outline"));
  c.setAttribute("stroke-width","2");
  svg.appendChild(c);
}
function drawHours(svg){
  // ✅ 숫자 더 바깥쪽 + 더 선명하게 해서 하이라이트에 안 묻힘
  for(let h=0; h<24; h++){
    const angle = h * 15; // 0 위 / 6 오른쪽
    const p = polar(132, angle);
    const t = document.createElementNS("http://www.w3.org/2000/svg","text");
    t.setAttribute("x", p.x);
    t.setAttribute("y", p.y);
    t.setAttribute("text-anchor","middle");
    t.setAttribute("dominant-baseline","middle");
    t.setAttribute("fill", ttColor("hourText"));
    t.setAttribute("font-size","12");
    t.style.pointerEvents = "none";
    t.textContent = String(h);
    svg.appendChild(t);
  }
}

/* ===== Flash helpers ===== */
function setFlashTimetable(day, start, endEx){
  flashTT = { day, start, endEx, until: Date.now()+1500 };
  drawTimetableAll();
  setTimeout(()=>{ flashTT=null; drawTimetableAll(); }, 1550);
}
function setFlashCalendar(dateStr){
  flashCAL = { dateStr, until: Date.now()+1500 };
  renderCalendar();
  setTimeout(()=>{ flashCAL=null; renderCalendar(); }, 1550);
}

/* ===== Table view ===== */
function addTableRow(timeText, titleText, colorIndex, isNow, isFlash, onClick){
  const row = document.createElement("div");
  row.className = "tRow" + (isNow ? " now" : "") + (isFlash ? " flash" : "");
  row.onclick = onClick;

  const time = document.createElement("div");
  time.className = "tTime";
  time.textContent = timeText;

  const title = document.createElement("div");
  title.className = "tTitle";
  title.textContent = titleText || "일정 없음";

  const badge = document.createElement("div");
  badge.className = "tBadge";
  badge.style.background = (colorIndex==null) ? "rgba(255,255,255,.18)" : colorByIndex(colorIndex);

  row.appendChild(time);
  row.appendChild(title);
  row.appendChild(badge);
  $("tList").appendChild(row);
}

function drawWeeklyTable(){
  $("tList").innerHTML = "";
  $("tableTitle").textContent = `${currentDay}요일`;

  toggle30 = localStorage.getItem(K.full30)==="1";
  todoOnlyView = localStorage.getItem(K.todoOnly)==="1";

  const filterTxt = todoOnlyView ? "· 할 일만" : "";
  $("tableSub").textContent = toggle30 ? `표 보기 · 30분(연속 합침) ${filterTxt}` : `표 보기 · 1시간 기본(연속 합침) ${filterTxt}`;

  const slotsArr = getSlots(currentDay);
  let segs = segments(currentDay);

  if(todoOnlyView) segs = segs.filter(s=>!!s.data?.todoOn);

  const todayDay = todayScheduleDay();
  const curSlot = currentSlotIndex();

  function openForSlots(slots){ openScheduleModal(currentDay, slots); }

  if(todoOnlyView){
    // ✅ 필터 ON: 할 일만 리스트
    for(const seg of segs){
      const isNow = (currentDay===todayDay && curSlot>=seg.start && curSlot<seg.endEx);
      const isFlash = !!(flashTT && flashTT.day===currentDay && flashTT.start===seg.start && flashTT.endEx===seg.endEx && Date.now()<flashTT.until);
      const slots = [];
      for(let k=seg.start;k<seg.endEx;k++) slots.push(k);
      addTableRow(slotRangeText(seg.start, seg.endEx), seg.data.title||"", seg.data.colorIndex??0, isNow, isFlash, ()=>openForSlots(slots));
    }
    return;
  }

  // ✅ 필터 OFF: 기존 동작
  if(toggle30){
    let s=0;
    while(s<48){
      if(slotsArr[s]){
        const seg = segments(currentDay).find(g=>g.start===s);
        const rangeSlots = [];
        for(let k=seg.start;k<seg.endEx;k++) rangeSlots.push(k);

        const isNow = (currentDay===todayDay && curSlot>=seg.start && curSlot<seg.endEx);
        const isFlash = !!(flashTT && flashTT.day===currentDay && flashTT.start===seg.start && flashTT.endEx===seg.endEx && Date.now()<flashTT.until);

        addTableRow(slotRangeText(seg.start, seg.endEx), seg.data.title||"", seg.data.colorIndex??0, isNow, isFlash, ()=>openForSlots(rangeSlots));
        s = seg.endEx;
      }else{
        const isNow = (currentDay===todayDay && curSlot===s);
        addTableRow(`${slotToTime(s)}~${slotToTime(s+1)}`, "", null, isNow, false, ()=>openForSlots([s]));
        s++;
      }
    }
  }else{
    let s=0;
    const segsAll = segments(currentDay);
    while(s<48){
      const hour = Math.floor(s/2);
      const s0 = hour*2, s1=s0+1;

      if(slotsArr[s]){
        const seg = segsAll.find(g=>g.start===s);
        const rangeSlots = [];
        for(let k=seg.start;k<seg.endEx;k++) rangeSlots.push(k);

        const isNow = (currentDay===todayDay && curSlot>=seg.start && curSlot<seg.endEx);
        const isFlash = !!(flashTT && flashTT.day===currentDay && flashTT.start===seg.start && flashTT.endEx===seg.endEx && Date.now()<flashTT.until);

        addTableRow(slotRangeText(seg.start, seg.endEx), seg.data.title||"", seg.data.colorIndex??0, isNow, isFlash, ()=>openForSlots(rangeSlots));
        s = seg.endEx;
        continue;
      }

      if(s===s0 && !slotsArr[s0] && !slotsArr[s1]){
        const isNow = (currentDay===todayDay && curSlot>=s0 && curSlot<=s1);
        addTableRow(`${pad(hour)}:00~${pad(hour)}:59`, "", null, isNow, false, ()=>openForSlots([s0,s1]));
        s += 2;
      }else{
        const isNow = (currentDay===todayDay && curSlot===s);
        addTableRow(`${slotToTime(s)}~${slotToTime(s+1)}`, "", null, isNow, false, ()=>openForSlots([s]));
        s += 1;
      }
    }
  }
}

/* ===== Weekly Clock draw ===== */
function drawWeeklyClock(){
  const svg = $("clock");
  svg.innerHTML = "";

  toggle30 = localStorage.getItem(K.full30)==="1";
  todoOnlyView = localStorage.getItem(K.todoOnly)==="1";

  if(toggle30) drawDivisionLines(svg, 48);
  else drawDivisionLines(svg, 24);

  const slotsArr = getSlots(currentDay);
  let segs = segments(currentDay);

  // ✅ 필터
  if(todoOnlyView) segs = segs.filter(s=>!!s.data?.todoOn);

  // colored segments
  for(const seg of segs){
    const startA = seg.start * SLOT_DEG;
    const endA   = seg.endEx * SLOT_DEG;

    const path = document.createElementNS("http://www.w3.org/2000/svg","path");
    path.setAttribute("d", sectorPath(startA,endA,R));
    path.setAttribute("fill", colorByIndex(seg.data.colorIndex ?? 0));
    svg.appendChild(path);

    // segment label
    const mid = (startA+endA)/2;
    const pos = polar(96, mid); // ✅ 숫자(132)랑 겹침 줄임

    const tx = document.createElementNS("http://www.w3.org/2000/svg","text");
    tx.setAttribute("x", pos.x);
    tx.setAttribute("y", pos.y);
    tx.setAttribute("text-anchor","middle");
    tx.setAttribute("dominant-baseline","middle");
    tx.setAttribute("fill","rgba(255,255,255,.92)");
    tx.setAttribute("font-size","10");
    tx.style.pointerEvents="none";
    tx.textContent = (seg.data.title||"").slice(0,12);
    svg.appendChild(tx);

    const slots = [];
    for(let s=seg.start;s<seg.endEx;s++) slots.push(s);

    const hit = document.createElementNS("http://www.w3.org/2000/svg","path");
    hit.setAttribute("d", sectorPath(startA,endA,R));
    hit.setAttribute("fill","transparent");
    hit.style.cursor="pointer";
    hit.onclick = ()=> openScheduleModal(currentDay, slots);
    svg.appendChild(hit);
  }

  // empty click areas (필터 OFF일 때만)
  if(!todoOnlyView){
    if(toggle30){
      for(let slot=0; slot<48; slot++){
        if(slotsArr[slot]) continue;
        const startA = slot*SLOT_DEG;
        const endA = (slot+1)*SLOT_DEG;
        const hit = document.createElementNS("http://www.w3.org/2000/svg","path");
        hit.setAttribute("d", sectorPath(startA,endA,R));
        hit.setAttribute("fill","transparent");
        hit.style.cursor="pointer";
        hit.onclick = ()=> openScheduleModal(currentDay, [slot]);
        svg.appendChild(hit);
      }
    }else{
      for(let hour=0; hour<24; hour++){
        const s0 = hour*2, s1=s0+1;
        const empty0 = !slotsArr[s0], empty1=!slotsArr[s1];

        if(empty0 && empty1){
          const startA = hour*15;
          const endA   = startA+15;
          const hit = document.createElementNS("http://www.w3.org/2000/svg","path");
          hit.setAttribute("d", sectorPath(startA,endA,R));
          hit.setAttribute("fill","transparent");
          hit.style.cursor="pointer";
          hit.onclick = ()=> openScheduleModal(currentDay, [s0,s1]);
          svg.appendChild(hit);
        }else{
          if(empty0){
            const startA = s0*SLOT_DEG, endA=(s0+1)*SLOT_DEG;
            const hit = document.createElementNS("http://www.w3.org/2000/svg","path");
            hit.setAttribute("d", sectorPath(startA,endA,R));
            hit.setAttribute("fill","transparent");
            hit.style.cursor="pointer";
            hit.onclick = ()=> openScheduleModal(currentDay, [s0]);
            svg.appendChild(hit);
          }
          if(empty1){
            const startA = s1*SLOT_DEG, endA=(s1+1)*SLOT_DEG;
            const hit = document.createElementNS("http://www.w3.org/2000/svg","path");
            hit.setAttribute("d", sectorPath(startA,endA,R));
            hit.setAttribute("fill","transparent");
            hit.style.cursor="pointer";
            hit.onclick = ()=> openScheduleModal(currentDay, [s1]);
            svg.appendChild(hit);
          }
        }
      }
    }
  }

  // ✅ Current time highlight (only when showing today's day)
  const todayDay = todayScheduleDay();
  if(currentDay === todayDay){
    const curSlot = currentSlotIndex();
    let hStart = null, hEnd = null;

    const seg = findSegmentContaining(currentDay, curSlot);
    if(seg){
      hStart = seg.start;
      hEnd = seg.endEx;
    }else{
      if(toggle30){
        hStart = curSlot;
        hEnd = curSlot + 1;
      }else{
        const hour = Math.floor(curSlot/2);
        hStart = hour*2;
        hEnd = hStart+2;
      }
    }

    const startA = hStart * SLOT_DEG;
    const endA = hEnd * SLOT_DEG;

    const hp = document.createElementNS("http://www.w3.org/2000/svg","path");
    hp.setAttribute("d", sectorPath(startA,endA,R));
    hp.setAttribute("fill","transparent");
    hp.setAttribute("stroke", ttColor("nowStroke"));
    hp.setAttribute("stroke-width","2.5");
    hp.style.pointerEvents="none";
    svg.appendChild(hp);
  }

  // ✅ Flash highlight from search jump
  if(flashTT && flashTT.day===currentDay && Date.now()<flashTT.until){
    const startA = flashTT.start * SLOT_DEG;
    const endA = flashTT.endEx * SLOT_DEG;
    const fp = document.createElementNS("http://www.w3.org/2000/svg","path");
    fp.setAttribute("d", sectorPath(startA,endA,R));
    fp.setAttribute("fill","transparent");
    fp.setAttribute("stroke", ttColor("flashStroke"));
    fp.setAttribute("stroke-width","4.5");
    fp.setAttribute("stroke-dasharray","6 4");
    fp.style.pointerEvents="none";
    svg.appendChild(fp);
  }

  drawOutline(svg);
  drawHours(svg);
}

function drawTimetableAll(){
  toggle30 = localStorage.getItem(K.full30)==="1";
  tableOn  = localStorage.getItem(K.tableView)==="1";
  todoOnlyView = localStorage.getItem(K.todoOnly)==="1";
  syncTodoOnlyBtn();

  $("ttModeChip").textContent = tableOn ? "표" : "원형";

  $("tableView").style.display = tableOn ? "block" : "none";
  $("clock").style.display = tableOn ? "none" : "block";

  if(tableOn) drawWeeklyTable();
  else drawWeeklyClock();
}

/* ===== Schedule modal ===== */
const modalSchedule = $("modalSchedule");
const palette = $("palette");
const rangeStart = $("rangeStart");
const rangeEnd = $("rangeEnd");

let selectedSlots = [];
let selectedColorIndex = 0;
let originalRange = null;

function buildPalette(){
  palette.innerHTML = "";
  COLOR_PALETTE.forEach((c, idx)=>{
    const b = document.createElement("button");
    b.type="button";
    b.className="colorBtn";
    b.style.background = c.val;
    b.title = c.name;
    b.onclick = ()=>{
      selectedColorIndex = idx;
      refreshPaletteActive();
    };
    palette.appendChild(b);
  });
}
function refreshPaletteActive(){
  [...palette.children].forEach((el, idx)=>{
    el.classList.toggle("active", idx===selectedColorIndex);
  });
}
buildPalette();

function buildRangeSelects(){
  rangeStart.innerHTML = "";
  rangeEnd.innerHTML = "";
  for(let s=0;s<48;s++){
    const opt1 = document.createElement("option");
    opt1.value = String(s);
    opt1.textContent = slotToTime(s);
    rangeStart.appendChild(opt1);

    const opt2 = document.createElement("option");
    opt2.value = String(s+1);
    opt2.textContent = slotToTime(s+1);
    rangeEnd.appendChild(opt2);
  }
}
buildRangeSelects();

function openScheduleModal(day, slots){
  selectedSlots = slots.slice().sort((a,b)=>a-b);

  const start = selectedSlots[0];
  const endEx = selectedSlots[selectedSlots.length-1] + 1;

  const existing = getSlot(day, start);
  if(existing){
    const seg = findSegmentContaining(day, start);
    originalRange = seg ? {start:seg.start, endEx:seg.endEx} : {start, endEx};
  }else{
    originalRange = null;
  }

  $("schedTitle").textContent = `${day}요일 ${slotRangeText(start,endEx)}`;
  rangeStart.value = String(start);
  rangeEnd.value = String(endEx);

  if(existing){
    $("inputTitle").value = existing.title || "";
    $("inputMemo").value = existing.memo || "";
    selectedColorIndex = existing.colorIndex ?? 0;

    setToggle("todoOn", !!existing.todoOn);

    $("btnDeleteSched").style.display = "inline-block";
  }else{
    $("inputTitle").value = "";
    $("inputMemo").value = "";
    selectedColorIndex = 0;

    setToggle("todoOn", false);

    $("btnDeleteSched").style.display = "none";
  }

  refreshPaletteActive();
  openModal(modalSchedule);
  setTimeout(()=> $("inputTitle").focus(), 0);
}

$("btnCloseSched").onclick = ()=> closeModal(modalSchedule);
$("btnCancelSched").onclick = ()=> closeModal(modalSchedule);
modalSchedule.addEventListener("click",(e)=>{ if(e.target===modalSchedule) closeModal(modalSchedule); });

$("btnSaveSched").onclick = ()=>{
  const title = $("inputTitle").value.trim();
  if(!title){ alert("일정 이름은 꼭 넣어줘"); return; }

  const s = parseInt(rangeStart.value,10);
  const eEx = parseInt(rangeEnd.value,10);
  if(!(eEx>s) || s<0 || eEx>48){ alert("범위가 이상해"); return; }

  const obj = {
    title,
    memo: $("inputMemo").value.trim(),
    colorIndex: selectedColorIndex,
    todoOn: isToggleOn("todoOn")
  };

  // clear previous segment when editing and shrinking/expanding
  if(originalRange){
    for(let slot=originalRange.start; slot<originalRange.endEx; slot++) delSlot(currentDay, slot);
  }
  for(let slot=s; slot<eEx; slot++) setSlot(currentDay, slot, obj);

  closeModal(modalSchedule);
  drawTimetableAll();
  updateHomeNowNext();
  renderTodoToday();
  toast("<b>일정 저장됨</b>");
};

$("btnDeleteSched").onclick = ()=>{
  if(!confirm("정말 삭제할까?")) return;

  const s = parseInt(rangeStart.value,10);
  const eEx = parseInt(rangeEnd.value,10);

  if(originalRange){
    for(let slot=originalRange.start; slot<originalRange.endEx; slot++) delSlot(currentDay, slot);
  }else{
    for(let slot=s; slot<eEx; slot++) delSlot(currentDay, slot);
  }

  closeModal(modalSchedule);
  drawTimetableAll();
  updateHomeNowNext();
  renderTodoToday();
  toast("<b>일정 삭제됨</b>");
};

/* ===== Weekly export/import ===== */
function exportWeeklyData(){
  const data = {};
  for(const d of DAYS){
    const arr = [];
    for(let i=0;i<48;i++) arr.push(getSlot(d,i) || null);
    data[d] = arr;
  }
  return { v:43, type:"week", data };
}
function importWeeklyData(obj){
  if(!obj || obj.type!=="week" || !obj.data) throw new Error("코드 형식이 이상함");
  for(const d of DAYS){
    for(let i=0;i<48;i++) delSlot(d,i);
    const arr = Array.isArray(obj.data[d]) ? obj.data[d] : new Array(48).fill(null);
    for(let i=0;i<48;i++){
      if(arr[i]) setSlot(d,i,arr[i]);
    }
  }
}
function encodeCode(obj){
  const json = JSON.stringify(obj);
  return btoa(unescape(encodeURIComponent(json)));
}
function decodeCode(code){
  const json = decodeURIComponent(escape(atob(code.trim())));
  return JSON.parse(json);
}

async function exportWeeklyCodeToClipboard(){
  try{
    const code = encodeCode(exportWeeklyData());
    await navigator.clipboard.writeText(code);
    toast("<b>주간 코드 복사됨</b>");
  }catch{
    const code = encodeCode(exportWeeklyData());
    prompt("아래 코드를 복사해줘", code);
  }
}
function importWeeklyCodePrompt(){
  const code = prompt("주간 시간표 코드를 붙여넣어줘");
  if(!code) return;
  try{
    const obj = decodeCode(code);
    importWeeklyData(obj);
    drawDaysRow();
    drawTimetableAll();
    updateHomeNowNext();
    renderTodoToday();
    toast("<b>주간 코드 적용 완료</b>");
  }catch(e){
    alert("코드가 이상해. 다시 확인해줘.");
  }
}


function exportDayToClipboard(){
  const clip = { type:"day", from: currentDay, slots: getSlots(currentDay) };
  localStorage.setItem(K.dayClip, JSON.stringify(clip));
  toast(`<b>${currentDay}요일</b> 시간표 복사됨`);
}
function pasteDayFromClipboard(){
  const raw = localStorage.getItem(K.dayClip);
  if(!raw){ toast("복사된 요일 시간표가 없어"); return; }
  let clip=null;
  try{ clip = JSON.parse(raw); }catch{ clip=null; }
  if(!clip || clip.type!=="day" || !Array.isArray(clip.slots)){ toast("복사된 데이터가 깨졌어"); return; }

  const from = clip.from || "어느 요일";
  const ok = confirm(`${from}요일 시간표를 ${currentDay}요일에 붙여넣을까?\n(기존 ${currentDay}요일 일정은 모두 덮어써)`);

  if(!ok) return;

  for(let i=0;i<48;i++) delSlot(currentDay, i);
  for(let i=0;i<48;i++){
    const v = clip.slots[i];
    if(v) setSlot(currentDay, i, v);
  }

  drawTimetableAll();
  updateHomeNowNext();
  toast(`<b>${currentDay}요일</b> 붙여넣기 완료`);
}

/* Buttons */
$("btnCopyWeek").onclick = ()=> exportWeeklyCodeToClipboard();
$("btnImportWeek").onclick = ()=> importWeeklyCodePrompt();
$("btnCopyDay").onclick = ()=> exportDayToClipboard();
$("btnPasteDay").onclick = ()=> pasteDayFromClipboard();

/* ===== Presets ===== */
const modalPresets = $("modalPresets");
$("btnPresets").onclick = ()=> { renderPresets(); openModal(modalPresets); };
$("btnClosePresets").onclick = ()=> closeModal(modalPresets);
modalPresets.addEventListener("click",(e)=>{ if(e.target===modalPresets) closeModal(modalPresets); });

function loadPresets(){
  try{
    const arr = JSON.parse(localStorage.getItem(K.presets));
    if(Array.isArray(arr) && arr.length===5) return arr;
  }catch{}
  const arr = [];
  for(let i=1;i<=5;i++) arr.push({ id:i, name:"", code:"", has:false });
  localStorage.setItem(K.presets, JSON.stringify(arr));
  return arr;
}
function savePresets(arr){ localStorage.setItem(K.presets, JSON.stringify(arr)); }

function presetLabel(p){
  if(p.name && p.name.trim().length) return p.name.trim();
  return `프리셋 ${p.id}`;
}

function renderPresets(){
  const list = $("presetList");
  list.innerHTML = "";
  const presets = loadPresets();

  presets.forEach(p=>{
    const wrap = document.createElement("div");
    wrap.className = "settingRow";
    wrap.style.marginTop = "10px";

    const left = document.createElement("div");
    left.className = "settingLeft";

    const text = document.createElement("div");
    text.className = "settingText";
    const title = document.createElement("b");
    title.textContent = presetLabel(p);
    const sub = document.createElement("span");
    sub.className = "muted";
    sub.textContent = p.has ? "저장됨" : "비어있음";
    text.appendChild(title);
    text.appendChild(sub);
    left.appendChild(text);

    const btns = document.createElement("div");
    btns.className = "presetBtns";

    const row1 = document.createElement("div");
    row1.className = "presetRowBtns";
    const row2 = document.createElement("div");
    row2.className = "presetRowBtns";

    const btnSave = document.createElement("button");
    btnSave.className="btn2 green";
    btnSave.textContent="현재 저장";
    btnSave.onclick = ()=>{
      const msg = p.has
        ? `"${presetLabel(p)}"에 덮어쓸까?\n(기존 프리셋이 바뀜)`
        : `"${presetLabel(p)}"에 저장할까?`;
      if(!confirm(msg)) return;

      p.code = encodeCode(exportWeeklyData());
      p.has = true;
      savePresets(presets);
      renderPresets();
      toast(`<b>${presetLabel(p)}</b> 저장됨`);
    };

    const btnLoad = document.createElement("button");
    btnLoad.className="btn2";
    btnLoad.textContent="프리셋 적용";
    btnLoad.onclick = ()=>{
      if(!p.has || !p.code){ alert("비어있는 프리셋이야."); return; }
      if(!confirm(`"${presetLabel(p)}"을(를) 지금 시간표로 적용할까?\n(현재 주간 시간표는 덮어써짐)`)) return;
      try{
        const obj = decodeCode(p.code);
        importWeeklyData(obj);
        drawDaysRow();
        drawTimetableAll();
        updateHomeNowNext();
        renderTodoToday();
        toast(`<b>${presetLabel(p)}</b> 적용됨`);
      }catch{
        alert("프리셋 코드가 깨졌어. 다시 저장하거나 코드 입력해줘.");
      }
    };

    const btnRename = document.createElement("button");
    btnRename.className="btn2";
    btnRename.textContent="이름";
    btnRename.onclick = ()=>{
      const name = prompt("프리셋 이름을 적어줘 (예: 방학시간표)", presetLabel(p));
      if(name===null) return;
      p.name = name.trim();
      savePresets(presets);
      renderPresets();
    };

    const btnCopy = document.createElement("button");
    btnCopy.className="btn2";
    btnCopy.textContent="코드 복사";
    btnCopy.onclick = async ()=>{
      if(!p.has || !p.code){ alert("비어있는 프리셋이야."); return; }
      try{
        await navigator.clipboard.writeText(p.code);
        toast(`<b>${presetLabel(p)}</b> 코드 복사됨`);
      }catch{
        prompt("아래 코드를 복사해줘", p.code);
      }
    };

    const btnPaste = document.createElement("button");
    btnPaste.className="btn2";
    btnPaste.textContent="코드 입력";
    btnPaste.onclick = ()=>{
      const code = prompt(`"${presetLabel(p)}"에 넣을 코드를 붙여넣어줘`);
      if(!code) return;
      try{
        const obj = decodeCode(code);
        if(obj.type!=="week") { alert("주간 시간표 코드만 넣을 수 있어."); return; }
        p.code = code.trim();
        p.has = true;
        savePresets(presets);
        renderPresets();
        toast(`<b>${presetLabel(p)}</b> 코드 저장됨`);
      }catch{
        alert("코드가 이상해.");
      }
    };

    const btnClear = document.createElement("button");
    btnClear.className="btn2 red";
    btnClear.textContent="비우기";
    btnClear.onclick = ()=>{
      if(!confirm(`"${presetLabel(p)}"을(를) 비울까?`)) return;
      p.has = false;
      p.code = "";
      p.name = "";
      savePresets(presets);
      renderPresets();
      toast(`<b>프리셋 ${p.id}</b> 비워짐`);
    };

    row1.appendChild(btnSave);
    row1.appendChild(btnLoad);
    row1.appendChild(btnRename);

    row2.appendChild(btnCopy);
    row2.appendChild(btnPaste);
    row2.appendChild(btnClear);

    btns.appendChild(row1);
    btns.appendChild(row2);

    wrap.appendChild(left);
    wrap.appendChild(btns);
    list.appendChild(wrap);
  });
}

/* ===== Home now/next ===== */
function updateHomeNowNext(){
  const day = todayScheduleDay();
  const segs = segments(day);
  const cur = currentSlotIndex();

  let nowSeg = null;
  for(const seg of segs){
    if(cur>=seg.start && cur<seg.endEx){ nowSeg=seg; break; }
  }

  if(nowSeg){
    $("homeNowTitle").textContent = nowSeg.data.title || "일정";
    $("homeNowRange").textContent = `${slotRangeText(nowSeg.start, nowSeg.endEx)} (${day})`;
  }else{
    $("homeNowTitle").textContent = "없음";
    $("homeNowRange").textContent = `${slotToTime(cur)}~${slotToTime(cur+1)} (${day})`;
  }

  let nextSeg = null;
  if(nowSeg){
    for(const seg of segs){
      if(seg.start >= nowSeg.endEx){ nextSeg=seg; break; }
    }
  }else{
    for(const seg of segs){
      if(seg.start >= cur+1){ nextSeg=seg; break; }
    }
  }

  if(nextSeg){
    $("homeNextTitle").textContent = nextSeg.data.title || "일정";
    $("homeNextRange").textContent = `${slotRangeText(nextSeg.start, nextSeg.endEx)} (${day})`;
  }else{
    $("homeNextTitle").textContent = "없음";
    $("homeNextRange").textContent = "오늘 남은 일정 없음";
  }
}

/* ===== Todo (오늘 할 일) ===== */
function sigHash(str){
  let h = 0;
  for(let i=0;i<str.length;i++){
    h = ((h<<5)-h) + str.charCodeAt(i);
    h |= 0;
  }
  return String(h>>>0);
}
function todoDoneKey(dateStr, day, start, data){
  return K.todoDone + `${dateStr}_${day}_${start}_${sigHash(sig(data))}`;
}
function isTodoDone(dateStr, day, start, data){
  return localStorage.getItem(todoDoneKey(dateStr,day,start,data)) === "1";
}
function setTodoDone(dateStr, day, start, data, done){
  const key = todoDoneKey(dateStr,day,start,data);
  if(done) localStorage.setItem(key,"1");
  else localStorage.removeItem(key);
}

function ellipsize(s, max=38){
  const t = (s||"").trim();
  if(t.length<=max) return t;
  return t.slice(0,max-1)+"…";
}

/* ✅ Todo view-only modal */
const modalTodoView = $("modalTodoView");
$("btnCloseTodoView").onclick = ()=> closeModal(modalTodoView);
$("btnTodoViewOk").onclick = ()=> closeModal(modalTodoView);
modalTodoView.addEventListener("click",(e)=>{ if(e.target===modalTodoView) closeModal(modalTodoView); });

function openTodoViewModal(day, seg){
  $("tvTitle").textContent = seg.data?.title ? seg.data.title : "(제목 없음)";
  $("tvTime").textContent  = `${day}요일 · ${slotRangeText(seg.start, seg.endEx)}`;
  $("tvMemo").textContent  = seg.data?.memo ? seg.data.memo : "(세부내용 없음)";
  openModal(modalTodoView);
}

function renderTodoToday(){
  const dateStr = todayDateStr();
  const day = todayScheduleDay();
  const segs = segments(day).filter(seg => !!seg.data?.todoOn);

  $("todoSub").textContent = `${dateStr} · ${day}요일`;

  const list = $("todoList");
  list.innerHTML = "";

  $("todoEmpty").style.display = "none";
  $("todoDoneMsg").style.display = "none";

  if(!segs.length){
    $("todoEmpty").style.display = "block";
    return;
  }

  let doneCount = 0;

  for(const seg of segs){
    const done = isTodoDone(dateStr, day, seg.start, seg.data);
    if(done) doneCount++;

    const item = document.createElement("div");
    item.className = "todoItem";

    const chk = document.createElement("div");
    chk.className = "todoCheck" + (done ? " on":"");
    chk.textContent = done ? "✓" : "";
    chk.onclick = ()=>{
      const newDone = !isTodoDone(dateStr, day, seg.start, seg.data);
      setTodoDone(dateStr, day, seg.start, seg.data, newDone);
      renderTodoToday();
    };

    const txt = document.createElement("div");
    txt.className = "todoText";

    const title = document.createElement("div");
    title.className = "todoTitle";
    title.textContent = seg.data.title || "할 일";

    const memo = document.createElement("div");
    memo.className = "todoMemo";
    memo.textContent = seg.data.memo ? ellipsize(seg.data.memo, 46) : "(세부내용 없음)";

    const meta = document.createElement("div");
    meta.className = "todoMeta";
    meta.textContent = slotRangeText(seg.start, seg.endEx);

    txt.appendChild(title);
    txt.appendChild(memo);
    txt.appendChild(meta);

    item.appendChild(chk);
    item.appendChild(txt);

    // ✅ 일정 누르면 "보기만" 모달 (이동/수정 없음)
    item.onclick = (e)=>{
      if(e.target === chk) return;
      openTodoViewModal(day, seg);
    };

    list.appendChild(item);
  }

  // all done message
  if(doneCount === segs.length){
    $("todoDoneMsg").style.display = "block";
  }
}

/* ===== Navigation buttons ===== */
$("btnGoTimetable").onclick = ()=>{
  currentDay = todayScheduleDay();
  drawDaysRow();
  showScreen("timetable");
};
$("btnGoCalendar").onclick = ()=> showScreen("calendar");
$("btnGoSummary") && ($("btnGoSummary").onclick = ()=> showScreen("summary"));
$("btnGoSelf") && ($("btnGoSelf").onclick = ()=> showScreen("self"));

/* ===== Calendar (date event: 1 per date) ===== */
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();
let selectedDateStr = "";

const DOW = ["일","월","화","수","목","금","토"];
function toDateStr(y,m0,d){ return `${y}-${pad(m0+1)}-${pad(d)}`; }
function daysInThisMonth(y,m0){ return new Date(y,m0+1,0).getDate(); }

function eventKey(dateStr){ return `${EVENT_PREFIX}${dateStr}`; }
function loadEvent(dateStr){
  const raw = localStorage.getItem(eventKey(dateStr));
  if(!raw) return null;
  try{ return JSON.parse(raw); }catch{ return null; }
}
function saveEvent(dateStr, ev){ localStorage.setItem(eventKey(dateStr), JSON.stringify(ev)); }
function deleteEvent(dateStr){ localStorage.removeItem(eventKey(dateStr)); }

$("calPrev").onclick = ()=>{
  calMonth--;
  if(calMonth<0){ calMonth=11; calYear--; }
  renderCalendar();
};
$("calNext").onclick = ()=>{
  calMonth++;
  if(calMonth>11){ calMonth=0; calYear++; }
  renderCalendar();
};

function renderCalendar(){
  const grid = $("calGrid");
  grid.innerHTML = "";

  $("calTitle").textContent = `${calYear}년 ${calMonth+1}월`;

  for(const w of DOW){
    const h = document.createElement("div");
    h.className="calDow";
    h.textContent = w;
    grid.appendChild(h);
  }

  const first = new Date(calYear, calMonth, 1);
  const startDow = first.getDay();
  const dim = daysInThisMonth(calYear, calMonth);
  const todayStr = todayDateStr();

  for(let i=0;i<startDow;i++){
    const c = document.createElement("div");
    c.className="calCell mutedCell";
    c.textContent="";
    grid.appendChild(c);
  }

  for(let d=1; d<=dim; d++){
    const dateStr = toDateStr(calYear, calMonth, d);
    const ev = loadEvent(dateStr);

    const cell = document.createElement("div");
    cell.className="calCell";
    if(dateStr===selectedDateStr) cell.classList.add("active");
    if(dateStr===todayStr) cell.classList.add("todayCell");

    // ✅ flash highlight
    if(flashCAL && flashCAL.dateStr===dateStr && Date.now()<flashCAL.until){
      cell.classList.add("flash");
    }

    const num = document.createElement("div");
    num.className="calDayNum";
    num.textContent = String(d);
    cell.appendChild(num);

    const title = document.createElement("div");
    title.className="calEventTitle";
    title.textContent = ev?.title ? ev.title : "";
    cell.appendChild(title);

    if(ev?.colorIndex!=null){
      cell.style.background = colorByIndex(ev.colorIndex);
      cell.style.borderColor = "rgba(255,255,255,.20)";
    }

    cell.onclick = ()=>{
      selectedDateStr = dateStr;
      $("calSelectedText").textContent = `${selectedDateStr}`;
      renderCalendar();
      renderSelectedEventCard();
    };

    grid.appendChild(cell);
  }

  // default select: today if none
  if(!selectedDateStr){
    const now = new Date();
    selectedDateStr = toDateStr(now.getFullYear(), now.getMonth(), now.getDate());
    $("calSelectedText").textContent = `${selectedDateStr}`;
  }
}

function renderSelectedEventCard(){
  if(!selectedDateStr){
    $("eventTitle").textContent = "날짜를 눌러줘";
    $("eventDesc").textContent = "-";
    $("eventDot").style.background = "rgba(255,255,255,.18)";
    $("btnEventAddOrEdit").textContent = "이벤트 추가";
    $("btnEventDelete").style.display = "none";
    return;
  }
  const ev = loadEvent(selectedDateStr);
  if(!ev){
    $("eventTitle").textContent = "이벤트 없음.";
    $("eventDesc").textContent = "-";
    $("eventDot").style.background = "rgba(255,255,255,.18)";
    $("btnEventAddOrEdit").textContent = "이벤트 추가";
    $("btnEventDelete").style.display = "none";
  }else{
    $("eventTitle").textContent = ev.title || "이벤트";
    $("eventDesc").textContent = ev.desc ? ev.desc : "(설명 없음)";
    $("eventDot").style.background = colorByIndex(ev.colorIndex ?? 0);
    $("btnEventAddOrEdit").textContent = "이벤트 수정";
    $("btnEventDelete").style.display = "inline-block";
  }
}

/* Event modal */
const modalEvent = $("modalEvent");
const eventPalette = $("eventPalette");
let selectedEventColor = 4; // default 보라

function buildEventPalette(){
  eventPalette.innerHTML = "";
  COLOR_PALETTE.forEach((c, idx)=>{
    const b = document.createElement("button");
    b.type="button";
    b.className="colorBtn";
    b.style.background = c.val;
    b.title = c.name;
    b.onclick = ()=>{
      selectedEventColor = idx;
      refreshEventPalette();
    };
    eventPalette.appendChild(b);
  });
}
function refreshEventPalette(){
  [...eventPalette.children].forEach((el, idx)=>{
    el.classList.toggle("active", idx===selectedEventColor);
  });
}
buildEventPalette();

function openEventModal(){
  if(!selectedDateStr){ alert("날짜를 먼저 눌러줘"); return; }

  const ev = loadEvent(selectedDateStr);
  $("eventModalDate").textContent = selectedDateStr;

  if(!ev){
    $("eventModalTitle").textContent = "이벤트 추가";
    $("eventInputTitle").value = "";
    $("eventInputDesc").value = "";
    selectedEventColor = 4;
  }else{
    $("eventModalTitle").textContent = "이벤트 수정";
    $("eventInputTitle").value = ev.title || "";
    $("eventInputDesc").value = ev.desc || "";
    selectedEventColor = ev.colorIndex ?? 4;
  }

  refreshEventPalette();
  openModal(modalEvent);
  setTimeout(()=> $("eventInputTitle").focus(), 0);
}

$("btnEventAddOrEdit").onclick = ()=> openEventModal();
$("btnCloseEvent").onclick = ()=> closeModal(modalEvent);
$("btnEventCancel").onclick = ()=> closeModal(modalEvent);
modalEvent.addEventListener("click",(e)=>{ if(e.target===modalEvent) closeModal(modalEvent); });

$("btnEventSave").onclick = ()=>{
  if(!selectedDateStr) return;
  const title = $("eventInputTitle").value.trim();
  if(!title){ alert("제목은 꼭 넣어줘"); return; }

  const desc = $("eventInputDesc").value.trim();

  saveEvent(selectedDateStr, { title, desc, colorIndex: selectedEventColor });

  closeModal(modalEvent);
  renderCalendar();
  renderSelectedEventCard();
  toast("<b>이벤트 저장됨</b>");
};

$("btnEventDelete").onclick = ()=>{
  if(!selectedDateStr) return;
  if(!confirm("이 이벤트를 삭제할까?")) return;
  deleteEvent(selectedDateStr);
  renderCalendar();
  renderSelectedEventCard();
  toast("<b>이벤트 삭제됨</b>");
};

/* ===== Integrated Search ===== */
const modalSearch = $("modalSearch");
$("btnSearch").onclick = ()=>{
  $("searchInput").value = "";
  $("searchResults").innerHTML = "";
  $("searchEmpty").style.display="none";
  $("searchCount").textContent = "-";
  openModal(modalSearch);
  setTimeout(()=> $("searchInput").focus(), 0);
};
$("btnCloseSearch").onclick = ()=> closeModal(modalSearch);
modalSearch.addEventListener("click",(e)=>{ if(e.target===modalSearch) closeModal(modalSearch); });

function normalize(s){ return (s||"").toLowerCase(); }

function allCalendarEvents(){
  const out = [];
  for(let i=0;i<localStorage.length;i++){
    const k = localStorage.key(i);
    if(!k || !k.startsWith(EVENT_PREFIX)) continue;
    const dateStr = k.slice(EVENT_PREFIX.length);
    const ev = loadEvent(dateStr);
    if(ev && (ev.title || ev.desc)){
      out.push({ dateStr, ...ev });
    }
  }
  return out;
}

function searchAll(q){
  const query = normalize(q.trim());
  if(!query) return [];

  const res = [];

  // timetable: search across all days segments
  for(const d of DAYS){
    const segs = segments(d);
    for(const seg of segs){
      const title = seg.data?.title || "";
      const memo  = seg.data?.memo  || "";
      if(normalize(title).includes(query) || normalize(memo).includes(query)){
        res.push({
          kind:"tt",
          day:d,
          start:seg.start,
          endEx:seg.endEx,
          title,
          memo
        });
      }
    }
  }

  // calendar events
  for(const ev of allCalendarEvents()){
    const title = ev.title || "";
    const desc  = ev.desc || "";
    if(normalize(title).includes(query) || normalize(desc).includes(query)){
      res.push({
        kind:"cal",
        dateStr: ev.dateStr,
        title,
        desc,
        colorIndex: ev.colorIndex ?? 0
      });
    }
  }

  return res;
}

function renderSearchResults(items){
  const box = $("searchResults");
  box.innerHTML = "";
  $("searchEmpty").style.display = items.length ? "none":"block";
  $("searchCount").textContent = items.length ? `${items.length}개` : "0개";

  for(const it of items){
    const card = document.createElement("div");
    card.className = "sItem";

    const top = document.createElement("div");
    top.className = "sTop";

    const left = document.createElement("div");
    left.style.minWidth="0";

    const tag = document.createElement("div");
    tag.className = "sTag";
    tag.textContent = it.kind==="tt" ? "시간표" : "캘린더";

    const title = document.createElement("div");
    title.className = "sTitle";
    title.textContent = it.title || "(제목 없음)";

    const sub = document.createElement("div");
    sub.className = "sSub";

    if(it.kind==="tt"){
      sub.textContent = `${it.day}요일 · ${slotRangeText(it.start,it.endEx)} · ${it.memo ? ellipsize(it.memo, 54) : ""}`;
    }else{
      sub.textContent = `${it.dateStr} · ${it.desc ? ellipsize(it.desc, 54) : ""}`;
    }

    left.appendChild(title);
    left.appendChild(sub);

    top.appendChild(left);
    top.appendChild(tag);

    card.appendChild(top);

    // click -> jump + flash (no edit modal)
    card.onclick = ()=>{
      closeModal(modalSearch);

      if(it.kind==="tt"){
        currentDay = it.day;
        drawDaysRow();
        showScreen("timetable");
        setFlashTimetable(it.day, it.start, it.endEx);
      }else{
        const [y,mm,dd] = it.dateStr.split("-").map(n=>parseInt(n,10));
        calYear = y;
        calMonth = mm-1;
        selectedDateStr = it.dateStr;
        showScreen("calendar");
        setFlashCalendar(it.dateStr);
        renderSelectedEventCard();
      }
    };

    box.appendChild(card);
  }
}

let searchTimer = null;
$("searchInput").addEventListener("input", ()=>{
  clearTimeout(searchTimer);
  searchTimer = setTimeout(()=>{
    const q = $("searchInput").value;
    const items = searchAll(q);
    renderSearchResults(items);
  }, 120);
});

/* ===== Boot ===== */
function boot(){
  document.body.classList.toggle("light", localStorage.getItem(K.themeLight)==="1");
  $("pMonthBlock").style.display = localStorage.getItem(K.showMonth)==="1" ? "block":"none";
  $("pYearBlock").style.display  = localStorage.getItem(K.showYear)==="1"  ? "block":"none";

  currentDay = "월";
  drawDaysRow();

  // calendar select today
  const now = new Date();
  calYear = now.getFullYear();
  calMonth = now.getMonth();
  selectedDateStr = toDateStr(calYear, calMonth, now.getDate());
  $("calSelectedText").textContent = selectedDateStr;

  renderCalendar();
  renderSelectedEventCard();
  drawTimetableAll();
  updateHomeNowNext();
  updateProgressBars();
  renderTodoToday();
  renderFutureSummary();
  checkFutureDue(false);

  todoOnlyView = localStorage.getItem(K.todoOnly)==="1";
  syncTodoOnlyBtn();
}
boot();

/* update home now/next periodically + keep todo fresh */
setInterval(()=> {
  updateHomeNowNext();
  renderTodoToday();
}, 30000);



/* ======================================================================
   AI SUMMARY + SELF MANAGEMENT (v4.4 add-on)
   - 하루 요약: 2x2 사분면, 재요약 시 내용/표현 변화
   - AI 코칭: 10개 이하 Q/A → 상태 요약 + 추천 주간 시간표 생성 + 프리셋 저장
   - 할 일 배치 코치: 시간표 기반 결론/이유 + 저장/삭제
====================================================================== */

const K2 = {
  aiSummaryPrefix: V42 + "ai_summary_",
  aiCoachPrefix: V42 + "ai_coach_",
  aiTasks: V42 + "ai_tasks"
};

function todayKeyDate(){
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
}

function safeEl(id){ return document.getElementById(id); }

function renderDailySummaryScreen(){
  const dateStr = todayKeyDate();
  const meta = safeEl("summaryMeta");
  if(meta) meta.textContent = dateStr;

  const saved = loadDailySummary(dateStr);
  if(saved){
    showSummary(saved);
  }else{
    showSummaryEmpty();
  }
}

function showSummaryEmpty(){
  const empty = safeEl("summaryEmpty");
  const wrap = safeEl("summaryWrap");
  if(empty) empty.style.display = "block";
  if(wrap) wrap.style.display = "none";
}

function showSummary(data){
  const empty = safeEl("summaryEmpty");
  const wrap = safeEl("summaryWrap");
  if(empty) empty.style.display = "none";
  if(wrap) wrap.style.display = "block";

  setHTML("sumTL", data.tlHTML || "");
  setHTML("sumTR", data.trHTML || "");
  setHTML("sumBL", data.blHTML || "");
  setHTML("sumBR", data.brHTML || "");

  const meta = safeEl("summaryMeta");
  if(meta){
    const t = data.generatedAt ? new Date(data.generatedAt) : null;
    meta.textContent = t ? `${todayKeyDate()} · ${pad(t.getHours())}:${pad(t.getMinutes())}` : todayKeyDate();
  }
}

function setHTML(id, html){
  const el = safeEl(id);
  if(el) el.innerHTML = html;
}

function loadDailySummary(dateStr){
  try{
    const raw = localStorage.getItem(K2.aiSummaryPrefix + dateStr);
    if(!raw) return null;
    return JSON.parse(raw);
  }catch{ return null; }
}

function saveDailySummary(dateStr, obj){
  localStorage.setItem(K2.aiSummaryPrefix + dateStr, JSON.stringify(obj));
}

function collectTodaySegments(){
  const day = todayScheduleDay();
  const segs = segments(day);
  // only real segments with title
  const real = segs.filter(s=>s.data && (s.data.title||"").trim().length);
  return { day, segs: real };
}

function collectTodayCalendar(){
  const dateStr = todayKeyDate();
  const ev = loadEvent(dateStr);
  return { dateStr, ev };
}

function classifyTitle(title){
  const t = (title||"").toLowerCase();
  const has = (...ks)=> ks.some(k=>t.includes(k));
  if(has("학교","등교","수업","야자")) return "학교";
  if(has("학원","과외","보충")) return "학원";
  if(has("화학","생명","생과","물리","지구","과학","실험")) return "과학";
  if(has("수학","미적","기하","확통","수1","수2")) return "수학";
  if(has("영어","eng","단어","독해")) return "영어";
  if(has("국어","문학","비문학","독서")) return "국어";
  if(has("사회","역사","한국사","정치","경제","지리","윤리")) return "사회";
  if(has("운동","헬스","런","조깅","농구","축구","체육")) return "운동";
  if(has("게임","롤","발로","브롤","메이플")) return "게임";
  if(has("휴식","잠","수면","쉬기")) return "휴식";
  return "기타";
}

function summarizeCategories(segs){
  const map = {};
  for(const s of segs){
    const c = classifyTitle(s.data.title);
    map[c] = (map[c]||0) + (s.endEx - s.start);
  }
  const arr = Object.entries(map).sort((a,b)=>b[1]-a[1]);
  return arr;
}

function endTimeText(segs){
  if(!segs.length) return "집에 돌아오는 시간이 애매";
  const last = segs[segs.length-1];
  return `${slotToTime(last.endEx)}쯤`;
}

function pick(arr, idx){ return arr[idx % arr.length]; }

function buildSummaryHTML(variant){
  const { day, segs } = collectTodaySegments();
  const { ev } = collectTodayCalendar();
  const cats = summarizeCategories(segs);
  const topCat = cats.length ? cats[0][0] : "일정 없음";

  // Build TL (timetable list)
  const tl = [];
  tl.push(`<div class="aiH">⏱️ <span>오늘 시간표</span><span class="tag">${day}요일</span></div>`);
  if(!segs.length){
    tl.push(`<div class="muted">오늘 시간표에 등록된 일정이 없어.</div>`);
  }else{
    tl.push(`<ol class="aiList">`);
    for(const s of segs){
      const title = esc(s.data.title||"");
      const memo = esc(s.data.memo||"");
      const range = esc(slotRangeText(s.start, s.endEx));
      tl.push(`<li><b>${range}</b> · ${title}${memo?`<div class="muted small">└ ${memo}</div>`:""}</li>`);
    }
    tl.push(`</ol>`);
  }

  // BL (calendar + details)
  const bl = [];
  bl.push(`<div class="aiH">📅 <span>캘린더 / 세부내용</span><span class="tag">${todayKeyDate()}</span></div>`);
  if(ev && (ev.title||"").trim()){
    bl.push(`<div><b>${esc(ev.title)}</b></div>`);
    if(ev.memo) bl.push(`<div class="muted" style="margin-top:6px">${esc(ev.memo)}</div>`);
  }else{
    bl.push(`<div class="muted">오늘 캘린더 메모는 비어있어.</div>`);
  }
  if(segs.some(s=>s.data.memo && s.data.memo.trim())){
    bl.push(`<div class="hr" style="margin:10px 0"></div>`);
    bl.push(`<div class="muted small">* 시간표 세부내용 중 중요한 것만 다시 모았어</div>`);
    bl.push(`<ul class="aiList">`);
    segs.filter(s=>s.data.memo && s.data.memo.trim()).slice(0,8).forEach(s=>{
      bl.push(`<li><b>${esc(s.data.title)}</b> : ${esc(ellipsize(s.data.memo, 90))}</li>`);
    });
    bl.push(`</ul>`);
  }

  // TR (one-line coach)
  const endT = endTimeText(segs);
  const oneLineTemplates = [
    `오늘은 <u>${topCat}</u> 비중이 꽤 커. ${endT} 집에 오니까, 돌아와서 <b>딱 20분만 복습</b> 하면 컨디션이 유지돼 🔥`,
    `오늘은 <u>${topCat}</u> 느낌이 강한 날이야. ${endT} 이후엔 <b>머리 비우는 10분</b> + <b>핵심만 정리</b> ㄱㄱ ✍️`,
    `오늘은 <u>${topCat}</u> 일정이 중심이네. ${endT}쯤 끝나면 <b>샤워→가벼운 정리</b> 루틴으로 마무리하면 완벽 🧠`
  ];
  const tr = [];
  tr.push(`<div class="aiH">🧭 <span>오늘 한줄 코치</span><span class="tag">AI</span></div>`);
  tr.push(`<div class="aiLine">${pick(oneLineTemplates, variant)}</div>`);
  if(cats.length>1){
    const second = cats[1][0];
    tr.push(`<div class="muted" style="margin-top:8px">+ 그리고 <b>${esc(second)}</b>도 같이 섞여있어. 전환이 잦을수록 <u>메모 1줄</u>이 도움됨.</div>`);
  }

  // BR (recommended actions)
  const br = [];
  br.push(`<div class="aiH">✅ <span>추천 행동</span><span class="tag">팁</span></div>`);
  const tipSets = [];

  // subject-specific tips
  const catNames = cats.map(x=>x[0]);
  if(catNames.includes("과학")){
    tipSets.push([
      `🔬 <b>과학 시간 팁</b>: 수업 중 “정의/공식/예외”만 <u>세 줄</u>로 적어두면 복습이 진짜 빨라져.`,
      `🧪 <b>문제/실험</b>: 실수한 이유를 “개념 부족 vs 계산 실수”로 갈라서 체크해.`
    ]);
  }
  if(catNames.includes("수학")){
    tipSets.push([
      `📐 <b>수학 시간 팁</b>: 오늘 한 문제라도 <u>풀이 흐름</u>을 말로 설명해보면 기억이 박힘.`,
      `🧩 <b>오답</b>: 틀린 이유 1문장 + 다음엔 뭐부터 볼지 1문장만. 길게 쓰지 말기.`
    ]);
  }
  if(catNames.includes("학교")){
    tipSets.push([
      `🏫 <b>학교 컨디션</b>: 쉬는시간엔 “핵심 키워드 3개”만 정리해도 오늘이 정리됨.`,
      `💧 <b>기본</b>: 물 한 번 마실 때마다 집중력이 올라가. 진짜임.`
    ]);
  }
  // always include sleep tip but vary
  const sleepTips = [
    `🌙 <b>자기 전 수면 준비</b>: 내일 해야 할 일 3개만 적고, <u>핸드폰은 침대 밖</u>에 두기.`,
    `😴 <b>수면 루틴</b>: 불 끄기 20분 전부터 조명 낮추고, 오늘 한 일 “칭찬 1줄” 남기면 뇌가 안정됨.`,
    `🛌 <b>마무리</b>: 내일 첫 일정 확인 → 알람 확인 → 바로 눕기. 딴 생각 길게 금지.`
  ];

  // choose 2 tips sets + sleep
  const chosen = [];
  for(const set of tipSets){
    if(chosen.length>=2) break;
    chosen.push(set);
  }
  const flat = chosen.flat();
  flat.push(pick(sleepTips, variant));

  br.push(`<ol class="aiList">`);
  flat.slice(0,4).forEach(t=> br.push(`<li>${t}</li>`));
  br.push(`</ol>`);

  return {
    tlHTML: tl.join(""),
    trHTML: tr.join(""),
    blHTML: bl.join(""),
    brHTML: br.join("")
  };
}

function esc(s){
  return String(s||"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
}

/* Buttons for summary */
if(safeEl("btnMakeSummary")){
  safeEl("btnMakeSummary").onclick = ()=>{
    const dateStr = todayKeyDate();
    const prev = loadDailySummary(dateStr);
    const variant = prev ? ((prev.variant||0)+1) : 0;
    const built = buildSummaryHTML(variant);
    const obj = { dateStr, variant, generatedAt: Date.now(), ...built };
    saveDailySummary(dateStr, obj);
    showSummary(obj);
    toast("<b>하루 요약 완료</b>");
  };
}
if(safeEl("btnReSummary")){
  safeEl("btnReSummary").onclick = ()=>{
    const dateStr = todayKeyDate();
    const prev = loadDailySummary(dateStr);
    const variant = prev ? ((prev.variant||0)+1) : 1;
    const built = buildSummaryHTML(variant);
    const obj = { dateStr, variant, generatedAt: Date.now(), ...built };
    saveDailySummary(dateStr, obj);
    showSummary(obj);
    toast("<b>요약 다시 작성됨</b>");
  };
}

/* ===================== AI COACH (Self) ===================== */
const modalCoach = safeEl("modalCoach");
const coachChat = safeEl("coachChat");

function openCoach(){
  if(!modalCoach) return;
  openModal(modalCoach);
  startCoachFlow();
}
function closeCoach(){
  if(!modalCoach) return;
  closeModal(modalCoach);
}

safeEl("btnOpenCoach") && (safeEl("btnOpenCoach").onclick = openCoach);
safeEl("btnCloseCoach") && (safeEl("btnCloseCoach").onclick = closeCoach);
modalCoach && modalCoach.addEventListener("click", (e)=>{ if(e.target===modalCoach) closeCoach(); });

const coachState = {
  step: 0,
  answers: [],
  fixed: [],
  done: false,
  aiWeekObj: null,
  aiWeekName: ""
};

function coachAddMsg(role, html){
  if(!coachChat) return;
  const row = document.createElement("div");
  row.className = "msgRow " + (role==="me" ? "me":"ai");
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.innerHTML = html;
  row.appendChild(bubble);
  coachChat.appendChild(row);
  coachChat.scrollTop = coachChat.scrollHeight;
}

function startCoachFlow(){
  coachState.step = 0;
  coachState.answers = [];
  coachState.fixed = [];
  coachState.done = false;
  coachState.aiWeekObj = null;
  coachState.aiWeekName = "";
  if(coachChat) coachChat.innerHTML = "";
  safeEl("coachActions") && (safeEl("coachActions").style.display="none");
  safeEl("btnCoachSavePreset") && (safeEl("btnCoachSavePreset").disabled = true);

  coachAddMsg("ai", `<b>오케이.</b> 내가 질문 몇 개만 하고, 끝나면 <u>상태 요약 + 추천 시간표</u> 만들어줄게 😎`);
  coachAskNext();
}

const coachQuestions = [
  { key:"sleep", q: "요즘 보통 몇 시에 자고 몇 시에 일어나? (대충)" },
  { key:"focus", q: "공부/집중이 잘 되는 시간대는? (아침/점심/저녁/밤)" },
  { key:"energy", q: "학교에서 컨디션은 어때? (좋음/보통/나쁨 + 이유 짧게)" },
  { key:"goal", q: "요즘 제일 올리고 싶은 건 뭐야? (성적/체력/수면/멘탈/습관 중 택1~2)" },
  { key:"stress", q: "요즘 힘든 거 하나만 말해줘. (예: 숙제, 피곤, 집중 안됨)" }
];

function coachAskNext(){
  if(coachState.step < coachQuestions.length){
    const dyn = buildScheduleAwareQuestion();
    if(coachState.step===2 && dyn){ // after a couple questions
      coachAddMsg("ai", dyn);
    }
    const q = coachQuestions[coachState.step];
    coachAddMsg("ai", `Q${coachState.step+1}. ${esc(q.q)}`);
    return;
  }
  // fixed schedule selection (last question)
  coachAskFixedSchedules();
}

function buildScheduleAwareQuestion(){
  // Look for common schedule item like 학교
  const wk = exportWeeklyData();
  const counts = {};
  for(const d of DAYS){
    for(const v of wk.data[d]){
      if(!v || !(v.title||"").trim()) continue;
      const name = v.title.trim();
      counts[name] = (counts[name]||0)+1;
    }
  }
  const top = Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];
  if(!top) return "";
  const name = top[0];
  if(name.includes("학교")){
    return `참고로 시간표 보니까 <b>${esc(name)}</b>가 자주 보이네. <u>학교에서 컨디션</u>은 진짜 중요한 포인트야.`;
  }
  return `시간표에 <b>${esc(name)}</b>가 많이 보여. 이 일정 끝나고 지치진 않는지 느낌 말해줘도 좋아.`;
}

function coachAnswer(text){
  const q = coachQuestions[coachState.step];
  coachState.answers.push({ key: q ? q.key : "unknown", text });
  coachState.step++;
}

function coachAskFixedSchedules(){
  // derive candidates from current schedule
  const wk = exportWeeklyData();
  const map = {};
  for(const d of DAYS){
    const segs = segments(d);
    for(const s of segs){
      const title = (s.data?.title||"").trim();
      if(!title) continue;
      const norm = title;
      map[norm] = (map[norm]||0) + 1;
    }
  }
  let cands = Object.entries(map).sort((a,b)=>b[1]-a[1]).map(x=>x[0]);
  // prioritize 학교/학원
  cands = cands.sort((a,b)=>{
    const aa = (a.includes("학교")||a.includes("학원")) ? 1:0;
    const bb = (b.includes("학교")||b.includes("학원")) ? 1:0;
    return bb-aa;
  }).slice(0,10);

  const list = cands.length ? cands : ["학교", "학원"];
  const rows = list.map((t,i)=> {
    const id = `fix_${i}`;
    return `<div class="checkRow"><input type="checkbox" id="${id}" data-title="${esc(t)}" checked>
              <label for="${id}"><b>${esc(t)}</b> <span class="muted small">(빠질 수 없음)</span></label></div>`;
  }).join("");

  coachAddMsg("ai", `<b>마지막 질문!</b> 빠질 수 없는 일정을 체크해줘. (학교/학원 같은 거)<div class="checkList" id="coachFixedList">${rows}</div><div style="margin-top:8px"><button class="btn2 green" id="btnCoachFixedDone">선택 완료</button></div>`);
  setTimeout(()=>{
    const btn = document.getElementById("btnCoachFixedDone");
    if(btn) btn.onclick = ()=>{
      const boxes = Array.from(document.querySelectorAll("#coachFixedList input[type=checkbox]"));
      const fixed = boxes.filter(b=>b.checked).map(b=>b.getAttribute("data-title")||"").filter(Boolean);
      coachState.fixed = fixed;
      coachAddMsg("me", fixed.length ? fixed.map(x=>`✅ ${esc(x)}`).join("<br>") : "(없음)");
      coachFinish();
    };
  }, 0);
}

function coachFinish(){
  // Build state summary
  const ans = {};
  coachState.answers.forEach(a=> ans[a.key]=a.text);

  const focus = (ans.focus||"").toLowerCase();
  const preferMorning = focus.includes("아침");
  const preferNight = focus.includes("밤") || focus.includes("저녁");

  const wk = exportWeeklyData();
  const newWk = JSON.parse(JSON.stringify(wk)); // deep-ish clone
  // clear any previous AI blocks marker (title starts with "AI:")
  for(const d of DAYS){
    for(let i=0;i<48;i++){
      const v = newWk.data[d][i];
      if(v && (v.title||"").startsWith("AI:")) newWk.data[d][i]=null;
    }
  }

  // Insert AI blocks into free slots
  function placeBlock(day, start, len, title, memo, colorIndex){
    for(let i=0;i<len;i++){
      if(newWk.data[day][start+i]) return false;
    }
    const obj = { title, memo, colorIndex, todoOn:false };
    for(let i=0;i<len;i++) newWk.data[day][start+i]=obj;
    return true;
  }

  for(const d of DAYS){
    // find a 1h free slot in preferred time
    const candidates = [];
    if(preferMorning){
      candidates.push(...[16,18,20,22]); // 8-11
    }
    if(preferNight){
      candidates.push(...[38,40,42,44]); // 19-22
    }
    if(!candidates.length) candidates.push(...[20,22,24,40,42]);

    // don't overlap fixed titles: we won't move them anyway; just find free
    let placed1=false, placed2=false;
    for(const st of candidates){
      if(placeBlock(d, st, 2, "AI: 복습", "오늘 수업/학원 핵심 3개만 정리", 7)){ placed1=true; break; }
    }
    // second: 운동 or 정리
    const candidates2 = [36,38,40,42];
    for(const st of candidates2){
      if(placeBlock(d, st, 2, "AI: 루틴", "가벼운 스트레칭/산책 + 내일 준비", 6)){ placed2=true; break; }
    }
  }

  coachState.aiWeekObj = { v:43, type:"week", data: newWk.data };
  coachState.aiWeekName = `AI 추천 (${todayKeyDate()})`;

  const statusLines = [];
  statusLines.push(`🧠 <b>현재 상태</b>`);
  if(ans.sleep) statusLines.push(`- 수면: ${esc(ans.sleep)}`);
  if(ans.focus) statusLines.push(`- 집중 시간대: <u>${esc(ans.focus)}</u>`);
  if(ans.goal) statusLines.push(`- 목표: ${esc(ans.goal)}`);
  if(ans.stress) statusLines.push(`- 부담 포인트: ${esc(ans.stress)}`);

  statusLines.push(`<div class="hr" style="margin:10px 0"></div>`);
  statusLines.push(`📌 <b>내가 만든 추천 주간 시간표</b>: 기존 시간표는 건드리지 않고, 빈 칸에 “복습/루틴”을 채웠어.`);
  statusLines.push(`<div class="muted small" style="margin-top:6px">프리셋으로 저장하면 시간표 탭에서 언제든 불러올 수 있어.</div>`);

  coachAddMsg("ai", `<div class="aiPanel">${statusLines.join("<br>")}</div>`);
  coachAddMsg("ai", `원하면 지금 바로 <b>프리셋 저장</b> 할래? (저장은 1~5번 중 선택)`);

  coachState.done = true;
  const act = safeEl("coachActions");
  if(act) act.style.display = "flex";
  const saveBtn = safeEl("btnCoachSavePreset");
  if(saveBtn){ saveBtn.disabled = false; }
}

function coachSend(){
  const input = safeEl("coachInput");
  if(!input) return;
  const text = input.value.trim();
  if(!text) return;
  input.value = "";
  coachAddMsg("me", esc(text).replaceAll("\n","<br>"));

  if(!coachState.done){
    coachAnswer(text);
    // stop at 10 questions max (5 Q + fixed)
    coachAskNext();
  }else{
    coachAddMsg("ai", "지금은 <b>프리셋 저장</b> 버튼 누르면 끝이야 😄");
  }
}

safeEl("btnCoachSend") && (safeEl("btnCoachSend").onclick = coachSend);
safeEl("coachInput") && safeEl("coachInput").addEventListener("keydown",(e)=>{ if(e.key==="Enter") coachSend(); });

safeEl("btnCoachRestart") && (safeEl("btnCoachRestart").onclick = ()=> startCoachFlow());

/* ===== AI Preset Save modal ===== */
const modalAIPresetSave = safeEl("modalAIPresetSave");
safeEl("btnCoachSavePreset") && (safeEl("btnCoachSavePreset").onclick = ()=>{
  if(!coachState.aiWeekObj){ toast("아직 추천 시간표가 없어"); return; }
  openAIPresetSave();
});
safeEl("btnCloseAIPresetSave") && (safeEl("btnCloseAIPresetSave").onclick = ()=> closeModal(modalAIPresetSave));
modalAIPresetSave && modalAIPresetSave.addEventListener("click",(e)=>{ if(e.target===modalAIPresetSave) closeModal(modalAIPresetSave); });

function openAIPresetSave(){
  if(!modalAIPresetSave) return;
  renderAIPresetList();
  openModal(modalAIPresetSave);
}

function renderAIPresetList(){
  const box = safeEl("aiPresetList");
  if(!box) return;
  const arr = loadPresets();
  box.innerHTML = "";
  arr.forEach(p=>{
    const row = document.createElement("div");
    row.className = "presetRow";
    row.innerHTML = `
      <div class="presetLeft">
        <div class="presetName"><b>${esc(presetLabel(p))}</b>${p.has?` <span class="muted small">(저장됨)</span>`:` <span class="muted small">(비어있음)</span>`}</div>
        <div class="presetMeta muted small">${p.has ? "기존 프리셋을 덮어쓸 수 있어" : "여기에 저장 가능"}</div>
      </div>
      <div class="presetActions">
        <button class="btn2 green">여기에 저장</button>
      </div>`;
    row.querySelector("button").onclick = ()=>{
      const ok = p.has ? confirm(`${presetLabel(p)}에 덮어쓸까?`) : true;
      if(!ok) return;
      const code = encodeCode(coachState.aiWeekObj);
      p.code = code;
      p.has = true;
      p.name = coachState.aiWeekName;
      savePresets(arr);
      toast("<b>프리셋 저장 완료</b>");
      closeModal(modalAIPresetSave);
    };
    box.appendChild(row);
  });
}

/* ===================== Task Coach ===================== */
const modalTaskCoach = safeEl("modalTaskCoach");
const modalTaskList = safeEl("modalTaskList");

safeEl("btnOpenTaskCoach") && (safeEl("btnOpenTaskCoach").onclick = ()=>{ if(modalTaskCoach) openModal(modalTaskCoach); resetTaskCoachUI(); });
safeEl("btnCloseTaskCoach") && (safeEl("btnCloseTaskCoach").onclick = ()=>{ if(modalTaskCoach) closeModal(modalTaskCoach); });
modalTaskCoach && modalTaskCoach.addEventListener("click",(e)=>{ if(e.target===modalTaskCoach) closeModal(modalTaskCoach); });

safeEl("btnOpenTaskList") && (safeEl("btnOpenTaskList").onclick = ()=>{ if(modalTaskList) openModal(modalTaskList); renderTaskList(); });
safeEl("btnCloseTaskList") && (safeEl("btnCloseTaskList").onclick = ()=>{ if(modalTaskList) closeModal(modalTaskList); });
modalTaskList && modalTaskList.addEventListener("click",(e)=>{ if(e.target===modalTaskList) closeModal(modalTaskList); });

let taskTraits = new Set();
let lastTaskPlan = null;

function resetTaskCoachUI(){
  taskTraits = new Set();
  lastTaskPlan = null;
  const result = safeEl("taskResult");
  if(result) result.innerHTML = "여기에 AI가 결론을 써줄게.";
  safeEl("btnSaveTaskPlan") && (safeEl("btnSaveTaskPlan").style.display="none");
  // chips
  document.querySelectorAll("#taskTraits .chip2").forEach(ch=>{
    ch.classList.remove("on");
    ch.onclick = ()=>{
      const k = ch.getAttribute("data-trait");
      if(taskTraits.has(k)){ taskTraits.delete(k); ch.classList.remove("on"); }
      else { taskTraits.add(k); ch.classList.add("on"); }
    };
  });
}

function loadTasks(){
  try{
    const raw = localStorage.getItem(K2.aiTasks);
    if(!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  }catch{ return []; }
}
function saveTasks(arr){ localStorage.setItem(K2.aiTasks, JSON.stringify(arr)); }

function findGaps(day){
  const segs = segments(day).filter(s=>s.data && (s.data.title||"").trim());
  const gaps = [];
  let cur = 0;
  for(const s of segs){
    if(s.start > cur) gaps.push({start:cur,endEx:s.start});
    cur = Math.max(cur, s.endEx);
  }
  if(cur < 48) gaps.push({start:cur,endEx:48});
  return gaps;
}

function analyzeTask(title, traits){
  const t = title.trim();
  const canSchool = traits.has("school");
  const canShort = traits.has("short");
  const mustHome = traits.has("home");
  const onepm = traits.has("onepm");

  // scan week for best windows
  const suggestions = [];
  for(const d of DAYS){
    const gaps = findGaps(d);
    for(const g of gaps){
      const len = g.endEx - g.start;
      if(onepm){
        const onepmSlot = 26; // 13:00
        if(onepmSlot>=g.start && onepmSlot+2<=g.endEx){
          suggestions.push({day:d, slot:onepmSlot, len:2, reason:"1시에만 가능 조건 충족"});
        }
      }else if(canSchool && canShort){
        // allow 30min gaps
        if(len>=1 && g.start>=16 && g.start<=34){
          suggestions.push({day:d, slot:g.start, len:1, reason:"학교/낮 시간 틈새 활용"});
        }
      }else{
        if(len>=2){
          // prefer after-school (17~22)
          const prefer = Math.max(g.start, 34);
          if(prefer+2<=g.endEx){
            suggestions.push({day:d, slot:prefer, len:2, reason:"하교/학원 후에 몰아서 하기 좋음"});
          }else if(g.start+2<=g.endEx){
            suggestions.push({day:d, slot:g.start, len:2, reason:"빈 시간 확보됨"});
          }
        }
      }
    }
  }

  // choose top 2
  const picks = suggestions.slice(0, 4);

  // Compose result with nicer formatting
  const lines = [];
  lines.push(`🧠 <b>현재 시간표에 따르면</b>`);
  if(!picks.length){
    lines.push(`<div style="margin-top:8px"><b>결론:</b> 이번 주는 빈 칸이 거의 없어 보여. <u>주말</u>이나 <u>아침 짧은 틈</u>을 노리는 게 현실적이야.</div>`);
    lines.push(`<div class="muted" style="margin-top:8px">이유: 연속으로 비는 시간이 짧아서 “짧게 쪼개기”가 필요함.</div>`);
  }else{
    const best = picks[0];
    lines.push(`<div style="margin-top:8px"><b>결론:</b> <u>${best.day}요일 ${slotToTime(best.slot)}</u>쯤 하는 게 제일 좋아 보여 ✅</div>`);
    lines.push(`<div class="muted" style="margin-top:8px">이유: ${esc(best.reason)} + 그 시간대가 상대적으로 비어있어.</div>`);
    if(picks.length>1){
      lines.push(`<div class="hr" style="margin:10px 0"></div>`);
      lines.push(`<b>대안 후보</b>`);
      lines.push(`<ol class="aiList">`);
      picks.slice(0,3).forEach(p=>{
        lines.push(`<li><b>${esc(p.day)}요일 ${esc(slotToTime(p.slot))}</b> (${p.len===1?"30분":"1시간"}) · <span class="muted">${esc(p.reason)}</span></li>`);
      });
      lines.push(`</ol>`);
    }

    // add extra coaching
    if(canSchool){
      lines.push(`<div class="hr" style="margin:10px 0"></div>`);
      lines.push(`🏫 <b>학교에서도 가능</b>이면, 쉬는시간에 <u>5~10분</u>씩 나눠서 “준비/정리” 파트부터 쪼개면 부담이 확 줄어.`);
    }
    if(mustHome){
      lines.push(`<div class="hr" style="margin:10px 0"></div>`);
      lines.push(`🏠 <b>집에서만 가능</b>이면, 집 도착 직후 15분 쉬고 바로 시작하는 게 제일 성공률 높아.`);
    }
  }

  return { title:t, traits:Array.from(traits), html: `<div class="aiPanel">${lines.join("<br>")}</div>` };
}

safeEl("btnAnalyzeTask") && (safeEl("btnAnalyzeTask").onclick = ()=>{
  const title = (safeEl("taskTitle")?.value||"").trim();
  if(!title){ alert("해야 할 일을 먼저 써줘"); return; }
  const plan = analyzeTask(title, taskTraits);
  lastTaskPlan = plan;
  const result = safeEl("taskResult");
  if(result) result.innerHTML = plan.html;
  safeEl("btnSaveTaskPlan") && (safeEl("btnSaveTaskPlan").style.display="inline-flex");
});

safeEl("btnSaveTaskPlan") && (safeEl("btnSaveTaskPlan").onclick = ()=>{
  if(!lastTaskPlan) return;
  const arr = loadTasks();
  arr.unshift({ id: String(Date.now()), ...lastTaskPlan, savedAt: Date.now() });
  saveTasks(arr);
  toast("<b>할 일 저장됨</b>");
  safeEl("btnSaveTaskPlan").style.display="none";
});

function renderTaskList(){
  const box = safeEl("taskList");
  const empty = safeEl("taskListEmpty");
  if(!box) return;
  const arr = loadTasks();
  box.innerHTML = "";
  if(!arr.length){
    if(empty) empty.style.display = "block";
    return;
  }
  if(empty) empty.style.display = "none";

  arr.forEach(item=>{
    const row = document.createElement("div");
    row.className = "presetRow";
    const traitTxt = item.traits && item.traits.length ? item.traits.join(", ") : "-";
    row.innerHTML = `
      <div class="presetLeft">
        <div class="presetName"><b>${esc(item.title)}</b></div>
        <div class="presetMeta muted small">특징: ${esc(traitTxt)}</div>
      </div>
      <div class="presetActions">
        <button class="btn2 ghost">보기</button>
        <button class="btn2 red">삭제</button>
      </div>
    `;
    const btnView = row.querySelectorAll("button")[0];
    const btnDel = row.querySelectorAll("button")[1];

    btnView.onclick = ()=>{
      if(modalTaskCoach){
        openModal(modalTaskCoach);
        resetTaskCoachUI();
        safeEl("taskTitle").value = item.title;
        // set chips
        taskTraits = new Set(item.traits||[]);
        document.querySelectorAll("#taskTraits .chip2").forEach(ch=>{
          const k = ch.getAttribute("data-trait");
          ch.classList.toggle("on", taskTraits.has(k));
        });
        safeEl("taskResult").innerHTML = item.html || "";
      }
    };
    btnDel.onclick = ()=>{
      if(!confirm("삭제할까?")) return;
      const newArr = loadTasks().filter(x=>x.id!==item.id);
      saveTasks(newArr);
      renderTaskList();
    };

    box.appendChild(row);
  });
}

/* ===== Init: ensure summary/self buttons are reachable ===== */
if(safeEl("btnGoSummary") || safeEl("btnGoSelf")){
  // nothing
}
