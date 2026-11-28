import {execFileSync} from 'node:child_process';
import {mkdir,copyFile,access} from 'node:fs/promises';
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
const names=['CitySimulation','CitySimulation.Budget','CitySimulation.Economy','CitySimulation.Garbage','CitySimulation.LandValue','CitySimulation.RiverPollution','CitySimulation.Waterfront','UiText','RoadGraph','RoadCatalog','VehicleLaneRules','WorldTerrain','MapGenerator','MapGenerator.Water','MapGenerator.Terraces','MeshBuilder','BuildingMeshFactory','IndustrialMeshFactory','TreeMeshFactory','XCityPreviewCity','VehicleMeshFactory','CitizenMeshFactory'];
await mkdir('Web/Upstream',{recursive:true});
for(const n of names)await copyFile(path.join(dir,'Assets/Scripts',n+'.cs'),path.join('Web/Upstream',n+'.cs'));
console.log('Imported '+names.length+' pinned files from '+pin);