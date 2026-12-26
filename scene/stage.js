import * as T from 'three'

const floorVert = /* glsl */ `
 varying vec3 ground;
 varying vec4 mirrorUV;
 uniform mat4 reflected;
 void main(){
   vec4 world=modelMatrix*vec4(position,1.);
   mirrorUV=reflected*world;
   ground=world.xyz;
   gl_Position=projectionMatrix*viewMatrix*world;
 }
`
const floorFrag = /* glsl */ `
 varying vec3 ground;
 varying vec4 mirrorUV;
 uniform sampler2D mirrorMap;
 uniform sampler2D surface;
 uniform vec3 tint;
 uniform float focus;
 uniform float reflectivity;
 float soft(float x){return exp(-x*x);}
 float ellipse(vec2 p,vec2 scale){return exp(-dot(p/scale,p/scale));}
 void main(){
   vec2 p=ground.xz;
   float dist=length(p);
   vec2 uv=mirrorUV.xy/mirrorUV.w*.5+.5;
   vec3 grain=texture2D(surface,p*.16).rgb-.5;
   vec3 micro=texture2D(surface,p*1.4).rgb-.5;
   vec3 smoothNoise=texture2D(surface,p*.014).rgb-.5;
   vec2 warp=(grain.rg+.4*micro.rg+.2*smoothNoise.rg)*vec2(.009,.026);
   vec3 refl=vec3(0.);
   if(reflectivity>0.){
     vec2 st=uv+warp;
     vec2 dx=vec2(.006,0.),dy=vec2(0.,.021);
     refl=texture2D(mirrorMap,st).rgb*.25;
     refl+=(texture2D(mirrorMap,st+dx).rgb+texture2D(mirrorMap,st-dx).rgb)*.125;
     refl+=(texture2D(mirrorMap,st+dy).rgb+texture2D(mirrorMap,st-dy).rgb)*.15;
     refl+=(texture2D(mirrorMap,st+2.*dy).rgb+texture2D(mirrorMap,st-2.*dy).rgb)*.1;
   }
   float grazing=1.-max(0.,normalize(cameraPosition-ground).y);
   vec2 key=p+vec2(.28,1.6);
   float light=ellipse(key,vec2(4.8,5.3))*.65+.38*ellipse(key,vec2(9.,8.));
   float spec=.55*ellipse(key,vec2(1.6,7.))+.25*ellipse(key+vec2(0.,3.),vec2(3.5,1.35));
   vec3 amber=mix(vec3(1.,.57,.235),vec3(.94,.78,.55),min(1.,light));
   vec3 base=mix(amber,tint,focus*.34)*(.022+light*.46+spec*.19);
   base*=1.-.71*smoothstep(5.,12.15,dist);
   base*=1.+grain.x*.10+micro.r*.12+.15*smoothNoise.b;
   float ao=1.-.85*ellipse(p,vec2(.47,.225));
   float feet=1.-.91*ellipse(vec2(abs(p.x)-.14,p.y+.025),vec2(.108,.225));
   float shadowCast=soft((p.x-.13*p.y)/(.21+.10*max(p.y,0.)))*smoothstep(-.02,.28,p.y)*(1.-smoothstep(.45,3.9,p.y));
   float leg=soft((abs(p.x-.13*p.y)-.133)/(.082+.135*max(p.y,0.)))*smoothstep(-.12,.13,p.y)*(1.-smoothstep(.32,1.6,p.y));
   float reflection=reflectivity*pow(grazing,1.3)*(.22+.33*smoothstep(4.,11.8,dist));
   vec3 col=(base+refl*reflection)*(1.-.64*max(shadowCast,leg))*ao*feet;
   float border=soft((dist-11.82)*6.3)*.42+soft((dist-11.8)*47.)*1.1;
   col+=border*vec3(1.,.53,.19);
   col*=1.-.12*soft((dist-5.2)*60.)-.21*soft((dist-11.46)*70.);
   gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
 }
`

