/* Nexora Lab — Core Complete integrator (Core IDE track).
   Loads registered NXComplete modules into one reachable panel from Tools.
   No AI modules touched. No feature removed. */
(function(){
"use strict";
if(window.__nxCompleteIntegrator)return;window.__nxCompleteIntegrator=1;
window.NXComplete=window.NXComplete||{modules:[]};
var NX=window.NXComplete;
function $(id){return document.getElementById(id)}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function proj(){try{return window.currentProject||null}catch(e){return null}}
function filesRaw(){var p=proj();if(p&&Array.isArray(p.files))return p.files;
 try{if(typeof window.lang==="function"){var l=window.lang();if(l&&Array.isArray(l.files))return l.files}}catch(e){}
 return[]}
function fileIdx(){try{return (window.state&&+window.state.file)||0}catch(e){return 0}}
function curRaw(){var f=filesRaw();return f[fileIdx()]||f[0]||null}
function langOf(name){var m=/\.([a-z0-9]+)$/i.exec(name||"");var e=m?m[1].toLowerCase():"";
 return {py:"python",js:"javascript",mjs:"javascript",ts:"typescript",java:"java",cpp:"cpp",cc:"cpp",cxx:"cpp",hpp:"cpp",c:"c",h:"c",cs:"csharp",go:"go",rs:"rust",html:"html",css:"css",sql:"sql",sh:"bash",json:"json",yml:"yaml",yaml:"yaml",xml:"xml",md:"markdown"}[e]||((e==="php"||e==="kt"||e==="kts"||e==="swift")?"text":e)||"text"}
var settingsCache=null;
function settings(){if(settingsCache)return settingsCache;
 try{settingsCache=JSON.parse(localStorage.getItem("nxCompleteSettings")||"{}")}catch(e){settingsCache={}}
 if(!settingsCache||typeof settingsCache!=="object")settingsCache={};return settingsCache}
function saveSettings(){try{localStorage.setItem("nxCompleteSettings",JSON.stringify(settings()))}catch(e){}}
function toast(m){if(typeof window.toast==="function")window.toast(m)}
function editor(){try{return window.__proMonaco&&window.__proMonaco.editor||null}catch(e){return null}}
function setCode(text){
 var f=curRaw();if(!f){toast("افتح مشروع وملف الأول يا بشمهندس");return false}
 f.code=String(text);
 var ed=editor();
 if(ed&&ed.getModel&&ed.getModel()&&ed.getValue()!==f.code){
   var pos=null;try{pos=ed.getPosition()}catch(e){}
   ed.setValue(f.code);
   if(pos)try{ed.setPosition(pos)}catch(e){}
 }
 try{var ta=$("codeTa")||document.querySelector("textarea.codeTa,textarea#ta");if(ta&&ta.value!==f.code)ta.value=f.code}catch(e){}
 if(typeof window.scheduleSave==="function")window.scheduleSave();
 else if(typeof window.saveNow==="function")window.saveNow();
 if(typeof window.renderEditor==="function")try{window.renderEditor()}catch(e){}
 return true}
function confirmBox(msg){return Promise.resolve(window.confirm?window.confirm(msg):false)}
var panelEl=null;
function ensurePanel(){
 if(panelEl&&document.body.contains(panelEl))return panelEl;
 panelEl=document.createElement("div");panelEl.id="nxCompletePanel";
 panelEl.setAttribute("role","dialog");panelEl.setAttribute("aria-label","أدوات Core IDE الكاملة");
 panelEl.style.cssText="position:fixed;inset:auto 0 0 0;max-height:86dvh;z-index:99990;background:linear-gradient(180deg,#0b0e2e,#05061a);color:#eef;border-top:1px solid #6d28d9;border-radius:18px 18px 0 0;box-shadow:0 -12px 40px rgba(0,0,0,.6);display:none;flex-direction:column;font-family:inherit";
 panelEl.innerHTML='<div style="display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid rgba(139,92,246,.35)">'+
  '<button id="nxCompleteBack" class="btn sm" aria-label="رجوع">رجوع</button>'+
  '<b id="nxCompleteTitle" style="flex:1;font-size:15px">Core IDE الكامل</b>'+
  '<button id="nxCompleteClose" class="btn sm" aria-label="إغلاق">✕</button></div>'+
  '<div id="nxCompleteBody" style="overflow:auto;padding:12px 14px 28px;-webkit-overflow-scrolling:touch"></div>';
 document.body.appendChild(panelEl);
 panelEl.querySelector("#nxCompleteClose").onclick=closePanel;
 panelEl.querySelector("#nxCompleteBack").onclick=openHome;
 return panelEl}
function closePanel(){if(panelEl)panelEl.style.display="none"}
function openPanel(title,html){
 var p=ensurePanel();p.style.display="flex";
 $("nxCompleteTitle").textContent=title||"Core IDE الكامل";
 var b=$("nxCompleteBody");b.innerHTML=html||"";b.scrollTop=0;return b}
function ctx(){
 return {
  project:proj,
  file:function(){var f=curRaw();return f?{name:f.name,content:f.code||"",code:f.code||"",lang:langOf(f.name),raw:f}:null},
  files:function(){return filesRaw().map(function(f){return{name:f.name,content:f.code||"",code:f.code||"",lang:langOf(f.name),raw:f}})},
  setCode:setCode,toast:toast,openPanel:openPanel,closePanel:closePanel,
  editor:editor,monaco:function(){return window.monaco||null},
  settings:settings,saveSettings:saveSettings,confirm:confirmBox,
  storage:{getItem:function(k){try{return localStorage.getItem(k)}catch(e){return null}},
           setItem:function(k,v){try{localStorage.setItem(k,v)}catch(e){}},
           removeItem:function(k){try{localStorage.removeItem(k)}catch(e){}}},
  openFile:function(name,line){
    var fs=filesRaw();for(var i=0;i<fs.length;i++)if(fs[i].name===name){
      if(window.state)window.state.file=i;
      if(typeof window.renderTabs==="function")window.renderTabs();
      if(typeof window.renderEditor==="function")window.renderEditor();
      closePanel();
      var ed=editor();if(ed&&line)setTimeout(function(){try{ed.revealLineInCenter(line);ed.setPosition({lineNumber:line,column:1});ed.focus()}catch(e){}},80);
      return true}
    toast("الملف مش موجود في المشروع الحالي");return false},
  runCell:null,dbQuery:null
 }}
NX.ctx=ctx;NX.openPanel=openPanel;NX.closePanel=closePanel;
function openHome(){
 var mods=NX.modules||[];
 var html='<p style="color:#b9bce0;font-size:13px;line-height:1.8">كل أدوات Core IDE اللي اكتملت في الجولة دي، من مكان واحد. اضغط أي أداة وتشتغل على مشروعك وملفك الحاليين.</p>';
 if(!mods.length)html+='<p>الوحدات لسه بتحمّل… اقفل وافتح تاني.</p>';
 mods.forEach(function(m,mi){
  html+='<h3 style="margin:16px 0 8px;font-size:14px;color:#c4b5fd">'+esc(m.title||m.id)+'</h3><div style="display:flex;flex-wrap:wrap;gap:8px">';
  (m.items||[]).forEach(function(it,ii){
   html+='<button class="btn sm" data-nxc="'+mi+':'+ii+'" style="min-height:40px">'+esc(it.title||it.id)+'</button>'});
  html+='</div>'});
 var b=openPanel("Core IDE الكامل",html);
 b.querySelectorAll("[data-nxc]").forEach(function(btn){
  btn.onclick=function(){
   var parts=btn.dataset.nxc.split(":"),m=mods[+parts[0]],it=m&&m.items[+parts[1]];
   if(!it)return;
   try{var r=it.run(ctx());
     if(r&&typeof r.catch==="function")r.catch(function(e){toast("حصل خطأ: "+(e&&e.message||e))});
   }catch(e){toast("حصل خطأ: "+(e&&e.message||e))}}});
}
NX.open=openHome;
/* Entry point inside existing Tools panel (no toolbar change, no design change) */
function injectToolsButton(){
 try{
  if(!window.state||window.state.panel!=="tools")return;
  var body=document.querySelector("#panelInner .panelBody");if(!body)return;
  var list=body.querySelector(".toolsList");if(!list||list.querySelector("#nxToolComplete"))return;
  var b=document.createElement("button");b.className="toolBtn";b.id="nxToolComplete";
  b.innerHTML='<span class="ti">✦</span><span>Core IDE الكامل<small>ذكاء المحرر وGit والتصحيح والأدوات والمكتبات</small></span>';
  b.onclick=function(){openHome()};
  list.appendChild(b);
 }catch(e){}}
setInterval(injectToolsButton,700);
/* Cursor + folding persistence per project/file (hot-exit completion) */
var lastViewKey="";
function viewKey(){var p=proj(),f=curRaw();return p&&f?("nxView:"+(p.id||p.name)+":"+f.name):""}
setInterval(function(){
 var ed=editor(),k=viewKey();if(!ed||!k)return;
 if(k!==lastViewKey){
   lastViewKey=k;
   try{var saved=JSON.parse(localStorage.getItem(k)||"null");
     if(saved&&ed.restoreViewState)ed.restoreViewState(saved)}catch(e){}
   return}
 try{if(ed.saveViewState)localStorage.setItem(k,JSON.stringify(ed.saveViewState()))}catch(e){}
},1500);
document.addEventListener("keydown",function(e){
 if((e.ctrlKey||e.metaKey)&&e.shiftKey&&(e.key==="C"||e.key==="c")){e.preventDefault();openHome()}
});
})();
