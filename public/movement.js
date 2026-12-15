// Vertical cylinder against static map boxes. Split long frames so even
// diagonal movement can't skip a narrow stair tread or a thin wall.
const EPS = .0001, STEP = .55, GRAVITY = 24;
const clamp = (v,a,b) => Math.max(a,Math.min(v,b));

export function createMotor(boxes, radius=.35, standing=1.75) {
  const bins=new Map(), empty=[];
  const key=(x,z)=>Math.floor(x/4)*1024+Math.floor(z/4);
  for (const b of boxes) {
    for(let i=Math.floor((b.minX-radius)/4);i<=Math.floor((b.maxX+radius)/4);i++)
      for(let j=Math.floor((b.minZ-radius)/4);j<=Math.floor((b.maxZ+radius)/4);j++) {
        const k=i*1024+j;
        if (!bins.has(k)) bins.set(k,[]);
        bins.get(k).push(b);
      }
  }
  const nearby=p=>bins.get(key(p.x,p.z)) || empty;
  function overlaps(p,b) {
    const x=p.x-clamp(p.x,b.minX,b.maxX), z=p.z-clamp(p.z,b.minZ,b.maxZ);
    return x*x+z*z<radius*radius;
  }
  function hitBox(p,h=standing) {
    for(const b of nearby(p))
      if(p.y+h>b.minY && p.y<b.maxY && overlaps(p,b)) return b;
    return null;
  }
  function integrate(e,dt) {
    const {pos:p,vel:v}=e, h=e.height || standing;
    const ox=p.x, oz=p.z, oy=p.y, onFloor=e.grounded && v.y<=0;
    p.x+=v.x*dt; p.z+=v.z*dt;
    // Project out of walls along the closest face or rounded corner.
    // Preserve the tangent for glancing contacts and recheck tight corners.
    for(let i=0;i<4;i++) {
      const b=hitBox(p,h);
      if(!b) break;
      if(onFloor && b.maxY-oy<=STEP+EPS) {
        const old=p.y;
        p.y=b.maxY;
        if(!hitBox(p,h)) break;
        p.y=old;
      }
      e.lastBlock=b;
      const x=p.x-clamp(p.x,b.minX,b.maxX), z=p.z-clamp(p.z,b.minZ,b.maxZ);
      const d=Math.hypot(x,z);
      if(d<EPS) break;
      const nx=x/d, nz=z/d, into=Math.min(0,v.x*nx+v.z*nz);
      p.x+=nx*(radius-d+EPS); p.z+=nz*(radius-d+EPS);
      v.x-=nx*into; v.z-=nz*into;
    }
    if(e.lastBlock && hitBox(p,h)) {
      p.x=ox; p.z=oz; p.y=oy;
    }
    // Select the highest support, independent of collider order. Stick
    // to descending stairs, but leave a jump or a real drop airborne.
    let floor=0, ceiling=Infinity;
    for (const b of nearby(p)) {
      if(!overlaps(p,b)) continue;
      if(b.maxY<=p.y+EPS) floor=Math.max(floor,b.maxY);
      if(b.minY>=p.y+h-EPS) ceiling=Math.min(ceiling,b.minY);
    }
    v.y-=GRAVITY*(v.y<0?1.25:1)*dt;
    p.y+=v.y*dt;
    if(p.y+h>ceiling) {p.y=ceiling-h-EPS; v.y=Math.min(0,v.y);}
    e.grounded=v.y<=0 && (p.y<=floor || (onFloor && oy-floor<=STEP+EPS));
    if(e.grounded) {
      p.y=floor; v.y=0;
      if(onFloor && floor!==oy) e.stepRise=(e.stepRise || 0)+floor-oy;
    }
  }
  function moveBody(e,dt) {
    e.lastBlock=null;
    const n=Math.max(1,Math.ceil(dt*120));
    for(let i=0;i<n;i++) integrate(e,dt/n);
    return !!e.lastBlock;
  }
  // Sample a boot contact, not the whole player's collision cylinder.
  // A foot over a deep drop stays at ledge level instead of chasing the floor.
  function groundAt(x,z,y) {
    let floor = y<=STEP+EPS ? 0 : -Infinity;
    for (const b of bins.get(key(x,z)) || empty) {
      if (x<b.minX || x>b.maxX || z<b.minZ || z>b.maxZ) continue;
      if (b.maxY<=y+STEP+EPS && b.maxY>=y-STEP-EPS) floor=Math.max(floor,b.maxY);
    }
    return floor===-Infinity ? y : floor;
  }
  return {hitBox,moveBody,groundAt};
}

