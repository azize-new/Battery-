import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { findPackConfiguration, createCellLayout, analyzeCellGeometry } from './smart-pack-engine.js';

'use strict';
const $ = id => document.getElementById(id);
const ids = ['chem','celltype','count','nominal','vmin','vmax','capacity','resistance','cellcurrent','variation','mass','condition','diameter','length','boxL','boxW','boxH','spacing','wall','targetV','targetAh','targetA','maxCells','arrangement'];
const defaults = Object.fromEntries(ids.map(id => [id,$(id).value]));
const state = { S:0,P:0,count:0,positions:[],initialPositions:[],selected:-1,showCover:true,generated:false,history:[],future:[],cells:[],candidate:null,collisions:[],outside:[],fit:false };
const num = id => { const v=$(id).value.trim(); return v===''?null:Number(v); };
const fmt = (v,d=2) => Number.isFinite(v)?v.toFixed(d):'—';
const setStatus = (id,msg,kind='warn') => { const el=$(id);el.className='status '+kind;el.textContent=msg; };
const positive = v => Number.isFinite(v)&&v>0;

// Renderer is deliberately lightweight for low-resource devices: no real-time shadows or post-processing.
const canvas=$('view3d');
const renderer=new THREE.WebGLRenderer({canvas,antialias:!matchMedia('(max-width: 700px)').matches,alpha:true,powerPreference:'low-power'});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene();scene.background=new THREE.Color(0x081522);
const camera=new THREE.PerspectiveCamera(42,1,.1,4000);camera.position.set(230,190,250);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.07;controls.target.set(0,35,0);controls.maxPolarAngle=Math.PI*.49;
scene.add(new THREE.HemisphereLight(0xb9e6ff,0x172437,2.0));
const keyLight=new THREE.DirectionalLight(0xffffff,1.7);keyLight.position.set(180,260,120);scene.add(keyLight);
const floor=new THREE.GridHelper(500,50,0x24506a,0x183047);floor.position.y=-.5;scene.add(floor);
const packGroup=new THREE.Group();scene.add(packGroup);
let enclosure=null,coverMesh=null,cellMeshes=[];
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),dragPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
let pointerDown=null,dragging=false;
function dims(){return {L:num('boxL'),W:num('boxW'),H:num('boxH'),wall:num('wall'),gap:num('spacing'),d:num('diameter'),h:num('length')};}
function disposeObject(obj){obj.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose();}});}
function clearGroup(){while(packGroup.children.length){const o=packGroup.children.pop();disposeObject(o);}cellMeshes=[];enclosure=null;coverMesh=null;}
function makeCell(index,position,group){
  const d=dims(),g=new THREE.Group();g.position.copy(position);g.userData={index,group};
  const body=new THREE.Mesh(new THREE.CylinderGeometry(d.d/2,d.d/2,d.h,20,1,false),new THREE.MeshStandardMaterial({color:new THREE.Color().setHSL((group*.13+.52)%1,.48,.42),metalness:.42,roughness:.38}));body.castShadow=false;body.receiveShadow=false;g.add(body);
  const positive=new THREE.Mesh(new THREE.CylinderGeometry(d.d*.19,d.d*.19,1.5,16),new THREE.MeshStandardMaterial({color:0xdce8f2,metalness:.75,roughness:.24}));positive.position.y=d.h/2+.8;g.add(positive);
  const negative=new THREE.Mesh(new THREE.CylinderGeometry(d.d*.25,d.d*.25,.8,16),new THREE.MeshStandardMaterial({color:0x64748b,metalness:.7,roughness:.3}));negative.position.y=-d.h/2-.4;g.add(negative);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(d.d*.49,.8,5,24),new THREE.MeshBasicMaterial({color:0x22d3ee}));ring.rotation.x=Math.PI/2;ring.position.y=-d.h/2+4;g.add(ring);
  g.userData.body=body;g.userData.ring=ring;g.userData.baseColor=body.material.color.clone();packGroup.add(g);cellMeshes.push(g);return g;
}
function buildScene(){
  clearGroup();const d=dims();if(![d.L,d.W,d.H,d.wall,d.gap,d.d,d.h].every(Number.isFinite))return;
  const outer=new THREE.Mesh(new THREE.BoxGeometry(d.W,d.H,d.L),new THREE.MeshPhysicalMaterial({color:0x38bdf8,transparent:true,opacity:.055,roughness:.2,metalness:.1,side:THREE.DoubleSide,depthWrite:false}));outer.position.y=d.H/2;packGroup.add(outer);
  const edges=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(d.W,d.H,d.L)),new THREE.LineBasicMaterial({color:0x3b829f,transparent:true,opacity:.9}));edges.position.y=d.H/2;packGroup.add(edges);enclosure=outer;
  coverMesh=new THREE.Mesh(new THREE.BoxGeometry(Math.max(1,d.W-2*d.wall),Math.max(1,d.wall),Math.max(1,d.L-2*d.wall)),new THREE.MeshStandardMaterial({color:0x1e607b,transparent:true,opacity:.35,roughness:.5}));coverMesh.position.y=d.H-d.wall/2;packGroup.add(coverMesh);coverMesh.visible=state.showCover;
  state.positions.forEach((p,i)=>makeCell(i,new THREE.Vector3(p.x,d.wall+d.h/2,p.z),i%Math.max(1,state.P)));
  updateSelection();checkGeometry();fitCameraTarget();requestRender();
}
function fitCameraTarget(){const d=dims(),max=Math.max(d.L,d.W,d.H,80);controls.target.set(0,d.H/2,0);camera.position.set(max*1.5,max*1.2,max*1.7);camera.near=.1;camera.far=max*20;camera.updateProjectionMatrix();controls.update();}
function resize(){const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
let resizeRaf=0;
let renderRaf=0;
function requestRender(){
  if(document.hidden||renderRaf)return;
  renderRaf=requestAnimationFrame(()=>{
    renderRaf=0;
    controls.update();
    renderer.render(scene,camera);
  });
}
controls.addEventListener('change',requestRender);
new ResizeObserver(()=>{
  cancelAnimationFrame(resizeRaf);
  resizeRaf=requestAnimationFrame(()=>{resize();requestRender();});
}).observe(canvas);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(renderRaf)cancelAnimationFrame(renderRaf);renderRaf=0;}
  else requestRender();
});
requestRender();

