const B=globalThis.BABYLON;
export function createQuality(scene,camera,engine){let pipe=null,ao=null,level=-1,aoSupported=false;const scales=[.6,.8,1,1],labels=['Thấp','Trung bình','Cao','Cực cao'];const cfg=scene.imageProcessingConfiguration;
function apply(q){q=Math.max(0,Math.min(3,q));if(level===q)return;level=q;engine.setHardwareScalingLevel(1/(Math.max(1,window.devicePixelRatio||1)*scales[q]));scene.shadowsEnabled=q>0;ao?.dispose();ao=null;pipe?.dispose();pipe=null;cfg.toneMappingEnabled=q>0;cfg.toneMappingType=B.ImageProcessingConfiguration.TONEMAPPING_ACES;cfg.contrast=q>0?1.06:1;cfg.exposure=1;cfg.vignetteEnabled=q>=2;cfg.vignetteWeight=.12;cfg.vignetteStretch=.45;
if(q>0){pipe=new B.DefaultRenderingPipeline('city-post',true,scene,[camera]);pipe.samples=q>=2?4:1;pipe.bloomEnabled=q>=2;pipe.bloomThreshold=.85;pipe.bloomWeight=.25;pipe.bloomScale=.5;pipe.bloomKernel=32;pipe.fxaaEnabled=q===1;}
aoSupported=false;if(q===3&&B.SSAO2RenderingPipeline?.IsSupported){try{ao=new B.SSAO2RenderingPipeline('city-ao',scene,{ssaoRatio:.5,blurRatio:.5},[camera]);ao.totalStrength=.45;ao.radius=1.4;ao.samples=8;aoSupported=true}catch(e){console.warn('SSAO unavailable',e);ao?.dispose();ao=null;}}
engine.resize();}
return {apply,labels,diagnostics(){return{level,renderScale:scales[level],bloom:level>=2,aces:level>0,ssao:aoSupported}}}}