// Full left/right cycles per second. Match running footsteps without
// stretching a walk into a run when the player is barely moving.
export function cadence(speed,crouch=0) {
  const s=Math.max(0,speed);
  const upright=s<2.5 ? s/2.5 : s<7.2 ? 1+(s-2.5)*.135 : Math.min(2.18,s/4.4);
  const low=Math.min(1.65,s/2.22);
  return upright+(low-upright)*crouch;
}

export function approachGround(v,x,z,speed,dt) {
  // Reach a new heading quickly and shed lateral momentum on reversals.
  const targetX=x*speed, targetZ=z*speed;
  const dx=targetX-v.x, dz=targetZ-v.z;
  const braking=x*v.x+z*v.z<=0 || (v.x*v.x+v.z*v.z>speed*speed);
  const rate=braking?72:Math.max(38,speed*10);
  const k=Math.min(1,rate*dt/Math.max(.0001,Math.hypot(dx,dz)));
  v.x+=dx*k; v.z+=dz*k;
}

// The relay delivers 20 poses/sec. Smooth arrival jitter toward the expected
// interval, and sample stance on the same clock as position and yaw.
export function queuePose(e,now,x,y,z,yaw,crouch,slide,reset=false,grounded=true) {
  const q=e.buf, prev=q[q.length-1];
  const gap=prev ? now-prev.arrival : Infinity;
  let t=now;
  if(reset || !prev || gap>.3 || Math.hypot(x-prev.x,y-prev.y,z-prev.z)>5) {
    q.length=0;
    e.jitter=0; e.delay=.064;
    e.pos.set(x,y,z); e.yaw=yaw; e.vel.set(0,0,0);
    e.crouching=!!crouch; e.sliding=!!slide; e.grounded=grounded;
  } else {
    e.jitter+=(Math.abs(gap-.05)-e.jitter)*.16;
    t=prev.t+clamp(.05+(now-prev.t-.05)*.28,.016,.12);
  }
  q.push({t,arrival:now,x,y,z,yaw,grounded,crouch:!!crouch,slide:!!slide});
  if(q.length>12) q.shift();
}

export function samplePose(e,now,dt) {
  const q=e.buf;
  if (!q.length) return;
  const desired=.064+Math.min(.044,e.jitter*1.6);
  e.delay+=clamp(desired-e.delay,-dt*.06,dt*.18);
  const at=now-e.delay;
  while(q.length>1 && q[1].t<=at) q.shift();
  const a=q[0], b=q[1] || a;
  const k=clamp((at-a.t)/Math.max(.001,b.t-a.t),0,1);
  const x=a.x+(b.x-a.x)*k, z=a.z+(b.z-a.z)*k;
  if(dt>0) {
    e.vel.y=(a.y+(b.y-a.y)*k-e.pos.y)/dt;
    e.vel.x=(x-e.pos.x)/dt;
    e.vel.z=(z-e.pos.z)/dt;
  }
  e.pos.set(x,a.y+(b.y-a.y)*k,z);
  const delta=b.yaw-a.yaw;
  e.yaw=a.yaw+Math.atan2(Math.sin(delta),Math.cos(delta))*k;
  const posture=k<.5?a:b;
  e.grounded=posture.grounded; e.crouching=posture.crouch; e.sliding=posture.slide;
}