function validateInputs(){const d=dims(),v=[num('count'),num('nominal'),num('vmin'),num('vmax'),num('capacity'),d.d,d.h,d.L,d.W,d.H,num('targetV'),num('targetAh'),num('maxCells')];
 if(!v.every(positive))return 'Complete all required fields with positive values.';
 if(!Number.isInteger(num('count'))||!Number.isInteger(num('maxCells'))||num('count')>120||num('maxCells')>120)return 'Cell quantities must be whole numbers from 1 to 120.';
 if(num('vmin')>num('nominal')||num('nominal')>num('vmax'))return 'Voltage limits must satisfy minimum ≤ nominal ≤ maximum.';
 if(num('variation')===null||num('variation')<0||num('variation')>30)return 'Capacity variation must be from 0% to 30%.';
 if(num('resistance')!==null&&num('resistance')<0)return 'Internal resistance cannot be negative.';
 if(num('cellcurrent')!==null&&num('cellcurrent')<0)return 'Continuous current cannot be negative.';
 if(d.wall<0||d.gap<0||d.wall*2>=Math.min(d.L,d.W,d.H))return 'Check enclosure wall thickness and spacing.';
 if(num('targetA')!==null&&num('targetA')<0)return 'Desired current cannot be negative.';
 return '';
}
function engineInput(){return {availableCells:num('count'),cellNominalV:num('nominal'),cellMinV:num('vmin'),cellMaxV:num('vmax'),cellAh:num('capacity'),resistanceMilliOhm:num('resistance'),cellContinuousA:num('cellcurrent'),variationPct:num('variation'),diameter:num('diameter'),cellLength:num('length'),boxLength:num('boxL'),boxWidth:num('boxW'),boxHeight:num('boxH'),spacing:num('spacing'),wall:num('wall'),targetV:num('targetV'),targetAh:num('targetAh'),targetCurrentA:num('targetA'),maxCells:num('maxCells')};}
function clearElectricalDashboard(){['outV','outRange','outAh','outWh','outR','outA','outSP','outN'].forEach(id=>$(id).textContent='—');}
function solve(){const result=findPackConfiguration(engineInput());if(!result.ok){state.generated=false;state.candidate=null;clearElectricalDashboard();$('layout-pill').textContent='Previous layout · stale';$('bms-info').textContent='No current valid candidate. Recalculate before interpreting BMS information.';setStatus('electrical-status',result.reason,'bad');setStatus('warnings',result.reason,'bad');return null;}
 const c=result.candidate;state.S=c.S;state.P=c.P;state.count=c.count;state.candidate=c;state.generated=true;
 const notes=[];if(c.equivalentResistanceMilliOhm===null)notes.push('Internal resistance not supplied; equivalent resistance unavailable.');if(c.maxContinuousA===null)notes.push('Per-cell continuous current not supplied; pack current capability unavailable.');if(num('targetA')!==null&&c.maxContinuousA!==null&&num('targetA')>c.maxContinuousA)notes.push('Entered desired current exceeds the arithmetic parallel-group current estimate.');if(num('mass')!==null&&num('mass')<0)notes.push('Mass input is invalid.');if($('condition').value!=='New / matched (assumed)')notes.push('Cell condition is not confirmed as new and matched.');if(num('variation')>0)notes.push(`Capacity output includes ${num('variation').toFixed(1)}% arithmetic variation derating.`);
 $('outV').textContent=fmt(c.nominalV)+' V';$('outRange').textContent=fmt(c.minV)+'–'+fmt(c.maxV)+' V';$('outAh').textContent=fmt(c.capacityAh)+' Ah';$('outWh').textContent=fmt(c.energyWh)+' Wh';$('outR').textContent=c.equivalentResistanceMilliOhm===null?'Unknown':fmt(c.equivalentResistanceMilliOhm,2)+' mΩ';$('outA').textContent=c.maxContinuousA===null?'Unknown':fmt(c.maxContinuousA)+' A*';$('outSP').textContent=`${c.S}S · ${c.P}P`;$('outN').textContent=String(c.count);
 setStatus('electrical-status',`Mathematical candidate: ${c.S}S${c.P}P using ${c.count} cells. Voltage is within ±5% of target and derated capacity meets the entered target. This is not an electrical safety validation.${notes.length?' '+notes.join(' '):''}`,'warn');
 $('bms-info').textContent=`Estimated series monitoring channels: ${c.S}. A real BMS must be independently selected and verified for chemistry, cell voltage limits, current, temperature, balancing, fault interruption and pack configuration. No BMS is certified here.`;
 $('layout-pill').textContent=`${c.S}S · ${c.P}P · ${c.count} cells`;
 createLayout();return c;
}
function createLayout(){if(!state.generated)return;const d=dims(),layout=createCellLayout({count:state.count,diameter:d.d,boxLength:d.L,boxWidth:d.W,boxHeight:d.H,cellLength:d.h,spacing:d.gap,wall:d.wall,arrangement:$('arrangement').value});
 state.positions=layout.positions;state.initialPositions=layout.positions.map(p=>({...p}));state.history=[];state.future=[];updateHistoryButtons();buildScene();updatePhysical();
 if(layout.positions.length!==state.count)setStatus('warnings',`Only ${layout.positions.length} of ${state.count} cells fit the current ${$('arrangement').selectedOptions[0].text.toLowerCase()} layout. The enclosure or cell dimensions are insufficient; no cells were silently removed from the electrical calculation.`,'bad');
 else setStatus('warnings','Candidate generated. Check enclosure fit, collisions and all engineering warnings before interpreting the model.','warn');
}
function checkGeometry(){const result=analyzeCellGeometry(state.positions,{diameter:num('diameter'),boxLength:num('boxL'),boxWidth:num('boxW'),boxHeight:num('boxH'),cellLength:num('length'),spacing:num('spacing'),wall:num('wall')});state.collisions=result.collisions;state.outside=result.outside;state.fit=result.fit&&state.positions.length===state.count;
 $('fit').textContent=state.fit?'Within entered bounds':'Review required';$('fit').style.color=state.fit?'var(--amber)':'var(--red)';$('placed').textContent=`${state.positions.length} / ${state.count}`;
 if(state.outside.length||state.collisions.length||state.positions.length!==state.count){setStatus('warnings',`${state.collisions.length} overlap(s), ${state.outside.length} cell(s) outside inner enclosure, ${state.positions.length}/${state.count} placed. Move cells or change dimensions; electrical topology is unchanged.`,'bad');}else if(state.generated){setStatus('warnings','No geometric overlaps or enclosure-boundary violations detected in the current simplified layout. Electrical and physical safety still require independent review.','warn');}}
