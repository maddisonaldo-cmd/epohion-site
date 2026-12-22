// Небо, солнце, туман и море
import * as THREE from 'three';
import { FAR, V } from './util.js';

export const SUN = V(.52, .235, .82).normalize();
const s3 = v => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`;

export const SKY_GLSL = /* glsl */`
const vec3 SUN=${s3(SUN)};
float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
vec3 haze(vec3 d){
  float m=max(dot(normalize(vec3(d.x,0.,d.z)+1e-5),normalize(vec3(SUN.x,0.,SUN.z))),0.);
  vec3 c=mix(vec3(.25,.29,.35),vec3(.72,.47,.29),pow(m,1.6)*.85+.12);
  float g=max(dot(d,SUN),0.);
  return c+vec3(1.15,.55,.22)*pow(g,9.)*.45;
}
vec3 skyBase(vec3 d){
  float y=max(d.y,0.);
  vec3 z=vec3(.055,.105,.19);
  vec3 c=mix(haze(d),z,1.-exp(-y*3.6));
  float g=max(dot(d,SUN),0.);
  return c+vec3(1.5,.8,.38)*(pow(g,60.)*.55+pow(g,500.)*1.6);
}
vec3 skyFull(vec3 d,float t){
  vec3 c=skyBase(d);
  float g=max(dot(d,SUN),0.);
  c+=vec3(26.,18.,10.)*smoothstep(.99955,.99985,g);
  if(d.y>.01){
    vec2 p=d.xz/(d.y+.09);
    float n=fb(p*1.05+vec2(t*.006,t*.003)),n2=fb(p*2.6-vec2(t*.01,0.)+n*1.5);
    float cv=smoothstep(.43,.74,n*.72+n2*.32);
    float lit=fb(p*1.05+vec2(t*.006,t*.003)+normalize(SUN.xz)*.28);
    float edge=clamp((n-lit)*3.2+.45,0.,1.);
    vec3 cl=mix(vec3(.10,.115,.145),vec3(.95,.62,.42),edge*(.35+.65*pow(g,1.5)));
    cl+=vec3(1.7,.85,.35)*pow(g,14.)*(1.-cv*.65);
    cl=mix(haze(d),cl,smoothstep(.0,.3,d.y));
    c=mix(c,cl,cv*smoothstep(.01,.14,d.y)*.93);
  }
  return c;
}
`;

// Туман во всех материалах берёт цвет неба в направлении взгляда
export function patchFog() {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogP;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\nvFogP=mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG
varying vec3 vFogP; uniform vec3 fogColor; uniform float fogDensity;
const vec3 FSUN=${s3(SUN)};
vec3 fogHaze(vec3 d){float m=max(dot(normalize(vec3(d.x,0.,d.z)+1e-5),normalize(vec3(FSUN.x,0.,FSUN.z))),0.);
vec3 c=mix(vec3(.25,.29,.35),vec3(.72,.47,.29),pow(m,1.6)*.85+.12);return c+vec3(1.15,.55,.22)*pow(max(dot(d,FSUN),0.),9.)*.45;}
#endif`;
  C.fog_fragment = `#ifdef USE_FOG
float fl=length(vFogP);vec3 fd=normalize((vec4(vFogP,0.)*viewMatrix).xyz);
float ff=1.-exp(-pow(fl*fogDensity,1.25));gl_FragColor.rgb=mix(gl_FragColor.rgb,fogHaze(fd),ff);
#endif`;
}
export const FOG = .00165;
export const FOG_FN = `float fogK(float l){return 1.-exp(-pow(l*${FOG},1.25));}`;

export function makeSky(renderer, scene) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: 0 } },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);gl_Position=p.xyww;}',
    fragmentShader: SKY_GLSL + 'varying vec3 d;uniform float t;void main(){vec3 n=normalize(d);vec3 c=skyFull(n,t);if(n.y<0.)c=haze(n);gl_FragColor=vec4(c,1.);}'
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat);
  dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);

  // Освещение от неба для всех материалов
  const envS = new THREE.Scene();
  envS.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: SKY_GLSL + 'varying vec3 d;void main(){vec3 n=normalize(d);vec3 c=n.y>0.?min(skyFull(n,0.),vec3(3.)):mix(haze(n),vec3(.17,.13,.09),smoothstep(0.,-.12,n.y));gl_FragColor=vec4(c,1.);}'
  })));
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(envS, .02).texture;
  scene.environmentIntensity = 1.75;
  scene.fog = new THREE.FogExp2(0x8a8078, FOG);

  const sun = new THREE.DirectionalLight(0xffd2a6, 4.0);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 260 });
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .035;
  scene.add(sun, sun.target);
  return {
    dome, sun, mat,
    follow(p, dirX, dirZ) {
      // Центр теней впереди игрока, по сетке, чтобы тени не дрожали
      const c = V(p.x + dirX * 26, 0, p.z + dirZ * 26); const s = 96 / sun.shadow.mapSize.x * 8;
      c.x = Math.round(c.x / s) * s; c.z = Math.round(c.z / s) * s;
      sun.target.position.copy(c); sun.position.copy(c).addScaledVector(SUN, 130);
    }
  };
}

