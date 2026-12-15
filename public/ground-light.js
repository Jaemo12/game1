import * as T from 'three';

// Bake once after furnishing rooms. A rounded footprint gives contact under
// props and a longer penumbra near walls, without stacking opaque black edges.
export function groundMask(boxes,size,resolution) {
  const n=resolution, scale=n/size, half=size/2;
  const data=new Uint8Array(n*n).fill(255);
  for(const b of boxes) {
    if(b.minY>.05 || b.maxY<.18 || b.maxY>20) continue;
    const width=Math.min(b.maxX-b.minX,b.maxZ-b.minZ);
    const reach=Math.min(1.15,.32+.19*b.maxY,.32+.64*width);
    const strength=Math.min(1,.48+b.maxY*.44);
    const start=v=>Math.max(0,Math.floor((v+half-reach)*scale));
    const end=v=>Math.min(n,Math.ceil((v+half+reach)*scale));
    const x0=start(b.minX),x1=end(b.maxX),z1=end(b.maxZ);
    for(let j=start(b.minZ);j<z1;j++) {
      const z=(j+.5)/scale-half;
      const dz=Math.max(0,b.minZ-z,z-b.maxZ);
      for(let i=x0;i<x1;i++) {
        const x=(i+.5)/scale-half;
        const dx=Math.max(0,b.minX-x,x-b.maxX);
        const d=Math.sqrt(dx*dx+dz*dz)/reach;
        if(d>=1) continue;
        const fall=1-d, soft=fall*fall, tight=soft*soft*soft;
        const light=255-strength*(49*soft+90*tight);
        const k=i+j*n;
        data[k]=Math.min(data[k],light);
      }
    }
  }
  return data;
}

export function bakeGround(scene,map,boxes,high) {
  const n=high?1024:512;
  const tex=new T.DataTexture(groundMask(boxes,map.size,n),n,n,T.RedFormat);
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;
  tex.needsUpdate=true;
  const seen=new Set();
  scene.traverse(obj=>{
    if(!obj.userData.floorLighting || seen.has(obj.material)) return;
    const mat=obj.material;
    seen.add(mat);
    const polish=({polished:.24,street:.15})[obj.userData.surface] ?? .045;
    mat.customProgramCacheKey=()=> 'ground-contact-v1';
    mat.onBeforeCompile=sh=>{
      sh.uniforms.uContact={value:tex};
      sh.uniforms.uSpan={value:map.size};
      sh.uniforms.uPolish={value:polish};
      sh.vertexShader='varying vec2 vFloor;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vFloor=(modelMatrix*vec4(position,1.)).xz;`);
      sh.fragmentShader='varying vec2 vFloor; uniform sampler2D uContact; uniform float uSpan,uPolish;\n'+sh.fragmentShader
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          float contact=texture2D(uContact,vFloor/uSpan+.5).r;
          // Use the texture's grain and broad variations in baked light to
          // break up reflections. Keep sheltered edges diffuse.
          float grain=dot(diffuseColor.rgb,vec3(.24,.65,.11));
          roughnessFactor=clamp(roughnessFactor+uPolish*(.6-2.*grain)+.15*(1.-contact),.23,1.);`)
        .replace('#include <aomap_fragment>',`
          #include <aomap_fragment>
          reflectedLight.indirectDiffuse*=contact;
          reflectedLight.indirectSpecular*=contact;
          reflectedLight.directDiffuse*=mix(1.,contact,.56);`);
    };
  });
}