function updatePhysical(){const d=dims(),xs=state.positions.map(p=>p.x),zs=state.positions.map(p=>p.z);let width=0,length=0;if(xs.length){width=Math.max(...xs)-Math.min(...xs)+d.d;length=Math.max(...zs)-Math.min(...zs)+d.d;}const height=d.h;const volume=width*length*height/1000;
 $('physical').textContent=xs.length?`${fmt(width,1)} × ${fmt(length,1)} × ${fmt(height,1)} mm`:'—';$('volume').textContent=xs.length?fmt(volume,1)+' cm³':'—';$('mass-total').textContent=xs.length&&num('mass')!==null?fmt(num('mass')*xs.length,1)+' g':'Unknown';checkGeometry();}
function pushHistory(){state.history.push(state.positions.map(p=>({...p})));if(state.history.length>50)state.history.shift();state.future=[];updateHistoryButtons();}
function updateHistoryButtons(){$('undo').disabled=!state.history.length;$('redo').disabled=!state.future.length;}
function restorePositions(pos){state.positions=pos.map(p=>({...p}));buildScene();updatePhysical();}
function undo(){if(!state.history.length)return;state.future.push(state.positions.map(p=>({...p})));restorePositions(state.history.pop());updateHistoryButtons();}
function redo(){if(!state.future.length)return;state.history.push(state.positions.map(p=>({...p})));restorePositions(state.future.pop());updateHistoryButtons();}
function updateSelection(){cellMeshes.forEach((g,i)=>{const selected=i===state.selected;g.userData.body.material.emissive.setHex(selected?0x124b62:0x000000);g.userData.ring.visible=selected;});$('selection').textContent=state.selected>=0?`Selected cell ${state.selected+1} · x ${fmt(state.positions[state.selected]?.x||0,1)} · z ${fmt(state.positions[state.selected]?.z||0,1)} mm` :'No cell selected';requestRender();}
function setView(which){const d=dims(),m=Math.max(d.L,d.W,d.H)*1.8;controls.target.set(0,d.H/2,0);camera.up.set(0,1,0);if(which==='front')camera.position.set(0,d.H/2,m);if(which==='side')camera.position.set(m,d.H/2,0);if(which==='top'){camera.position.set(0,m,0.001);camera.up.set(0,0,-1);}if(which==='reset')camera.position.set(m*.8,m*.75,m);camera.lookAt(controls.target);controls.update();}
function pointerCoords(e){const rect=canvas.getBoundingClientRect();pointer.x=((e.clientX-rect.left)/rect.width)*2-1;pointer.y=-((e.clientY-rect.top)/rect.height)*2+1;}
function pickCell(e){pointerCoords(e);raycaster.setFromCamera(pointer,camera);const hits=raycaster.intersectObjects(cellMeshes,true);if(!hits.length)return -1;let obj=hits[0].object;while(obj.parent&&obj.userData.index===undefined)obj=obj.parent;return Number.isInteger(obj.userData.index)?obj.userData.index:-1;}
function movePointer(e){if(!dragging||state.selected<0)return;pointerCoords(e);raycaster.setFromCamera(pointer,camera);const hit=new THREE.Vector3();if(raycaster.ray.intersectPlane(dragPlane,hit)){const p=state.positions[state.selected];p.x=Math.round(hit.x*10)/10;p.z=Math.round(hit.z*10)/10;cellMeshes[state.selected].position.x=p.x;cellMeshes[state.selected].position.z=p.z;updatePhysical();updateSelection();requestRender();}}
canvas.addEventListener('pointerdown',e=>{const i=pickCell(e);state.selected=i;updateSelection();if(i>=0){pointerDown={x:e.clientX,y:e.clientY};dragging=true;controls.enabled=false;const d=dims();dragPlane.constant=-(d.wall+d.h/2);canvas.setPointerCapture(e.pointerId);pushHistory();}});
canvas.addEventListener('pointermove',movePointer);
function endDrag(){dragging=false;pointerDown=null;controls.enabled=true;updatePhysical();}
canvas.addEventListener('pointerup',endDrag);canvas.addEventListener('pointercancel',endDrag);canvas.addEventListener('lostpointercapture',endDrag);

