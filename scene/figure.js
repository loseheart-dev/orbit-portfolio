import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { prepareTexture } from './texture.js'

const { clamp } = T.MathUtils

// The garment atlas includes painted local shadows. Use a broad moving light
// for volume, with a sharper reflected ribbon on silk, garnets and hair.
const lighting = /* glsl */ `
  vec3 V = normalize(vViewPosition);
  float facing = saturate(dot(normal, V));
  float edge = 1. - facing;
  vec3 key = normalize(vec3(-.54, .62, .68));
  float incidence = dot(normal, key);
  float facingKey = smoothstep(-.28, .76, incidence);
  vec3 reflection = reflect(-V, normal);
  vec3 rim = mix(vec3(.58, .254, .218), vec3(.234, .245, .546), smoothstep(-.25,.62,normal.x));
`
const finishes = {
  face: /* glsl */ `
    float light = .58 * facingKey + .42 * smoothstep(-.23,.0,incidence);
    vec3 shade = mix(vec3(.774,.614,.704), vec3(1.06,1.,1.015), light);
    float bevel = pow(edge, 2.65);
    vec3 skin = diffuseColor.rgb * shade * (1. - vec3(.10,.27,.18) * bevel);
    outgoingLight = skin + rim * (bevel*.18 + pow(edge,6.)*.42);
  `,
  hair: /* glsl */ `
    float keyArc = dot(reflection, normalize(vec3(-.54,.71,.52)));
    float spec = exp(-46.*pow2(keyArc-.59)) * smoothstep(-.35,.74,normal.y);
    float edgeBand = pow(edge, 3.1) * (.37 + .63 * smoothstep(-.5,.8,normal.y));
    vec3 base = diffuseColor.rgb * mix(vec3(.675,.564,.726),vec3(1.04,1.,1.084),facingKey);
    outgoingLight = base + rim * edgeBand * .44 + vec3(.079,.045,.075) * spec;
  `,
  textile: /* glsl */ `
    float shine = exp(-29.*pow2(dot(reflection, vec3(-.72,.64,.24))-.88));
    float sparkle = .021 * shine * (.38 + .62*facingKey);
    outgoingLight = diffuseColor.rgb * mix(vec3(.63,.548,.675), vec3(1.09,1.011,1.046), facingKey);
    outgoingLight += pow(edge, 3.15) * rim * .30 + sparkle * vec3(.88,.64,.83);
  `,
  metal: /* glsl */ `
    vec3 studio = outgoingLight * .65 + diffuseColor.rgb * .40;
    vec3 lift = max(studio - .51,vec3(0.));
    outgoingLight = min(studio,vec3(.51)) + lift/(1.+1.72*lift);
    outgoingLight += pow(edge,4.) * rim*.32;
  `,
  ruby: /* glsl */ `
    float sparkle = pow(max(0.,dot(reflection,normalize(vec3(-.52,.76,.4)))),33.);
    outgoingLight = diffuseColor.rgb * (.77 + .46*facingKey) + min(outgoingLight*.16,vec3(.24));
    outgoingLight += vec3(.81,.52,.45)*sparkle + vec3(.12,.005,.017)*pow(edge,2.);
  `,
  flower: 'outgoingLight = diffuseColor.rgb * (.68 + .61*facingKey) + rim*.119*pow(edge,3.);',
  eye: 'outgoingLight = diffuseColor.rgb * (.97 + .24*facingKey);',
  ink: 'outgoingLight = diffuseColor.rgb;',
}

function finish(material, env) {
  const name = material.name
  const kind = /Ink|Lacquer|Filaments/.test(name) ? 'hair'
    : /Porcelain|Helix|Lid|Legs/.test(name) ? 'face'
    : /Jacquard|Train|Batiste|Lace|Damask|Hardware|Chased silk/.test(name) ? 'textile'
    : /Argent|Rosegold|Enamel/.test(name) ? 'metal'
    : /Pyrope/.test(name) ? 'ruby'
    : /Lycoris/.test(name) ? 'flower'
    : /Glint|Garnet/.test(name) ? 'eye' : 'ink'
  if (kind === 'metal' || kind === 'ruby') {
    material.envMap = env
    material.envMapIntensity = kind === 'metal' ? 1.08 : .85
  }
  material.customProgramCacheKey = () => 'jianyue-' + kind
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
      lighting + finishes[kind] + '\n#include <opaque_fragment>')
  }
}

