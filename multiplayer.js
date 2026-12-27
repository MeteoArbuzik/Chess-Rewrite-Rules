// Мультиплеер ChessChaos. Пока не открыта онлайн-партия, одиночная игра работает как прежде.
(()=>{
const SERVER="https://chesschaos-server.onrender.com"; // <-- адрес вашего сервера на Render
const SDK="https://unpkg.com/colyseus.js@0.15.26/dist/colyseus.js",TOKEN="chessChaosRoom";
const TARGET=["peter","artillery","captivity","vietnam"];
let client,room,st,online=false;
const box=document.createElement("section");box.className="panel";box.style.marginBottom="10px";
box.innerHTML=`<button class="action primary" id="mpOpen" style="width:100%">Игра по сети</button>
<div id="mpLobby" hidden>
 <label for="mpName">Название комнаты</label><input id="mpName" maxlength="30" value="Партия">
 <label for="mpColor">Мой цвет</label><select id="mpColor"><option value="w">Белые</option><option value="b">Чёрные</option></select>
 <div class="actions"><button class="action" id="mpPublic">Открытая комната</button><button class="action" id="mpPrivate">Приватная комната</button></div>
 <label for="mpCode">Код приватной комнаты</label><input id="mpCode"><button class="action" id="mpJoin">Войти по коду</button>
 <label>Открытые комнаты</label><div id="mpList"></div><button class="action" id="mpRefresh">Обновить список</button>
</div>
<p id="mpInfo" aria-live="polite"></p><button class="action" id="mpLeave" hidden>Выйти из комнаты</button>`;
document.querySelector(".board-wrap").prepend(box);
const css=document.createElement("style");css.textContent="#mpLobby input{width:100%;min-height:40px;margin-bottom:6px;background:#151b22;color:var(--text);border:1px solid var(--border);border-radius:8px;padding:6px}#mpList button{display:block;width:100%;margin-bottom:4px}.board.flip,.board.flip .sq{transform:rotate(180deg)}";document.head.appendChild(css);
const info=t=>$("mpInfo").textContent=t;

async function connect(){
 if(client)return;
 if(!window.Colyseus)await new Promise((ok,no)=>{const s=document.createElement("script");s.src=SDK;s.onload=ok;s.onerror=()=>{s.remove();no(new Error("не загрузилась библиотека Colyseus"))};document.head.appendChild(s)});
 client=new Colyseus.Client(SERVER.replace(/^http/,"ws"));
}
async function guard(fn){
 info("Подключение… (бесплатный сервер может просыпаться около минуты)");
 try{await connect();await fn()}catch(e){info("Не получилось: "+(e.message||"сервер недоступен"))}
}
async function list(){
 const rooms=await client.getAvailableRooms("chess");
 $("mpList").replaceChildren(...rooms.map(r=>{const b=document.createElement("button");b.className="action";
  b.textContent=(r.metadata?.name||"Партия")+" · вы за "+(r.metadata?.color==="w"?"чёрных":"белых");b.onclick=()=>enter(()=>client.joinById(r.roomId));return b}));
 info(rooms.length?"":"Открытых комнат пока нет");
}
let pending=false;
async function enter(get){
 if(pending||room)return;pending=true;
 await guard(async()=>{bind(await get())});pending=false;
}
function bind(r){
 room=r;sessionStorage.setItem(TOKEN,r.reconnectionToken);
 $("mpLobby").hidden=true;$("mpOpen").hidden=true;$("mpLeave").hidden=false;
 r.onMessage("state",apply);r.onMessage("fx",t=>flash(t,true));
 r.onLeave(code=>{if(code===1000||code===4000)return;info("Связь потеряна, переподключаюсь…");room=null;retry(10)});
 r.send("sync");
}
function retry(n){
 const t=sessionStorage.getItem(TOKEN);if(!t)return;
 guard(async()=>bind(await client.reconnect(t))).then(()=>{if(!room){if(n>1)setTimeout(()=>retry(n-1),3000);else info("Комната больше недоступна. Обновите страницу.")}});
}
function apply(s){
 const first=!online||st?.result&&!s.result,ended=s.result&&!st?.result;st=s;
 if(!online){online=true;clearTimeout(timer)}
 if(first){game=new OfflineChess();crumble=reveal=()=>{}}
 busy=false;$("side").value=s.me;game.b=s.b;game.t=s.result&&s.result!=="draw"?(s.result==="w"?"b":"w"):s.turn;
 game.isCheckmate=()=>!!s.result&&s.result!=="draw";game.isDraw=()=>s.result==="draw";game.isGameOver=()=>!!s.result;game.isCheck=()=>s.check;
 used=s.used;records=s.records;armed={w:false,b:false};selected=null;legal=[];anim=[];
 $("board").classList.toggle("flip",s.me==="b");draw();if(ended)finish();
 info(!s.ready?"Код комнаты: "+s.code+". Ждём соперника…":s.result?(s.again?"Ожидаем согласия на реванш…":"Партия окончена. «Новая партия» предложит реванш."):s.online<2?"Соперник отключился, ждём до 90 секунд":(s.turn===s.me?"Ваш ход":"Ход соперника")+" · вы за "+(s.me==="w"?"белых":"чёрных"));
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
$("mpOpen").onclick=()=>{$("mpLobby").hidden=!$("mpLobby").hidden;if(!$("mpLobby").hidden)guard(list)};
$("mpRefresh").onclick=()=>guard(list);
const create=priv=>enter(()=>client.create("chess",{name:$("mpName").value,color:$("mpColor").value,private:priv}));
$("mpPublic").onclick=()=>create(false);$("mpPrivate").onclick=()=>create(true);
$("mpJoin").onclick=()=>{const c=$("mpCode").value.trim();if(c)enter(()=>client.joinById(c))};
$("mpLeave").onclick=async()=>{sessionStorage.removeItem(TOKEN);try{await room?.leave()}catch{}location.reload()};
if(sessionStorage.getItem(TOKEN))retry(1);
})();
