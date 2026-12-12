/* Pure electrical and geometric calculations for Smart Battery Pack Designer 3D.
   Educational arithmetic only; this module does not assess real-world safety. */
export function validatePackInput(x){
  const required=['availableCells','cellNominalV','cellMinV','cellMaxV','cellAh','diameter','cellLength','boxLength','boxWidth','boxHeight','targetV','targetAh','maxCells'];
  for(const key of required)if(!Number.isFinite(x[key])||x[key]<=0)return `Required value ${key} must be a positive number.`;
  if(!Number.isInteger(x.availableCells)||!Number.isInteger(x.maxCells)||x.availableCells>120||x.maxCells>120)return 'Cell quantities must be whole numbers from 1 to 120.';
  if(x.cellMinV>x.cellNominalV||x.cellNominalV>x.cellMaxV)return 'Voltage limits must satisfy minimum ≤ nominal ≤ maximum.';
  if(!Number.isFinite(x.variationPct)||x.variationPct<0||x.variationPct>30)return 'Capacity variation must be from 0% to 30%.';
  if(!Number.isFinite(x.wall)||x.wall<0||!Number.isFinite(x.spacing)||x.spacing<0)return 'Wall thickness and cell spacing cannot be negative.';
  if(x.wall*2>=Math.min(x.boxLength,x.boxWidth,x.boxHeight))return 'Wall thickness is too large for the enclosure.';
  if(x.resistanceMilliOhm!==null&&(!Number.isFinite(x.resistanceMilliOhm)||x.resistanceMilliOhm<0))return 'Internal resistance cannot be negative.';
  if(x.cellContinuousA!==null&&(!Number.isFinite(x.cellContinuousA)||x.cellContinuousA<0))return 'Continuous current cannot be negative.';
  if(x.targetCurrentA!==null&&(!Number.isFinite(x.targetCurrentA)||x.targetCurrentA<0))return 'Desired current cannot be negative.';
  return null;
}
export function findPackConfiguration(x,tolerancePct=5){
  const invalid=validatePackInput(x);if(invalid)return {ok:false,reason:invalid,candidate:null};
  const limit=Math.min(x.availableCells,x.maxCells),variation=x.variationPct/100,candidates=[];
  for(let S=1;S<=limit;S++)for(let P=1;P<=Math.floor(limit/S);P++){
    const count=S*P,voltage=S*x.cellNominalV,capacity=P*x.cellAh*(1-variation),voltageError=Math.abs(voltage-x.targetV)/x.targetV;
    if(count<=limit&&voltageError<=tolerancePct/100+1e-10&&capacity+1e-10>=x.targetAh)candidates.push({S,P,count,nominalV:voltage,minV:S*x.cellMinV,maxV:S*x.cellMaxV,capacityAh:capacity,energyWh:voltage*capacity,voltageError,capacityExcessAh:capacity-x.targetAh,equivalentResistanceMilliOhm:x.resistanceMilliOhm===null?null:x.resistanceMilliOhm*S/P,maxContinuousA:x.cellContinuousA===null?null:x.cellContinuousA*P});
  }
  candidates.sort((a,b)=>a.count-b.count||a.voltageError-b.voltageError||a.capacityExcessAh-b.capacityExcessAh);
  return candidates.length?{ok:true,reason:null,candidate:candidates[0],alternatives:candidates.length}:{ok:false,reason:'No mathematical configuration meets the target voltage tolerance, derated capacity and available-cell limit. User targets were not changed.',candidate:null,alternatives:0};
}
export function createCellLayout({count,diameter,boxLength,boxWidth,boxHeight,cellLength,spacing,wall,arrangement='grid'}){
  const innerW=boxWidth-2*wall,innerL=boxLength-2*wall,innerH=boxHeight-2*wall,step=diameter+spacing,cols=Math.max(0,Math.floor((innerW+spacing)/step)),rows=Math.max(0,Math.floor((innerL+spacing)/step)),positions=[];
  if(cellLength>innerH||cols<1||rows<1)return {positions,cols,rows,innerW,innerL,innerH};
  if(arrangement==='linear'){
    const alongX=innerW>=innerL,axis=alongX?innerW:innerL;
    if(count*diameter+(count-1)*spacing<=axis){for(let i=0;i<count;i++)positions.push(alongX?{x:(i-(count-1)/2)*step,z:0}:{x:0,z:(i-(count-1)/2)*step});}
  }else{
    let row=0;
    while(row<rows&&positions.length<count){
      const inRow=Math.min(cols,count-positions.length),offset=arrangement==='staggered'&&row%2?step/2:0;
      for(let col=0;col<inRow;col++){
        const x=(col-(inRow-1)/2)*step+offset,z=(row-(Math.min(rows,Math.ceil(count/cols))-1)/2)*step;
        if(Math.abs(x)+diameter/2<=innerW/2&&Math.abs(z)+diameter/2<=innerL/2)positions.push({x,z});
      }
      row++;
    }
  }
  return {positions,cols,rows,innerW,innerL,innerH};
}
export function analyzeCellGeometry(positions,{diameter,boxLength,boxWidth,boxHeight,cellLength,spacing,wall}){
  const collisions=[],outside=[],r=diameter/2,innerW=boxWidth-2*wall,innerL=boxLength-2*wall,innerH=boxHeight-2*wall;
  positions.forEach((p,i)=>{if(Math.abs(p.x)+r>innerW/2||Math.abs(p.z)+r>innerL/2||cellLength>innerH)outside.push(i);for(let j=i+1;j<positions.length;j++){const q=positions[j];if(Math.hypot(p.x-q.x,p.z-q.z)<diameter+spacing-.01)collisions.push([i,j]);}});
  return {collisions,outside,fit:!collisions.length&&!outside.length};
}
