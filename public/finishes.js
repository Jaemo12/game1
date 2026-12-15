import * as T from 'three';

// Palette endpoints, foil inlay and pattern. All materials share the selection.
export const FINISHES = [
  ['aurora', 'Aurora', 0x3421bd, 0x13efcb, 0xb8fbff, 1],
  ['ember', 'Solar Flare', 0xb41423, 0xff8b15, 0xffec93, 2],
  ['pearl', 'Moonstone', 0x8dcafa, 0xffdef6, 0xffffff, 3],
  ['royal', 'Royal Flush', 0x270d58, 0xa524a3, 0xffcf63, 2],
  ['jade', 'Jade Vein', 0x014744, 0x3bec8f, 0xffde81, 3],
  ['rose', 'Rose Chrome', 0xe52372, 0xfcb9a0, 0xffebe8, 1],
  ['cobalt', 'Blue Circuit', 0x061959, 0x246df5, 0x69ffff, 2],
  ['obsidian', 'Black Opal', 0x160d2a, 0x505da0, 0xff71da, 3],
].map(([id,name,panel,edge,c,pattern]) => ({id,name,panel,edge,c,pattern}));

export const shimmer = {value:0};
const uniforms = {
  shimmer,
  foilMode: {value:0}, foilBase: {value:new T.Color()},
  foilEdge: {value:new T.Color()}, foilLine: {value:new T.Color()},
};
export function selectFinish(skin) {
  uniforms.foilMode.value = skin.pattern || 0;
  if (!skin.pattern) return;
  uniforms.foilBase.value.set(skin.panel);
  uniforms.foilEdge.value.set(skin.edge);
  uniforms.foilLine.value.set(skin.c);
}

// Use object space so the pattern sticks to moving parts and crosses UV seams.
// Keep the original material shader (including the Tactical grain and maps).
const coated = new WeakSet();
export function coat(material, baked = false) {
  if (coated.has(material)) return;
  coated.add(material);
  const original = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-foil-' + baked;
  material.onBeforeCompile = function(shader, renderer) {
    original.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying vec3 foilPos;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nfoilPos = position;');
    shader.fragmentShader = `
      varying vec3 foilPos;
      uniform vec3 foilBase, foilEdge, foilLine;
      uniform float foilMode, shimmer;
    ` + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      if (foilMode > 0.5) {
        float angle = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
        float t = dot(foilPos, vec3(6., 9., 5.));
        float y = foilPos.y * 31.;
        float wave = sin(t * 2. + sin(y));
        float band = t + .24 * angle;
        if (foilMode > 2.5) band += .34 * wave + .08 * sin(4. * y + t);
        else if (foilMode > 1.5) band = t * 1.8 + .65 * abs(sin(y * .45));
        else band += .15 * sin(y + t);
        float aa = clamp(fwidth(band), .002, .25);
        float d = abs(fract(band) - .5);
        float line = (1. - smoothstep(.022 - aa, .022 + aa, d)) * (1. - smoothstep(.045,.18,aa));
        float mixTone = .5 + .47 * sin(4. * band + angle * 3. + (foilMode < 1.5 ? .6*sin(shimmer) : 0.));
        if (foilMode > 1.5 && foilMode < 2.5) mixTone = smoothstep(.34,.67,mixTone);
        vec3 lacquer = mix(foilBase, foilEdge, mixTone);
        lacquer = mix(lacquer, foilLine, max(line, angle * angle * .5));
        float coverage = ${baked ? 'smoothstep(.008,.09,level)' : '1.'};
        diffuseColor.rgb = mix(diffuseColor.rgb, lacquer, coverage);
        roughnessFactor = mix(roughnessFactor, .23 - .09 * line, coverage);
        metalnessFactor = mix(metalnessFactor, .68 + .21 * line, coverage);
        totalEmissiveRadiance += coverage * (.095 * lacquer + .19 * line * foilLine);
      }
    `);
  };
  material.needsUpdate = true;
}
