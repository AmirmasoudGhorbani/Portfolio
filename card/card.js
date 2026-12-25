(async()=>{
'use strict';
const W=4.8,H=W*1525/2400,FOV=20,THICK=.02;
const root=document.documentElement,stage=document.querySelector('#stage'),art=document.querySelector('#art'),flip=document.querySelector('#flip');
const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
let back=false,engine=null; // without WebGL the still artwork stays and the button swaps its sides
flip.hidden=false;
function show(){art.querySelector('.back').classList.toggle('is-up',back);art.querySelector('.front').classList.toggle('is-up',!back);flip.textContent=back?'Turn back to the front':'Turn the card over';}
function turn(){back=!back;show();if(engine)engine.turn();}
show();flip.addEventListener('click',turn);
if(still)return;
try{engine=await build();root.classList.add('live');engine.enter();}catch(e){console.warn(e);}

async function build(){
 const T=await import('./vendor/three.module.min.js');
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2.5));
 renderer.toneMapping=T.NoToneMapping;
 const canvas=renderer.domElement;canvas.setAttribute('aria-hidden','true');
 const load=u=>new T.TextureLoader().loadAsync(u);
 const maps=await Promise.all([load('front.webp?v=foil1'),load('back.webp?v=print2')]);
 const aniso=renderer.capabilities.getMaxAnisotropy();
 // The orange ink becomes foil: metal only where the artwork is orange.
 function foil(img){
  const c=document.createElement('canvas');c.width=1200;c.height=763;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,c.width,c.height);
  const d=x.getImageData(0,0,c.width,c.height),p=d.data;
  for(let i=0;i<p.length;i+=4){const o=Math.min(1,Math.max(0,(p[i]-p[i+2]-24)/110));p[i]=0;p[i+1]=Math.round(255*(.78-.4*o));p[i+2]=Math.round(255*o);}
  x.putImageData(d,0,0);const t=new T.CanvasTexture(c);t.anisotropy=aniso;return t;
 }
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(FOV,1,.1,80);
 // A small studio for the foil to reflect: a broad front light, two strips and a warm floor.
 const studio=new T.Scene();studio.background=new T.Color(0x0b0a09);
 const panel=(w,h,x,y,z,c,k)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);studio.add(m);};
 panel(5,5,0,1,8,0xffffff,1.25);panel(1.2,9,-5,1,5.5,0xfff1dc,7);panel(1.2,9,6,0,3.5,0xffd9ae,6);panel(9,1.5,0,7,3,0xffffff,5);panel(12,5,0,-7,0,0xef5a1e,.7);
 const pm=new T.PMREMGenerator(renderer);scene.environment=pm.fromScene(studio,.03).texture;pm.dispose();
 const key=new T.DirectionalLight(0xffffff,.6);key.position.set(-3,4,8);scene.add(key);
 // Two lamps close to the card, so a pool of light slides across the foil as it turns.
 const lamp=(c,k,x,y,z)=>{const l=new T.PointLight(c,k,0,2);l.position.set(x,y,z);scene.add(l);};
 lamp(0xfff0d8,30,-2.2,1.6,3);lamp(0xffd2a0,16,2.6,-.4,2.6);
 const group=new T.Group();scene.add(group);
 const r=.05,s=new T.Shape();s.moveTo(-W/2+r,-H/2);s.lineTo(W/2-r,-H/2);s.quadraticCurveTo(W/2,-H/2,W/2,-H/2+r);s.lineTo(W/2,H/2-r);s.quadraticCurveTo(W/2,H/2,W/2-r,H/2);s.lineTo(-W/2+r,H/2);s.quadraticCurveTo(-W/2,H/2,-W/2,H/2-r);s.lineTo(-W/2,-H/2+r);s.quadraticCurveTo(-W/2,-H/2,-W/2+r,-H/2);
 // painted edge in the same ember foil
 const edge=new T.ExtrudeGeometry(s,{depth:THICK*2,bevelEnabled:false,curveSegments:8});edge.translate(0,0,-THICK);
 group.add(new T.Mesh(edge,new T.MeshStandardMaterial({color:0xf26a21,metalness:1,roughness:.3})));
 const face=new T.ShapeGeometry(s,12),pos=face.attributes.position,uv=face.attributes.uv;
 for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/W+.5,pos.getY(i)/H+.5);
 maps.forEach((map,i)=>{map.colorSpace=T.SRGBColorSpace;map.anisotropy=aniso;const f=foil(map.image);
  const m=new T.Mesh(face,new T.MeshPhysicalMaterial({specularIntensity:.12,map,metalnessMap:f,roughnessMap:f,metalness:1,roughness:1,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.55,envMapIntensity:.5}));
  m.position.z=(i?-1:1)*(THICK+.002);if(i)m.rotation.y=Math.PI;group.add(m);});
 stage.append(canvas);
 let x=0,y=0,vx=0,vy=0,tx=0,ty=0,drag=null,frame=0,last=0,seen=true;
 const REST_X=.04,REST_Y=-.11; // resting angle, so the edge and the foil catch light
 const draw=()=>{group.rotation.set(x,y,0,'YXZ');renderer.render(scene,camera);};
 const aim=()=>{tx=REST_X;const b=back?Math.PI:0;ty=REST_Y+b+Math.round((y-b)/(2*Math.PI))*2*Math.PI;};
 function tick(now){frame=0;if(!seen||document.hidden)return;const dt=Math.min((now-last)/1000||.016,.032);last=now;
  if(!drag){vx+=(26*(tx-x)-7.5*vx)*dt;vy+=(26*(ty-y)-7.5*vy)*dt;x+=vx*dt;y+=vy*dt;}
  draw();if(drag||Math.abs(tx-x)+Math.abs(ty-y)+Math.abs(vx)+Math.abs(vy)>.001)frame=requestAnimationFrame(tick);}
 const wake=()=>{if(!frame&&seen&&!document.hidden){last=performance.now();frame=requestAnimationFrame(tick);}};
 // The canvas is larger than the card's box, so the card can rest at full width and still turn without being cut off.
 function resize(){const b=stage.getBoundingClientRect();if(!b.width)return;const px=Math.min(22,b.width*.06),py=b.height*.3,w=b.width+px*2,h=b.height+py*2;
  canvas.style.left=-px+'px';canvas.style.top=-py+'px';renderer.setSize(w,h);camera.aspect=w/h;camera.position.z=h*W/b.width/(2*Math.tan(FOV*Math.PI/360))+THICK;camera.updateProjectionMatrix();draw();}
 new ResizeObserver(resize).observe(stage);
 new IntersectionObserver(e=>{seen=e[0].isIntersecting;if(seen)wake();}).observe(stage);
 document.addEventListener('visibilitychange',wake);
 canvas.addEventListener('pointerdown',e=>{if(e.button)return;drag={id:e.pointerId,px:e.clientX,py:e.clientY,t:performance.now(),far:0};vx=vy=0;canvas.setPointerCapture(e.pointerId);stage.classList.add('dragging');wake();});
 canvas.addEventListener('pointermove',e=>{
  if(!drag){if(e.pointerType==='mouse'){const b=canvas.getBoundingClientRect();aim();ty+=((e.clientX-b.left)/b.width-.5)*.5;tx+=((e.clientY-b.top)/b.height-.5)*.3;wake();}return;}
  if(drag.id!==e.pointerId)return;const now=performance.now(),dt=Math.max(.008,(now-drag.t)/1000),dx=(e.clientX-drag.px)*.009,dy=(e.clientY-drag.py)*.006;
  drag.far+=Math.abs(e.clientX-drag.px)+Math.abs(e.clientY-drag.py);x=Math.max(-.5,Math.min(.5,x+dy));y+=dx;vx=dy/dt*.4;vy=Math.max(-6,Math.min(6,dx/dt));drag.px=e.clientX;drag.py=e.clientY;drag.t=now;});
 const release=e=>{if(!drag)return;const tap=drag.far<6&&e.type==='pointerup';drag=null;stage.classList.remove('dragging');if(tap)return turn();back=Math.abs(Math.round((y-REST_Y)/Math.PI)%2)===1;show();aim();wake();};
 ['pointerup','pointercancel','lostpointercapture'].forEach(n=>canvas.addEventListener(n,release));
 canvas.addEventListener('pointerleave',()=>{if(!drag){aim();wake();}});
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();root.classList.remove('live');canvas.remove();engine=null;});
 resize();
 return{turn(){ty=REST_Y+(back?Math.PI:0)+Math.round((y-(back?Math.PI:0))/(2*Math.PI))*2*Math.PI;if(Math.abs(ty-y)<1)ty+=2*Math.PI;tx=REST_X;wake();},enter(){x=y=0;vy=-4.5;aim();draw();wake();}};
}
})();
