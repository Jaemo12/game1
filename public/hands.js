import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ripstop, gloveGrain } from './operator-fabric.js';

// Camera-space costume. All anchors are in the game's viewmodel coordinates.
// Each glove is a single mesh, with the sleeve following its wrist independently.
function glove(side, material, relaxed = false) {
  const parts = [];
  function pad(x,y,z,w,h,d,r,color,tilt=0,roll=0) {
    const geo = new RoundedBoxGeometry(w,h,d,2,r);
    geo.rotateX(tilt); geo.rotateZ(side*roll); geo.translate(side*x,y,z);
    const c = new THREE.Color(color), rgb = [];
    for (let i=0; i<geo.attributes.position.count; i++) rgb.push(c.r,c.g,c.b);
    geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    parts.push(geo);
  }
  const leather = 0x41454b, rubber = 0x171e27, fabric = 0x59616b;
  pad(.022,0,.002,.068,.106,.096,.029,leather);
  pad(.017,-.019,.041,.077,.084,.049,.024,leather,.3);
  pad(.052,.001,.01,.019,.078,.067,.009,fabric);
  // Sweep each digit as one tapered surface. Matching cross sections keep
  // the pads, joints and tips connected as the hand opens.
  function digit(path,radius,thumb=false) {
    const curve = new THREE.CatmullRomCurve3(path.map(([x,y,z])=>new THREE.Vector3(side*x,y,z)));
    const geo = new THREE.BufferGeometry(), vertices=[], colors=[], uv=[], indices=[];
    const tangent=new THREE.Vector3(), axis=new THREE.Vector3(), normal=new THREE.Vector3();
    const p=new THREE.Vector3(), point=new THREE.Vector3(), tint=new THREE.Color();
    const rings=18, sides=10;
    for(let i=0;i<=rings;i++) {
      const t=i/rings;
      curve.getPointAt(t,p);
      curve.getTangentAt(t,tangent);
      axis.set(0,1,0).addScaledVector(tangent,-tangent.y).normalize();
      normal.crossVectors(tangent,axis);
      const cap=Math.sqrt(Math.max(.001,1-Math.pow(Math.max(0,(t-.85)/.15),2)));
      const r=radius*(1.08-.21*t)*cap;
      const seam=(i===7||i===12);
      for(let k=0;k<sides;k++) {
        const a=k*2*Math.PI/sides;
        point.copy(p).addScaledVector(axis,r*Math.cos(a)).addScaledVector(normal,r*1.08*Math.sin(a));
        vertices.push(...point.toArray());
        tint.set(seam ? 0x202631 : t>.7 ? 0x272f39 : thumb ? 0x434b55 : leather);
        colors.push(tint.r,tint.g,tint.b);
        uv.push(t,k/sides);
        if(i) {
          const b=i*sides+k,c=i*sides+(k+1)%sides;
          indices.push(b-sides,c-sides,b,b,c-sides,c);
        }
      }
    }
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    parts.push(geo.toNonIndexed());
  }
  for(let i=0;i<4;i++) {
    const y=.037-i*.024, z=-.028+[.002,0,.005,.013][i];
    const length=[.086,.092,.083,.069][i], curl=.009+i*.006;
    const fan=(1.2-i)*.004;
    digit(relaxed ? [
      [.031,y,z+.015],[.027,y,z-.012],[.019,y+fan*.5,z-length*.49],
      [.012-curl*.6,y+fan,z-length*.81],[-curl,y+fan,z-length],
    ] : [
      [.035,y,z+.015],[.029,y,z-.014],[.006,y,z-.018],
      [-.017,y,z-.012],[-.027,y,z+.009],[-.024,y,z+.031-i*.002],
    ],[.0128,.0129,.0121,.0113][i]);
  }
  // Raised protective panels with a contrasting welt and stitched wrist.
  for(let i=0;i<4;i++) {
    const y=.037-i*.024;
    pad(.056,y,-.018,.021,.021,.041,.009,rubber,0,.06);
    pad(.066,y,-.019,.006,.013,.026,.003,0x485260);
  }
  pad(.062,.002,.024,.009,.066,.036,.004,0x222930);
  for(let i=0;i<3;i++) pad(.068,.016-i*.015,.024,.004,.006,.023,.002,i===0?0xd8b374:0x858d93,.26);
  for(let i=0;i<6;i++) pad(.055,.022-i*.012,.055,.005,.007,.003,.001,0xc8a672);
  pad(-.003,.014,.034,.048,.059,.056,.022,fabric,-.38,-.26);
  digit(relaxed ? [[.008,.009,.04],[-.018,.028,.022],[-.034,.04,-.002],[-.038,.038,-.038]]
    : [[.008,.009,.04],[-.011,.034,.029],[-.024,.05,.006],[-.023,.05,-.027]],.016,true);
  // The blade pose meets the sleeve along the little-finger edge.
  // Keep the straight-wrist cuff at the end of the mesh for other poses.
  const palmCount = parts.reduce((count,g)=>count+g.attributes.position.count,0);
  pad(.018,-.04,.071,.099,.084,.042,.015,rubber,.44);
  pad(.066,-.036,.071,.012,.05,.032,.005,0x69767b,.44);
  const geometry = mergeGeometries(parts);
  geometry.userData.palmCount=palmCount;
  if (!relaxed) {
    // Identical vertex order lets the fingers uncurl without swapping meshes.
    const spread = glove(side,material,true);
    geometry.morphAttributes.position = [spread.geometry.attributes.position];
    geometry.morphAttributes.normal = [spread.geometry.attributes.normal];
  }
  const mesh = new THREE.Mesh(geometry,material);
  mesh.name = side < 0 ? 'Left glove' : 'Right glove';
  return mesh;
}

