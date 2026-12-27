const fs=require("fs"),path=require("path"),vm=require("vm"),http=require("http");
const express=require("express"),cors=require("cors");
const {Server,Room}=require("@colyseus/core"),{WebSocketTransport}=require("@colyseus/ws-transport");

// Правила берутся из самой игры (index.html), чтобы не расходиться с одиночным режимом.
const scripts=[...fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8").matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>new vm.Script(m[1]));
function el(){return {value:"",textContent:"",innerHTML:"",style:{setProperty(){}},dataset:{},classList:{add(){},toggle(){}},addEventListener(){},dispatchEvent(){},appendChild(){},replaceChildren(){},setAttribute(){},querySelector:()=>null,remove(){}}}
function engine(){
 const els={};for(const [id,value] of Object.entries({whiteHero:"peter",blackHero:"genghis",side:"w",mode:"bot"}))els[id]=Object.assign(el(),{value});const ctx={console,document:{getElementById:id=>els[id]??=el(),createElement:el,body:el()},setTimeout:()=>0,clearTimeout(){},addEventListener(){}};
 ctx.window=ctx;vm.createContext(ctx);scripts.forEach(s=>s.runInContext(ctx));
 vm.runInContext('flash=say=finish=later=updateAbility=animate=function(){};draw=function(){crumble();reveal()};$("mode").value="online";start()',ctx);
 return code=>vm.runInContext(code,ctx);
}
const SQ=/^[a-h][1-8]$/;

class ChessRoom extends Room{
 onCreate(o){
  this.maxClients=2;this.hostColor=o.color==="b"?"b":"w";this.seats={};this.again=new Set();this.left=null;this.run=engine();
  this.setMetadata({name:String(o.name||"Партия").slice(0,30),color:this.hostColor});
  if(o.private)this.setPrivate(true);
  this.onMessage("move",(c,m)=>this.act(c,color=>{
   if(!SQ.test(m?.from)||!SQ.test(m?.to))return false;
   return this.run(`(()=>{if(!legalFor("${m.from}").some(x=>x.to==="${m.to}"))return false;const r=game.move({from:"${m.from}",to:"${m.to}"});records.push(game.get(r.to)?.hid?"???":r.san);draw();return true})()`)}));
  this.onMessage("debut",(c,m)=>this.act(c,color=>{
   const key=String(m?.key),sq=SQ.test(m?.sq)?m.sq:"";
   if(!this.run("Object.keys(heroes)").includes(key)||this.run(`!!used["${color}${key}"]`))return false;
   const ok=this.run(`$("side").value="${color}";$("${color==="w"?"whiteHero":"blackHero"}").value="${key}";special("${color}",${sq?`"${sq}"`:"undefined"})`);
   if(ok){if(key==="vietnam")this.run('records[records.length-1]="🌿"');this.broadcast("fx","⚡ "+this.run(`heroes["${key}"].ability`))}
   return ok}));
  this.onMessage("rematch",c=>{if(!this.result())return;this.again.add(c.sessionId);
   if(this.again.size===2){this.again.clear();this.left=null;this.run("start()")}this.sync()});
  this.onMessage("sync",c=>this.sync(c));
 }
 onJoin(c){const taken=Object.values(this.seats);this.seats[c.sessionId]=!taken.length?this.hostColor:taken[0]==="w"?"b":"w";if(this.clients.length===2)this.lock();this.sync()}
 async onLeave(c,consented){
  this.sync();
  try{if(consented)throw 0;await this.allowReconnection(c,90);this.sync()}
  catch{const color=this.seats[c.sessionId];if(Object.keys(this.seats).length===2&&!this.result())this.left=color;this.again.clear();this.sync()}
 }
 result(){if(this.left)return this.left==="w"?"b":"w";return this.run('game.isCheckmate()?(game.turn()==="w"?"b":"w"):game.isDraw()?"draw":null')}
 act(c,fn){
  const color=this.seats[c.sessionId];
  if(Object.keys(this.seats).length<2||this.result()||this.run("game.turn()")!==color||!fn(color))c.send("fx","Ход недоступен");
  this.sync();
 }
 sync(only){
  const result=this.result(),ready=Object.keys(this.seats).length===2;
  for(const c of only?[only]:this.clients){
   const me=this.seats[c.sessionId];
   // Скрытое (Вьетнам, Пётр I) не отправляется сопернику.
   const v=this.run(`(()=>{const me="${me}",t=game.turn();return JSON.stringify({
    b:game.b.map(row=>row.map(p=>{if(!p)return null;if(p.color===me)return p;if(p.hid)return null;const q={...p};if(q.as){q.type=q.as;delete q.as}return q})),
    turn:t,legal:t===me?game.moves({verbose:true}):[],check:game.isCheck()&&(t===me||!hidden(t)),records,
    used:Object.fromEntries(Object.entries(used).filter(([k])=>k[0]===me))})})()`);
   c.send("state",{...JSON.parse(v),me,result,ready,code:this.roomId,online:this.clients.length,again:this.again.size});
  }
 }
}

const app=express();app.use(cors());app.get(["/","/health"],(q,r)=>r.send("ok"));
const server=new Server({transport:new WebSocketTransport({server:http.createServer(app)})});
server.define("chess",ChessRoom);
server.listen(Number(process.env.PORT)||2567);
