const B=globalThis.BABYLON;
export function createQuality(scene,camera,engine){let level=-1;const scales=[.6,.8,1,1],labels=['Thấp','Trung bình','Cao','Cực cao'];scene.imageProcessingConfiguration.isEnabled=false;
function apply(q){q=Math.max(0,Math.min(3,q));if(level===q)return;level=q;engine.setHardwareScalingLevel(1/(Math.max(1,window.devicePixelRatio||1)*scales[q]));scene.shadowsEnabled=q>0;engine.resize();}
return {apply,labels,diagnostics(){return {level,renderScale:scales[level],bloom:false,aces:false,ssao:false,reference:'APK pre-postprocessing'}}}}