function applyPreset(){const p=$('profile').value;const sets={liion:{chem:'Li-ion',celltype:'18650',nominal:3.7,vmin:3,vmax:4.2,capacity:2.6,diameter:18,length:65},lfp:{chem:'LiFePO4',celltype:'Custom',nominal:3.2,vmin:2.5,vmax:3.65,capacity:3,diameter:20,length:70},nimh:{chem:'NiMH',celltype:'Custom',nominal:1.2,vmin:1,vmax:1.4,capacity:2,diameter:14.5,length:50}};if(!sets[p])return;Object.entries(sets[p]).forEach(([k,v])=>$(k).value=v);}
$('profile').addEventListener('change',applyPreset);
$('generate').onclick=()=>solve();$('manual').onclick=()=>{if(!state.generated){setStatus('warnings','Generate a mathematical candidate first.','warn');return;}createLayout();};$('arrangement').onchange=()=>{if(state.generated)createLayout();};
$('undo').onclick=undo;$('redo').onclick=redo;$('resetlayout').onclick=()=>{if(!state.generated)return;pushHistory();state.positions=state.initialPositions.map(p=>({...p}));buildScene();updatePhysical();};$('rotate').onclick=()=>{if(state.selected<0)return;pushHistory();const p=state.positions[state.selected];[p.x,p.z]=[-p.z,p.x];buildScene();updatePhysical();};
$('cover').onclick=()=>{state.showCover=!state.showCover;if(coverMesh)coverMesh.visible=state.showCover;requestRender();$('cover').textContent=state.showCover?'Hide cover':'Show cover';};$('front').onclick=()=>setView('front');$('side').onclick=()=>setView('side');$('topview').onclick=()=>setView('top');$('resetcam').onclick=()=>setView('reset');