const grip = {
  rifle: [.04,-.084,.045], burst: [.04,-.084,.05], smg: [.04,-.08,.075],
  shotgun: [.04,-.066,.15], sniper: [.04,-.08,.105], pistol: [.033,-.05,-.101],
  cannon: [.036,-.062,-.09], bow: [.024,.031,-.115], knife: [.025,-.043,.044],
};
const support = {
  rifle: [-.027,-.044,-.39], burst: [-.027,-.048,-.36], smg: [-.018,-.074,-.28],
  shotgun: [-.021,-.053,-.36], sniper: [-.027,-.058,-.33], pistol: [-.03,-.072,-.137],
  cannon: [-.034,-.083,-.133], bow: [.044,.033,-.36], knife: [-.415,-.062,-.04],
};

export function makeHands(scene, vm) {
  const cloth = ripstop().clone();
  cloth.repeat.set(2.2,3.8);
  const grain=gloveGrain();
  const leather = new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:.78,roughnessMap:grain,bumpMap:grain,bumpScale:.00018
  });
  leather.color.setScalar(.78);
  const clothMat = new THREE.MeshStandardMaterial({map:cloth,bumpMap:cloth,bumpScale:.00022,color:0x38465a,roughness:.86});
  const cuffMat = new THREE.MeshStandardMaterial({color:0x171e27,roughness:.62});
  const trim = new THREE.MeshStandardMaterial({color:0x539da8,roughness:.47,metalness:.32});
  const root = new THREE.Group();
  root.name = 'View hands';
  scene.add(root);

  const arms = [-1,1].map(side => {
    const hand = glove(side,leather);
    const arm = new THREE.Group();
    // Tapered cloth with asymmetric folds, narrowing at the cuff.
    const profile = [[.061,0],[.058,.21],[.054,.44],[.055,.49],[.05,.53],[.051,.58],
      [.046,.68],[.049,.71],[.044,.74],[.045,.81],[.037,.86],[.035,.91]];
    const sleeve = new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),20);
    const pos=sleeve.attributes.position;
    for(let i=0;i<pos.count;i++) {
      const y=pos.getY(i);
      if(y>.4 && y<.82) pos.setY(i,y+pos.getX(i)*.36*Math.cos(y*16));
    }
    sleeve.computeVertexNormals();
    arm.add(new THREE.Mesh(sleeve,clothMat));
    for (const [r,top,start,end,mat] of [
      [.044,.033,.82,1,cuffMat], [.044,.043,.84,.858,trim],
      [.042,.04,.87,.91,cuffMat], [.039,.038,.925,.94,trim],
    ]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(top,r,end-start,14),mat);
      m.position.y = (start+end)/2;
      arm.add(m);
    }
    root.add(hand,arm);
    return {hand,arm,side};
  });
  const wrist = new THREE.Vector3(), up = new THREE.Vector3(0,1,0);
  const q = new THREE.Quaternion(), euler = new THREE.Euler();
  const target = new THREE.Vector3(), offset = new THREE.Vector3();
  const ease = THREE.MathUtils.smoothstep;
  function pose(id, model, progress, swing, pump, color, toss, time) {
    root.visible = vm.visible;
    if (!root.visible) return;
    trim.color.set(color);
    const blade = id === 'knife', short = id === 'pistol' || id === 'cannon';
    const reach = ease(progress,0,.14) - ease(progress,.72,.96);
    const bow=model.userData.bow;
    const dip = ease(progress,.16,.35) - ease(progress,.43,.64);
    const settle = ease(progress,.63,.76) - ease(progress,.82,.94);
    for (const {hand,arm,side} of arms) {
      const left = side < 0;
      target.fromArray((left ? support : grip)[id]);
      if (left && id === 'shotgun') target.z += pump;
      if (bow) target.copy(left ? bow.left : bow.right);
      if (left && reach > 0 && !bow) {
        const wave = id === 'shotgun' ? Math.sin(progress*8*Math.PI)*.038 : 0;
        offset.set(-.05 - .075*dip, (short ? -.157 : -.122) - dip*.225 + wave + settle*.105,
          (short ? -.1 : id === 'bow' ? -.32 : -.145) + .074*dip + settle*.06);
        if (model.userData.reloadAnchor) {
          model.userData.reloadAnchor.getWorldPosition(offset);
          vm.worldToLocal(offset);
          offset.x -= .027;
          offset.y -= .024;
        }
        target.lerp(offset,reach);
      }
      hand.position.copy(target).multiply(vm.scale).applyQuaternion(vm.quaternion).add(vm.position);
      hand.scale.copy(vm.scale);
      euler.set(-.18,side*.23,left ? (short ? -.45 : -.95)+reach*.76 : .12,'XYZ');
      const spread = bow ? (left ? 0 : bow.open) : left ? (blade ? 1 : .68*(ease(progress,.02,.13)-ease(progress,.14,.24)+ease(progress,.69,.77)-ease(progress,.79,.93))) : 0;
      hand.morphTargetInfluences[0] = spread;
      if (bow) euler.set(left ? -.08 : -.22 + spread*.24, left ? -.09 : .22 + spread*.32, left ? .32 : -.38 + spread*.52);
      hand.quaternion.copy(vm.quaternion).multiply(q.setFromEuler(euler));
      if (!left) hand.geometry.setDrawRange(0,blade ? hand.geometry.userData.palmCount : Infinity);
      if (blade && !left) {
        // The fingers wrap across the handle, with the index at the front.
        // The blade and hand now share a single camera-space motion.
        model.updateWorldMatrix(true,false);
        hand.position.set(.001,-.016,.052).applyMatrix4(model.matrixWorld);
        model.getWorldQuaternion(hand.quaternion);
        hand.quaternion.multiply(q.setFromEuler(euler.set(-Math.PI/2,-2.73,0)));
      }
      if (blade && left) {
        const idle=Math.sin(time*1.65);
        hand.position.set(-.165-.019*swing,-.146-.018*swing+(vm.position.y+.116)*.25+.002*idle,-.365-.012*swing);
        hand.quaternion.setFromEuler(euler.set(-.048-.08*swing,-.91,-1.87+.06*swing,'YXZ'));
        hand.morphTargetInfluences[0]=.9-.09*swing+.02*idle;
      }
      if (left && toss.prop) {
        const t=time-toss.start;
        const swingThrough=ease(t,.046,.205), relax=ease(t,.22,.48);
        const weight=ease(t,0,.062)*(1-ease(t,.29,.52));
        target.set(-.17+.094*swingThrough-.09*relax,
          -.115+.12*swingThrough-.167*relax, -.274-.204*swingThrough+.155*relax);
        hand.position.lerp(target,weight);
        hand.quaternion.slerp(q.setFromEuler(euler.set(.48-swingThrough*1.02,-.39,-.73+swingThrough*.46,'XYZ')),weight);
        hand.morphTargetInfluences[0]=THREE.MathUtils.lerp(hand.morphTargetInfluences[0],ease(t,.095,.164)*(1-ease(t,.28,.48)),weight);
        toss.prop.position.copy(hand.position).add(offset.set(.025,.024,-.018));
        toss.prop.rotation.set(swingThrough*1.45,0,-.45+swingThrough*.5);
      }
      if (blade && !left) wrist.set(-.002,-.003,.11).applyMatrix4(model.matrixWorld);
      else wrist.set(side*.018,-.04,.065).multiply(vm.scale).applyQuaternion(hand.quaternion).add(hand.position);
      arm.position.set(side*.214,-.255,-.035);
      wrist.sub(arm.position);
      arm.scale.y = wrist.length();
      arm.quaternion.setFromUnitVectors(up,wrist.normalize());
    }
  }

  pose.finish = (id) => {
    const palette = {
      graphite:[0xe5e5e5,0x38465a,0x171e27],
      polar:[0xfffbf2,0xc2d5df,0x596579],
      ember:[0xff9381,0x672536,0x2e141a],
      grove:[0xb2dfa3,0x3b553e,0x182c25],
    }[id] || [0xe5e5e5,0x38465a,0x171e27];
    leather.color.set(palette[0]);
    clothMat.color.set(palette[1]);
    cuffMat.color.set(palette[2]);
  };
  return pose;
}
