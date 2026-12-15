// Seconds per breath and gesture, lateral weight, gaze yaw, nod, head tilt.
// Keep the same signature at different frame rates and fade it out in motion.
export const signatures = {
  kaze:   [4.2, 6.3, -.016, -.26, -.035,  .028], // look over left shoulder
  mango:  [3.7, 5.8,  .024,  .04, -.155,  .014], // settle into vest
  glitch: [3.1, 4.6, -.012,  .21, -.135, -.092], // quick downward check
  nyx:    [4.5, 7.2,  .032,  .29,  .028,  .085], // tilt and scan
  gull:   [3.9, 6.8, -.026, -.18,  .072, -.024], // chin up
  oni:    [5.1, 7.5,  .009, -.05, -.19,   .01 ], // slow bow
  fox:    [2.9, 4.1,  .022, -.25,  .055, -.105], // double glance
};

export function idlePose(id,t,weight,out) {
  const [period,cycle,bias,yaw,nod,tilt]=signatures[id] || signatures.kaze;
  const a=t*Math.PI*2/cycle;
  const breath=Math.sin(t*Math.PI*2/period);
  const check=Math.max(0,Math.cos(a))**3;
  const returnLook=id==='fox' || id==='kaze' ? Math.max(0,Math.cos(a-1.45))**6 : 0;
  out.shift=weight*bias*(.48+.65*Math.sin(a));
  out.rise=weight*(.0055*breath+.002*Math.sin(2*a));
  out.pitch=weight*(nod*check+.017*breath);
  out.yaw=weight*yaw*(check-.52*returnLook);
  out.roll=weight*tilt*(check+.28*Math.sin(a));
  return out;
}

// Exact critically damped response. Retain velocity across a mid-blend reversal.
export function settle(state,target,rate,dt) {
  const delta=state.value-target, c=state.velocity+rate*delta, decay=Math.exp(-rate*dt);
  state.value=target+(delta+c*dt)*decay;
  state.velocity=(state.velocity-c*rate*dt)*decay;
  return state.value;
}
