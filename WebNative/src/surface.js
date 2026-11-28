// Port of XCityVertexColor.shader's surface categories, facade finish, wind and night emissive.
import {MaterialPluginBase} from '@babylonjs/core';
export class XCitySurfacePlugin extends MaterialPluginBase {
  constructor(material){super(material,'XCitySurface',200,{},true,true);this.night=0;this.time=0;}
  getClassName(){return 'XCitySurfacePlugin';}
  getAttributes(attributes){attributes.push('xcityData');}
  getUniforms(){return {ubo:[{name:'xcityNight',size:1,type:'float'},{name:'xcityTime',size:1,type:'float'}],vertex:'uniform float xcityNight; uniform float xcityTime;',fragment:'uniform float xcityNight; uniform float xcityTime;'};}
  bindForSubMesh(ubo){ubo.updateFloat('xcityNight',this.night);ubo.updateFloat('xcityTime',this.time);}
  getCustomCode(kind){
    if(kind==='vertex')return {
      CUSTOM_VERTEX_DEFINITIONS:'attribute vec2 xcityData; varying vec2 vXcityData;',
      CUSTOM_VERTEX_UPDATE_POSITION:`
        vXcityData=xcityData;
        float xa=xcityData.y;
        if(xa>.05 && xa<.995){
          float sway=1.-xa;float phase=positionUpdated.x*.45+positionUpdated.z*.37;
          float gust=sin(xcityTime*2.2+phase)*.12+sin(xcityTime*3.9+phase*1.7)*.045;
          positionUpdated+=vec3(gust*sway,-abs(gust)*.16*sway,gust*.65*sway);
        }`
    };
    if(kind==='fragment')return {
      CUSTOM_FRAGMENT_DEFINITIONS:`
        varying vec2 vXcityData;
        float xjoint(float coordinate,float footprint,float halfWidth){
          float d=abs(fract(coordinate+.5)-.5);
          return (1.-smoothstep(halfWidth,halfWidth+max(footprint,.006),d))*(1.-smoothstep(.12,.55,footprint));
        }
        vec3 xfinish(vec3 p,vec3 n,vec3 view,vec3 albedo,float surface){
          float h=max(0.,p.y-.14);
          vec2 tile=fract(p.xz*.25)*4.-2.;
          float wall=1.-clamp(abs(n.y),0.,1.);
          float ground=1.-.30*(1.-smoothstep(0.,.32,h))-.12*(1.-smoothstep(0.,1.35,h));
          float corner=mix(.78,1.,smoothstep(-.30,.95,dot(n.xz,tile)));
          float fp=max(abs(tile.x),abs(tile.y));
          float contact=1.-.24*(1.-smoothstep(.85,1.62,fp))*(1.-smoothstep(.02,.18,h));
          float crease=1.-.16*(1.-smoothstep(.60,1.25,fp))*smoothstep(.20,.60,h)*(1.-smoothstep(3.8,4.6,h));
          albedo*=mix(contact*crease,ground*corner,wall);
          float u=abs(n.x)>abs(n.z)?p.z:p.x,row=p.y*7.8,course=u*4.4+mod(floor(row),2.)*.5;
          vec2 roof=p.xz*4.6;float slope=step(abs(n.x),abs(n.z)),rr=mix(roof.x,roof.y,slope),rc=mix(roof.y,roof.x,slope);
          float rf=fwidth(row),cf=fwidth(u)*4.4,pf=fwidth(u)*2.,rt=max(fwidth(roof.x),fwidth(roof.y));
          if(surface<.5)return albedo;
          if(surface<1.5){
            float mortar=max(xjoint(row,rf,.032),xjoint(course,cf,.023)),variation=fract(floor(course)*.381+floor(row)*.617)-.5;
            return albedo*(1.+variation*.11*(1.-smoothstep(.18,.55,max(rf,cf)))-mortar*.085);
          }
          if(surface<2.5)return albedo*(1.-max(xjoint(rr,rt,.035),xjoint(rc*.5+floor(rr)*.5,rt*.5,.018))*.21+fract(rr)*.055*(1.-smoothstep(.12,.55,rt)));
          float facing=1.-clamp(dot(n,view),0.,1.),horizon=clamp(reflect(-view,n).y*1.45+.48,0.,1.);
          vec3 sky=mix(vec3(.22,.29,.32),vec3(.58,.70,.77),horizon);
          if(surface<3.5)return mix(albedo,sky,.19+.49*facing*facing);
          return mix(albedo,sky,.17+.32*facing*facing)*(1.-xjoint(u*2.,pf,.025)*.16);
        }`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE:`
        if(vXcityData.x>=0.)baseColor.rgb=xfinish(vPositionW,normalW,viewDirectionW,baseColor.rgb,vXcityData.x);
      `,
      CUSTOM_FRAGMENT_BEFORE_FOG:`
        vec3 xEmission=vec3(0.);
        if(vXcityData.y<.005)xEmission=baseColor.rgb*mix(.12,1.35,xcityNight);
        else if(vXcityData.y<.025)xEmission=baseColor.rgb*1.45;
        if(xcityNight>.01&&vXcityData.x>2.5&&vXcityData.x<3.5){
          vec3 room=floor(vPositionW*vec3(1.55,1.28,1.55));
          float h=fract(sin(dot(room,vec3(12.9898,78.233,37.719)))*43758.5453);
          float lit=step(.30,h)*smoothstep(.05+h*.35,.50+h*.35,xcityNight);
          xEmission+=mix(vec3(1.,.78,.44),vec3(.76,.91,1.),step(.78,h))*lit*.96;
        }
        color.rgb+=xEmission;
      `
    };
    return null;
  }
}
