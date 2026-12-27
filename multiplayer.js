// Мультиплеер ChessChaos на PeerJS. Ходы проверяет телефон создателя комнаты.
(()=>{
if(window.name==="mpEngine")return; // скрытая копия игры, где считаются правила
const SDK="https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js",PREFIX="chesschaos-v1-";
const OPTIONS={config:{iceServers:[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun.cloudflare.com:3478"},{urls:"stun:stun.nextcloud.com:3478"}]}};
const TARGET=["peter","artillery","captivity","vietnam"],SQ=/^[a-h][1-8]$/;
const myId=sessionStorage.getItem("ccId")||Math.random().toString(36).slice(2);sessionStorage.setItem("ccId",myId);
let peer,room,st,online=false;
const box=document.createElement("section");box.className="panel";box.style.marginBottom="10px";
box.innerHTML=`<button class="action primary" id="mpOpen" style="width:100%">Игра по сети</button>
<div id="mpLobby" hidden><p>Если не подключается, включите VPN.</p>
 <label for="mpColor">Мой цвет</label><select id="mpColor"><option value="w">Белые</option><option value="b">Чёрные</option></select>
 <button class="action primary" id="mpCreate">Создать комнату</button>
 <label for="mpCode">Код друга</label><input id="mpCode" maxlength="5" autocomplete="off"><button class="action" id="mpJoin">Войти</button>
</div>
<p id="mpInfo" aria-live="polite"></p><button class="action" id="mpLeave" hidden>Выйти из комнаты</button>`;
document.querySelector(".board-wrap").prepend(box);
const css=document.createElement("style");css.textContent="#mpLobby input{width:100%;min-height:40px;margin-bottom:6px;background:#151b22;color:var(--text);border:1px solid var(--border);border-radius:8px;padding:6px}.board.flip,.board.flip .sq{transform:rotate(180deg)}";document.head.appendChild(css);
const info=t=>$("mpInfo").textContent=t;

async function open(id){
 if(!window.Peer)await new Promise((ok,no)=>{const s=document.createElement("script");s.src=SDK;s.onload=ok;s.onerror=()=>{s.remove();no(new Error("library"))};document.head.appendChild(s)});
 peer?.destroy();peer=id?new Peer(id,OPTIONS):new Peer(OPTIONS);
 await new Promise((ok,no)=>{const t=setTimeout(()=>no(new Error("timeout")),20000);peer.once("open",()=>{clearTimeout(t);ok()});peer.once("error",e=>{clearTimeout(t);no(e)})});
 peer.on("disconnected",()=>{if(!peer.destroyed)peer.reconnect()});
}
const fail=()=>{info("Не получилось подключиться. Включите VPN и попробуйте ещё раз.");$("mpLobby").hidden=false};
function entered(){$("mpLobby").hidden=true;$("mpOpen").hidden=true;$("mpLeave").hidden=false}

function engine(){return new Promise(ok=>{
 const f=document.createElement("iframe");f.name="mpEngine";f.hidden=true;f.src=location.href;
 f.onload=()=>{const run=c=>f.contentWindow.eval(c);run('flash=say=finish=later=updateAbility=animate=function(){};draw=function(){crumble();reveal()};$("mode").value="online";start()');ok(run)};
 document.body.appendChild(f)})}

async function host(color){
 const code=Array.from({length:5},()=>"ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.random()*31|0]).join("");
 await open(PREFIX+code);const run=await engine();
 const other=color==="w"?"b":"w",again=new Set();let conn=null,guest=null,left=false;
 const result=()=>run('game.isCheckmate()?(game.turn()==="w"?"b":"w"):game.isDraw()?"draw":null');
 function view(me){
  const v=run(`(()=>{const me="${me}",t=game.turn();return JSON.stringify({
   b:game.b.map(row=>row.map(p=>{if(!p)return null;if(p.color===me)return p;if(p.hid)return null;const q={...p};if(q.as){q.type=q.as;delete q.as}return q})),
   turn:t,legal:t===me?game.moves({verbose:true}):[],check:game.isCheck()&&(t===me||!hidden(t)),records,
   used:Object.fromEntries(Object.entries(used).filter(([k])=>k[0]===me))})})()`);
  return {...JSON.parse(v),me,result:result(),ready:!!guest,code,online:conn?.open?2:1,again:again.size};
 }
 const tell=t=>{flash(t,true);if(conn?.open)conn.send(["fx",t])};
 function sync(){if(conn?.open)conn.send(["state",view(other)]);apply(view(color))}
 function act(me,type,m){
  if(type==="rematch"){if(!result())return;again.add(me);if(again.size===2){again.clear();run("start()")}return sync()}
  if(!guest||result()||run("game.turn()")!==me)return sync();
  if(type==="move"&&SQ.test(m?.from)&&SQ.test(m?.to))run(`(()=>{if(!legalFor("${m.from}").some(x=>x.to==="${m.to}"))return;const r=game.move({from:"${m.from}",to:"${m.to}"});records.push(game.get(r.to)?.hid?"???":r.san);draw()})()`);
  if(type==="debut"){
   const k=String(m?.key),sq=SQ.test(m?.sq)?`"${m.sq}"`:"undefined";
   if(run("Object.keys(heroes)").includes(k)&&!run(`!!used["${me}${k}"]`)&&run(`$("side").value="${me}";$("${me==="w"?"whiteHero":"blackHero"}").value="${k}";special("${me}",${sq})`)){
    if(k==="vietnam")run('records[records.length-1]="🌿"');tell("⚡ "+run(`heroes["${k}"].ability`));
   }
  }
  sync();
 }
 peer.on("connection",c=>{
  c.on("data",([type,m])=>{
   if(type==="hello"){if(guest&&guest!==m){c.send(["full"]);return}guest=m;conn=c;sync()}
   else if(c===conn)act(other,type,m);
  });
  c.on("close",()=>{if(c===conn)sync()});
 });
 room={send:(type,m)=>act(color,type,m)};entered();sync();
}

async function join(code){
 await open();
 await new Promise((ok,no)=>{
  const c=peer.connect(PREFIX+code,{reliable:true});const t=setTimeout(()=>no(new Error("timeout")),20000);
  peer.once("error",e=>{clearTimeout(t);no(e)});
  c.on("open",()=>{clearTimeout(t);room={send:(type,m)=>c.send([type,m])};entered();c.send(["hello",myId]);ok()});
  c.on("data",([type,d])=>{if(type==="state")apply(d);else if(type==="fx")flash(d,true);else if(type==="full"){room=null;info("Комната уже занята")}});
  c.on("close",()=>{room=null;info("Связь потеряна, переподключаюсь…");setTimeout(()=>join(code).catch(fail),3000)});
 });
}
function apply(s){
 const first=!online||st?.result&&!s.result,ended=s.result&&!st?.result;st=s;
 if(!online){online=true;clearTimeout(timer)}
 if(first){game=new OfflineChess();crumble=reveal=()=>{}}
 busy=false;$("side").value=s.me;game.b=s.b;game.t=s.result&&s.result!=="draw"?(s.result==="w"?"b":"w"):s.turn;
 game.isCheckmate=()=>!!s.result&&s.result!=="draw";game.isDraw=()=>s.result==="draw";game.isGameOver=()=>!!s.result;game.isCheck=()=>s.check;
 used=s.used;records=s.records;armed={w:false,b:false};selected=null;legal=[];anim=[];
 $("board").classList.toggle("flip",s.me==="b");draw();if(ended)finish();
 info(!s.ready?"Код комнаты: "+s.code+". Ждём соперника…":s.result?(s.again?"Ожидаем согласия на реванш…":"Партия окончена. «Новая партия» предложит реванш."):s.online<2?"Соперник отключился, ждём его возвращения":(s.turn===s.me?"Ваш ход":"Ход соперника")+" · вы за "+(s.me==="w"?"белых":"чёрных"));
}
const myTurn=()=>room&&st?.ready&&!st.result&&st.turn===st.me;
const key=()=>$(st.me==="w"?"whiteHero":"blackHero").value;
const local={tap,play,legalFor};
legalFor=sq=>online?st.legal.filter(m=>m.from===sq):local.legalFor(sq);
play=(from,to)=>{if(!online)return local.play(from,to);if(myTurn()&&legalFor(from).some(m=>m.to===to)){busy=true;room.send("move",{from,to})}};
tap=sq=>{
 if(!online)return local.tap(sq);if(!myTurn()||busy)return;
 if(armed[st.me]){busy=true;room.send("debut",{key:key(),sq});return}
 if(selected&&legal.some(m=>m.to===sq))return play(selected,sq);
 const p=game.get(sq);selected=p?.color===st.me?sq:null;legal=selected?legalFor(sq):[];draw();
};
// Перехват кнопок раньше обработчиков одиночной игры.
document.addEventListener("click",e=>{
 const id=e.target.id;if(!online||!["ability","new","undo"].includes(id))return;
 e.stopImmediatePropagation();
 if(id==="undo")return flash("В сетевой игре отмены нет");
 if(id==="new")return room?.send("rematch");
 if(!myTurn()||busy||used[st.me+key()])return;
 if(!TARGET.includes(key())){busy=true;room.send("debut",{key:key()});return}
 armed[st.me]=!armed[st.me];say(armed[st.me]?"Теперь выбери фигуру на доске.":"Способность отменена.");updateAbility();
},true);
let pending=false;
async function go(fn){if(pending||room)return;pending=true;info("Подключаюсь…");try{await fn()}catch(e){fail()}pending=false}
$("mpOpen").onclick=()=>$("mpLobby").hidden=!$("mpLobby").hidden;
$("mpCreate").onclick=()=>go(()=>host($("mpColor").value));
$("mpJoin").onclick=()=>{const c=$("mpCode").value.trim().toUpperCase();if(c)go(()=>join(c))};
$("mpLeave").onclick=()=>{peer?.destroy();location.reload()};
})();
