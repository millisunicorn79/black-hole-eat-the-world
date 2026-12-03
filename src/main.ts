import * as THREE from 'three';
import './style.css';
import RAPIER from '@dimforge/rapier3d-compat';

type FoodObject = { mesh: THREE.Group; value: number; minSize: number; absorbed: boolean; breaking?: boolean; remaining?: number; home?: THREE.Vector3; moving?: {axis:'x'|'z'; speed:number}; pulling?: boolean; fitRadius?: number; fall?: number; height?: number; vy?: number; tilt?: THREE.Vector3 };
type Particle = { mesh: THREE.Mesh; velocity: THREE.Vector3; life: number; maxLife: number };
const objects: FoodObject[] = [];
let physics: RAPIER.World | undefined;
const bodies = new Map<FoodObject,{body:RAPIER.RigidBody;center:THREE.Vector3}>();
function clearPhysics(){if(physics){for(const p of bodies.values())physics.removeRigidBody(p.body);}bodies.clear();}
function beginFall(o:FoodObject){if(!physics)return;const bounds=new THREE.Box3().setFromObject(o.mesh),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()).sub(o.mesh.position).applyQuaternion(o.mesh.quaternion.clone().invert());const pos=o.mesh.position.clone().add(center.clone().applyQuaternion(o.mesh.quaternion));const body=physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x,pos.y,pos.z).setRotation(o.mesh.quaternion).setLinearDamping(.2).setAngularDamping(.6).setCcdEnabled(true));physics.createCollider(RAPIER.ColliderDesc.cuboid(Math.max(.05,size.x*.46),Math.max(.05,size.y*.46),Math.max(.05,size.z*.46)).setDensity(1).setFriction(.6),body);body.setAngvel({x:(hole.position.z-o.mesh.position.z)*.35,z:(o.mesh.position.x-hole.position.x)*.35,y:0},true);bodies.set(o,{body,center});}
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
scene.fog = new THREE.Fog('#a9d9e8', 100, 260);
const camera = new THREE.OrthographicCamera(-17, 17, 17, -17, 0.1, 150);
camera.position.set(72, 88, 72);camera.far=600;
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
sun.shadow.camera.left = -45; sun.shadow.camera.right = 45;
sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
scene.add(sun);scene.add(sun.target);
const aperture={value:new THREE.Vector3(0,0,.82)};
const mat = (color: string, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });
function cutGround(m:THREE.Material){
 m.onBeforeCompile=shader=>{
 shader.uniforms.aperture=aperture;
 shader.vertexShader='varying vec3 vHoleWorld;\n'+shader.vertexShader;
 shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvHoleWorld=(modelMatrix*vec4(transformed,1.0)).xyz;');
 shader.fragmentShader='uniform vec3 aperture; varying vec3 vHoleWorld;\n'+shader.fragmentShader;
 shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(distance(vHoleWorld.xz,aperture.xy)<aperture.z) discard;');
 };
 m.customProgramCacheKey=()=> 'ground-aperture-v1';
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), mat('#83bd83'));
cutGround(ground.material);ground.rotation.x = -Math.PI / 2; ground.position.y = -0.08; ground.receiveShadow = true; scene.add(ground);

