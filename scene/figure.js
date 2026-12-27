import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const { sin, cos } = Math
const { clamp } = T.MathUtils

// Hair and make-up carry the painted colour of the curved surface in COLOR_0.
// Shading moves with the camera, while the ink strokes stay attached to the cut.
const painted = new Set(['Silk skin', 'Porcelain', 'Rose', 'Contour', 'Parchment',
  'Wine iris', 'Wine line', 'Liner', 'Eyelid', 'Pinlight',
  'Ink fringe', 'Ink fall', 'Ink strands'])

const fibreLight = /* glsl */ `
  vec3 V = normalize(vViewPosition);
  float facing = saturate(dot(normal, V));
  float rim = pow(1. - facing, 3.3);
  float f = vLock.x * 173. + 1.17*sin(vLock.y*9.4+vLock.x*11.);
  float tiny = (.55*sin(f*2.13)+.72*sin(f*1.41+.26)+.31*sin(f*.9));
  tiny *= 1.-smoothstep(.81,3.1,fwidth(f));
  float ribbon = .72*cos(vLock.x*43.42+.76*sin(vLock.y*9.8))+.23*sin(f*.21);
  vec3 base = diffuseColor.rgb * (.99 + .092*tiny+.04*ribbon);
  vec3 reflected = reflect(-V, normal);
  float hairLight = dot(reflected,normalize(vec3(.17,.79,.46)));
  float shine = exp(-73.*pow2(hairLight-.80+.031*ribbon));
  vec3 edge = mix(vec3(.128,.073,.103),vec3(.136,.153,.265),smoothstep(-.42,.53,normal.x));
  outgoingLight = base + (.52+.4*ribbon+.12*tiny)*vec3(.013,.009,.022)*shine;
  outgoingLight += (.117 + .5*smoothstep(.0,.41,normal.y))*rim*edge;
  outgoingLight += base * .22 * smoothstep(.37, .92, reflected.y);
`

