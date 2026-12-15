// Two seconds of the local player's screen, without DOM overlays. A single
// GPU atlas avoids readPixels, video encoders and per-frame JS image copies.
export function matchReplay(renderer) {
  const gl = renderer.getContext();
  const count = 25, interval = 1/12;
  const width = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) >= 2560 ? 512 : 384;
  const height = width*9/16;
  const times = new Float64Array(count);
  let fb, storage, cursor=0, filled=0, last=-1, start=-1, first=0, playIndex=0, span=0;
  let failed=false;
  function reset() {
    start=last=-1;
    cursor=filled=0;
    document.body.classList.remove('inReplay');
  }
  renderer.domElement.addEventListener('webglcontextlost',()=>{
    fb=storage=null;
    reset();
  });
  function allocate() {
    fb=gl.createFramebuffer();
    storage=gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER,storage);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.RGBA8,width*5,height*5);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,fb);
    gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,storage);
    failed=gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE;
    gl.bindRenderbuffer(gl.RENDERBUFFER,null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
    if(failed){ gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(storage); fb=storage=null; }
  }
  // Called only at the screen boundary, where Three has returned to the
  // default framebuffer. Restore the binding before the next render pass.
  function record(t) {
    if(failed || start>=0 || t-last<interval-.001 || gl.isContextLost()) return;
    if(!fb) allocate();
    if(failed) return;
    const x=cursor%5*width,y=Math.floor(cursor/5)*height;
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,fb);
    gl.blitFramebuffer(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,x,y,x+width,y+height,gl.COLOR_BUFFER_BIT,gl.LINEAR);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
    times[cursor]=last=t;
    cursor=(cursor+1)%count;
    filled=Math.min(filled+1,count);
  }
  function begin(t) {
    if(!fb || filled<6 || t-last>.35) return;
    first=(cursor+count-filled)%count;
    while(last-times[first]>2.01) first=(first+1)%count;
    span=last-times[first];
    if(span<.42) return;
    playIndex=first;
    start=t;
    document.body.classList.add('inReplay');
  }
  function draw(t) {
    if(start<0) return false;
    const dt=t-start;
    if(dt>span+.22) { reset();return false; }
    const target=times[first]+dt;
    while((playIndex+1)%count!==cursor && times[(playIndex+1)%count]<=target) playIndex=(playIndex+1)%count;
    const x=playIndex%5*width,y=Math.floor(playIndex/5)*height;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,fb);
    gl.blitFramebuffer(x,y,x+width,y+height,0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.COLOR_BUFFER_BIT,gl.LINEAR);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
    document.getElementById('replayLine').style.transform='scaleX('+Math.min(1,dt/span)+')';
    return true;
  }
  return {record,begin,draw,reset,get active(){return start>=0;}};
}
