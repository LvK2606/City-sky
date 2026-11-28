import {execFileSync} from 'node:child_process';
import {mkdir,copyFile,access,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const pin='6ea0cca735e7285b25cd1285d2bbeaf5b9fe1ce1';
const dir=process.env.XCITY_SOURCE || '.upstream';
try{await access(path.join(dir,'.git'));}catch{
 if(process.env.XCITY_SOURCE) throw Error('XCITY_SOURCE must point to a git checkout');
 execFileSync('git',['init',dir],{stdio:'inherit'});
}
if(!process.env.XCITY_SOURCE){
 execFileSync('git',['-C',dir,'fetch','--depth=1','https://github.com/nikvn2105/XCity.git',pin],{stdio:'inherit',env:{...process.env,GIT_LFS_SKIP_SMUDGE:'1'}});
 execFileSync('git',['-C',dir,'checkout','--detach','FETCH_HEAD'],{stdio:'inherit',env:{...process.env,GIT_LFS_SKIP_SMUDGE:'1'}});
}
if(execFileSync('git',['-C',dir,'rev-parse','HEAD'],{encoding:'utf8'}).trim()!==pin)throw Error('Source commit mismatch');
const names=['CitySimulation','CitySimulation.Budget','CitySimulation.Economy','CitySimulation.Garbage','CitySimulation.LandValue','CitySimulation.RiverPollution','CitySimulation.Waterfront','UiText','RoadGraph','RoadCatalog','VehicleLaneRules','WorldTerrain','MapGenerator','MapGenerator.Water','MapGenerator.Terraces','MeshBuilder','BuildingMeshFactory','IndustrialMeshFactory','TreeMeshFactory','XCityPreviewCity','VehicleMeshFactory','CitizenMeshFactory','SoftCliff','VehicleSystem','CitizenSystem','CityEmergencySystem','IndustrialSmokeSystem','HelicopterSystem','WatercraftSystem','ConstructionSystem'];
await mkdir('Web/Upstream',{recursive:true});
for(const n of names)await copyFile(path.join(dir,'Assets/Scripts',n+'.cs'),path.join('Web/Upstream',n+'.cs'));
console.log('Imported '+names.length+' pinned files from '+pin);
 // Copy only pure geometry routines from pinned CityChunkRenderer, not the Unity component.
 const source=await readFile(path.join(dir,'Assets/Scripts/CityChunkRenderer.cs'),'utf8');
 const lines=source.split(/\r?\n/);
 const methods=['AddBridge','AddBridgeTowers','AddStayCable','IsNavigationIndex','AddCoast','AddFreshWater','AddSoftGround','AddCliffPatch','AddRamp','RoadHalfWidth','AddRoadDetails','AddBoulevardTrees','AddOverviewStreet','AddStreet','AddStreetScenery','AddCrosswalk','AddCurb','AddStreetlight','AddLot','CountAdjacentBuildings','AddPocketPark','Concrete','GetNaturalGroundColor','GetStandardPlotColor','GetInfoGroundColor','GetInfoLotColor','GetInfoRoadColor','GetHappinessColor','ApplyCoverageTint','Rect'];
 const extracted=methods.map(name=>{
 const begin=lines.findIndex(l=>/^        (?:private|internal|public) /.test(l)&&l.includes(' '+name+'('));
 if(begin<0)throw Error('Missing upstream geometry function '+name);
 const end=lines.findIndex((l,n)=>n>begin&&/^        (?:private|internal|public) /.test(l));
 if(end<0)throw Error('Cannot delimit '+name);
 return lines.slice(begin,end).join('\n');
 });
 const paletteStart=lines.findIndex(l=>l.includes('private const float CurbY'));
 const paletteEnd=lines.findIndex(l=>l.includes('private readonly HashSet<Vector2Int>'));
 if(paletteStart<0||paletteEnd<0)throw Error('Missing upstream palette');
 const header='using System; using UnityEngine; namespace XCity { internal sealed class GroundPort { internal const float RoadY=0.048f; internal const float BuildingBase=0.1f;\n';
 const wrapper=await readFile('Web/GroundPort.wrapper.txt','utf8');
 await writeFile('Web/Upstream/GroundPort.cs',header+lines.slice(paletteStart,paletteEnd).join('\n')+'\n'+wrapper+'\n'+extracted.join('\n')+'\n} }\n');

import {patchCitizens} from './patch-citizen-instances.mjs';
await patchCitizens('Web/Upstream/CitizenSystem.cs');

import {patchVehicles} from './patch-vehicle-instances.mjs';
await patchVehicles('Web/Upstream/VehicleSystem.cs');
