// Small shared material maps for the rigged operators. No per-frame canvas work.
import * as THREE from 'three';
const cache = new Map();
function painted(key, draw) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  draw(g);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

// Linear greyscale mask, sampled on the original UVs so it follows the skin.
export function ripstop() {
  return painted('cloth', g => {
    g.fillStyle = '#aaa'; g.fillRect(0,0,256,256);
    // Local sequence keeps the pattern stable between matches.
    let state = 51;
    const random = () => (state = state * 16807 % 2147483647) / 2147483647;
    for (let i=0; i<185; i++) {
      g.fillStyle = ['#666','#888','#d4d4d4','#ededed'][i%4];
      const x = Math.floor(random()*64)*4, y = Math.floor(random()*64)*4;
      for (let j=0;j<3;j++) {
        const width = Math.floor(2+random()*6)*4;
        for (const dx of [-256,0]) for (const dy of [-256,0])
          g.fillRect(x+dx+j*4, y+dy+j*8, width, 8);
      }
    }
    g.fillStyle = '#0002';
    for (let i=0;i<256;i+=4) { g.fillRect(i,0,1,256); g.fillRect(0,i,256,1); }
  });
}

// Reuse the same tile for height and gloss on the padded gloves.
export function gloveGrain() {
  return painted('grain',g=>{
    g.fillStyle='#949494'; g.fillRect(0,0,256,256);
    let seed=79;
    for(let y=0;y<256;y+=4) for(let x=0;x<256;x+=4) {
      seed=seed*16807%2147483647;
      const h=176+seed%72;
      g.fillStyle='rgb('+h+','+h+','+h+')';
      const u=x+(y%8 ? 2 : 0);
      g.fillRect(u,y,3,3);
      if(u===254) g.fillRect(0,y,1,3);
    }
  });
}

export function carrierPanel(index) {
  const map = painted('panel'+index, g => {
    function rect(x,y,w,h,c) { g.fillStyle=c; g.fillRect(x,y,w,h); }
    rect(0,0,256,256,'#242933');
    rect(6,6,244,244,'#404852');
    g.strokeStyle='#889090'; g.lineWidth=1; g.setLineDash([4,3]);
    g.strokeRect(10,10,236,236);
    rect(22,19,212,86,'#1b2027');
    g.font='bold 72px monospace'; g.fillStyle='#dfe6df';
    g.fillText(String(index+1).padStart(2,'0'),118,88);
    g.setLineDash([]); g.lineWidth=7; g.strokeStyle='#c1cacc';
    for(let i=0;i<3;i++) {
      g.beginPath(); g.moveTo(37,49+i*16); g.lineTo(69,33+i*16); g.lineTo(101,49+i*16); g.stroke();
    }
    for (let i=0;i<4;i++) {
      const y=119+i*31;
      rect(18,y,220,24,'#191e24'); rect(18,y,220,18,'#58626b');
      rect(18,y,220,2,'#828b90');
      for(let x=38;x<238;x+=44) rect(x,y,4,19,'#2a3038');
    }
    for(let i=0;i<256;i+=3) rect(0,i,256,1,'#0002');
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
