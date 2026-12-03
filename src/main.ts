import * as THREE from 'three';
import './style.css';

type FoodObject = { mesh: THREE.Group; value: number; minSize: number; absorbed: boolean; breaking?: boolean; remaining?: number; home?: THREE.Vector3 };
type Particle = { mesh: THREE.Mesh; velocity: THREE.Vector3; life: number; maxLife: number };
const objects: FoodObject[] = [];
const particles: Particle[] = [];
const debris: {mesh: THREE.Mesh; velocity: THREE.Vector3; owner: FoodObject; age: number}[]=[];
const waves: {mesh: THREE.Mesh; age: number}[]=[];
const root = document.querySelector<HTMLDivElement>('#game-root')!;
const matterEl = document.querySelector<HTMLElement>('#matter')!;
const sizeEl = document.querySelector<HTMLElement>('#size')!;
const levelEl = document.querySelector<HTMLElement>('#level')!;
const progressEl = document.querySelector<HTMLElement>('#progress')!;
const progressText = document.querySelector<HTMLElement>('#progress-text')!;
const missionEl = document.querySelector<HTMLElement>('#mission')!;
const toastEl = document.querySelector<HTMLElement>('#toast')!;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#a9d9e8');
scene.fog = new THREE.Fog('#a9d9e8', 28, 75);
const camera = new THREE.OrthographicCamera(-17, 17, 17, -17, 0.1, 150);
camera.position.set(18, 22, 18);
camera.lookAt(0, 0, 0);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
root.prepend(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xdff7ff, 0x6e795f, 2.1));
const sun = new THREE.DirectionalLight(0xffffff, 2.5);
sun.position.set(-12, 25, 14);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -30; sun.shadow.camera.right = 30;
sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
scene.add(sun);
const mat = (color: string, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), mat('#83bd83'));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.08; ground.receiveShadow = true; scene.add(ground);

