import * as T from 'three'
import { moonlight } from './moon.js'

// Photograph the gallery first. An aperture sampled in linear light softens
// the distant screens, while the portrait stays at full device resolution.
export function portraitLens(renderer, scene, camera, actor) {
  const plate = new T.WebGLRenderTarget(1, 1, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const pass = new T.Scene()
  const quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  const uniforms = {
    plate: { value: plate.texture },
    aperture: { value: 0 },
    seconds: { value: 0 },
    bearing: { value: 0 },
    framing: { value: 0 },
    amount: { value: 0 },
    aspect: { value: 1 },
    mips: { value: 0 },
  }
  const blur = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 st;
      void main() {
        st = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
    fragmentShader: `
      varying vec2 st;
      uniform sampler2D plate;
      uniform float amount, aspect, aperture, mips, framing, seconds, bearing;
      ${moonlight}
      void main() {
        float tone = mix(smoothstep(.025,.36,st.y), 1., framing);
        float ground = mix(.275, .19, smoothstep(.47, 1.08, aspect));
        float depth = mix(smoothstep(ground, ground+.16, st.y), 1., framing);
        vec2 scale = vec2(aperture/aspect, aperture)*depth;
        vec3 composite = vec3(0.);
        vec2 ring = vec2(1., 0.);
        mat2 turn = mat2(-.73737,.67549,-.67549,-.73737);
        for(int i=0;i<18;i++){
          vec2 point = ring * sqrt((float(i)+.4)/18.);
          composite += textureLod(plate, st + point*scale, mips*depth).rgb;
          ring = turn * ring;
        }
        vec3 rgb = composite/18.;
        vec2 p = st - .5;
        vec2 field = p * vec2(aspect, 1.);
        vec2 sky = field - vec2(.22, .18);
        vec2 wine = field + vec2(.31, -.04);
        float halo = exp(-dot(sky*sky, vec2(6.6,4.2)));
        float rose = exp(-dot(wine*wine, vec2(6.8,3.6)));
        float luminance = dot(rgb, vec3(.2126,.7152,.0722));
        vec3 dusk = mix(rgb, vec3(luminance), .53) * vec3(.3,.31,.44) / (1. + luminance*1.8) + vec3(.004,.003,.008);
        dusk += halo * vec3(.035, .062, .123) + rose * vec3(.056,.019,.027);
        dusk *= 1. - .42*smoothstep(.16, .81, length(field));
        vec3 night = moon(st, vec2(0.), aspect, framing, bearing, seconds);
        float celestial = mix(smoothstep(ground,ground+.31,st.y),1.,framing);
        dusk = mix(dusk, pow(max(night,vec3(0.)),vec3(2.2)), celestial*(.60+.25*framing));
        dusk = mix(rgb*vec3(1.18,1.12,1.03), dusk, tone);
        gl_FragColor = vec4(mix(rgb, dusk, amount), 1.);
        #include <colorspace_fragment>
      }
    `,
  })
  pass.add(new T.Mesh(new T.PlaneGeometry(2, 2), blur))
  const size = new T.Vector2()
  return function draw(amount, near, seconds, bearing) {
    if (amount <= .001) {
      renderer.render(scene, camera)
      return
    }
    renderer.getDrawingBufferSize(size)
    const k = Math.min(.65, 1000 / Math.max(size.x, size.y))
    plate.setSize(Math.ceil(size.x * k), Math.ceil(size.y * k))
    const radius = amount * (.028 + near * .034)
    uniforms.seconds.value = seconds
    uniforms.bearing.value = bearing
    uniforms.framing.value = Math.min(1, near*2)
    uniforms.aperture.value = radius
    uniforms.amount.value = amount
    uniforms.aspect.value = camera.aspect
    uniforms.mips.value = Math.max(0, Math.log2(radius * plate.height * .51))
    actor.visible = false
    renderer.setRenderTarget(plate)
    renderer.render(scene, camera)
    actor.visible = true
    renderer.setRenderTarget(null)
    renderer.render(pass, quadCam)
    const background = scene.background
    scene.background = null
    camera.layers.set(2)
    renderer.autoClear = false
    renderer.render(scene, camera)
    renderer.autoClear = true
    camera.layers.set(0)
    scene.background = background
  }
}