function finish(material, env) {
  const name = material.name
  const pigment = painted.has(name)
  const fibre = name === 'Ink fringe' || name === 'Ink fall'
  const flesh = name === 'Silk skin' || name === 'Porcelain'
  const fabric = ['Crepe', 'Charmeuse', 'Welt'].includes(name)
  const woven = name === 'Crepe' || name === 'Charmeuse'
  const silver = ['Rhodium', 'Silver', 'Moonstone'].includes(name)
  const skin = ['Skin', 'Nail'].includes(name)
  material.envMap = env
  material.envMapIntensity = silver ? 1.34 : skin || pigment ? .31 : .4
  if (fabric && material.isMeshPhysicalMaterial) {
    material.sheen = name === 'Charmeuse' ? .53 : .37
    material.sheenColor.set(name === 'Charmeuse' ? 0x877399 : 0x64527c)
    material.specularColor.set(name === 'Charmeuse' ? 0xd5c1ff : 0xd9c6f3)
    material.sheenRoughness = .57
    material.roughness = name === 'Charmeuse' ? .353 : .489
  } else if (silver) {
    material.emissive.set(name === 'Moonstone' ? 0x82b3e7 : 0x383441)
    material.roughness = name === 'Silver' ? .165 : .245
  }
  const response = fibre ? fibreLight : flesh ? /* glsl */ `
    vec3 look = normalize(vViewPosition);
    float edge = 1. - saturate(dot(normal, look));
    float key = dot(normal, normalize(vec3(-.43,.61,.68)));
    vec3 contour = mix(vec3(.83,.738,.772),vec3(1.02,1.,.99), smoothstep(-.65,.76,key));
    vec3 blush = mix(vec3(.83,.61,.66),vec3(1.),1.-pow(edge,2.45));
    outgoingLight = diffuseColor.rgb * contour * blush;
    outgoingLight += vec3(.039,.024,.061) * smoothstep(.6,.89,edge);
  ` : pigment ? 'outgoingLight = diffuseColor.rgb;' : /* glsl */ `
    #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
      outgoingLight *= mix(vec3(${skin ? '.95' : '.55'}), vec3(1.), vColor.rgb);
    #endif
    vec3 lift = max(outgoingLight - .45, vec3(0.));
    outgoingLight = min(vec3(.45), outgoingLight) + lift / (1. + 1.71 * lift);
  `
  material.customProgramCacheKey = () => 'muse-' + (fibre ? 'hair' : flesh ? 'flesh' : pigment ? 'ink' : skin ? 'skin' : woven ? 'woven' : fabric ? 'trim' : 'studio')
  material.onBeforeCompile = shader => {
    if (fibre || woven) {
      shader.vertexShader = 'varying vec2 vLock;\n' +
        shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vLock = uv;')
      shader.fragmentShader = 'varying vec2 vLock;\n' + shader.fragmentShader
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      ${woven ? `
        float thread = dot(vLock, vec2(2391.33, 347.39));
        float visibility = 1. - smoothstep(.64, 3.1, fwidth(thread));
        outgoingLight *= 1. + visibility * .026 * sin(thread + .38*sin(vLock.y*93.));
      ` : ''}
      ${fabric ? `
        vec3 viewRay = normalize(vViewPosition);
        vec3 reflectDir = reflect(-viewRay, normal);
        float glancing = 1. - saturate(dot(normal,viewRay));
        vec3 border = mix(vec3(.34,.167,.197),vec3(.19,.19,.42),smoothstep(-.42,.57,normal.x));
        float ribbon = exp(-35.*pow2(abs(reflectDir.x)-.83))*(.44+.56*smoothstep(-.8,0.,reflectDir.z));
        outgoingLight *= vec3(.738,.662,.808);
        outgoingLight += pow(glancing,2.45) * border * .78 + .091 * ribbon * border;
      ` : ''}
      ${response}
      #include <opaque_fragment>
    `)
  }
}

function rig(root, env) {
  const joints = {}, lids = []
  root.traverse(o => {
    o.layers.enable(1)
    o.layers.enable(2)
    if (o.isBone) joints[o.name] = o
    if (!o.isMesh) return
    if (o.morphTargetDictionary?.Blink !== undefined) lids.push(o)
    finish(o.material, env)
    // The actor is always in frame. Avoid recomputing animated bounds for
    // every primitive in both the floor reflection and the main view.
    o.frustumCulled = false
  })
  return { root, joints, lids }
}

export function createFigure(renderer) {
  const person = new T.Group()
  person.rotation.y = Math.PI
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const studio = new RoomEnvironment()
  const pmrem = new T.PMREMGenerator(renderer)
  const env = pmrem.fromScene(studio, .035, .1, 60, { size: 128 }).texture
  pmrem.dispose()
  studio.dispose()
  let hall, close, loading
  const load = async name => {
    const { scene } = await loader.loadAsync(import.meta.env.BASE_URL + 'models/' + name + '.glb')
    const model = rig(scene, env)
    person.add(scene)
    return model
  }
  const ready = load('muse-hall').catch(() => {
    // A single full-resolution rig can serve both cameras if the small file fails.
    loading = load('muse')
    return loading
  }).then(model => {
    hall = model
  })
  // Only request the full geometry when someone inspects the portrait.
  function inspect() {
    if (!loading) loading = load('muse').then(model => {
      close = model
      model.root.visible = false
    }).catch(error => {
      loading = null
      console.warn('Muse 近景模型加载失败，保留展厅模型。', error)
    })
    return loading
  }

  function pose(t, yaw, focus, portrait) {
    if (!hall) return
    const useClose = !!close && portrait > .32
    const { joints: b, lids } = useClose ? close : hall
    const phase = t % 13
    const blinkAt = (at) => T.MathUtils.smoothstep(phase, at - .105, at) *
        (1 - T.MathUtils.smoothstep(phase, at + .026, at + .184))
    const blink = blinkAt(4.82) + blinkAt(8.27) + blinkAt(12.51)
    for (const lid of lids) lid.morphTargetInfluences[lid.morphTargetDictionary.Blink] = blink
    hall.root.visible = !useClose
    if (close) close.root.visible = !!useClose
    const breath = sin(t * 1.53 + .14 * sin(t * .41))
    const turn = clamp(yaw, -1, 1) * (1 - portrait)
    const gaze = .023 * sin(.86 * t) - turn * .164
    const breeze = .016 * sin(t * .73) + .009 * sin(t * 1.17) - turn * .028
    b.Spine.rotation.set(-.006 * breath, .013 * sin(.6 * t) - turn * .048, .007 * sin(.51 * t))
    b.Spine.scale.y = 1 + .003 * breath
    b.Neck.rotation.set(-.012 * breath - .014, gaze * .28, .005)
    b.Head.rotation.set(-.028 - .072 * focus + .054 * portrait + .015 * sin(.93 * t), gaze, -.018 * cos(.63 * t))
    b.Fall.rotation.set(-.007 * cos(t), -.25 * gaze, breeze * 1.19)
    b.Train.rotation.set(0, -.016 * sin(t * .54), .3 * breeze)
    for (const s of [-1, 1]) {
      const side = s > 0 ? 'L' : 'R'
      const swing = .012 * sin(t * .92 + s * .8)
      b['Drop' + side].rotation.set(.028 * sin(1.9 * t + s) + .05 * focus, -.21 * gaze, .034 * sin(1.73 * t + s) + .038 * turn)
      b['Upper' + side].rotation.set(swing, 0, s * (.014 + .005 * breath))
      b['Lower' + side].rotation.x = .014 * s - .008 * breath
      b['Hand' + side].rotation.z = s * (.026 * cos(t * .93 + s) - .01)
    }
  }

  // A tapered hit area for the stable gallery camera. No raycasting through
  // thousands of skinned strands on every pointer event.
  const plane = new T.Plane(new T.Vector3(0, 0, 1), 0)
  const p = new T.Vector3()
  function hit(ray) {
    if (!hall || !ray.intersectPlane(plane, p) || p.y < -.015 || p.y > 1.82) return false
    const width = p.y > 1.49 ? .136 : p.y > .77 ? .255 : .36 - p.y * .17
    return Math.abs(p.x) < width
  }
  return { person, ready, inspect, pose, hit }
}
