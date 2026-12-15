import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ripstop } from './operator-fabric.js';

// Camera-space costume. All anchors are in the game's viewmodel coordinates.
// Each glove is a single mesh, with the sleeve following its wrist independently.
function glove(side, material, relaxed = false) {
  const parts = [];
  function pad(x,y,z,w,h,d,r,color,tilt=0,roll=0) {
    const geo = new RoundedBoxGeometry(w,h,d,1,r);
    geo.rotateX(tilt); geo.rotateZ(side*roll); geo.translate(side*x,y,z);
    const c = new THREE.Color(color), rgb = [];
    for (let i=0; i<geo.attributes.position.count; i++) rgb.push(c.r,c.g,c.b);
    geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    parts.push(geo);
  }
  const leather = 0x41454b, rubber = 0x171e27, fabric = 0x59616b;
  pad(.022,0,.002,.068,.106,.096,.029,leather);
  pad(.017,-.019,.049,.085,.087,.062,.026,leather,.3);
  pad(.052,.001,.01,.019,.078,.067,.009,fabric);
  // Four curled fingers, with individual articulated-looking seams and knuckle guards.
  for (let i=0;i<4;i++) {
    const y=.038-i*.025, z=-.041+(i===3?.012:0);
    if (relaxed) {
      const len = [.079,.085,.076,.064][i];
      pad(.022,y,z-len*.31,.028,.023,len,.011,leather,.1-i*.09);
      pad(.007,y,z-len*.77,.026,.021,.037,.01,rubber,.07);
      pad(.036,y,z+.01,.022,.022,.035,.009,fabric);
      continue;
    }
    pad(.009,y,z,.08-i*.004,.024,.035,.011,leather);
    pad(-.028,y,z+.017,.028,.023,.043,.011,rubber,.07);
    pad(.044,y,z+.017,.023,.021,.036,.009,rubber);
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
  pad(-.014,.027,.032,.038,.067,.04,.016,fabric,-.62,-.45);
  pad(-.029,.044,.005,.032,.031,.057,.014,leather,.24);
  pad(.018,-.04,.071,.099,.084,.042,.015,rubber,.44);
  pad(.066,-.036,.071,.012,.05,.032,.005,0x69767b,.44);
  const geometry = mergeGeometries(parts);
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
  const leather = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.65});
  leather.color.setScalar(.78);
  const clothMat = new THREE.MeshStandardMaterial({map:cloth,color:0x38465a,roughness:.86});
  const cuffMat = new THREE.MeshStandardMaterial({color:0x171e27,roughness:.62});
  const trim = new THREE.MeshStandardMaterial({color:0x539da8,roughness:.47,metalness:.32});
  const root = new THREE.Group();
  root.name = 'View hands';
  scene.add(root);

  const bladeAnchors = new WeakMap();
  function bladeAnchor(model) {
    if (!bladeAnchors.has(model)) {
      const bone = model.getObjectByName('knife');
      if (!bone) return null;
      const anchor = new THREE.Object3D();
      anchor.position.fromArray(grip.knife);
      vm.add(anchor);
      bone.attach(anchor);
      bladeAnchors.set(model, anchor);
    }
    return bladeAnchors.get(model);
  }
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
      euler.set(blade ? -.48 : -.18, side*.23, left ? (short ? -.45 : -.95)+reach*.76 : .12);
      const spread = bow ? (left ? 0 : bow.open) : left ? (blade ? 1 : .68*(ease(progress,.02,.13)-ease(progress,.14,.24)+ease(progress,.69,.77)-ease(progress,.79,.93))) : 0;
      hand.morphTargetInfluences[0] = spread;
      if (bow) euler.set(left ? -.08 : -.22 + spread*.24, left ? -.09 : .22 + spread*.32, left ? .32 : -.38 + spread*.52);
      hand.quaternion.copy(vm.quaternion).multiply(q.setFromEuler(euler));
      if (blade && !left && model.userData.anim) {
        const anchor = bladeAnchor(model);
        if (anchor) {
          anchor.getWorldPosition(hand.position);
          anchor.getWorldQuaternion(hand.quaternion);
          hand.quaternion.multiply(q.setFromEuler(euler));
        }
      }
      if (blade && left) {
        // The free hand balances the motion rather than crossing the view with the blade.
        hand.position.set(-.155-.037*swing, -.156-.025*swing + (vm.position.y+.16)*.26, -.302);
        hand.quaternion.setFromEuler(euler.set(-.28,-.68,-1.24));
      }
      if (left && toss.prop) {
        const t=time-toss.start;
        const swingThrough=ease(t,.046,.205), relax=ease(t,.22,.48);
        const weight=ease(t,0,.062)*(1-ease(t,.29,.52));
        target.set(-.17+.094*swingThrough-.09*relax,
          -.115+.12*swingThrough-.167*relax, -.274-.204*swingThrough+.155*relax);
        hand.position.lerp(target,weight);
        hand.quaternion.slerp(q.setFromEuler(euler.set(.48-swingThrough*1.02,-.39,-.73+swingThrough*.46)),weight);
        hand.morphTargetInfluences[0]=ease(t,.095,.164)*(1-ease(t,.28,.48));
        toss.prop.position.copy(hand.position).add(offset.set(.025,.024,-.018));
        toss.prop.rotation.set(swingThrough*1.45,0,-.45+swingThrough*.5);
      }
      wrist.set(side*.018,-.04,.065).multiply(vm.scale).applyQuaternion(hand.quaternion).add(hand.position);
      arm.position.set(side*.214,-.255,-.035);
      wrist.sub(arm.position);
      arm.scale.y = wrist.length();
      arm.quaternion.setFromUnitVectors(up,wrist.normalize());
    }
  }
  pose.bindBlade = bladeAnchor;
  return pose;
}