function projectData(){return {version:1,savedAt:new Date().toISOString(),inputs:Object.fromEntries(ids.map(id=>[id,$(id).value])),S:state.S,P:state.P,count:state.count,positions:state.positions.map(p=>({...p})),initialPositions:state.initialPositions.map(p=>({...p})),generated:state.generated,showCover:state.showCover};}
const STORAGE_KEY='batteryLab.smartPack.projects.v1';
function getProjects(){
  try{
    const parsed=JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]');
    if(!Array.isArray(parsed))return [];
    return parsed.filter(item=>item&&typeof item==='object'&&item.inputs&&typeof item.inputs==='object');
  }catch{return [];}
}
function saveProject(duplicate=false){
  const projects=getProjects(),data=projectData(),name=`Smart Pack ${new Date().toLocaleString()}`;
  data.name=name;
  if(duplicate||!projects.length||!projects[0].name)projects.unshift(data);else projects[0]=data;
  try{
    localStorage.setItem(STORAGE_KEY,JSON.stringify(projects.slice(0,30)));
    $('project-state').textContent=`${duplicate?'Duplicated':'Saved'} locally: ${name}.`;
  }catch{
    $('project-state').textContent='Could not save: browser storage is unavailable or full. Export a CSV or 3D model instead.';
  }
}
function loadProject(){
  const projects=getProjects();
  if(!projects.length){$('project-state').textContent='No valid saved Smart Pack projects in this browser.';return;}
  const chosen=projects[0];
  const safePositions=value=>Array.isArray(value)&&value.length<=120&&value.every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z));
  if(!safePositions(chosen.positions||[])||!safePositions(chosen.initialPositions||chosen.positions||[])){
    $('project-state').textContent='The saved project data is invalid and was not loaded.';
    return;
  }
  Object.entries(chosen.inputs||{}).forEach(([id,v])=>{if($(id)&&typeof v==='string')$(id).value=v;});
  state.S=Number.isInteger(chosen.S)?chosen.S:0;state.P=Number.isInteger(chosen.P)?chosen.P:0;
  state.count=Number.isInteger(chosen.count)?chosen.count:0;
  state.positions=chosen.positions||[];
  state.initialPositions=chosen.initialPositions||state.positions.map(p=>({...p}));
  state.generated=!!chosen.generated;state.showCover=chosen.showCover!==false;
  buildScene();updatePhysical();
  if(state.generated){
    $('layout-pill').textContent=`${state.S}S · ${state.P}P · ${state.count} cells`;
    solve();
    if(chosen.positions?.length){state.positions=chosen.positions.map(p=>({...p}));buildScene();updatePhysical();}
  }
  $('project-state').textContent=`Loaded ${chosen.name||'saved project'} from local browser storage.`;
}
$('save').onclick=()=>saveProject(false);$('load').onclick=loadProject;$('duplicate').onclick=()=>saveProject(true);
$('reset').onclick=()=>{ids.forEach(id=>$(id).value=defaults[id]);state.S=state.P=state.count=0;state.positions=[];state.initialPositions=[];state.generated=false;state.selected=-1;state.candidate=null;$('layout-pill').textContent='Not generated';$('outV').textContent=$('outRange').textContent=$('outAh').textContent=$('outWh').textContent=$('outR').textContent=$('outA').textContent=$('outSP').textContent=$('outN').textContent='—';$('bms-info').textContent='Awaiting a candidate. BMS selection and real protection compatibility are not certified by this simulator.';setStatus('electrical-status','Inputs reset. Generate a candidate when ready.','warn');setStatus('warnings','No candidate has been generated.','warn');buildScene();updatePhysical();};

