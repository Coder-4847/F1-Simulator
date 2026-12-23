import * as T from '../vendor/three.js';
// Sky, light and fog for each landscape mood and forecast. Bold, flat colors suit the pixel look.
const DAY={sunDir:[.5,.62,-.42],sun:'#fff0c8',sunPower:3.1,zenith:'#2a7fe0',horizon:'#aee6ff',low:'#e6fbff',ground:'#79b052',cloud:'#ffffff',cover:.5,fog:'#b4e2f6',near:260,far:2300,ambient:1.7,env:.35,exposure:1,disc:.6,stars:0};
export const LOOKS={
  day:DAY,
  sunset:{...DAY,sunDir:[.3,.26,-.9],sun:'#ffb36b',sunPower:3.2,zenith:'#5b3fb8',horizon:'#ff8a5c',low:'#ffd66e',ground:'#c98a5a',cloud:'#ff9ec4',cover:.42,fog:'#ffae7c',near:240,far:2100,ambient:1.75,disc:2},
  alpine:{...DAY,sun:'#ffffff',zenith:'#1f62d6',horizon:'#8fd4ff',low:'#f0fbff',cover:.36,fog:'#c4e8fb',far:2600},
  night:{...DAY,sunDir:[-.4,.7,.35],sun:'#c9d2ff',sunPower:3.1,zenith:'#120a35',horizon:'#5a1f86',low:'#ff4fa0',ground:'#2a1c4c',cloud:'#5b3a94',cover:.3,fog:'#4a1f78',near:170,far:1500,ambient:3.1,env:.8,exposure:1.2,disc:.9,stars:1},
  Overcast:{...DAY,sun:'#eef2f6',sunPower:1.5,zenith:'#7f95ad',horizon:'#c2d0da',low:'#dde6ea',cloud:'#e6ecf0',cover:.85,fog:'#c0ced8',near:180,far:1700,ambient:1.95,disc:0},
  'Light rain':{...DAY,sun:'#dce6f0',sunPower:1.1,zenith:'#5c7391',horizon:'#93a8ba',low:'#a9bac6',cloud:'#b2c0cc',cover:.9,fog:'#93a7b8',near:80,far:900,ambient:1.75,disc:0},
  'Heavy rain':{...DAY,sun:'#c2d0e2',sunPower:.8,zenith:'#37496a',horizon:'#64788f',low:'#74889c',cloud:'#73869a',cover:1,fog:'#64788f',near:35,far:520,ambient:1.6,disc:0}
};
const MOOD={coastal:'sunset',alpine:'alpine',neon:'night'};
export function lookFor(weather,theme='verdant'){
  if(weather==='Clear')return LOOKS[MOOD[theme]||'day'];const wet=LOOKS[weather]||DAY;
  return theme==='neon'?{...wet,sunPower:wet.sunPower*.7,zenith:'#170f38',horizon:'#46286e',low:'#8a3f8e',cloud:'#43306b',fog:'#3d2766',ambient:1.55,ground:'#2a1c4c'}:wet;
}
function skyMaterial(look){
  const color=k=>({value:new T.Color(look[k])});
  return new T.ShaderMaterial({side:T.BackSide,depthWrite:false,depthTest:false,fog:false,
    uniforms:{zenith:color('zenith'),horizon:color('horizon'),low:color('low'),cloud:color('cloud'),ground:color('fog'),sunColor:color('sun'),sunDir:{value:new T.Vector3(...look.sunDir).normalize()},cover:{value:look.cover},disc:{value:look.disc},stars:{value:look.stars},time:{value:0}},
    vertexShader:`varying vec3 dir;void main(){dir=normalize(position);vec4 p=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);gl_Position=p.xyww;}`,
    fragmentShader:`varying vec3 dir;uniform vec3 zenith,horizon,low,cloud,ground,sunColor,sunDir;uniform float cover,disc,stars,time;
      float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float cell(vec2 i,float wrap){return hash(vec2(mod(i.x,wrap),i.y));}
      float noise(vec2 p,float w){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(cell(i,w),cell(i+vec2(1,0),w),f.x),mix(cell(i+vec2(0,1),w),cell(i+vec2(1,1),w),f.x),f.y);}
      void main(){
        vec3 d=normalize(dir);float h=max(d.y,0.),band=floor(pow(h,.6)*14.)/14.;
        vec3 c=mix(low,horizon,smoothstep(0.,.3,band));c=mix(c,zenith,smoothstep(.22,.85,band));
        float s=max(dot(d,sunDir),0.),a=acos(min(1.,s));
        // A big flat sun with a halo; low suns get the classic horizontal cuts.
        float size=disc>1.5?.17:.05,cuts=disc>1.5?step(.35,fract((d.y-sunDir.y)*34.))+step(sunDir.y+.01,d.y):1.;
        c+=sunColor*smoothstep(size*3.2,size,a)*.16*min(disc,1.);
        if(disc>0.&&a<size&&cuts>.5)c=mix(sunColor*1.25,vec3(1.,.93,.55),clamp((d.y-sunDir.y)/size*.5+.5,0.,1.));
        if(stars>0.&&d.y>.06){vec2 g=vec2(atan(d.x,d.z)*70.,d.y*80.);float n=hash(floor(g));c+=vec3(.9,.9,1.)*step(.975,n)*step(length(fract(g)-.5),.3)*(.4+.6*fract(n*77.));}
        if(d.y>.015){
          vec2 p=vec2(atan(d.x,d.z)*5.092958+time*.003,d.y*17.);p=floor(p*vec2(16.,9.))/vec2(16.,9.);
          float n=noise(p,32.)*.62+noise(p*2.+9.,64.)*.38,edge=1.-cover*.68,m=step(edge,n)*step(.03,d.y)*(cover>.8?1.:step(d.y,.62));
          c=mix(c,mix(cloud*.8,cloud,step(edge+.07,n)),m*.92);
        }
        if(d.y<0.)c=mix(low,ground,smoothstep(0.,-.03,d.y));
        gl_FragColor=vec4(c,1.);
      }`});
}
export function createEnvironment(renderer,scene,weather,theme){
  const look=lookFor(weather,theme),material=skyMaterial(look),dome=new T.Mesh(new T.SphereGeometry(10,24,16),material);
  dome.frustumCulled=false;dome.renderOrder=-10;
  const probe=new T.Scene();probe.add(new T.Mesh(dome.geometry,material));
  const pmrem=new T.PMREMGenerator(renderer),target=pmrem.fromScene(probe,.02,.1,50);pmrem.dispose();
  scene.add(dome);scene.environment=target.texture;scene.environmentIntensity=look.env;scene.fog=new T.Fog(look.fog,look.near,look.far);
  const sun=new T.DirectionalLight(look.sun,look.sunPower),fill=new T.HemisphereLight(look.horizon,look.ground,look.ambient);
  sun.castShadow=true;sun.shadow.bias=-.0006;sun.shadow.normalBias=.04;const c=sun.shadow.camera;c.near=10;c.far=260;
  scene.add(sun,sun.target,fill);
  const direction=new T.Vector3(...look.sunDir);direction.y=Math.max(direction.y,.5);direction.normalize();
  return {look,sun,dome,material,
    follow(x,y,z,reach,mapSize){ // snap to shadow texels so edges do not shimmer
      if(c.right!==reach){c.left=c.bottom=-reach;c.right=c.top=reach;c.updateProjectionMatrix();}
      const step=reach*2/mapSize*4;x=Math.round(x/step)*step;z=Math.round(z/step)*step;
      sun.target.position.set(x,y,z);sun.position.set(x,y,z).addScaledVector(direction,130);
    },
    dispose(){target.dispose();material.dispose();dome.geometry.dispose();sun.dispose();}};
}