export function makeWater(scene, noiseTex) {
  // Сетка гуще рядом с камерой
  const N = 200, g = new THREE.PlaneGeometry(2, 2, N, N), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const f = v => Math.sign(v) * (Math.abs(v) * 60 + Math.pow(Math.abs(v), 5) * 2600);
    p.setXYZ(i, f(p.getX(i)), 0, f(p.getY(i)));
  }
  const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const a = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = a; }
  const m = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide,
    uniforms: { t: { value: 0 }, nt: { value: noiseTex }, o: { value: V() } },
    vertexShader: /* glsl */`
      uniform float t;uniform vec3 o;varying vec3 w;varying vec2 sl;
      float sw(float a,float b,float v){v=clamp((v-a)/(b-a),0.,1.);return v*v*(3.-2.*v);}
      void main(){vec3 q=position+vec3(o.x,0.,o.z);float x=q.x,z=q.z;
        float a=sw(1.,40.,z)*(1.-sw(${(FAR - 40).toFixed(1)},${(FAR - 1).toFixed(1)},z))*.9+.1;
        float A=x*.11+t,B=z*.16-t*1.35+x*.03,C=(x*.7+z)*.31+t*1.9;
        q.y=(.1+.13*sin(t*.55))*(1.-sw(10.,60.,z))+a*(sin(A)*.17+sin(B)*.24+sin(C)*.09);
        sl=a*vec2(cos(A)*.0187+cos(B)*.0072+cos(C)*.0195,cos(B)*.0384+cos(C)*.0279);
        w=q;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`,
    fragmentShader: SKY_GLSL + FOG_FN + /* glsl */`
      uniform float t;uniform sampler2D nt;varying vec3 w;varying vec2 sl;
      void main(){
        vec3 v=w-cameraPosition;float L=length(v);v/=L;
        vec2 n1=texture2D(nt,w.xz*.045+vec2(t*.011,t*.017)).xy-.5,n2=texture2D(nt,w.xz*.013-vec2(t*.006,-t*.008)).xy-.5,n3=texture2D(nt,w.zx*.17+vec2(-t*.03,t*.02)).xy-.5;
        float dm=1./(1.+L*.012);
        vec2 s=sl*1.6+(n1*.55+n2*.5+n3*.3*dm)*(.25+.75*dm)*.62;
        vec3 n=normalize(vec3(-s.x,1.,-s.y));
        float dep=w.z<700.?max(w.z,0.)*.06+w.y:max(${FAR.toFixed(1)}-w.z,0.)*.06+w.y;
        float F=.025+.975*pow(1.-max(dot(-v,n),0.),5.);F=min(F,.9);
        vec3 r=reflect(v,n);r.y=abs(r.y)+.015;r=normalize(r);
        vec3 c=skyBase(r);c=mix(c,vec3(.34,.33,.34),.22*smoothstep(.1,.5,r.y));
        vec3 deep=vec3(.012,.027,.03),sh=vec3(.075,.11,.085);
        vec3 b=mix(sh,deep,smoothstep(0.,2.6,dep));
        b+=vec3(.02,.06,.05)*max(w.y*1.6,0.)*max(dot(v,SUN),0.);
        c=mix(b,c,F);
        float g=max(dot(normalize(reflect(v,n)),SUN),0.);
        c+=vec3(1.,.62,.32)*(pow(g,420.)*9.+pow(g,60.)*.35);
        // Пена прибоя и барашки
        float f1=texture2D(nt,w.xz*.13+n2*.3).z,f2=texture2D(nt,w.xz*.31-n1*.3).z;
        float shore=1.-smoothstep(.0,.3,dep);
        float line=smoothstep(.55,1.,sin(dep*7.5+t*1.15+f1*3.))*(1.-smoothstep(.15,2.1,dep));
        float fo=clamp(shore*1.05+line*.9,0.,1.)*smoothstep(.5,.78,f1*.5+f2*.62);
        fo+=smoothstep(.33,.5,w.y)*smoothstep(.5,.7,f1)*.55*dm;
        c=mix(c,vec3(.78,.72,.66),clamp(fo,0.,1.)*.75);
        float al=clamp(smoothstep(.0,.35,dep)*.55+smoothstep(.2,2.,dep)*.45+fo,0.,1.);
        c=mix(c,haze(v),fogK(L));
        gl_FragColor=vec4(c,al);
      }`
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1; scene.add(mesh);
  return { mesh, tick(t, cam) { m.uniforms.t.value = t; m.uniforms.o.value.set(Math.round(cam.x), 0, Math.round(Math.max(cam.z + 0, 40))); } };
}
