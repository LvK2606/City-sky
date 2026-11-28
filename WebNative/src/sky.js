// Procedural sky adaptation of XCitySky.shader: gradient, glow, stars and cloud noise.
export function installSky(scene,MeshBuilder,ShaderMaterial,Effect,quality){
Effect.ShadersStore.xcitySkyVertexShader=`precision highp float;attribute vec3 position;uniform mat4 worldViewProjection;varying vec3 direction;void main(){direction=position;gl_Position=worldViewProjection*vec4(position,1.);}`;
Effect.ShadersStore.xcitySkyFragmentShader=`precision highp float;varying vec3 direction;uniform vec3 horizon,zenith,sunDir;uniform float night,band,time,quality;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
void main(){vec3 d=normalize(direction);float h=max(d.y,0.),sd=max(dot(d,normalize(sunDir)),.0001);vec3 c=mix(horizon,zenith,pow(h,.54));c=mix(c,horizon*.72,clamp(-d.y*4.5,0.,1.));
if(quality>.5){c=mix(c,vec3(1.,.54,.28),band*exp(-h*5.2)*.35*(1.-night));c+=vec3(1.,.92,.78)*(pow(sd,36.)*.12+smoothstep(.9986,.9996,sd)*.85)*(1.-night)*smoothstep(0.,.03,h);c+=vec3(.96,.62,.32)*exp(-h*11.5)*night*.24*smoothstep(-.08,.02,d.y);
if(night>.12&&h>.1){vec2 uv=vec2(atan(d.x,d.z)*38.,asin(h)*76.),cell=floor(uv);float r=hash(cell);if(r>.972){float dst=length(fract(uv)-.5-(vec2(hash(cell+17.3),hash(cell+41.9))-.5)*.55);c+=vec3(.86,.92,1.)*(1.-smoothstep(.04,.24,dst))*(.68+.32*sin(time*(1.8+fract(r*37.)*2.6)+r*62.8))*smoothstep(.1,.38,h)*night*.72;}}
if(quality>1.5&&d.y>.015){vec2 uv=d.xz/(d.y+.24),wind=vec2(time*.018,time*.009);float f=noise(uv*.85+wind)*.66+noise(uv*1.95-wind*.65+vec2(4.7,9.2))*.34;if(quality>2.5)f=f*.82+noise(uv*4.1+wind*1.35+vec2(13.1,2.9))*.18;float mask=smoothstep(.5,.8,f)*smoothstep(.015,.22,d.y);vec3 col=mix(vec3(.76,.82,.89),vec3(.98,.97,.95),smoothstep(.54,.82,f));col=mix(col,vec3(1.,.74,.5),band*.85);col=mix(col,vec3(.18,.22,.32),night);c=mix(c,col,mask*mix(.52,.28,night));}}
gl_FragColor=vec4(c,1.);}`;
const m=new ShaderMaterial('xcity sky',scene,{vertex:'xcitySky',fragment:'xcitySky'},{attributes:['position'],uniforms:['worldViewProjection','horizon','zenith','sunDir','night','band','time','quality']});m.backFaceCulling=false;m.disableDepthWrite=true;m.setFloat('quality',quality);m.setFloat('time',0);
const mesh=MeshBuilder.CreateSphere('sky dome',{diameter:2200,segments:16},scene);mesh.infiniteDistance=true;mesh.isPickable=false;mesh.material=m;mesh.alwaysSelectAsActiveMesh=true;
return {update(h,z,s,n,b){m.setColor3('horizon',h);m.setColor3('zenith',z);m.setVector3('sunDir',s);m.setFloat('night',n);m.setFloat('band',b);},time(t){m.setFloat('time',t);}};
}
