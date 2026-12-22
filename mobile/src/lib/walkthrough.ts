import type { Brief, Level, Plan, Room } from './homePlanner';
import { roomLabel } from './homePlanDrawing';

export type Wall = [number, number, number, number, number];
export function wallSegments(f: Level) {
  const walls: Wall[] = [];
  const hall = f.rooms.find((r) => r.kind === 'hall')!;
  const add = (x: number, y: number, X: number, Y: number, kind = 0) => {
    if (Math.hypot(X - x, Y - y) > 0.001) walls.push([x, y, X, Y, kind]);
  };
  // The inner wing walls also form the two sides of the passage. Do not
  // draw another unbroken wall across those doors.
  for (const r of f.rooms) {
    const { x, y, w, h } = r,
      right = x + w,
      bottom = y + h;
    if (!f.rooms.some((a) => a !== r && a.x === x && Math.abs(a.y + a.h - y) < 1e-6)) add(x, y, right, y);
    if (r.access === 'front') {
      const gap = Math.min(w * 0.84, r.kind === 'parking' ? 8 : 3.1);
      add(x, bottom, x + (w - gap) / 2, bottom);
      add(x + (w + gap) / 2, bottom, right, bottom);
    } else add(x, bottom, right, bottom);
    for (const side of ['left', 'right'] as const) {
      const edge = side === 'left' ? x : right;
      if (r === hall) {
        const wing = f.rooms.filter((t) => (side === 'left' ? t.x < x : t.x > x));
        add(edge, y, edge, Math.min(...wing.map((t) => t.y)));
      } else if (r.access === side) {
        const hinge = y + Math.min(0.8, h * 0.12);
        add(edge, y, edge, hinge, 1);
        add(edge, hinge + Math.min(2.8, h * 0.44), edge, bottom, 1);
      } else add(edge, y, edge, bottom, edge === hall.x || Math.abs(edge - hall.x - hall.w) < 1e-5 ? 1 : 0);
    }
  }
  return walls;
}