function randomSurface() {
  const size = 512,
    data = new Uint8Array(size * size * 4)
  let seed = 716
  for (let i = 0; i < data.length; i++) data[i] = (seed = (seed * 16807) % 2147483647) % 256
  const t = new T.DataTexture(data, size, size)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
export function stage(scene) {
  const mirror = new T.WebGLRenderTarget(480, 288, { depthBuffer: true })
  const eye = new T.PerspectiveCamera()
  const uniforms = {
    mirrorMap: { value: mirror.texture },
    reflected: { value: new T.Matrix4() },
    surface: { value: randomSurface() },
    tint: { value: new T.Color('#ffba79') },
    focus: { value: 0 },
    reflectivity: { value: 0 },
  }
  const floor = new T.Mesh(
    new T.CircleGeometry(12.35, 128),
    new T.ShaderMaterial({
      vertexShader: floorVert,
      fragmentShader: floorFrag,
      uniforms,
    })
  )
  floor.rotation.x = -Math.PI / 2
  scene.add(floor)
  // The under-camera only sees the wall and the actor, never the reflective material.
  const flip = new T.Matrix4().makeScale(1, -1, 1)
  eye.layers.set(1)
  let last = -1
  function reflect(renderer, camera, time, landing, focus, tint, force) {
    uniforms.focus.value = focus
    uniforms.tint.value.copy(tint)
    uniforms.reflectivity.value = T.MathUtils.smoothstep(landing, 0.43, 0.86)
    if (uniforms.reflectivity.value === 0 || (!force && time - last < 0.045)) return
    last = time
    camera.updateMatrixWorld()
    eye.matrix.copy(flip).multiply(camera.matrixWorld).multiply(flip)
    eye.matrix.decompose(eye.position, eye.quaternion, eye.scale)
    eye.projectionMatrix.copy(camera.projectionMatrix)
    eye.updateMatrixWorld()
    uniforms.reflected.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
    renderer.setRenderTarget(mirror)
    renderer.render(scene, eye)
    renderer.setRenderTarget(null)
  }
  // The key grazes the shoulders from above and the opposite side catches the active screen colour.
  const key = new T.DirectionalLight('#ffc589', 6.1)
  key.position.set(-2.6, 3.7, -4.6)
  const edge = new T.DirectionalLight('#ffe3c4', 3.8)
  edge.position.set(3.6, 2.4, -3.9)
  const back = new T.DirectionalLight('#ffdfbc', 0.63)
  back.position.set(-2, 2, 3.1)
  const fill = new T.HemisphereLight('#e4ecff', '#a56543', 0.67)
  scene.add(key, edge, back, fill)
  for (const light of [key, edge, back, fill]) light.layers.enable(1)
  const rim = new T.Color('#d6e6ff')

  const count = 440
  const positions = [],
    weights = []
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996,
      d = 1.4 + Math.sqrt(i / count) * 8.8
    positions.push(d * Math.cos(a), 0.12 + (((i * 107) % 479) / 479) * 8.6, d * Math.sin(a))
    weights.push(0.25 + (0.75 * ((i * 37) % 61)) / 61)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('weight', new T.Float32BufferAttribute(weights, 1))
  const dust = new T.Points(
    geo,
    new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      uniforms: { time: { value: 0 }, visibility: { value: 0 }, color: { value: new T.Color('#ffd2a3') } },
      vertexShader: `
      attribute float weight;
      uniform float time;
      varying float fade;
      void main(){
        vec3 p=position;
        p.x+=.19*sin(time*.27+position.z);
        p.y+=.17*sin(time*.35+position.x);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        fade=weight*(.5+.45*sin(position.y*13.+time*weight))*smoothstep(1.,3.,-mv.z);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(24.*weight/max(.5,-mv.z),1.5,5.);
      }`,
      fragmentShader: `
      varying float fade;uniform float visibility;uniform vec3 color;
      void main(){
       float d=length(gl_PointCoord-.5);
       gl_FragColor=vec4(color,(1.-smoothstep(.0,.48,d))*fade*visibility);
      }`,
    })
  )
  scene.add(dust)
  function illuminate(t, landing, focus, tint) {
    edge.color.copy(rim).lerp(tint, focus * 0.85)
    edge.intensity = 4.2 + focus * 4
    key.intensity = 6.5 + focus * 1.5
    dust.material.uniforms.time.value = t
    dust.material.uniforms.visibility.value = landing * (0.5 + focus * 0.22)
    dust.material.uniforms.color.value.copy(rim).lerp(tint, focus * 0.5)
  }
  return { reflect, illuminate }
}
