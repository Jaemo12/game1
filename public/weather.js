import * as T from 'three';
import { uTime } from './atmosphere.js';

const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Sway an instanced canopy in world space without uploading matrices per frame.
export function breeze(material) {
  if (still) return material;
  const leaves = material.clone();
  leaves.onBeforeCompile = shader => {
    shader.uniforms.windClock = uTime;
    shader.vertexShader = 'uniform float windClock;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', `
      #include <project_vertex>
      vec3 root = instanceMatrix[3].xyz;
      float phase = dot(root.xz,vec2(.21,.13));
      float gust = sin(phase + windClock*1.3) + .38*sin(phase*2.7 + windClock*2.25);
      float tip=smoothstep(-.65,.65,position.y);
      float sway=gust*(.035+.008*clamp(root.y,0.,16.))*(.54+.78*tip);
      float flutter=.018*sin(phase*4.+windClock*4.6+position.x*3.)*tip;
      mvPosition.xyz += mat3(viewMatrix)*vec3(sway+flutter,flutter,sway*.47);
      gl_Position = projectionMatrix * mvPosition;`);
  };
  leaves.customProgramCacheKey = () => 'wind-v2';
  return leaves;
}

// A darker interior with smaller sunlit sprays around the perimeter.
let crownGeo, crownMat, outdoorCrown;
export function planterCrown(map,x,z,high) {
  crownGeo ??= new T.IcosahedronGeometry(1,0);
  crownMat ??= new T.MeshStandardMaterial({roughness:.9,flatShading:true});
  outdoorCrown ??= breeze(crownMat);
  const count=high ? 142 : 62;
  const mesh=new T.InstancedMesh(crownGeo,map.env.openSky ? outdoorCrown : crownMat,count);
  const pivot=new T.Object3D(), color=new T.Color();
  let seed=1+Math.abs(Math.round(1723*x+2367*z));
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const palette=map.id==='sakura' ? [0x9a485d,0xeb8599,0xffc7ce]
    : map.id==='bazaar' ? [0x394c28,0x70863e,0xb2b456]
    : [0x194937,0x438348,0x87ac4f];
  for(let i=0;i<count;i++) {
    const outer=i>=18, a=i*2.4, t=rand()*2-1;
    const radius=(outer ? .88 : .56)*Math.sqrt(1-t*t);
    const size=outer ? .105+rand()*.15 : .45+rand()*.22;
    pivot.position.set(radius*Math.cos(a),2.26+t*(outer ? .83 : .59),radius*Math.sin(a));
    pivot.rotation.set(.25+t*.4,-a,rand()-.4);
    pivot.scale.set(size*1.45,size*(outer ? .45 : .92),size);
    pivot.updateMatrix();
    mesh.setMatrixAt(i,pivot.matrix);
    color.set(palette[outer ? 1 : 0]).lerp(new T.Color(palette[outer ? 2 : 1]),.35+.3*t+.3*rand());
    mesh.setColorAt(i,color);
  }
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

// One draw for loose petals or powder. Keep the columns away from roofs,
// thresholds and walls, even at the outer edge of the wind displacement.
export function fallingLeaves(scene, map, high) {
  if (still) return;
  const snow=map.id==='frost', forest=map.id==='forest', petals=map.id==='sakura';
  const dust=!snow && !petals && !forest;
  const indoor=!map.env.openSky && !map.env.openSide;
  const height=indoor ? map.wallHeight-.28 : dust ? 5.3 : 13;
  const cell=map.size/map.grid.length;
  const tint={forest:0xdfa047,sakura:0xff8cba,frost:0xeffbff,bazaar:0xffcc84,
    facility:0xcbeaff,foundry:0xffb877,split:0xffce98,coast:0xfff6d3}[map.id];
  let seed=713;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const cells = [];
  for(let j=1;j<map.grid.length-1;j++) for(let i=1;i<map.grid.length-1;i++) {
    if(map.grid[j][i]!=='.') continue;
    const x=(i+.5)*cell-map.size/2,z=(j+.5)*cell-map.size/2;
    if(map.boxes.some(b=>b.y<height && Math.abs(x-b.x)<b.w/2+1 && Math.abs(z-b.z)<b.d/2+1)) continue;
    cells.push([x,z]);
  }
  if (!cells.length) return;
  const n = Math.floor(cells.length*(snow ? 4 : petals ? 1.6 : forest ? 1.1 : 1.8)*(high ? 1.65 : .78));
  const geo=new T.BufferGeometry(), points=new Float32Array(n*3);
  for(let i=0;i<n;i++) {
    const [x,z]=cells[Math.floor(rand()*cells.length)];
    points.set([x+(rand()-.5)*(cell-1.1),rand()*height,z+(rand()-.5)*(cell-1.1)],i*3);
  }
  geo.setAttribute('position',new T.BufferAttribute(points,3));
  const material=new T.ShaderMaterial({
    transparent:true, depthWrite:false,
    uniforms:{clock:uTime,snow:{value:+snow},dust:{value:+dust},height:{value:height},
      tint:{value:new T.Color(tint)},forest:{value:+forest}},
    vertexShader:`
      uniform float clock,snow,dust,height;
      varying float angle,fade;
      void main(){
        float seed=position.y*6.17;
        angle=seed+clock*(1.7+.7*cos(seed));
        vec3 p=position;
        p.y=mod(p.y-clock*mix(.73+.38*snow+.24*sin(seed),.055+.035*sin(seed),dust),height);
        p.xz+=vec2(sin(angle*mix(.64,.17,dust)),cos(seed+clock*(1.-dust*.6)))*.48;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        float d=-mv.z;
        fade=smoothstep(.3,2.,d)*(1.-smoothstep(19.,38.,d))*smoothstep(0.,.4,p.y)*(1.-smoothstep(height*.77,height,p.y));
        fade*=mix(1.,smoothstep(1.5,4.,d),dust);
        gl_PointSize=clamp(mix(55.,22.,snow+dust)/max(d,1.),1.,mix(21.,4.,dust));
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying float angle,fade;
      uniform float snow,dust,forest;
      uniform vec3 tint;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        p=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p;
        p.x*=mix(1.65+.56*cos(angle*1.3),1.,snow+dust);
        p.x+=forest*.27*p.y*p.y;
        float a=1.-smoothstep(.54*(1.-dust),1.,length(p));
        float vein=forest*(1.-smoothstep(0.,.12,abs(p.x)));
        vec3 col=tint*(1.+.28*p.y+.2*cos(angle)+.27*vein);
        gl_FragColor=vec4(col,fade*a*mix(.82,.16,dust));
      }`,
  });
  const cloud=new T.Points(geo,material);
  cloud.frustumCulled=false;
  cloud.name=snow?'Powder':forest?'Windfall':petals?'Blossoms':'Motes';
  scene.add(cloud);
}

// Both gondolas share a batch. Opposite starting sides determine direction.
export function cableMotion(material) {
  if (still) return material;
  const car=material.clone();
  car.onBeforeCompile=shader=>{
    shader.uniforms.cableTime=uTime;
    shader.vertexShader='uniform float cableTime;\n'+shader.vertexShader.replace(
      '#include <project_vertex>', `
      #include <project_vertex>
      float side=sign(instanceMatrix[3].x);
      mvPosition.xyz += mat3(viewMatrix)*vec3(side*23.*sin(cableTime*.115),0.,0.);
      gl_Position=projectionMatrix*mvPosition;`);
  };
  car.customProgramCacheKey=()=> 'cable-motion-v1';
  return car;
}