export function walkHtml(b: Brief, p: Plan, hi: boolean, upper: boolean) {
  const levels = [p.ground, ...(p.upper ? [p.upper] : [])].map((f) => ({
    walls: wallSegments(f),
    rooms: f.rooms.map((r: Room) => ({ ...r, name: roomLabel(b, r, hi) })),
  }));
  const l = (en: string, h: string) => (hi ? h : en);
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
 <style>*{box-sizing:border-box}body{margin:0;background:#113c3d;color:#ffefcc;font:14px sans-serif;display:flex;flex-direction:column;height:100dvh;height:100vh}
 nav{display:flex;gap:5px;padding:7px}button,select{color:inherit;font:inherit;border:0;border-radius:10px;padding:8px 5px;background:#2a5655;min-height:44px;flex:1;min-width:0}
 button.on{background:#fadd97;color:#342c21}canvas{display:block;width:100%;flex:1;min-height:0;touch-action:none;background:#f7f4eb}
 #note{text-align:center;padding:6px 10px;line-height:20px}#keys button{font-size:21px}</style></head>
 <body><nav id="modes"><button>${l('3D plan', '3D नक्शा')}</button><button>${l('Walk', 'अंदर देखें')}</button><button>${l('Front', 'सामने')}</button></nav>
 <canvas></canvas><div id="note"></div>
 <nav><select id="floor"><option>${l('Ground floor', 'भूतल')}</option>${p.upper ? '<option>' + l('First floor', 'पहली मंज़िल') + '</option>' : ''}</select><select id="room"></select></nav>
 <nav id="keys"><button>↶</button><button>▲</button><button>▼</button><button>↷</button></nav>
 <script>
 const levels=${JSON.stringify(levels)},cv=document.querySelector('canvas'),ctx=cv.getContext('2d'),el=id=>document.getElementById(id),
 buttons=el('modes').children,keys=el('keys').children;
 let W,H,L,mode=0,rot=-.48,angle=0,px,py,zoom=1;
 function face(pts,c,edge){ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=c;ctx.fill();if(edge){ctx.strokeStyle=edge;ctx.stroke()}}
 function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
 function label(t,x,y,s=12,c='#1d4042'){ctx.textAlign='center';ctx.fillStyle=c;ctx.font='bold '+s+'px sans-serif';ctx.fillText(t,x,y)}
 function iso(){
  const c=Math.cos(rot),s=Math.sin(rot),fw=${b.width},fd=${b.depth};
  const factor=Math.min((W-30)/(Math.abs(fw*c)+Math.abs(fd*s)),(H-44)/(.65*(Math.abs(fw*s)+Math.abs(fd*c))+5))*zoom;
  function pos(x,y,z=0){x-=fw/2;y-=fd/2;return [W/2+(x*c-y*s)*factor,H/2+(.65*(x*s+y*c)-z)*factor]}
  const poly=(x,y,w,h,z)=>[pos(x,y,z),pos(x+w,y,z),pos(x+w,y+h,z),pos(x,y+h,z)];
  face(poly(0,0,fw,fd,-.6),'#b7bfad');face(poly(0,0,fw,fd,0),'#dfe7d6','#798b7b');
  const colors={kitchen:'#ffe2ae',toilet:'#d3e9ec',livingRoom:'#c6e1d2',hall:'#f5dfb3',staircase:'#d7ccba',parking:'#cbd1cd'};
  L.rooms.forEach(r=>{face(poly(r.x,r.y,r.w,r.h,0),colors[r.kind]||'#faf3e9');
  if(r.kind==='staircase' && ${b.stairs !== 'future'})for(let j=0;j<9;j++)face(poly(r.x+r.w*.24,r.y+r.h*j/9,r.w*.5,r.h/9,j*.15),'#ece1cf','#8c8171')});
  L.walls.slice().sort((a,b)=>(a[0]+a[2]-b[0]-b[2])*s+(a[1]+a[3]-b[1]-b[3])*c).forEach(([x,y,X,Y,k])=>{
   const h=k?1.1:1.9;face([pos(x,y),pos(X,Y),pos(X,Y,h),pos(x,y,h)],x===X?'#bfa889':'#dfcaab','#907d65');
   ctx.strokeStyle='#3a5350';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(...pos(x,y,h));ctx.lineTo(...pos(X,Y,h));ctx.stroke();ctx.lineWidth=1;
  });
  L.rooms.forEach(r=>{if(r.kind!=='hall')label(r.name,...pos(r.x+r.w/2,r.y+r.h/2,.6),Math.max(8,Math.min(13,factor*1.6)))});
  const entry=L.rooms.find(r=>r.kind==='hall'&&r.access==='front');
  if(entry){
   face(poly(entry.x+.4,entry.y+entry.h-1,entry.w-.8,fd-entry.y-entry.h+1,.1),'#b84d23');
   const [gx,gy]=pos(entry.x+entry.w/2,fd);
   const bx=Math.min(W-46,Math.max(46,gx)),by=Math.max(16,Math.min(H-16,gy+(c>=0?30:-30)));
   ctx.strokeStyle='#9f3e19';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(gx,gy);ctx.lineTo(bx,by);ctx.stroke();ctx.lineWidth=1;
   rect(bx-39,by-11,78,22,'#983d17');
   label('${l('MAIN GATE', 'मुख्य गेट')}',bx,by+4,11,'white');
  }
 }
 function front(){
  const line=levels[0].rooms.filter(r=>Math.abs(r.y+r.h-${b.depth - b.front})<.001);
  const start=Math.min(...line.map(r=>r.x)),span=Math.max(...line.map(r=>r.x+r.w))-start;
  const u=Math.min((W-36)/span,(H*.7)/(levels.length*11)),base=H/2+levels.length*5*u;
  const sky=ctx.createLinearGradient(0,0,0,base);sky.addColorStop(0,'#9fc7d6');sky.addColorStop(1,'#fff4d7');
  rect(0,0,W,base,sky);rect(0,base,W,H-base,'#d0daca');
  ctx.fillStyle='#fff3c6';ctx.beginPath();ctx.arc(.76*W,Math.max(36,base-levels.length*10*u-59),25,0,Math.PI*2);ctx.fill();
  rect(0,base,W,7,'#90a191');rect(0,base+7,W,14,'#bbbaae');
  levels.forEach((f,i)=>{
   const y=base-(i+1)*10*u;
   f.rooms.filter(r=>Math.abs(r.y+r.h-${b.depth - b.front})<.001).forEach(r=>{
    const x=W/2+(r.x-start-span/2)*u,w=r.w*u,door=r.access==='front',stairs=r.kind==='staircase';
    if(stairs && ${b.stairs === 'future'})return;
    rect(x,y,w,10*u,stairs?'#bf9c78':'#fff8e9');
    if(stairs)for(let j=0;j<w;j+=5)rect(x+j,y,1,10*u,'#815d4155');
    rect(x,y+u,w,u*.6,'#40372633');
    if(door){
     const a=(r.kind==='parking'?8:3.1)*u;
     const dx=x+(w-a)/2;
     rect(dx-2,y+2.5*u-3,a+4,7.5*u+3,'#283c3a');
     rect(dx,y+2.5*u,a,7.5*u,r.kind==='hall'?'#a45131':'#345253');
     for(let j=1;j<8;j++)rect(dx,y+(2.5+j)*u,a,.7,'#fff4de55');
     if(r.kind!=='parking')rect(dx+a-7,y+5.6*u,2,1.7*u,'#ffda92');
     if(r.kind==='hall'){
       rect(dx-6,y+2*u,a+12,4,'#563825');
       rect(dx-4,base+5,a+8,3,'#8f806f');rect(dx-7,base+10,a+14,3,'#8f806f');
       label('${l('Main entrance', 'मुख्य प्रवेश')}',dx+a/2,base+40,12,'#973810');
     }
    }else if(r.kind!=='hall'&&r.access!=='none'){
     const glass=ctx.createLinearGradient(0,y,0,y+7*u);glass.addColorStop(0,'#203c41');glass.addColorStop(1,'#709797');
     rect(x+w*.2,y+2*u,w*.6,5*u,glass);
     for(const k of [.35,.5,.65])rect(x+w*k,y+2*u,1.5,5*u,'#fff5db');
     rect(x+w*.2,y+3.2*u,w*.6,1.5,'#fff5db');rect(x+w*.16,y+7*u,w*.68,4,'#495453');
     if(i===1){
       for(let j=0;j<8;j++){ctx.fillStyle=j%2?'#6a9268':'#3f654f';ctx.beginPath();ctx.arc(x+w*(.26+j*.065),y+7*u-4,5+j%3,0,Math.PI*2);ctx.fill()}
       rect(x+w*.21,y+7*u,w*.58,7,'#9f6d48');
     }
    }
   });
   rect(W/2-span*u/2-4,y,span*u+8,u,'#516866');
  });
  label('${l('Front concept · illustrative elevation', 'सामने का सांकेतिक दृश्य')}',W/2,base+66,13);
 }
 function walk(){
  const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#95bdcc');sky.addColorStop(.49,'#fff4d8');sky.addColorStop(.51,'#c7ab88');sky.addColorStop(1,'#8e7253');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
  const focal=W*.69;
  for(let col=0;col<W;col++){
   const a=Math.atan((col-W/2)/focal),dx=Math.sin(angle+a),dy=-Math.cos(angle+a);
   let d=Infinity,v=false,k=0,at=0;
   for(const [x,y,X,Y,inner] of L.walls){
     const vert=x===X,t=vert?(x-px)/dx:(y-py)/dy;
     if(!(t>.001&&t<d))continue;
     const z=vert?py+t*dy:px+t*dx;
     if(z<(vert?y:x)-.001||z>(vert?Y:X)+.001)continue;
     d=t;v=vert;k=inner;at=z;
   }
   if(!isFinite(d))continue;
   const h=9*focal/(d*Math.cos(a)),top=H*.5-h*.45;
   const lum=Math.max(26,(v?84:96)-d*1.6);
   rect(col,top,1,h,'hsl('+(k?37:163)+',24%,'+lum+'%)');
   rect(col,top+h*.93,1,h*.07,'#47504a');rect(col,top,1,Math.max(1,h*.025),'#e9dcc6');
   if(at%4<.035)rect(col,top+h*.03,1,h*.9,'#0000000c');
  }
  const loc=L.rooms.find(r=>px>=r.x&&px<=r.x+r.w&&py>=r.y&&py<=r.y+r.h);
  rect(0,0,W,35,'#143d3bd9');label(loc?loc.name:'',W/2,23,14,'white');
  const u=Math.min(78/${b.width},100/${b.depth});ctx.save();ctx.translate(W-92,H-114);
  rect(-4,-4,86,108,'#fffdf4d9');L.walls.forEach(([x,y,X,Y])=>rect(x*u,y*u,Math.max(1,(X-x)*u),Math.max(1,(Y-y)*u),'#3e5554'));
  ctx.translate(px*u,py*u);ctx.rotate(angle);face([[0,-6],[-4,4],[4,4]],'#bc3d0d');ctx.restore();
 }
 function draw(){
  const w=cv.clientWidth,h=cv.clientHeight;if(!w||!h)return;
  W=w;H=h;cv.width=W*2;cv.height=H*2;ctx.scale(2,2);
  if(mode===0)iso();else if(mode===1)walk();else front();
 }
 function jump(){
  const r=L.rooms[el('room').selectedIndex];px=r.x+r.w/2;py=r.kind==='hall'?r.y+r.h-2:r.y+r.h/2;angle=0;
 }
 function load(){
  L=levels[el('floor').selectedIndex];el('room').replaceChildren(...L.rooms.map((r,i)=>new Option((i+1)+' · '+r.name,i)));
  el('room').selectedIndex=L.rooms.length-1;jump();draw();
 }
 function change(m){
  mode=m;Array.from(buttons).forEach((x,j)=>x.className=j===mode?'on':'');
  el('note').textContent=['${l('Drag to rotate · + / − to zoom', 'घुमाने के लिए खींचें · + / − ज़ूम')}','${l('Choose a room · drag to look · arrows to walk', 'कमरा चुनें · खींचकर घुमाएँ · तीर से चलें')}','${l('Indicative only, not for construction', 'केवल सुझाव, निर्माण के लिए नहीं')}'][m];
  keys[1].textContent=m===0?'+':'▲';keys[2].textContent=m===0?'−':'▼';
  el('room').style.display=m===1?'block':'none';el('floor').parentNode.style.display=el('keys').style.display=m===2?'none':'flex';
  draw();
 }
 function step(i){
  if(i===0||i===3){const v=i===0?-.24:.24;if(mode===0)rot+=v;else angle+=v}
  else if(mode===0)zoom=Math.min(2.4,Math.max(.6,zoom+(i===1?.2:-.2)));
  else {
   const d=i===1?.75:-.75,x=px+Math.sin(angle)*d,y=py-Math.cos(angle)*d;
   if(L.rooms.some(r=>x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)&&
    !L.walls.some(([a,b,c,e])=>Math.hypot(x-Math.min(c,Math.max(a,x)),y-Math.min(e,Math.max(b,y)))<.4)){px=x;py=y}
  }
  draw();
 }
 Array.from(buttons).forEach((x,i)=>x.onclick=()=>change(i));
 Array.from(keys).forEach((x,i)=>x.onclick=()=>step(i));
 el('floor').selectedIndex=${upper && p.upper ? 1 : 0};el('floor').onchange=load;el('room').onchange=()=>{jump();draw()};
 let last;cv.onpointerdown=e=>{last=e.clientX;cv.setPointerCapture(e.pointerId)};
 cv.onpointermove=e=>{if(last==null)return;const delta=(e.clientX-last)/90;last=e.clientX;if(mode===0)rot+=delta;else angle+=delta;draw()};
 cv.onpointerup=cv.onpointercancel=()=>{last=null};window.onresize=draw;load();change(0);
 </script></body></html>`;
}