function box(w:number,h:number,d:number,color:string,x:number,y:number,z:number, cast=true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat(color));
  if(!cast)cutGround(m.material);m.position.set(x,y,z); m.castShadow=cast; m.receiveShadow=true; scene.add(m); return m;
}
for(const lane of [-96,-48,0,48,96]){
 box(240,.08,8,'#596b78',0,0,lane,false);
 box(8,.08,240,'#596b78',lane,0,0,false);
 for(const side of [-1,1]){
 box(240,.09,1.1,'#e8dfc9',0,.015,lane+side*4.5,false);
 box(1.1,.09,240,'#e8dfc9',lane+side*4.5,.015,0,false);
 }
 for(let i=-116;i<120;i+=8){
 if([-96,-48,0,48,96].some(n=>Math.abs(i-n)<5))continue;
 box(2,.025,.13,'#f5e6a8',i,.06,lane,false);
 box(.13,.025,2,'#f5e6a8',lane,.06,i,false);
 }
}
const buildingColors=['#f2a66d','#e9c66e','#83b6c9','#b39ad4','#e58e91','#9fc28d'];
for(let x=-84;x<=84;x+=12){
  for(let z=-84;z<=84;z+=12){
    if([-96,-48,0,48,96].some(n=>Math.abs(x-n)<7||Math.abs(z-n)<7) || [[-12,-12],[12,12],[-12,12],[12,-12]].some(([px,pz])=>Math.abs(x-px)<6&&Math.abs(z-pz)<6)) continue;
    const district = x < -48 ? 'residential' : x > 48 ? 'industrial' : z > 48 ? 'commercial' : 'central';
    if(district==='residential' || district==='industrial' || district==='commercial'){
      const kind=district==='commercial'?(Math.abs(x/12+z/12)%2?'cafe':'shop'):district;
      const w=kind==='industrial'?7:kind==='shop'?6.5:5, d=kind==='industrial'?7:5, h=kind==='industrial'?3.8:kind==='residential'?2.8:3.2;
      const parts:[number,number,number,string,number,number,number][]=[[w,h,d,kind==='industrial'?'#8799a6':kind==='cafe'?'#dca482':kind==='shop'?'#e7d4a0':'#e9c2a0',0,h/2,0],[w+.35,.25,d+.35,kind==='residential'?'#a55b52':'#536b80',0,h+.12,0],[1,1.8,.12,'#405063',0,.9,d/2+.07]];
      for(const k of [-1,1])parts.push([1.3,1.1,.12,'#6da4b8',k*1.6,1.65,d/2+.08]);
      if(kind==='cafe'||kind==='shop'){parts.push([w,.3,1.1,kind==='cafe'?'#d45c59':'#58a78b',0,2.4,d/2+.5]);for(let k=-2;k<=2;k++)parts.push([.45,.32,1.12,'#fff0d6',k*.9,2.41,d/2+.5]);}
      if(kind==='industrial')parts.push([2.5,2.4,.15,'#526574',0,1.2,d/2+.15]);
      if(kind==='residential'){
        parts.push([w+.18,.18,d+.18,'#f5e6d3',0,.12,0],[.12,1.8,.15,'#f5e6d3',-.57,.9,d/2+.12],[.12,1.8,.15,'#f5e6d3',.57,.9,d/2+.12]);
        for(const k of [-1,1])parts.push([1.45,.12,.24,'#f5e6d3',k*1.6,1.04,d/2+.12]);
      }else if(kind==='industrial'){
        for(let k=-2;k<=2;k++)parts.push([.06,2.2,.06,'#a8b5bd',k*.45,1.2,d/2+.24]);
        parts.push([1.2,.3,1.1,'#637784',-1.6,h+.35,0]);
      }else{
        parts.push([w*.65,.35,.12,'#fff0d6',0,2.82,d/2+.12],[w*.58,.07,.15,'#526574',0,2.82,d/2+.2]);
      }
      const g=prop(x,z,kind==='industrial'?100:65,2.5,parts);g.userData.height=h;g.userData.color=parts[0][3];
      if(kind==='residential'){
        const shape=new THREE.Shape();shape.moveTo(-w*.54,0);shape.lineTo(w*.54,0);shape.lineTo(0,1.45);shape.closePath();
        const roofMesh=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:d+.35,bevelEnabled:false}),mat('#a95549'));
        roofMesh.position.set(0,h+.23,-(d+.35)/2);roofMesh.castShadow=true;g.add(roofMesh);
        const chimney=new THREE.Mesh(new THREE.BoxGeometry(.48,1.15,.48),mat('#b97965'));chimney.position.set(w*.24,h+1.02,-.8);g.add(chimney);
        g.userData.height=h+1.68;
      }
      continue;
    }
    const variant=Math.abs((x/12)*7+(z/12)*13)%15; const h=3.5+variant*1.05, w=4.2+(variant%3)*1.2, d=4.2+(variant%4)*.7;
    const building = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(buildingColors[((x/12*7+z/12*11)%6+6)%6]));
    body.position.y=h/2; body.castShadow=true; body.receiveShadow=true; building.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w+0.18,0.18,d+0.18),mat('#f4e9d6'));
    roof.position.y=h+0.08; building.add(roof);
    for(let yy=1.1; yy<h-0.5; yy+=1.15){
      const windows = new THREE.Mesh(new THREE.BoxGeometry(w+0.025,0.12,0.06),mat('#d7e8e8'));
      windows.position.set(0,yy,-d/2-0.035); building.add(windows);
    }
    const glass=mat('#547b96');
    for(let yy=1.5;yy<h-.5;yy+=1.6)for(let k=-1;k<=1;k++){
      const front=new THREE.Mesh(new THREE.BoxGeometry(.85,.85,.07),glass);front.position.set(k*1.5,yy,d/2+.04);building.add(front);
      const side=new THREE.Mesh(new THREE.BoxGeometry(.07,.85,.85),glass);side.position.set(w/2+.04,yy,k*1.5);building.add(side);
    }
    const door=new THREE.Mesh(new THREE.BoxGeometry(1.05,1.35,.1),mat('#405063'));door.position.set(0,.68,d/2+.06);building.add(door);
    // Architectural detail, kept inside the original building footprint.
    const trim=mat('#f3e5d3'), dark=mat('#41586c'), accent=mat(buildingColors[(variant+2)%6]);
    function detail(wd:number,ht:number,dp:number,m:THREE.Material,px:number,py:number,pz:number){const mesh=new THREE.Mesh(new THREE.BoxGeometry(wd,ht,dp),m);mesh.position.set(px,py,pz);building.add(mesh);}
    detail(w+.12,.24,d+.12,trim,0,.14,0);
    detail(w+.12,.18,d+.12,trim,0,h-.25,0);
    for(const side of [-1,1]){
      detail(.16,h-.5,.16,trim,side*(w/2-.14),h/2,d/2+.03);
      for(let yy=1.5;yy<h-.6;yy+=1.6){
        detail(.85,.08,.19,trim,side*1.5,yy-.46,d/2+.08);
        detail(.07,.85,.09,trim,side*1.5,yy,d/2+.085);
      }
    }
    if(variant%3===0){
      detail(w*.65,.22,d*.65,accent,0,h+.25,0);
      detail(w*.35,.32,d*.35,dark,0,h+.51,0);
    }else if(variant%3===1){
      detail(w*.72,.12,.48,trim,0,1.48,d/2+.19);
      detail(w*.68,.18,.08,accent,0,1.61,d/2+.39);
    }else{
      detail(w*.65,.35,.15,accent,0,1.75,d/2+.09);
    }
    if(variant%4===0){
      detail(w*.74,.65,d*.74,accent,0,h+.42,0);
      detail(w*.48,.18,d*.48,trim,0,h+.84,0);
    }else if(variant%4===2){
      detail(w*.8,.25,d*.8,dark,0,h+.24,0);
      detail(.12,1.05,.12,dark,w*.24,h+.8,0);
    }
    building.position.set(x,0,z); scene.add(building);
    building.userData.height=h; building.userData.color=buildingColors[((x/12*7+z/12*11)%6+6)%6];
    objects.push({mesh:building,value:90,minSize:1.92,absorbed:false});
  }
}
for(const [x,z] of [[-12,-12],[12,12],[-12,12],[12,-12]] as number[][]){
  const park=new THREE.Mesh(new THREE.BoxGeometry(6,0.12,6),mat('#6fae72'));
  park.receiveShadow=true; const pg=new THREE.Group();pg.position.set(x,.03,z);pg.add(park);scene.add(pg);objects.push({mesh:pg,value:60,minSize:2.4,absorbed:false});
  for(let i=0;i<4;i++){
    const tx=x+(i%2?1.5:-1.5), tz=z+(i<2?1.5:-1.5);
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.16,.22,.9,7),mat('#8b6244')); trunk.position.set(0,.52,0); trunk.castShadow=true; const tree=new THREE.Group();tree.position.set(tx,0,tz);tree.add(trunk);
    const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(.85,1),mat(i%2?'#4d9b69':'#67ad70')); crown.position.set(0,1.45,0); crown.castShadow=true; tree.add(crown);scene.add(tree);objects.push({mesh:tree,value:22,minSize:1.05,absorbed:false});
  }
}
const hole = new THREE.Group(); scene.add(hole);
const core = new THREE.Mesh(new THREE.CircleGeometry(.82,64),new THREE.ShaderMaterial({vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 vUv; void main(){float r=length(vUv-.5)*2.;float rim=smoothstep(.55,1.,r);gl_FragColor=vec4(mix(vec3(.005,.004,.015),vec3(.16,.075,.29),rim),1.);}'}));
core.rotation.x=-Math.PI/2; core.position.y=-.02; hole.add(core);core.visible=false;
const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.82,.82,12,64,1,true),new THREE.MeshBasicMaterial({color:'#100b22',side:THREE.BackSide}));shaft.position.y=-6;hole.add(shaft);
const bottom=new THREE.Mesh(new THREE.CircleGeometry(.82,64),new THREE.MeshBasicMaterial({color:'#030309'}));bottom.rotation.x=-Math.PI/2;bottom.position.y=-12;hole.add(bottom);
const ring = new THREE.Mesh(new THREE.TorusGeometry(.86,.018,8,64),new THREE.MeshStandardMaterial({color:'#8d5cff',emissive:'#5422b8',emissiveIntensity:1.4,metalness:.35,roughness:.3}));
ring.rotation.x=Math.PI/2; ring.position.y=.025; hole.add(ring);
const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.18,.045,8,64),new THREE.MeshStandardMaterial({color:'#45d9ed',emissive:'#168ba8',emissiveIntensity:1.1}));
ring2.rotation.x=Math.PI/2; ring2.position.y=.13; hole.add(ring2);ring2.visible=false;
const vortex=new THREE.Group();hole.add(vortex);
for(let j=0;j<5;j++){const points:THREE.Vector3[]=[];for(let i=0;i<=60;i++){const f=i/60,a=f*4+j*Math.PI*2/5,rr=1.17-f*.48;points.push(new THREE.Vector3(Math.cos(a)*rr,.14,Math.sin(a)*rr));}vortex.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:'#b77aff',transparent:true,opacity:.65})));}
const glow = new THREE.PointLight('#8a5cff',.4,5); glow.position.y=1; hole.add(glow);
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
for(let i=0;i<340;i++){
  let x=(rand()-.5)*220,z=(rand()-.5)*220;
  if(Math.abs(x)<4 && Math.abs(z)<4){x+=Math.sign(x||1)*6;z+=Math.sign(z||1)*6;}
  if(objects.some(o=>Math.abs(o.mesh.position.x-x)<4&&Math.abs(o.mesh.position.z-z)<4))continue;
  makeObject(x,z,i);
}
for(let i=0;i<12;i++)makeObject(-6+i%4*3,6+Math.floor(i/4)*3,i%5===0?0:i%3===0?1:0);
function prop(x:number,z:number,value:number,minSize:number,parts:[number,number,number,string,number,number,number][],moving?:FoodObject['moving']){
 const group=new THREE.Group();group.position.set(x,0,z);
 for(const [w,h,d,c,px,py,pz] of parts){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(c));m.position.set(px,py,pz);group.add(m);}
 scene.add(group);objects.push({mesh:group,value,minSize,absorbed:false,moving});return group;
}
for(let i=0;i<12;i++){
 const axis=i%2?'x':'z',direction=i%4<2?1:-1,large=i%3===0;
 const g=prop(axis==='x'?-34+i*5:2+direction*1.6,axis==='z'?-34+i*5:-2+direction*1.6,large?85:55,large?1.65:1.3,[[large?2.7:1.5,.55,.85,buildingColors[i%6],0,.43,0],[large?2.1:.7,.4,.75,'#b9dce8',0,.85,0],...([-1,1].flatMap(a=>[-1,1].map(b=>[.32,.32,.16,'#25313b',a*(large?.95:.48),.2,b*.45] as [number,number,number,string,number,number,number])))],{axis,speed:direction*(large?2.4:3.6)});
 if(axis==='z')g.children.forEach(m=>{const x=m.position.x;m.position.x=-m.position.z;m.position.z=x;m.rotation.y=Math.PI/2;});
}
for(let i=0;i<16;i++){
 const axis=i%2?'x':'z';
 prop(axis==='x'?-34+i*4:-2.6,axis==='z'?-34+i*4:2.8,12,.82,[[.28,.45,.22,buildingColors[i%6],0,.58,0],[.24,.24,.24,'#edc3a0',0,.93,0],[.1,.35,.13,'#34465a',-.08,.18,0],[.1,.35,.13,'#34465a',.08,.18,0]],{axis,speed:i%4<2?1.2:-1.2});
}
for(let i=-30;i<=30;i+=10){
 prop(i,3.8,18,.95,[[.12,2,.12,'#586575',0,1,0],[.5,.16,.3,'#fff0b0',.18,2,0]]);
 prop(-3.8,i,15,.84,[[.45,.65,.45,'#4e8d80',0,.33,0]]);
 prop(i,-7,8,.7,[[.32,.3,.3,'#e7b44c',0,.15,0]]);
}
for(const [x,z] of [[-4,-7],[7,3]]){
 prop(x,z,25,1.05,[[.13,2,.13,'#465461',0,1,0],[.32,.7,.25,'#26323a',0,2,0],[.16,.16,.05,'#e65c5c',0,2.2,.15],[.16,.16,.05,'#eac65c',0,2,.15],[.16,.16,.05,'#5de58b',0,1.8,.15]]);
 prop(x+2,z+2,45,1.4,[[2,.12,.8,'#647888',0,2,0],[.12,2,.12,'#647888',-.85,1,0],[.12,2,.12,'#647888',.85,1,0],[1.7,.15,.45,'#b78655',0,.5,0]]);
}
for(const lane of [-96,-48,48,96]){
 for(let i=0;i<10;i++){
 const axis=i%2?'x':'z',direction=i%4<2?1:-1;
 const g=prop(axis==='x'?-108+i*21:lane+direction*1.6,axis==='z'?-108+i*21:lane+direction*1.6,55,1.3,[[1.7,.55,.85,buildingColors[i%6],0,.43,0],[.8,.4,.75,'#b9dce8',0,.85,0]],{axis,speed:direction*3.6});
 if(axis==='z')g.rotation.y=Math.PI/2;
 }
 for(let i=-108;i<=108;i+=12){
 prop(i,lane+5.4,8,.7,[[.3,.4,.3,'#e7b44c',0,.2,0]]);
 prop(lane-5.4,i,18,.95,[[.12,2,.12,'#586575',0,1,0],[.5,.16,.3,'#fff0b0',.18,2,0]]);
 }
}
// Neighborhood amenities in reserved open blocks.
for(const [x,z] of [[-12,-12],[12,12],[-12,12],[12,-12]]){
  const sign=z>0?1:-1;
  prop(x+4.5,z,20,1,[[1.5,.15,.6,'#ad7953',0,.55,0],[.12,.55,.12,'#53636a',-.55,.27,0],[.12,.55,.12,'#53636a',.55,.27,0]]);
  prop(x,z+sign*4.5,35,1.4,[[2.2,.15,.65,'#efb94d',0,.3,0],[.15,1.6,.15,'#4e8eb0',-.9,.8,0],[.15,1.6,.15,'#4e8eb0',.9,.8,0],[2.2,.15,.15,'#4e8eb0',0,1.6,0]]);
}
for(const x of [-72,72])for(const z of [-36,36]){
  for(let i=0;i<3;i++){const px=x+7,pz=z-3+i*3;prop(px,pz,55,1.3,[[1.7,.5,.85,buildingColors[i],0,.4,0],[.8,.4,.75,'#b9dce8',0,.8,0]]);}
}
// Replace block-style vehicles with original detailed low-poly models.
const vehicleMaterials=new Map<string,THREE.MeshStandardMaterial>();
const vehicleGeometries=new Map<string,THREE.BufferGeometry>();
function vehiclePart(g:THREE.Group,w:number,h:number,d:number,c:string,x:number,y:number,z:number,wheel=false){
 const key=[w,h,d,wheel].join(':');let geo=vehicleGeometries.get(key);
 if(!geo){geo=wheel?new THREE.CylinderGeometry(w,w,d,12):new THREE.BoxGeometry(w,h,d);vehicleGeometries.set(key,geo);}
 let material=vehicleMaterials.get(c);if(!material){material=mat(c,.65);vehicleMaterials.set(c,material);}
 const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);if(wheel)m.rotation.x=Math.PI/2;g.add(m);return m;
}
for(const o of objects){
 if(o.value!==55&&o.value!==85)continue;
 const g=o.mesh;const first=g.children[0];if(!(first instanceof THREE.Mesh))continue;
 const material=first.material as THREE.MeshStandardMaterial;
 const color=material.color?'#'+material.color.getHexString():'#df7565';
 const large=o.value===85,L=large?2.7:1.65,W=.84;
 g.clear();g.rotation.y=o.moving?.axis==='z'?Math.PI/2:0;
 vehiclePart(g,L,.34,W,color,0,.36,0);
 vehiclePart(g,L*.94,.12,W*.96,color,0,.55,0);
 vehiclePart(g,large?L*.78:L*.49,.36,W*.85,'#36566e',large?0:-.12,.73,0);
 vehiclePart(g,large?L*.83:L*.52,.09,W*.89,color,large?0:-.12,.95,0);
 for(const side of [-1,1]){
  for(const end of [-1,1]){
   vehiclePart(g,.17,.17,.13,'#202a34',end*L*.32,.19,side*.43,true);
   vehiclePart(g,.085,.085,.025,'#b9c5cd',end*L*.32,.19,side*.505,true);
   vehiclePart(g,.06,.12,.19,end===1?'#fff1c0':'#b92e39',end*(L/2+.015),.43,side*.27);
  }
  vehiclePart(g,.055,.32,.035,color,-.12,.74,side*.365);
  vehiclePart(g,.13,.04,.035,'#dbe5e8',.08,.53,side*.43);
 }
 vehiclePart(g,.06,.12,.48,'#384650',L/2+.02,.27,0);
 vehiclePart(g,.06,.12,.48,'#9aaab3',-L/2-.02,.27,0);
}
// Living City: articulated pedestrians and central architectural landmarks.
for(const o of objects){
 if(o.value!==12||!o.moving)continue;
 const g=o.mesh;const first=g.children[0];const color=first instanceof THREE.Mesh?'#'+(first.material as THREE.MeshStandardMaterial).color.getHexString():'#d37b63';
 g.clear();g.rotation.y=o.moving.axis==='x'?(o.moving.speed>0?Math.PI/2:-Math.PI/2):(o.moving.speed>0?0:Math.PI);
 vehiclePart(g,.28,.39,.22,color,0,.59,0);
 const head=new THREE.Mesh(new THREE.SphereGeometry(.145,10,8),mat('#e7b28b'));head.position.y=.94;g.add(head);
 const hair=new THREE.Mesh(new THREE.SphereGeometry(.149,10,6,0,Math.PI*2,0,Math.PI*.48),mat('#49352e'));hair.position.y=.98;g.add(hair);
 const limbs:THREE.Group[]=[];
 for(const side of [-1,1]){
  const leg=new THREE.Group();leg.position.set(side*.085,.42,0);vehiclePart(leg,.11,.32,.12,'#34465a',0,-.16,0);vehiclePart(leg,.12,.09,.22,'#27313a',0,-.34,.04);g.add(leg);limbs.push(leg);
  const arm=new THREE.Group();arm.position.set(side*.19,.73,0);vehiclePart(arm,.09,.24,.1,color,0,-.1,0);vehiclePart(arm,.085,.1,.09,'#e7b28b',0,-.25,0);g.add(arm);limbs.push(arm);
 }
 g.userData.limbs=limbs;
}
for(const o of objects){
 const g=o.mesh;if(!g.userData.height||Math.abs(g.position.x)>36||Math.abs(g.position.z)>36)continue;
 const h=Number(g.userData.height),variant=Math.abs(Math.round(g.position.x/12)+Math.round(g.position.z/12)*3)%4;
 if(variant===0){
  const bounds=new THREE.Box3().setFromObject(g),size=bounds.getSize(new THREE.Vector3());
  const roof=new THREE.Mesh(new THREE.CylinderGeometry(0,1,1.7,4,1),mat('#b85d4d'));roof.rotation.y=Math.PI/4;roof.scale.set(size.x*.76,1,size.z*.76);roof.position.y=h+.9;g.add(roof);
 }else if(variant===1){
  const bounds=new THREE.Box3().setFromObject(g),size=bounds.getSize(new THREE.Vector3());
  for(const side of [-1,1]){vehiclePart(g,.14,h*.8,.16,'#c9e8ef',side*size.x*.32,h*.48,size.z*.5+.03);}
  vehiclePart(g,size.x*.58,.75,size.z*.58,'#507e98',0,h+.5,0);
 }
}
for(const [x,z] of [[-12,-12],[12,12],[-12,12],[12,-12]]){
 const g=prop(x,z,24,1.1,[[1.6,.18,1.6,'#e5d6bd',0,.12,0],[1.35,.12,1.35,'#58b9d1',0,.27,0],[.22,.65,.22,'#d7e7e8',0,.54,0]]);
 const jet=new THREE.Mesh(new THREE.CylinderGeometry(.035,.07,.55,8),mat('#a9e8f3'));jet.position.y=.98;g.add(jet);
}
const victory=document.createElement('div');victory.style.cssText='display:none;position:fixed;inset:0;z-index:9999;background:#080b20cc;align-items:center;justify-content:center;text-align:center;color:white;font:18px system-ui;';
const panel=document.createElement('div');panel.style.cssText='background:#202640;padding:32px;border-radius:24px;max-width:90vw;';
const result=document.createElement('h2');const replay=document.createElement('button');replay.textContent='Играть снова';replay.style.cssText='padding:14px 28px;border:0;border-radius:14px;background:#9867ff;color:white;font:inherit;cursor:pointer';replay.onclick=()=>showMenu();replay.textContent='В главное меню';panel.append(result,replay);victory.append(panel);document.body.append(victory);
type Mode='classic'|'time'|'endless'|'battle'|'online';
let mode:Mode='classic',playing=false,remainingTime=120,round=1;
type Profile={coins:number;speed:number;size:number;pull:number;skin:number;owned:number[];sound:boolean;quality:boolean};
let profile:Profile={coins:0,speed:0,size:0,pull:0,skin:0,owned:[0],sound:true,quality:true};
try{const p=JSON.parse(localStorage.getItem('black-hole-profile')||'null');if(p&&Array.isArray(p.owned))profile={...profile,...p};}catch{}
function save(){try{localStorage.setItem('black-hole-profile',JSON.stringify(profile));}catch{}}
const skinColors=['#8d5cff','#ffb347','#36e4c4','#ff5588'];
function applySkin(){ring.material.color.set(skinColors[profile.skin]||skinColors[0]);ring.material.emissive.set(skinColors[profile.skin]||skinColors[0]);renderer.setPixelRatio(profile.quality?Math.min(devicePixelRatio,1.7):1);renderer.shadowMap.enabled=profile.quality;}
let audio:AudioContext|undefined;
function sound(freq:number){if(!profile.sound||!audio||audio.state!=='running')return;const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.setValueAtTime(freq,audio.currentTime);o.frequency.exponentialRampToValueAtTime(freq*.55,audio.currentTime+.12);g.gain.setValueAtTime(.035,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.15);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+.16);}
const menu=document.createElement('div');menu.style.cssText='position:fixed;inset:0;z-index:10000;background:linear-gradient(135deg,#090b22ed,#25174be8);display:flex;align-items:center;justify-content:center;color:white;font:16px system-ui;overflow:auto;';
const menuPanel=document.createElement('div');menuPanel.style.cssText='width:min(580px,92vw);max-height:92vh;overflow:auto;padding:20px;box-sizing:border-box;text-align:center;';menu.append(menuPanel);document.body.append(menu);
function action(label:string,fn:()=>void){const b=document.createElement('button');b.textContent=label;b.style.cssText='display:block;width:100%;margin:8px 0;padding:13px;border:1px solid #ffffff25;border-radius:12px;background:#42316c;color:white;font:inherit;cursor:pointer';b.onclick=fn;menuPanel.append(b);}
function showMenu(){disconnectOnline();hideBots();playing=false;keys.clear();victory.style.display='none';menu.style.display='flex';menuPanel.replaceChildren();const h=document.createElement('h1');h.textContent='BLACK HOLE';h.style.cssText='font-size:clamp(32px,7vw,64px);letter-spacing:.08em;margin:8px';menuPanel.append(h);const sub=document.createElement('p');sub.textContent='EAT THE WORLD · CITY 3.4 | 🪙 '+profile.coins;menuPanel.append(sub);
 action('CLASSIC · Уничтожь город',()=>start('classic'));action('TIME ATTACK · 120 секунд',()=>start('time'));action('ENDLESS · Бесконечные волны',()=>start('endless'));action('AI BATTLE · 180 секунд',()=>start('battle'));action('🌐 ONLINE · Создать комнату',()=>openOnlineRoom(true));action('🔑 ONLINE · Войти по коду',()=>openOnlineRoom(false));
 for(const [key,label] of [['speed','Скорость'],['size','Начальный размер'],['pull','Притяжение']] as const){const cost=50*(profile[key]+1);action(label+' · '+profile[key]+'/5 · '+(profile[key]>=5?'MAX':cost+' 🪙'),()=>{if(profile[key]<5&&profile.coins>=cost){profile.coins-=cost;profile[key]++;save();showMenu();}});}
 skinColors.forEach((c,i)=>{action(['Фиолетовый','Золотой','Бирюзовый','Розовый'][i]+' · '+(profile.skin===i?'Выбран':profile.owned.includes(i)?'Выбрать':'100 🪙'),()=>{if(!profile.owned.includes(i)){if(profile.coins<100)return;profile.coins-=100;profile.owned.push(i);}profile.skin=i;save();applySkin();showMenu();});const b=menuPanel.lastElementChild as HTMLElement;b.style.borderColor=c;});
 action('Звук: '+(profile.sound?'ВКЛ':'ВЫКЛ'),()=>{profile.sound=!profile.sound;save();showMenu();});action('Графика: '+(profile.quality?'Высокая':'Экономная'),()=>{profile.quality=!profile.quality;save();applySkin();showMenu();});
}
function start(m:Mode){if(m!=='online')disconnectOnline();mode=m;round=1;remainingTime=120;try{audio??=new AudioContext();void audio.resume().catch(()=>{});}catch{}menu.style.display='none';playing=true;reset();}
const menuButton=document.createElement('button');menuButton.textContent='☰ Меню';menuButton.style.cssText='position:fixed;top:80px;left:16px;z-index:20;background:#202640;color:white;border:0;border-radius:10px;padding:10px;cursor:pointer';menuButton.onclick=()=>{if(mode==='endless'&&playing&&matter>0)endRound();else showMenu();};document.body.append(menuButton);
const minimap=document.createElement('canvas');minimap.width=112;minimap.height=112;minimap.style.cssText='position:fixed;left:auto;right:16px;top:85px;width:90px;height:90px;background:#10152cbb;border-radius:12px;pointer-events:none;z-index:10';document.body.append(minimap);
function drawMap(){const c=minimap.getContext('2d');if(!c)return;c.clearRect(0,0,112,112);c.fillStyle='#b9c9e8';for(const o of objects){if(!o.absorbed){c.fillRect(56+o.mesh.position.x*.46,56+o.mesh.position.z*.46,2,2);}}if(mode==='online'){c.fillStyle='#ffcf73';for(const p of remotePlayers.values()){c.beginPath();c.arc(56+p.mesh.position.x*.46,56+p.mesh.position.z*.46,3,0,Math.PI*2);c.fill();}}c.fillStyle='#c37aff';c.beginPath();c.arc(56+hole.position.x*.46,56+hole.position.z*.46,4,0,Math.PI*2);c.fill();}
function endRound(){if(won)return;const place=1+bots.filter(b=>b.alive&&b.mass>matter).length;won=true;playing=false;const reward=Math.floor(matter/50);profile.coins+=reward;save();let best=matter;try{const key='black-hole-best-'+mode;best=Math.max(matter,Number(localStorage.getItem(key)||0));localStorage.setItem(key,String(best));}catch{}result.textContent=(mode==='battle'?(battleLost?'Поражение · ':place===1?'Победа! · ':'Место '+place+' · '):'')+'Масса: '+matter+' · Рекорд: '+best+' · +'+reward+' 🪙';victory.style.display='flex';hideBots();}
let won=false;
for(const o of objects){
 o.home=o.mesh.position.clone();o.mesh.userData.homeRotation=o.mesh.rotation.clone();
 const bounds=new THREE.Box3().setFromObject(o.mesh), size=bounds.getSize(new THREE.Vector3());
 
 o.height=size.y; o.fitRadius=Math.max(o.minSize,Math.hypot(size.x,size.z)*.5/1.12, o.mesh.userData.height?size.y*.43:0);
}
let districtBonus=false;
let matter=0, radius=0.72, growth=0, level=1, absorbedCount=0;
const keys=new Set<string>();
let joystick={x:0,y:0,active:false};
const speed=7.2;
function growthTarget(){ return 24+(level-1)*10; }
function updateUI(){
  matterEl.textContent=String(matter);
  sizeEl.textContent=(radius/0.72).toFixed(1);
  levelEl.textContent=String(level);
  const target=growthTarget();
  progressEl.style.width=Math.min(100,growth/target*100)+'%';
  progressText.textContent=`${Math.floor(growth)} / ${target}`;
  missionEl.textContent=level===1 ? 'Поглоти 3 небольших предмета, чтобы вырасти' : 'Город: '+Math.floor(absorbedCount/objects.length*100)+'% уничтожено';
 if(!won&&absorbedCount===objects.length&&mode!=='endless'&&mode!=='battle'&&mode!=='online')endRound();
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
 }else toast('+'+o.value+' MATTER');
 while(growth>=growthTarget()){growth-=growthTarget();level++;radius+=.23;}
 sound(90);burstParticles(hole.position,'#ffd166');updateUI();
}
function reset(){
 if(mode==='online')clearRemotePlayers();
 remainingTime=mode==='battle'?180:120;resetBots();applySkin();clearPhysics();
 districtBonus=false;won=false;victory.style.display='none';keys.clear();
 for(const p of debris)disposeMesh(p.mesh);debris.length=0;
 for(const w of waves)disposeMesh(w.mesh);waves.length=0;
  matter=0;radius=.72+profile.size*.06;growth=0;level=1;absorbedCount=0;
  hole.position.set(0,0,0);hole.scale.setScalar(1);
  for(const p of particles){scene.remove(p.mesh);p.mesh.geometry.dispose();(p.mesh.material as THREE.Material).dispose();}
  particles.length=0;
  for(const o of objects){o.absorbed=false;o.breaking=false;o.pulling=false;o.fall=0;o.vy=0;o.remaining=0;if(o.home)o.mesh.position.copy(o.home);o.mesh.visible=true;o.mesh.scale.setScalar(1);o.mesh.rotation.copy(o.mesh.userData.homeRotation);}
  updateUI();toast('Готово. Начинай поглощать!');
}
document.querySelector<HTMLButtonElement>('#reset')!.addEventListener('click',()=>start(mode));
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
const floating=document.createElement('div');floating.style.cssText='position:fixed;z-index:15;pointer-events:none;color:white;text-shadow:0 1px 4px #000;font:700 13px system-ui;text-align:center;transform:translate(-50%,0)';document.body.append(floating);
const bar=document.createElement('div');bar.style.cssText='height:5px;width:78px;background:#222944;border-radius:8px;overflow:hidden';const fill=document.createElement('div');fill.style.cssText='height:100%;background:#c9a4ff';bar.append(fill);const floatingText=document.createElement('div');floating.append(bar,floatingText);
type Bot={name:string;color:string;mesh:THREE.Group;label:HTMLDivElement;mass:number;r:number;alive:boolean;target?:FoodObject;think:number};
const bots:Bot[]=[];
let battleLost=false;
const leaderboard=document.createElement('div');leaderboard.style.cssText='display:none;position:fixed;right:16px;top:185px;z-index:16;background:#202640dd;color:white;padding:10px;border-radius:12px;font:12px system-ui;white-space:pre-line;pointer-events:none';document.body.append(leaderboard);
for(const [i,name] of ['Nova','Vortex','Echo','Orbit','Rift','Comet','Pulse'].entries()){
 const color=['#ff765c','#ffd166','#36e4c4','#65aaff','#ff79bc','#b4df65','#ffab65'][i];
 const mesh=new THREE.Group(),disk=new THREE.Mesh(new THREE.CircleGeometry(.82,48),new THREE.MeshBasicMaterial({color:'#080817'})),edge=new THREE.Mesh(new THREE.TorusGeometry(.86,.035,8,48),new THREE.MeshBasicMaterial({color}));
 disk.rotation.x=-Math.PI/2;disk.position.y=.12;edge.rotation.x=Math.PI/2;edge.position.y=.14;mesh.add(disk,edge);scene.add(mesh);mesh.visible=false;
 const label=document.createElement('div');label.style.cssText='display:none;position:fixed;z-index:14;pointer-events:none;color:white;text-shadow:0 1px 4px black;font:700 12px system-ui;transform:translate(-50%,-100%)';document.body.append(label);
 bots.push({name,color,mesh,label,mass:0,r:.72,alive:false,think:0});
}
function hideBots(){leaderboard.style.display='none';for(const b of bots){b.mesh.visible=false;b.label.style.display='none';}}
function resetBots(){battleLost=false;hideBots();for(const [i,b] of bots.entries()){b.mass=0;b.r=.72;b.alive=mode==='battle';b.target=undefined;b.think=0;b.mesh.position.set(Math.cos(i*6.283/7)*38,0,Math.sin(i*6.283/7)*38);b.mesh.scale.setScalar(1);b.mesh.visible=b.alive;}}
function botGain(b:Bot,value:number){b.mass+=value;let n=1,left=b.mass;while(left>=24+(n-1)*10){left-=24+(n-1)*10;n++;}b.r=.72+(n-1)*.23;}
function battleTick(dt:number){
 for(const b of bots){
 if(!b.alive)continue;
 b.think-=dt;
 if(b.think<=0||!b.target||b.target.absorbed||b.target.pulling){b.think=.45;let best=Infinity;b.target=undefined;for(const o of objects){if(o.absorbed||o.pulling||o.breaking||(o.fitRadius??o.minSize)>b.r)continue;const d=b.mesh.position.distanceToSquared(o.mesh.position);if(d<best){best=d;b.target=o;}}}
 let target=b.target?.mesh.position;
 const pd=b.mesh.position.distanceTo(hole.position);
 if(radius>b.r*1.35&&pd<radius*2+5)target=b.mesh.position.clone().add(b.mesh.position.clone().sub(hole.position));
 else if(b.r>radius*1.35&&pd<22)target=hole.position;
 if(target){const delta=target.clone().sub(b.mesh.position);delta.y=0;const d=delta.length();if(d>.01)b.mesh.position.addScaledVector(delta,Math.min(1,dt*6.4/d));}
 b.mesh.position.x=THREE.MathUtils.clamp(b.mesh.position.x,-116,116);b.mesh.position.z=THREE.MathUtils.clamp(b.mesh.position.z,-116,116);
 const o=b.target;if(o&&!o.absorbed&&!o.pulling&&!o.breaking&&b.r>=(o.fitRadius??o.minSize)&&b.mesh.position.distanceTo(o.mesh.position)<Math.max(.25,b.r*1.12-(o.fitRadius??o.minSize)*.65)){o.absorbed=true;o.mesh.visible=false;absorbedCount++;botGain(b,o.value);b.target=undefined;}
 b.mesh.scale.setScalar(THREE.MathUtils.damp(b.mesh.scale.x,b.r/.72,5,dt));
 }
 for(const b of bots){if(!b.alive)continue;const d=b.mesh.position.distanceTo(hole.position);
 if(radius>b.r*1.35&&d<radius*.65){b.alive=false;b.mesh.visible=false;b.label.style.display='none';const gain=Math.max(24,Math.floor(b.mass*.5));matter+=gain;growth+=gain;while(growth>=growthTarget()){growth-=growthTarget();level++;radius+=.23;}toast('Поглощён '+b.name);updateUI();}
 else if(b.r>radius*1.35&&d<b.r*.65){battleLost=true;endRound();return;}
 for(const other of bots){if(other===b||!other.alive||!b.alive)continue;if(b.r>other.r*1.35&&b.mesh.position.distanceTo(other.mesh.position)<b.r*.65){other.alive=false;other.mesh.visible=false;other.label.style.display='none';botGain(b,Math.max(24,Math.floor(other.mass*.5)));}}
 }
 if(bots.every(b=>!b.alive)||absorbedCount===objects.length){endRound();return;}
 const scores=[{name:'Вы',mass:matter},...bots.filter(b=>b.alive).map(b=>({name:b.name,mass:b.mass}))].sort((a,b)=>b.mass-a.mass);
 leaderboard.style.display='block';leaderboard.textContent='AI BATTLE\n'+scores.map((v,i)=>(i+1)+'. '+v.name+'  '+v.mass).join('\n');
}
function botLabels(){for(const b of bots){if(!b.alive||!playing||mode!=='battle'){b.label.style.display='none';continue;}const p=b.mesh.position.clone().project(camera);b.label.style.display=Math.abs(p.x)<1&&Math.abs(p.y)<1?'block':'none';b.label.style.left=(p.x*.5+.5)*innerWidth+'px';b.label.style.top=(-p.y*.5+.5)*innerHeight+'px';b.label.textContent=b.name+' · '+b.mass;}}
const ONLINE_WS='wss://black-hole-multiplayer.millisunicorn.workers.dev';
type RemotePlayer={mesh:THREE.Group;target:THREE.Vector3;name:string;radius:number;label:HTMLDivElement;velocity:THREE.Vector3;receivedAt:number};
const remotePlayers=new Map<string,RemotePlayer>();
let onlineSocket:WebSocket|null=null;
let onlineId='',onlineRoom='',onlineName='',onlineClock=0;
const onlineStatus=document.createElement('div');
onlineStatus.style.cssText='display:none;position:fixed;top:185px;left:16px;z-index:18;background:#202640e8;color:white;border-radius:12px;padding:12px;font:12px system-ui;max-width:250px;white-space:pre-line';
document.body.append(onlineStatus);
function clearRemotePlayers(){for(const p of remotePlayers.values()){scene.remove(p.mesh);p.mesh.traverse(n=>{if(n instanceof THREE.Mesh){n.geometry.dispose();const ms=Array.isArray(n.material)?n.material:[n.material];ms.forEach(m=>m.dispose());}});p.label.remove();}remotePlayers.clear();}
function disconnectOnline(){const socket=onlineSocket;onlineSocket=null;onlineId='';onlineRoom='';onlineClock=0;socket?.close();clearRemotePlayers();onlineStatus.style.display='none';}
function openOnlineRoom(create:boolean){
 const nickname=prompt('Имя игрока (до 20 символов):',onlineName||'Player');
 if(nickname===null)return;
 onlineName=nickname.trim().slice(0,20)||'Player';
 let code='';
 if(create){code=Math.random().toString(36).slice(2,8).toUpperCase();}
 else{const raw=prompt('Введи код комнаты (6 символов):','');if(raw===null)return;code=raw.trim().toUpperCase();if(!/^[A-Z0-9]{6}$/.test(code)){alert('Код комнаты должен состоять из 6 букв или цифр');return;}}
 connectOnline(code);
}
function connectOnline(code:string){
 disconnectOnline();
 onlineRoom=code;
 mode='online';round=1;remainingTime=0;
 menu.style.display='none';playing=true;reset();
 const socket=new WebSocket(ONLINE_WS+'/room/'+code);
 onlineSocket=socket;
 onlineStatus.style.display='block';
 onlineStatus.textContent='Подключение к комнате '+code+'…';
 socket.onopen=()=>{
  if(onlineSocket!==socket)return;
  socket.send(JSON.stringify({type:'join',name:onlineName}));
  onlineStatus.textContent='Комната '+code+' · Подключено\nПоделись кодом с другом\nПредметы пока локальные';
 };
 socket.onmessage=event=>{
  if(onlineSocket!==socket)return;
  try{
   const msg=JSON.parse(String(event.data)) as {type?:string;id?:string;players?:Array<{id:string;name:string;x:number;z:number;radius:number}>;player?:{id:string;x:number;z:number;radius?:number;name?:string}};
   if(msg.type==='welcome'&&typeof msg.id==='string'){onlineId=msg.id;if(Array.isArray(msg.players))syncRemotePlayers(msg.players);}
   if(msg.type==='players'&&Array.isArray(msg.players))syncRemotePlayers(msg.players);
   if(msg.type==='movement'&&msg.player)updateRemoteMovement(msg.player);
   if(msg.type==='leave'&&typeof msg.id==='string'){removeRemotePlayer(msg.id);}
  }catch(e){console.warn('Invalid multiplayer message',e);}
 };
 socket.onerror=()=>{if(onlineSocket===socket)onlineStatus.textContent='Ошибка подключения · Комната '+code;};
 socket.onclose=()=>{if(onlineSocket===socket){onlineStatus.textContent='Соединение прервано · Вернись в меню';onlineSocket=null;clearRemotePlayers();}};
}
function removeRemotePlayer(id:string){const p=remotePlayers.get(id);if(!p)return;scene.remove(p.mesh);p.mesh.traverse(n=>{if(n instanceof THREE.Mesh){n.geometry.dispose();const materials=Array.isArray(n.material)?n.material:[n.material];materials.forEach(m=>m.dispose());}});p.label.remove();remotePlayers.delete(id);}
function syncRemotePlayers(players:Array<{id:string;name:string;x:number;z:number;radius:number}>){
 const visible=new Set<string>();
 for(const player of players){if(typeof player.id!=='string'||player.id===onlineId||!Number.isFinite(player.x)||!Number.isFinite(player.z))continue;
 visible.add(player.id);
 let p=remotePlayers.get(player.id);
 if(!p){
  const mesh=new THREE.Group(),face=new THREE.Mesh(new THREE.CircleGeometry(.82,48),new THREE.MeshBasicMaterial({color:'#0a0a17',side:THREE.DoubleSide})),edge=new THREE.Mesh(new THREE.TorusGeometry(.86,.045,8,48),new THREE.MeshBasicMaterial({color:'#ffcf73'}));
  face.rotation.x=-Math.PI/2;face.position.y=.12;edge.rotation.x=Math.PI/2;edge.position.y=.14;mesh.add(face,edge);scene.add(mesh);
  const label=document.createElement('div');label.style.cssText='position:fixed;z-index:14;pointer-events:none;color:#fff4cf;text-shadow:0 1px 5px #000;font:700 12px system-ui;transform:translate(-50%,-100%)';document.body.append(label);
  p={mesh,target:new THREE.Vector3(player.x,0,player.z),radius:.72,name:player.name,label,velocity:new THREE.Vector3(),receivedAt:performance.now()};mesh.position.copy(p.target);remotePlayers.set(player.id,p);
 }
 const now=performance.now(),elapsed=(now-p.receivedAt)/1000;
 const nx=THREE.MathUtils.clamp(player.x,-116,116),nz=THREE.MathUtils.clamp(player.z,-116,116);
 if(elapsed>=.015){const vx=(nx-p.target.x)/elapsed,vz=(nz-p.target.z)/elapsed;const v=new THREE.Vector3(vx,0,vz);if(v.length()>60)v.setLength(60);p.velocity.lerp(v,.75);p.receivedAt=now;}
 p.target.set(nx,0,nz);p.name=String(player.name||'Player').slice(0,20);p.radius=Number.isFinite(player.radius)?THREE.MathUtils.clamp(player.radius,.72,50):.72;
 }
 for(const id of Array.from(remotePlayers.keys()))if(!visible.has(id))removeRemotePlayer(id);
 if(onlineRoom)onlineStatus.textContent='Комната '+onlineRoom+' · Игроков: '+(remotePlayers.size+1)+'\nКод для друга: '+onlineRoom+'\nГород пока не синхронизирован';
}
function updateRemoteMovement(player:{id:string;x:number;z:number;radius?:number;name?:string}){
 if(!player||typeof player.id!=='string'||player.id===onlineId||!Number.isFinite(player.x)||!Number.isFinite(player.z))return;
 let p=remotePlayers.get(player.id);
 if(!p){syncRemotePlayers([{id:player.id,name:player.name||'Player',x:player.x,z:player.z,radius:player.radius||.72},...Array.from(remotePlayers.entries()).map(([id,old])=>({id,name:old.name,x:old.target.x,z:old.target.z,radius:old.radius}))]);return;}
 const now=performance.now(),elapsed=(now-p.receivedAt)/1000;
 const nx=THREE.MathUtils.clamp(player.x,-116,116),nz=THREE.MathUtils.clamp(player.z,-116,116);
 if(elapsed>=.01){const v=new THREE.Vector3((nx-p.target.x)/elapsed,0,(nz-p.target.z)/elapsed);if(v.length()>60)v.setLength(60);p.velocity.lerp(v,.65);}
 p.receivedAt=now;p.target.set(nx,0,nz);
 if(Number.isFinite(player.radius))p.radius=THREE.MathUtils.clamp(player.radius!, .72,50);
}
function tickOnline(dt:number){
 if(mode!=='online')return;
 onlineClock+=dt;
 if(onlineSocket?.readyState===WebSocket.OPEN&&onlineClock>=.05&&onlineSocket.bufferedAmount<4096){onlineClock=0;onlineSocket.send(JSON.stringify({type:'move',x:hole.position.x,z:hole.position.z}));}
 for(const p of remotePlayers.values()){
  const age=Math.max(0,(performance.now()-p.receivedAt)/1000);const lead=Math.min(age+.035,.10)*Math.max(0,1-Math.max(0,age-.12)/.12);const predicted=p.target.clone().addScaledVector(p.velocity,lead);predicted.x=THREE.MathUtils.clamp(predicted.x,-116,116);predicted.z=THREE.MathUtils.clamp(predicted.z,-116,116);p.mesh.position.lerp(predicted,1-Math.exp(-dt*18));p.mesh.scale.setScalar(THREE.MathUtils.damp(p.mesh.scale.x,p.radius/.72,6,dt));
  const coords=p.mesh.position.clone().project(camera);
  p.label.style.left=(coords.x*.5+.5)*innerWidth+'px';p.label.style.top=(-coords.y*.5+.5)*innerHeight+'px';
  p.label.style.display=Math.abs(coords.x)<1&&Math.abs(coords.y)<1?'block':'none';p.label.textContent=p.name;
 }
}
const clock=new THREE.Clock();
const desiredCamera=new THREE.Vector3();
function animate(){
 requestAnimationFrame(animate);
 const dt=Math.min(clock.getDelta(),.04);
 if(!playing){floating.style.display='none';renderer.render(scene,camera);return;}
 if(mode==='time'||mode==='battle'){remainingTime=Math.max(0,remainingTime-dt);if(remainingTime===0){endRound();return;}}
 let dx=0,dz=0;
 if(keys.has('w')||keys.has('arrowup'))dz-=1;
 if(keys.has('s')||keys.has('arrowdown'))dz+=1;
 if(keys.has('a')||keys.has('arrowleft'))dx-=1;
 if(keys.has('d')||keys.has('arrowright'))dx+=1;
 if(joystick.active){dx+=joystick.x;dz+=joystick.y;}
 const len=Math.hypot(dx,dz);
 if(len>0&&!won){dx/=len;dz/=len;hole.position.x+=dx*(speed+profile.speed*.65)*dt;hole.position.z+=dz*(speed+profile.speed*.65)*dt;}
 hole.position.x=THREE.MathUtils.clamp(hole.position.x,-116,116);
 hole.position.z=THREE.MathUtils.clamp(hole.position.z,-116,116);
 ring.rotation.z+=dt*.65;ring2.rotation.z-=dt*.42;vortex.rotation.y+=dt*1.8;vortex.visible=false;
 hole.scale.setScalar(THREE.MathUtils.damp(hole.scale.x,radius/.72,5,dt));
 aperture.value.set(hole.position.x,hole.position.z,.82*hole.scale.x);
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
     if(distance<radius+1){p.mesh.position.y-=dt*4;p.mesh.scale.multiplyScalar(Math.exp(-dt*5));}
   }
   p.mesh.rotation.x+=dt*2;p.mesh.rotation.z+=dt*1.5;
   if(p.mesh.scale.x<.08){disposeMesh(p.mesh);debris.splice(i,1);p.owner.remaining=(p.owner.remaining??1)-1;if(p.owner.remaining===0)finishBuilding(p.owner);}
 }
 if(physics){physics.timestep=dt>0?dt:1/60;physics.step();}
 for(const o of objects){
   if(o.absorbed||o.breaking)continue;

   if(o.moving&&!o.pulling&&o.mesh.userData.limbs){const limbs=o.mesh.userData.limbs as THREE.Group[];const swing=Math.sin(performance.now()*.009+o.mesh.position.x)*.55;for(let i=0;i<limbs.length;i++)limbs[i].rotation.x=(i===0||i===3?1:-1)*swing;}
   if(o.moving&&!o.pulling){const a=o.moving.axis;o.mesh.position[a]+=o.moving.speed*dt;if(o.mesh.position[a]>116)o.mesh.position[a]=-116;if(o.mesh.position[a]<-116)o.mesh.position[a]=116;}
   const ox=o.mesh.position.x-hole.position.x,oz=o.mesh.position.z-hole.position.z;
   const dist=Math.hypot(ox,oz);
   if(o.pulling||(hole.scale.x*.72>=(o.fitRadius??o.minSize) && dist<Math.max(.25,radius*1.12-(o.fitRadius??o.minSize)*.65)+profile.pull*.08)){
     if(!o.pulling){o.pulling=true;o.vy=0;o.tilt=new THREE.Vector3(oz,0,-ox).normalize();o.mesh.userData.fallRotation=o.mesh.quaternion.clone();}
     o.fall=(o.fall??0)+dt;
     const delay=o.mesh.userData.height ? .42 : o.value>=55 ? .23 : .09;
     if(o.fall<delay){
       const axis=o.tilt??new THREE.Vector3(1,0,0);
       const q=new THREE.Quaternion().setFromAxisAngle(axis,Math.min(.65,o.fall/delay*.65));
       o.mesh.quaternion.copy(q.multiply(o.mesh.userData.fallRotation as THREE.Quaternion));
       o.mesh.position.x-=ox*Math.min(1,dt*2);
       o.mesh.position.z-=oz*Math.min(1,dt*2);
       continue;
     }
     if(o.fall-dt<delay)beginFall(o);
     const active=bodies.get(o);
     if(active){const {body,center}=active;const p=body.translation(),q=body.rotation();o.mesh.quaternion.set(q.x,q.y,q.z,q.w);o.mesh.position.set(p.x,p.y,p.z).sub(center.clone().applyQuaternion(o.mesh.quaternion));const v=body.linvel();body.setLinvel({x:THREE.MathUtils.clamp((hole.position.x-p.x)*3,-12,12),y:v.y,z:THREE.MathUtils.clamp((hole.position.z-p.z)*3,-12,12)},true);}else{
     o.mesh.position.x-=ox*Math.min(1,dt*7);
     o.mesh.position.z-=oz*Math.min(1,dt*7);
     const tilt=o.tilt??new THREE.Vector3(1,0,0);
     o.mesh.rotation.x=tilt.x*Math.min(1.15,o.fall*2);
     o.mesh.rotation.z=tilt.z*Math.min(1.15,o.fall*2);
     o.vy=(o.vy??0)-18*dt;
     o.mesh.position.y+=o.vy*dt;}
     if(o.mesh.position.y<-(o.height??1)-.5){
       if(active&&physics){physics.removeRigidBody(active.body);bodies.delete(o);}
       o.absorbed=true;
       burstParticles(o.mesh.position,o.value>=80?'#ffd166':'#8d5cff');
       if(o.mesh.userData.height){finishBuilding(o);o.mesh.visible=false;continue;}
       sound(260);o.mesh.visible=false;matter+=o.value;growth+=o.value;absorbedCount++;
       let leveledUp=false;
       while(growth>=growthTarget()){
         growth-=growthTarget();level++;radius+=.23;leveledUp=true;
       }
       toast(leveledUp?'LEVEL UP! Размер увеличен':'+'+o.value+' MATTER');
       updateUI();
     }
   }
 }
 if(mode==='endless'&&absorbedCount===objects.length){round++;districtBonus=false;absorbedCount=0;for(const o of objects){o.absorbed=false;o.breaking=false;o.pulling=false;o.fall=0;o.vy=0;o.remaining=0;if(o.home)o.mesh.position.copy(o.home);o.mesh.visible=true;o.mesh.scale.setScalar(1);o.mesh.rotation.set(0,0,0);}toast('Волна '+round);updateUI();}
 if(mode==='battle'){battleTick(dt);if(!playing)return;missionEl.textContent='AI BATTLE · '+Math.ceil(remainingTime)+' сек · '+(1+bots.filter(b=>b.alive).length)+' игроков';}
 if(mode==='online'){tickOnline(dt);missionEl.textContent='ONLINE · Комната '+onlineRoom+' · '+(remotePlayers.size+1)+' игроков';}
 if(mode==='time')missionEl.textContent='Осталось: '+Math.ceil(remainingTime)+' сек · '+Math.round(absorbedCount/objects.length*100)+'%';
 if(mode==='endless')missionEl.textContent='Волна '+round+' · '+Math.round(absorbedCount/objects.length*100)+'%';
 menuButton.textContent=mode==='endless'?'Завершить забег':'☰ Меню';
 drawMap();
 desiredCamera.set(hole.position.x+72,88,hole.position.z+72);
 camera.position.lerp(desiredCamera,1-Math.exp(-dt*3.5));
 camera.lookAt(hole.position.x,0,hole.position.z);
 sun.position.set(hole.position.x-12,25,hole.position.z+14);sun.target.position.copy(hole.position);
 hole.position.y=0;
 camera.zoom=THREE.MathUtils.damp(camera.zoom,Math.max(.16,1/(1+(radius-.72)*.19)),3,dt);camera.updateProjectionMatrix();
 const screen=hole.position.clone().add(new THREE.Vector3(0,0,0)).project(camera);
 floating.style.left=(screen.x*.5+.5)*innerWidth+'px';floating.style.top=((-screen.y*.5+.5)*innerHeight+30+radius*3)+'px';floating.style.display=playing?'block':'none';fill.style.width=Math.min(100,growth/growthTarget()*100)+'%';floatingText.textContent='LV '+level;
 botLabels();renderer.render(scene,camera);
}
updateUI();applySkin();showMenu();
void RAPIER.init().then(()=>{physics=new RAPIER.World({x:0,y:-18,z:0});}).catch(e=>{console.error('Physics initialization failed',e);toast('Резервная физика');});
animate();
window.addEventListener('resize',()=>{
 const aspect=window.innerWidth/window.innerHeight, frustum=17;
 camera.left=-frustum*aspect;camera.right=frustum*aspect;
 camera.top=frustum;camera.bottom=-frustum;camera.updateProjectionMatrix();
 renderer.setSize(window.innerWidth,window.innerHeight);
});
window.dispatchEvent(new Event('resize'));