function box(w:number,h:number,d:number,color:string,x:number,y:number,z:number, cast=true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat(color));
  m.position.set(x,y,z); m.castShadow=cast; m.receiveShadow=true; scene.add(m); return m;
}
box(90,0.08,8,'#596b78',0,0,-2,false);
box(8,0.08,90,'#596b78',2,0,0,false);
box(90,0.09,1.1,'#e8dfc9',0,0.015,2.55,false);
box(1.1,0.09,90,'#e8dfc9',-2.55,0.015,0,false);
for(let i=-36;i<40;i+=4){
  box(1.3,0.025,0.13,'#f5e6a8',i,0.06,-2,false);
  box(0.13,0.025,1.3,'#f5e6a8',2,0.06,i,false);
}
const buildingColors=['#f2a66d','#e9c66e','#83b6c9','#b39ad4','#e58e91','#9fc28d'];
for(let x=-22;x<=22;x+=10){
  for(let z=-22;z<=22;z+=10){
    if(Math.abs(x)<7 || Math.abs(z)<7) continue;
    const h=3.5+((Math.abs(x*3+z*7)%7)*0.9), w=5.2, d=5.2;
    const building = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(buildingColors[Math.abs(x+z)%buildingColors.length]));
    body.position.y=h/2; body.castShadow=true; body.receiveShadow=true; building.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w+0.18,0.18,d+0.18),mat('#f4e9d6'));
    roof.position.y=h+0.08; building.add(roof);
    for(let yy=1.1; yy<h-0.5; yy+=1.15){
      const windows = new THREE.Mesh(new THREE.BoxGeometry(w+0.025,0.12,0.06),mat('#d7e8e8'));
      windows.position.set(0,yy,-d/2-0.035); building.add(windows);
    }
    building.position.set(x,0,z); scene.add(building);
    building.userData.height=h; building.userData.color=buildingColors[Math.abs(x+z)%buildingColors.length];
    objects.push({mesh:building,value:90,minSize:1.92,absorbed:false});
  }
}
for(const [x,z] of [[-12,-12],[12,12],[-12,12],[12,-12]] as number[][]){
  const park=new THREE.Mesh(new THREE.BoxGeometry(6,0.12,6),mat('#6fae72'));
  park.position.set(x,0.03,z); park.receiveShadow=true; scene.add(park);
  for(let i=0;i<4;i++){
    const tx=x+(i%2?1.5:-1.5), tz=z+(i<2?1.5:-1.5);
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.16,.22,.9,7),mat('#8b6244')); trunk.position.set(tx,.52,tz); trunk.castShadow=true; scene.add(trunk);
    const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(.85,1),mat(i%2?'#4d9b69':'#67ad70')); crown.position.set(tx,1.45,tz); crown.castShadow=true; scene.add(crown);
  }
}
const hole = new THREE.Group(); scene.add(hole);
const core = new THREE.Mesh(new THREE.SphereGeometry(0.72,32,24),new THREE.MeshStandardMaterial({color:'#080817',roughness:.18,metalness:.25}));
core.scale.set(1,0.48,1); core.position.y=.55; core.castShadow=true; hole.add(core);
const ring = new THREE.Mesh(new THREE.TorusGeometry(.92,.16,12,64),new THREE.MeshStandardMaterial({color:'#8d5cff',emissive:'#5422b8',emissiveIntensity:1.4,metalness:.35,roughness:.3}));
ring.rotation.x=Math.PI/2.35; ring.position.y=.56; hole.add(ring);
const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.18,.045,8,64),new THREE.MeshStandardMaterial({color:'#45d9ed',emissive:'#168ba8',emissiveIntensity:1.1}));
ring2.rotation.x=Math.PI/2.35; ring2.position.y=.57; hole.add(ring2);
const glow = new THREE.PointLight('#8a5cff',2.2,5); glow.position.y=1; hole.add(glow);
function burstParticles(position: THREE.Vector3, color: string){
  for(let i=0;i<10;i++){
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(0.07+Math.random()*0.06,6,6),new THREE.MeshBasicMaterial({color,transparent:true,opacity:1}));
    mesh.position.copy(position); mesh.position.y+=0.35; scene.add(mesh);
    const angle=Math.random()*Math.PI*2, speed=1.2+Math.random()*2.4;
    particles.push({mesh,velocity:new THREE.Vector3(Math.cos(angle)*speed,0.8+Math.random()*2,Math.sin(angle)*speed),life:0.55+Math.random()*0.35,maxLife:0.9});
  }
}
const objectDefs=[
  {value:8,min:0.7,color:'#e9b84e',geo:'cylinder'},
  {value:15,min:0.84,color:'#bd8752',geo:'box'},
  {value:22,min:0.99,color:'#4f9c66',geo:'tree'},
  {value:35,min:1.14,color:'#b77a50',geo:'bench'},
  {value:55,min:1.30,color:'#e56e69',geo:'car'}
];
function makeObject(x:number,z:number,index:number){
  const def=objectDefs[index%objectDefs.length], group=new THREE.Group();
  const mainMat=mat(def.color);
  let main:THREE.Mesh;
  if(def.geo==='cylinder') main=new THREE.Mesh(new THREE.CylinderGeometry(.34,.34,.65,12),mainMat);
  else if(def.geo==='tree'){
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,.7,7),mat('#8a6043')); trunk.position.y=.35; group.add(trunk);
    main=new THREE.Mesh(new THREE.IcosahedronGeometry(.58,1),mainMat); main.position.y=1.05;
  } else if(def.geo==='bench'){
    main=new THREE.Mesh(new THREE.BoxGeometry(1.15,.18,.42),mainMat); main.position.y=.5;
    const legMat=mat('#5a5149');
    for(const dx of [-.42,.42]){const leg=new THREE.Mesh(new THREE.BoxGeometry(.12,.48,.12),legMat);leg.position.set(dx,.24,0);group.add(leg);}
  } else {
    main=new THREE.Mesh(new THREE.BoxGeometry(def.geo==='car'?1.45:0.8,def.geo==='car'?.48:.8,def.geo==='car'?.82:.8),mainMat);
    main.position.y=def.geo==='car'?.42:.4;
    if(def.geo==='car'){
      const top=new THREE.Mesh(new THREE.BoxGeometry(.72,.38,.68),mat('#b8dce5'));top.position.set(-.08,.78,0);group.add(top);
      for(const dx of [-.45,.45])for(const dz of [-.43,.43]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.16,.16,.12,10),mat('#27313a'));wheel.rotation.z=Math.PI/2;wheel.position.set(dx,.19,dz);group.add(wheel);}
    }
  }
  main.castShadow=true; main.receiveShadow=true; group.add(main);
  group.position.set(x,0,z); scene.add(group);
  objects.push({mesh:group,value:def.value,minSize:def.min,absorbed:false});
}
let seed=42;
function rand(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
for(let i=0;i<45;i++){
  let x=(rand()-.5)*39,z=(rand()-.5)*39;
  if(Math.abs(x)<4 && Math.abs(z)<4){x+=Math.sign(x||1)*6;z+=Math.sign(z||1)*6;}
  makeObject(x,z,i);
}
for(const o of objects)o.home=o.mesh.position.clone();
let districtBonus=false;
let matter=0, radius=0.72, growth=0, level=1, absorbedCount=0;
const keys=new Set<string>();
let joystick={x:0,y:0,active:false};
const speed=7.2;
function growthTarget(){ return 24+(level-1)*18; }
function updateUI(){
  matterEl.textContent=String(matter);
  sizeEl.textContent=(radius/0.72).toFixed(1);
  levelEl.textContent=String(level);
  const target=growthTarget();
  progressEl.style.width=Math.min(100,growth/target*100)+'%';
  progressText.textContent=`${Math.floor(growth)} / ${target}`;
  missionEl.textContent=level===1 ? 'Поглоти 3 небольших предмета, чтобы вырасти' : 'Отлично! Продолжай расти и открывай крупные объекты';
}
let toastTimer=0;
function toast(msg:string){
  toastEl.textContent=msg;toastEl.classList.add('show');
  window.clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>toastEl.classList.remove('show'),1100);
}
function disposeMesh(mesh:THREE.Mesh){scene.remove(mesh);mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();}
function finishBuilding(o:FoodObject){
 o.absorbed=true; o.breaking=false; matter+=o.value;growth+=o.value;absorbedCount++;
 if(!districtBonus && objects.filter(x=>x.mesh.userData.height).every(x=>x.absorbed)){
   districtBonus=true;matter+=500;growth+=500;toast('CITY CLEARED! +500 MATTER');
 }else toast('+90 MATTER');
 while(growth>=growthTarget()){growth-=growthTarget();level++;radius+=.16;}
 burstParticles(hole.position,'#ffd166');updateUI();
}
function breakBuilding(o:FoodObject){
 o.breaking=true;o.mesh.visible=false;o.remaining=18;
 const h=Number(o.mesh.userData.height), color=String(o.mesh.userData.color);
 for(let x=0;x<3;x++)for(let y=0;y<3;y++)for(let z=0;z<2;z++){
   const mesh=new THREE.Mesh(new THREE.BoxGeometry(1.65,h/3*.94,2.48),mat(color));
   mesh.position.copy(o.mesh.position).add(new THREE.Vector3((x-1)*1.73,(y+.5)*h/3,(z-.5)*2.6));
   scene.add(mesh);
   debris.push({mesh,owner:o,age:0,velocity:new THREE.Vector3((x-1)*2.5,2+Math.random()*3,(z-.5)*4)});
 }
 const wave=new THREE.Mesh(new THREE.RingGeometry(.8,1,48),new THREE.MeshBasicMaterial({color:'#ffd166',transparent:true,opacity:.8,side:THREE.DoubleSide,depthWrite:false}));
 wave.rotation.x=-Math.PI/2;wave.position.copy(o.mesh.position);wave.position.y=.12;scene.add(wave);waves.push({mesh:wave,age:0});
}
function reset(){
 districtBonus=false;
 for(const p of debris)disposeMesh(p.mesh);debris.length=0;
 for(const w of waves)disposeMesh(w.mesh);waves.length=0;
  matter=0;radius=.72;growth=0;level=1;absorbedCount=0;
  hole.position.set(0,0,0);hole.scale.setScalar(1);
  for(const p of particles){scene.remove(p.mesh);p.mesh.geometry.dispose();(p.mesh.material as THREE.Material).dispose();}
  particles.length=0;
  for(const o of objects){o.absorbed=false;o.breaking=false;o.remaining=0;if(o.home)o.mesh.position.copy(o.home);o.mesh.visible=true;o.mesh.scale.setScalar(1);o.mesh.rotation.set(0,0,0);}
  updateUI();toast('Готово. Начинай поглощать!');
}
document.querySelector<HTMLButtonElement>('#reset')!.addEventListener('click',reset);
window.addEventListener('keydown',e=>{keys.add(e.key.toLowerCase());});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>keys.clear());
const joystickEl=document.querySelector<HTMLDivElement>('#joystick')!;
const stickEl=document.querySelector<HTMLDivElement>('#stick')!;
let pointerId:number|null=null;
joystickEl.addEventListener('pointerdown',e=>{pointerId=e.pointerId;joystickEl.setPointerCapture(e.pointerId);joystick.active=true;moveStick(e);});
joystickEl.addEventListener('pointermove',e=>{if(pointerId===e.pointerId)moveStick(e);});
function moveStick(e:PointerEvent){
 const r=joystickEl.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
 let dx=e.clientX-cx,dy=e.clientY-cy;const len=Math.hypot(dx,dy),max=43;
 if(len>max){dx=dx/len*max;dy=dy/len*max;}
 joystick.x=dx/max;joystick.y=dy/max;stickEl.style.transform=`translate(${dx}px,${dy}px)`;
}
function endStick(){pointerId=null;joystick.active=false;joystick.x=0;joystick.y=0;stickEl.style.transform='translate(0,0)';}
joystickEl.addEventListener('pointerup',endStick);joystickEl.addEventListener('pointercancel',endStick);
const clock=new THREE.Clock();
const desiredCamera=new THREE.Vector3();
function animate(){
 requestAnimationFrame(animate);
 const dt=Math.min(clock.getDelta(),.04), t=clock.elapsedTime;
 let dx=0,dz=0;
 if(keys.has('w')||keys.has('arrowup'))dz-=1;
 if(keys.has('s')||keys.has('arrowdown'))dz+=1;
 if(keys.has('a')||keys.has('arrowleft'))dx-=1;
 if(keys.has('d')||keys.has('arrowright'))dx+=1;
 if(joystick.active){dx+=joystick.x;dz+=joystick.y;}
 const len=Math.hypot(dx,dz);
 if(len>0){dx/=len;dz/=len;hole.position.x+=dx*speed*dt;hole.position.z+=dz*speed*dt;}
 hole.position.x=THREE.MathUtils.clamp(hole.position.x,-39,39);
 hole.position.z=THREE.MathUtils.clamp(hole.position.z,-39,39);
 ring.rotation.z+=dt*.65;ring2.rotation.z-=dt*.42;core.rotation.y+=dt*.4;
 hole.scale.setScalar(THREE.MathUtils.damp(hole.scale.x,radius/.72,5,dt));
 for(let i=particles.length-1;i>=0;i--){
   const p=particles[i]; p.life-=dt;
   p.mesh.position.addScaledVector(p.velocity,dt); p.velocity.y-=4.5*dt;
   const material=p.mesh.material as THREE.MeshBasicMaterial;
   material.opacity=Math.max(0,p.life/p.maxLife);
   p.mesh.scale.multiplyScalar(1-dt*0.8);
   if(p.life<=0){scene.remove(p.mesh);p.mesh.geometry.dispose();material.dispose();particles.splice(i,1);}
 }
 for(let i=waves.length-1;i>=0;i--){
   const w=waves[i];w.age+=dt;w.mesh.scale.setScalar(1+w.age*12);
   (w.mesh.material as THREE.MeshBasicMaterial).opacity=Math.max(0,.8*(1-w.age/.65));
   if(w.age>=.65){disposeMesh(w.mesh);waves.splice(i,1);}
 }
 for(let i=debris.length-1;i>=0;i--){
   const p=debris[i];p.age+=dt;
   if(p.age<.35){p.velocity.y-=9*dt;p.mesh.position.addScaledVector(p.velocity,dt);}
   else{
     const target=new THREE.Vector3(hole.position.x,.15,hole.position.z);
     const delta=target.sub(p.mesh.position);
     const distance=delta.length();
     p.mesh.position.addScaledVector(delta,Math.min(1,dt*4));
     if(distance<radius+1)p.mesh.scale.multiplyScalar(Math.exp(-dt*5));
   }
   p.mesh.rotation.x+=dt*2;p.mesh.rotation.z+=dt*1.5;
   if(p.mesh.scale.x<.08){disposeMesh(p.mesh);debris.splice(i,1);p.owner.remaining=(p.owner.remaining??1)-1;if(p.owner.remaining===0)finishBuilding(p.owner);}
 }
 for(const o of objects){
   if(o.absorbed||o.breaking)continue;
   const ox=o.mesh.position.x-hole.position.x,oz=o.mesh.position.z-hole.position.z;
   const dist=Math.hypot(ox,oz);
   if(radius>=o.minSize && dist<radius+1.15){
     if(o.mesh.userData.height){breakBuilding(o);continue;}
     o.mesh.position.x-=ox*Math.min(1,dt*5);
     o.mesh.position.z-=oz*Math.min(1,dt*5);
     o.mesh.rotation.y+=dt*3.2;
     o.mesh.rotation.x+=dt*1.1;
     o.mesh.scale.multiplyScalar(Math.max(.02,1-dt*2.6));
     if(o.mesh.scale.x<.09){
       o.absorbed=true;
       burstParticles(o.mesh.position,o.value>=80?'#ffd166':'#8d5cff');
       o.mesh.visible=false;matter+=o.value;growth+=o.value;absorbedCount++;
       let leveledUp=false;
       while(growth>=growthTarget()){
         growth-=growthTarget();level++;radius+=.16;leveledUp=true;
       }
       toast(leveledUp?'LEVEL UP! Размер увеличен':'+'+o.value+' MATTER');
       updateUI();
     }
   }
 }
 desiredCamera.set(hole.position.x+18,22,hole.position.z+18);
 camera.position.lerp(desiredCamera,1-Math.exp(-dt*3.5));
 camera.lookAt(hole.position.x,0,hole.position.z);
 hole.position.y=Math.sin(t*2.2)*.045;
 renderer.render(scene,camera);
}
updateUI();
animate();
window.addEventListener('resize',()=>{
 const aspect=window.innerWidth/window.innerHeight, frustum=17;
 camera.left=-frustum*aspect;camera.right=frustum*aspect;
 camera.top=frustum;camera.bottom=-frustum;camera.updateProjectionMatrix();
 renderer.setSize(window.innerWidth,window.innerHeight);
});
window.dispatchEvent(new Event('resize'));