import {readFile,writeFile} from 'node:fs/promises';
export async function patchVehicles(file){
 let s=(await readFile(file,'utf8')).replace(/\r\n/g,'\n');
 const start=s.indexOf('private void RenderVehicles()');if(start<0)throw Error('RenderVehicles missing');
 let head=s.slice(0,start);s=s.slice(start);
 const edit=(a,b)=>{if(s.split(a).length!==2)throw Error('Vehicle source anchor mismatch: '+a.slice(0,80));s=s.replace(a,b)};
 edit('int count = _vehicles.Count;','int count = _vehicles.Count;\n            CitySky.VehicleInstances.Begin();');
 edit('if (_topologyDirty)\n            {\n                int totalVerts','if (_topologyDirty && (!CitySky.VehicleInstances.Enabled || CitySky.VehicleInstances.Verify))\n            {\n                int totalVerts');
 edit('                for (int k = 0; k < srcV.Length; k++)',`                var instancePoses = CitySky.VehicleInstances.Enabled ? CitySky.VehicleInstances.Capture(tpl,pos,pathRot,bodyRot,bodyOffset,wheelRotFront,wheelRotRear,kingpinLocal,worldKingpin,trailerPathRot,trailerBodyRot,trailerWheelRot,strobeStep,StrobeDim) : null;
                if (CitySky.VehicleInstances.Enabled && !CitySky.VehicleInstances.Verify) continue;
                int referenceStart = vertCursor;
                for (int k = 0; k < srcV.Length; k++)`);
 edit('                    vertCursor++;\n                }\n            }','                    vertCursor++;\n                }\n                if (instancePoses != null) CitySky.VehicleInstances.Compare(tpl,instancePoses,_renderVertices,_renderNormals,_renderColors,referenceStart,strobeStep,StrobeDim);\n            }');
 edit('            if (_topologyDirty)\n            {\n                _mesh.Clear();','            if (CitySky.VehicleInstances.Enabled && !CitySky.VehicleInstances.Verify) return;\n            if (_topologyDirty)\n            {\n                _mesh.Clear();');
 const patched=head.replace('            RenderVehicles();','            if (!CitySky.VehicleInstances.Enabled) RenderVehicles();');if(patched===head)throw Error('Vehicle simulation/render separation anchor missing');
 await writeFile(file,patched+'internal void RenderForWeb() => RenderVehicles();\n        '+s);
}