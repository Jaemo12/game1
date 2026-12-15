// Keep each shot inside one open lane. A descending camera travels along
// the same segment used to check clearance, without cutting through corners.
const landmarks = {
  split:'Tram Island', bazaar:'Caravan Court', facility:'Gallery', foundry:'Turbine Hall',
  frost:'Bridge', coast:'Promenade', forest:'Lodge', sakura:'Garden',
};

// Exterior establishing shots stay above the wall line. The end points
// frame the tram, lighthouse, domes and ridge rather than a nearby doorway.
const aerial = {
  split:  [[-8,12,25],[3,8.8,21],[0,5.5,10.5]],
  coast:  [[28,15,11],[37,11,9],[59,8,-6]],
  frost:  [[6,17,17],[0,12,10],[-12,7,-14]],
  bazaar: [[-9,15,13],[-13,11,11],[-20,6,1]],
};

export function planTour(map, obstacles) {
  const landmark=map.callouts.find(c=>c.name===landmarks[map.id]);
  const locations=[landmark,...map.sites.map(s=>({...s,name:'Site '+s.name}))];
  const walls=obstacles.filter(c=>c.maxY>1.5 && c.minY<3.95);
  function clear(x,z,margin) {
    return Math.max(Math.abs(x),Math.abs(z)) < map.size/2-margin &&
      !walls.some(c=>x>c.minX-margin && x<c.maxX+margin && z>c.minZ-margin && z<c.maxZ+margin);
  }
  return locations.map((location,i)=>{
    if (i===0 && aerial[map.id]) return {name:location.name,flight:aerial[map.id]};
    let best;
    // Some callout coordinates lie inside a prop. Look for an open focus
    // close to the label before choosing the camera approach.
    for (const [ox,oz] of [[0,0],[2,0],[-2,0],[0,2],[0,-2],[2,2],[-2,2],[2,-2],[-2,-2]]) {
      const x=location.x+ox, z=location.z+oz;
      if (!clear(x,z,.35)) continue;
      for (let i=0;i<24;i++) {
        const dx=Math.cos(i*Math.PI/12), dz=Math.sin(i*Math.PI/12);
        let distance=0, width=0;
        for(let d=.5;d<=14;d+=.5) {
          if (!clear(x+dx*d,z+dz*d,.72)) break;
          distance=d;
          if(clear(x+dx*d,z+dz*d,2.3)) width+=.25;
        }
        const score=distance+width-1.25*Math.hypot(ox,oz);
        if (distance>=4 && (!best || score>best.score))
          best={name:location.name,x,z,dx,dz,distance,score};
      }
    }
    return best;
  }).filter(Boolean);
}

export function tourPose(shot,t) {
  const k=t*t*(3-2*t);
  if (shot.flight) {
    const [start,end,[lookX,lookY,lookZ]]=shot.flight;
    const [x,y,z]=start.map((v,i)=>v+(end[i]-v)*k);
    return {x,y,z,lookX,lookY,lookZ};
  }
  const d=shot.distance*(1-.37*k);
  return {x:shot.x+shot.dx*d,y:3.62-1.34*k,z:shot.z+shot.dz*d,
    lookX:shot.x+shot.dz*(k-.5)*1.7,lookZ:shot.z-shot.dx*(k-.5)*1.7};
}

export function makeTour({map,obstacles,camera,gunPass,actors,draw,reduced,allowed}) {
  const $=id=>document.getElementById(id);
  const dialog=$('tour'), open=$('openTour'), progress=$('tourProgress');
  let shots, index, elapsed, saved, dirty, lastDraw;
  function select(i) {
    index=(i+shots.length)%shots.length;
    elapsed=lastDraw=0;
    dirty=true;
    $('tourTitle').textContent=shots[index].name;
    $('tourLabel').textContent=map.name+'   /   0'+(index+1)+' of 0'+shots.length;
    progress.value=index;
  }
  function close() {
    if (!saved) return;
    camera.position.copy(saved.pos);
    camera.quaternion.copy(saved.rot);
    camera.fov=saved.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    gunPass.enabled=saved.gun;
    for(const [group,visible] of saved.actors) group.visible=visible;
    saved=null;
    document.body.classList.remove('touring');
    dialog.close();
    open.focus({preventScroll:true});
  }
  open.onclick=()=>{
    if (!allowed() || saved) return;
    shots ??= planTour(map,obstacles);
    if (!shots.length) return;
    saved={pos:camera.position.clone(),rot:camera.quaternion.clone(),fov:camera.fov,
      gun:gunPass.enabled,actors:actors().map(a=>[a.group,a.group.visible])};
    for(const [group] of saved.actors) group.visible=false;
    gunPass.enabled=false;
    select(0);
    progress.max=shots.length;
    document.body.classList.add('touring');
    dialog.showModal();
    $('exitTour').focus();
  };
  $('prevShot').onclick=()=>select(index-1);
  $('nextShot').onclick=()=>select(index+1);
  $('exitTour').onclick=close;
  dialog.oncancel=e=>{e.preventDefault();close();};
  dialog.onkeydown=e=>{
    if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
      e.preventDefault();
      select(index+(e.key==='ArrowLeft'?-1:1));
    }
  };
  return {
    close,
    get active(){return !!saved;},
    frame(dt) {
      if (!allowed()) return close();
      if (document.hidden || (reduced && !dirty)) return;
      if (!dirty) elapsed+=Math.min(dt,.12);
      if (elapsed>=4) {
        if(index+1===shots.length) return close();
        select(index+1);
      }
      if(!dirty && elapsed-lastDraw<1/30) return;
      const t=reduced ? .45 : elapsed/4;
      const p=tourPose(shots[index],t);
      camera.position.set(p.x,p.y,p.z);
      camera.lookAt(p.lookX,p.lookY ?? 1.38,p.lookZ);
      camera.fov=65-6*t;
      camera.updateProjectionMatrix();
      progress.value=index+(reduced?1:t);
      draw(dirty?0:elapsed-lastDraw);
      dirty=false;
      lastDraw=elapsed;
    },
    refresh(){dirty=true;},
  };
}