export function rig({ scene: root, animations }, env) {
  const mixer = new T.AnimationMixer(root)
  const clip = animations[0]
  mixer.clipAction(clip).play()
  const joints = {}
  root.traverse(o => {
    o.layers.enable(1)
    o.layers.enable(2)
    if (o.isBone) joints[o.name] = o
    if (!o.isMesh) return
    finish(o.material, env)
    // Culling is off and picking uses a separate silhouette. Three also needs
    // a sorting center: use the existing GLTF bounds, not a CPU skinning pass.
    o.frustumCulled = false
    if (o.isSkinnedMesh && o.geometry.boundingSphere) o.boundingSphere = o.geometry.boundingSphere.clone()
  })
  const spine = new T.Quaternion()
  const head = new T.Quaternion()
  let sample = -1
  function pose(t, yaw, focus, portrait) {
    // Both resolutions sample one timeline. Restoring the sampled pose
    // before adding the gaze keeps a paused frame stable when dragging.
    if (sample !== t) {
      mixer.setTime(t % clip.duration)
      head.copy(joints.Head.quaternion)
      spine.copy(joints.Spine.quaternion)
      sample = t
    }
    const glance = clamp(yaw,-1,1) * (1 - portrait)
    joints.Head.quaternion.copy(head)
    joints.Head.rotateY(-glance * .137)
    joints.Head.rotateX(-.022 * (1-portrait) - .066 * focus)
    joints.Spine.quaternion.copy(spine)
    joints.Spine.rotateY(-glance * .046)
  }
  return { root, pose }
}

export function portraitEnvironment(renderer) {
  const studio = new RoomEnvironment()
  const pmrem = new T.PMREMGenerator(renderer)
  const env = pmrem.fromScene(studio, .035, .1, 60, { size: 128 }).texture
  pmrem.dispose()
  studio.dispose()
  return env
}

export function createFigure(renderer, entry, portraitBytes) {
  const person = new T.Group()
  person.rotation.y = Math.PI
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  let env, hall, close, inspection
  const path = name => import.meta.env.BASE_URL + 'models/' + name + '.glb'
  function attach(gltf) {
    env ??= portraitEnvironment(renderer)
    const model = rig(gltf, env)
    person.add(model.root)
    return model
  }
  const light = entry ? loader.parseAsync(entry, '') : loader.loadAsync(path('jianyue-entry'))
  const ready = light.catch(() => loader.loadAsync(path('jianyue-hall'))).then(gltf => {
    hall = attach(gltf)
  })

  async function refine(bytes, signal) {
    const gltf = bytes ? await loader.parseAsync(bytes, '') : await loader.loadAsync(path('jianyue-entry'))
    if (signal.aborted) return
    const previous = hall
    hall = attach(gltf)
    person.remove(previous.root)
    const materials = new Set(), skeletons = new Set()
    previous.root.traverse(o => {
      if (!o.isMesh) return
      o.geometry.dispose()
      materials.add(o.material)
      if (o.skeleton) skeletons.add(o.skeleton)
    })
    for (const skeleton of skeletons) skeleton.dispose()
    for (const material of materials) {
      material.map?.dispose()
      material.dispose()
    }
  }

  async function inspect() {
    if (close || inspection) return
    const task = inspection = new AbortController()
    try {
      let data = await portraitBytes(task.signal)
      if (task.signal.aborted) return
      if (!data) {
        const response = await fetch(path('jianyue'), { signal: task.signal })
        if (!response.ok) throw Error('HTTP ' + response.status)
        data = await response.arrayBuffer()
      }
      const gltf = await loader.parseAsync(data, '')
      if (task.signal.aborted) return
      // A single draw that first touches all the 4K textures stalls the dolly.
      // Upload at most one atlas per frame while the hall model stays visible.
      const textures = new Set()
      gltf.scene.traverse(object => {
        if (object.material?.map) textures.add(object.material.map)
      })
      for (const texture of textures) {
        await new Promise(requestAnimationFrame)
        if (!task.signal.aborted) texture.image = await prepareTexture(texture.image, texture.flipY)
        if (task.signal.aborted) {
          for (const map of textures) map.dispose()
          return
        }
        renderer.initTexture(texture)
      }
      close = attach(gltf)
      close.root.visible = false
    } catch (error) {
      if (!task.signal.aborted) console.warn('见月近景模型加载失败，保留展厅模型。', error)
    } finally {
      if (inspection === task) inspection = null
    }
  }
  function cancelInspect() {
    inspection?.abort()
    inspection = null
  }

  function pose(t, yaw, focus, portrait) {
    if (!hall) return
    const useClose = !!close && portrait > .32
    hall.root.visible = !useClose
    if (close) close.root.visible = useClose
    const model = useClose ? close : hall
    model.pose(t, yaw, focus, portrait)
  }

  // Use a stable silhouette for picking, including both embroidered trains.
  const plane = new T.Plane(new T.Vector3(0, 0, 1), 0)
  const p = new T.Vector3()
  function hit(ray) {
    if (!hall || !ray.intersectPlane(plane,p) || p.y < -.015 || p.y > 1.79) return false
    const width = p.y > 1.44 ? .156 : p.y > 1.13 ? .263 : p.y > .78 ? .341 : .58 - p.y * .32
    return Math.abs(p.x) < width
  }
  return { person, ready, refine, inspect, cancelInspect, pose, hit }
}
