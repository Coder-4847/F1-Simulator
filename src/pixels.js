import * as T from '../vendor/three.js';
// The picture is drawn small, reduced to a limited palette with ordered dithering, and
// scaled up by the browser with hard pixel edges.
const shader={
  depthTest:false,depthWrite:false,transparent:true,
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 vUv;uniform sampler2D scene,depth;uniform vec2 size,range;uniform float exposure,speed,time,outline,flash;
    float bayer(vec2 p){vec2 a=floor(mod(p,2.)),b=floor(mod(p*.5,2.));float x=a.x*2.+a.y*3.-a.x*a.y*4.,y=b.x*2.+b.y*3.-b.x*b.y*4.;return (x*4.+y+.5)/16.;}
    float far(vec2 o){float d=texture2D(depth,vUv+o/size).x;return range.x*range.y/(range.y-d*(range.y-range.x));}
    float rand(float n){return fract(sin(n*91.7)*4375.5);}
    void main(){
      vec2 px=floor(vUv*size);vec4 s=texture2D(scene,vUv);vec3 c=s.rgb*exposure;
      // Dark pixel outlines where a nearby object ends.
      if(outline>0.){float d=far(vec2(0.));if(d<34.){float gap=max(max(far(vec2(1.,0.)),far(vec2(-1.,0.))),max(far(vec2(0.,1.)),far(vec2(0.,-1.))))-d;c*=1.-outline*step(.35+d*.09,gap)*smoothstep(34.,14.,d);}}
      c=mix(c,1.-exp(-(c-.72)*1.9)*.28,step(.72,c));
      c=mix(c*12.92,1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055,step(.0031308,c));
      float grey=dot(c,vec3(.3,.59,.11));c=mix(vec3(grey),c,1.14);c=mix(c,c*c*(3.-2.*c),.22);
      // Streaks at the edge of the screen at very high speed.
      if(speed>0.){vec2 q=(px+.5)/size-.5;float a=floor(atan(q.y,q.x)*22.),r=length(q*vec2(1.,.9)),t=fract(rand(a)+time*(2.4+rand(a+7.)));c+=step(.5+rand(a+3.)*.12,r+speed*.1)*step(abs(r-t*1.1),.045)*step(.72,rand(a+13.))*.34*speed;}
      c=mix(c,vec3(1.),flash);
      vec3 levels=vec3(23.,25.,19.);c=floor(clamp(c,0.,1.)*levels+bayer(px)*.92+.04)/levels;
      gl_FragColor=vec4(c,1.)*step(.5,s.a);
    }`
};
export class PixelScreen{
  constructor(renderer){
    this.renderer=renderer;this.target=new T.WebGLRenderTarget(16,16,{type:T.HalfFloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthTexture:new T.DepthTexture(16,16)});
    this.uniforms={scene:{value:this.target.texture},depth:{value:this.target.depthTexture},size:{value:new T.Vector2(16,16)},range:{value:new T.Vector2(.3,3000)},exposure:{value:1},speed:{value:0},time:{value:0},outline:{value:.55},flash:{value:0}};
    this.material=new T.ShaderMaterial({...shader,blending:T.NoBlending,uniforms:this.uniforms});this.quad=new T.Mesh(new T.PlaneGeometry(2,2),this.material);this.quad.frustumCulled=false;this.scene=new T.Scene();this.scene.add(this.quad);this.camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  }
  resize(w,h){if(this.uniforms.size.value.x===w&&this.uniforms.size.value.y===h)return;this.target.setSize(w,h);this.uniforms.size.value.set(w,h);}
  render(scene,camera){
    this.uniforms.range.value.set(camera.near,camera.far);this.renderer.setRenderTarget(this.target);this.renderer.clear();this.renderer.render(scene,camera);
    this.renderer.setRenderTarget(null);this.renderer.render(this.scene,this.camera);
  }
  dispose(){this.target.depthTexture.dispose();this.target.dispose();this.material.dispose();this.quad.geometry.dispose();}
}
