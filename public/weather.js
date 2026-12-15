import * as T from 'three';
import { uTime } from './atmosphere.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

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
      float sway = gust * (.035+.007*clamp(root.y,0.,16.));
      mvPosition.xyz += mat3(viewMatrix) * vec3(sway,0.,sway*.47);
      gl_Position = projectionMatrix * mvPosition;`);
  };
  leaves.customProgramCacheKey = () => 'wind-v1';
  return leaves;
}

// One draw for loose petals or powder. Keep the columns away from roofs,
// thresholds and walls, even at the outer edge of the wind displacement.
export function fallingLeaves(scene, map, high) {
  if (still) return;
  const snow = map.id==='frost';
  const cells = [];
  for(let j=1;j<31;j++) for(let i=1;i<31;i++) {
    if(map.grid[j][i]!=='.') continue;
    const x=(i-15.5)*3,z=(j-15.5)*3;
    if(map.boxes.some(b=>b.y>0 && Math.abs(x-b.x)<b.w/2+1 && Math.abs(z-b.z)<b.d/2+1)) continue;
    cells.push([x,z]);
  }
  if (!cells.length) return;
  const n = Math.floor(cells.length*(snow ? 4 : 1.6)*(high ? 1.7 : 1));
  const geo=new T.BufferGeometry(), points=new Float32Array(n*3);
  for(let i=0;i<n;i++) {
    const [x,z]=cells[Math.floor(Math.random()*cells.length)];
    points.set([x+Math.random()*1.76-.88,Math.random()*13,z+Math.random()*1.76-.88],i*3);
  }
  geo.setAttribute('position',new T.BufferAttribute(points,3));
  const material=new T.ShaderMaterial({
    transparent:true, depthWrite:false,
    uniforms:{clock:uTime, snow:{value:snow?1:0}},
    vertexShader:`
      uniform float clock,snow;
      varying float angle,fade;
      void main(){
        float seed=position.y*6.17;
        angle=seed+clock*(1.7+.7*cos(seed));
        vec3 p=position;
        p.y=mod(p.y-clock*(.73+.38*snow+.24*sin(seed)),13.);
        p.xz+=vec2(sin(angle*.64),cos(seed+clock))*.48;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        float d=-mv.z;
        fade=smoothstep(.3,2.,d)*(1.-smoothstep(19.,38.,d))*smoothstep(0.,.4,p.y)*(1.-smoothstep(10.,13.,p.y));
        gl_PointSize=clamp(mix(55.,22.,snow)/max(d,1.),1.,21.);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying float angle,fade;
      uniform float snow;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        p=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p;
        p.x*=mix(1.65+.56*cos(angle*1.3),1.,snow);
        float a=1.-smoothstep(.54,1.,length(p));
        vec3 pink=mix(vec3(1.,.18,.38),vec3(1.,.75,.88),p.y*.5+.5);
        gl_FragColor=vec4(mix(pink,vec3(.9,.98,1.),snow),fade*a*.86);
      }`,
  });
  const cloud=new T.Points(geo,material);
  cloud.frustumCulled=false;
  cloud.name=snow?'Powder':'Blossoms';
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
