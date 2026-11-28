// Patch only the imported browser copy, never the pinned upstream checkout.
import {readFile,writeFile} from 'node:fs/promises';
export async function patchCitizens(file){
 let s=await readFile(file,'utf8');s=s.replace(/\r\n/g,'\n');
 const edit=(a,b)=>{if(s.split(a).length!==2)throw Error('Citizen source anchor mismatch: '+a.slice(0,80));s=s.replace(a,b)};
 const start=s.indexOf('private void RenderCitizens()');if(start<0)throw Error('RenderCitizens missing');
 const head=s.slice(0,start);s=s.slice(start);
 edit('int count = _citizens.Count;','int count = _citizens.Count;\n            CitySky.CitizenInstances.Begin();');
 edit('if (_topologyDirty)\n            {\n                int totalVerts','if (_topologyDirty && (!CitySky.CitizenInstances.Enabled || CitySky.CitizenInstances.Verify))\n            {\n                int totalVerts');
 edit('                Vector3[] srcV = tpl.Vertices;',`                var instancePoses = CitySky.CitizenInstances.Enabled ? CitySky.CitizenInstances.Capture(tpl,pos,rootRot,torsoWorldPivot,torsoRot,headWorldPivot,headRot,lArmWorldPivot,leftArmRot,rArmWorldPivot,rightArmRot,lLegWorldPivot,leftLegRot,rLegWorldPivot,rightLegRot) : null;
                if (CitySky.CitizenInstances.Enabled && !CitySky.CitizenInstances.Verify) continue;
                int referenceStart = vertCursor;
                Vector3[] srcV = tpl.Vertices;`);
 edit('                    vertCursor++;\n                }\n            }','                    vertCursor++;\n                }\n                if (instancePoses != null) CitySky.CitizenInstances.Compare(tpl,instancePoses,_renderVertices,_renderNormals,referenceStart);\n            }');
 edit('            if (_topologyDirty)\n            {\n                _mesh.Clear();','            if (CitySky.CitizenInstances.Enabled && !CitySky.CitizenInstances.Verify) return;\n            if (_topologyDirty)\n            {\n                _mesh.Clear();');
 const patchedHead=head.replace('            RenderCitizens();','            if (!CitySky.CitizenInstances.Enabled) RenderCitizens();');
 if(patchedHead===head)throw Error('Citizen simulation/render separation anchor missing');
 await writeFile(file,patchedHead+'internal void RenderForWeb() => RenderCitizens();\n        '+s);
}
