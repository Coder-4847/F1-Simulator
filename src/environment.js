import * as T from '../vendor/three.js';
// Light, sky and fog for each forecast. Colors are linear multipliers.
export const LOOKS={
  Clear:{sunDir:[.52,.46,-.38],sun:'#ffe9c8',sunPower:4.4,zenith:'#1f63b8',horizon:'#a9cdea',ground:'#8b8a62',cloud:'#ffffff',cover:.58,fog:'#b6d2e6',near:420,far:3400,ambient:.95,env:.8,exposure:.95,disc:1},
  Overcast:{sunDir:[.4,.7,-.3],sun:'#e7ecf0',sunPower:1.5,zenith:'#7d8f9f',horizon:'#c3ccd2',ground:'#6c7562',cloud:'#d5dbe0',cover:.8,fog:'#bcc6cc',near:260,far:2500,ambient:1.3,env:1,exposure:.98,disc:0},
  'Light rain':{sunDir:[.35,.72,-.3],sun:'#d5dee6',sunPower:.95,zenith:'#5f707e',horizon:'#a3afb7',ground:'#59624f',cloud:'#a9b4bc',cover:.9,fog:'#9ca9b1',near:90,far:1050,ambient:1.25,env:1,exposure:1.02,disc:0},
  'Heavy rain':{sunDir:[.3,.75,-.3],sun:'#b9c6d2',sunPower:.55,zenith:'#38454f',horizon:'#74828b',ground:'#434b41',cloud:'#6d7a84',cover:1,fog:'#6f7d86',near:35,far:560,ambient:1.2,env:1.05,exposure:1.12,disc:0}
};
export function skyMaterial(look){
  return new T.ShaderMaterial({side:T.BackSide,depthWrite:false,depthTest:false,fog:false,
    uniforms:{zenith:{value:new T.Color(look.zenith)},horizon:{value:new T.Color(look.horizon)},cloud:{value:new T.Color(look.cloud)},ground:{value:new T.Color(look.ground)},sunColor:{value:new T.Color(look.sun)},sunDir:{value:new T.Vector3(...look.sunDir).normalize()},cover:{value:look.cover},disc:{value:look.disc},time:{value:0}},
    vertexShader:`varying vec3 dir;void main(){dir=normalize(position);vec4 p=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);gl_Position=p.xyww;}`,
    fragmentShader:`varying vec3 dir;uniform vec3 zenith,horizon,cloud,ground,sunColor,sunDir;uniform float cover,disc,time;
      float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.03+17.;a*=.5;}return v;}
      void main(){
        vec3 d=normalize(dir);float h=max(d.y,0.);
        vec3 c=mix(horizon,zenith,pow(h,.5));
        float s=max(dot(d,sunDir),0.);
        c+=sunColor*(pow(s,6.)*.10+pow(s,48.)*.25)*disc;
        if(d.y>.01){
          vec2 p=d.xz/(d.y+.12)*1.15+time*.004;float n=fbm(p),lit=fbm(p+sunDir.xz*.22);
          float edge=1.-cover*.72,m=smoothstep(edge,edge+.28,n)*smoothstep(.01,.16,d.y);
          vec3 shade=cloud*mix(.62,1.12,clamp(.5+(n-lit)*2.4,0.,1.));shade+=sunColor*pow(s,8.)*.35*disc;
          c=mix(c,shade,m*.92);c+=sunColor*smoothstep(.9994,.9998,s)*22.*disc*(1.-m);
        }
        c=mix(c,ground*.55,smoothstep(0.,-.12,d.y));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
}
export function createEnvironment(renderer,scene,weather){
  const look=LOOKS[weather]||LOOKS.Clear,material=skyMaterial(look),dome=new T.Mesh(new T.SphereGeometry(10,32,20),material);
  dome.frustumCulled=false;dome.renderOrder=-10;
  const probe=new T.Scene();probe.add(new T.Mesh(dome.geometry,material));
  const pmrem=new T.PMREMGenerator(renderer),target=pmrem.fromScene(probe,.02,.1,50);pmrem.dispose();
  scene.add(dome);scene.environment=target.texture;scene.environmentIntensity=look.env;scene.fog=new T.Fog(look.fog,look.near,look.far);
  const sun=new T.DirectionalLight(look.sun,look.sunPower),fill=new T.HemisphereLight(look.horizon,look.ground,look.ambient);
  sun.castShadow=true;sun.shadow.bias=-.0004;sun.shadow.normalBias=.03;const c=sun.shadow.camera;c.near=10;c.far=260;
  scene.add(sun,sun.target,fill);renderer.toneMappingExposure=look.exposure;
  const direction=new T.Vector3(...look.sunDir).normalize();
  return {look,sun,dome,
    follow(x,y,z,reach,mapSize){ // snap to shadow texels so edges do not shimmer
      if(c.right!==reach){c.left=c.bottom=-reach;c.right=c.top=reach;c.updateProjectionMatrix();}
      const step=reach*2/mapSize*4;x=Math.round(x/step)*step;z=Math.round(z/step)*step;
      sun.target.position.set(x,y,z);sun.position.set(x,y,z).addScaledVector(direction,130);
    },
    dispose(){target.dispose();material.dispose();dome.geometry.dispose();sun.dispose();}};
}
