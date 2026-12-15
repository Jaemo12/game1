import * as T from 'three';

// Render on demand for selections, dragging and brief operator poses. Reuse the game's context and materials, with no
// second render loop or copies of the skinned geometry.
export function createShowcase(renderer, canvas) {
  const {width, height} = canvas;
  const ctx = canvas.getContext('2d');
  const studio = new T.Scene();
  const camera = new T.OrthographicCamera(-1,1,1,-1,.01,20);
  camera.position.z = 5;
  const rim = new T.DirectionalLight(0xc4e7ff, 2.6);
  rim.position.set(-1,2,-1);
  const key = new T.DirectionalLight(0xfff3e9, 2.1);
  key.position.set(2,3,4);
  const pivot = new T.Group();
  studio.add(rim,key,pivot,new T.HemisphereLight(0xffffff,0x9ba6cd,1.1));
  let target;
  const frame = ctx.createImageData(width,height);
  const pixels = new Uint8Array(frame.data.buffer);
  return function show(model, environment, reverse, angle = 0, portrait = false) {
    target ??= new T.WebGLRenderTarget(width,height,{colorSpace:T.SRGBColorSpace,samples:2});
    studio.environment = environment;
    const {parent, visible} = model;
    const index = parent?.children.indexOf(model);
    const old = renderer.getRenderTarget();
    const alpha = renderer.getClearAlpha();
    try {
      pivot.add(model);
      model.visible = true;
      if (portrait) pivot.rotation.set(.035, (reverse ? .36 : Math.PI+.36) + angle, 0);
      else pivot.rotation.set(.16, (reverse ? -1.25 : 1.28) + angle, reverse ? -.09 : .09, 'ZXY');
      pivot.updateMatrixWorld(true);
      const box = portrait ? new T.Box3(new T.Vector3(-.7,.77,-1),new T.Vector3(.7,1.88,1))
        : new T.Box3().setFromObject(model,true);
      const size = box.getSize(new T.Vector3());
      box.getCenter(camera.position);
      camera.position.z += 5;
      const aspect = width / height;
      const h = .57 * Math.max(size.x/aspect,size.y,.001);
      camera.top = h; camera.bottom = -h;
      camera.left = -h*aspect; camera.right = h*aspect;
      camera.updateProjectionMatrix();
      renderer.setRenderTarget(target);
      renderer.setClearAlpha(0);
      renderer.clear();
      renderer.render(studio,camera);
      renderer.readRenderTargetPixels(target,0,0,width,height,pixels);
      ctx.putImageData(frame,0,0);
    } finally {
      renderer.setRenderTarget(old);
      renderer.setClearAlpha(alpha);
      model.visible = visible;
      if (parent) {
        parent.add(model);
        parent.children.splice(index,0,parent.children.pop());
      } else pivot.remove(model);
      model.updateMatrixWorld(true);
    }
  };
}