function exportGroup(){const root=new THREE.Group();const d=dims();const box=new THREE.Mesh(new THREE.BoxGeometry(d.W,d.H,d.L),new THREE.MeshBasicMaterial({color:0x88aabb,wireframe:true}));box.position.y=d.H/2;root.add(box);state.positions.forEach((p,i)=>{const cell=new THREE.Mesh(new THREE.CylinderGeometry(d.d/2,d.d/2,d.h,24),new THREE.MeshBasicMaterial({color:0x9ca3af}));cell.position.set(p.x,d.wall+d.h/2,p.z);root.add(cell);const pos=new THREE.Mesh(new THREE.CylinderGeometry(d.d*.19,d.d*.19,1.5,16),new THREE.MeshBasicMaterial({color:0xffffff}));pos.position.set(p.x,d.wall+d.h+.75,p.z);root.add(pos);});return root;}
function download(name,content,type){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);}
function ensureGenerated(){if(!state.generated||!state.positions.length){setStatus('warnings','Generate a candidate and place cells before exporting a 3D model.','bad');return false;}return true;}
$('export-stl').onclick=()=>{if(!ensureGenerated())return;const root=exportGroup();root.updateMatrixWorld(true);download('battery-pack-layout.stl',new STLExporter().parse(root,{binary:false}),'model/stl');disposeObject(root);};
$('export-obj').onclick=()=>{if(!ensureGenerated())return;const root=exportGroup();root.updateMatrixWorld(true);download('battery-pack-layout.obj',new OBJExporter().parse(root),'text/plain');disposeObject(root);};
$('export-csv').onclick=()=>{if(!state.generated){setStatus('warnings','Generate a candidate before exporting its electrical summary.','bad');return;}const c=state.candidate||{},rows=[['property','value','unit'],['estimated_cell_mass',num('mass')===null?'unknown':num('mass')*state.count,'g'],['series',c.S||state.S,'S'],['parallel',c.P||state.P,'P'],['cell_count',state.count,'cells'],['nominal_voltage',c.nominalV||'','V'],['capacity',c.capacityAh||'','Ah'],['energy',c.energyWh||'','Wh'],['equivalent_resistance_milliohm',num('resistance')===null?'unknown':num('resistance')*state.S/state.P,'mΩ'],['current_capability',num('cellcurrent')===null?'unknown':num('cellcurrent')*state.P,'A'],['safety_validation','not_performed','']];download('smart-pack-summary.csv',rows.map(r=>r.join(',')).join('\n'),'text/csv');};
$('report').onclick=()=>{if(!state.generated){setStatus('warnings','Generate a candidate before printing the summary.','bad');return;}window.print();};

function updateDashboardFromCurrent(){if(state.generated){updatePhysical();}}
// All numeric inputs refresh geometry checks immediately; electrical solution remains explicit via Generate.
['boxL','boxW','boxH','wall','spacing','diameter','length','mass'].forEach(id=>$(id).addEventListener('input',()=>{if(state.generated){const keep=state.positions.map(p=>({...p}));buildScene();state.positions=keep;buildScene();updateDashboardFromCurrent();}}));
// Keyboard undo/redo for editor; avoid hijacking typing in fields.
document.addEventListener('keydown',e=>{if(e.target.matches('input,select,textarea'))return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();redo();}});

// Initial scene and an initial candidate based on the visible defaults.
applyPreset();solve();
