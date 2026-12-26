// Run on the local development server to compose the project's title screens from its own artwork.
import { works, slidePath } from '../gallery.js'
const images = {}
const files = [
  'ding-ticket',
  'ink-zhao',
  'ink-diao',
  'gpt2-changan-battlefield',
  'gpt2-bamboo-battlefield',
  'jade-pond-v1',
  'packet-ui',
  'hdu-mascot',
  'hdu-mascot-dark',
  'hdu-home',
  'hdu-exam',
  'bridge-poster',
  'bridge-ui',
  'bridge-volley',
  'bridge-boss',
  'pel7',
  'churn',
  'clock-title',
  'vespers-ui',
  'vespers',
]
await Promise.all(
  files.map(async (key) => {
    const img = new Image()
    const published = works.some((work) =>
      work.plates.includes(key) || Object.values(work.screenshots ?? {}).some((shot) => shot.key === key)
    )
    img.src = published
      ? slidePath(key)
      : '/tools/art/' + key + '.webp'
    await img.decode()
    images[key] = img
  })
)
const width = 1600,
  height = 900
let c
function init(name) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.id = name
  document.body.append(canvas)
  c = canvas.getContext('2d')
  c.imageSmoothingQuality = 'high'
}
function rect(color, x = 0, y = 0, w = width, h = height, r = 0) {
  c.fillStyle = color
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fill()
}
function type(text, x, y, font, color = '#fff', align = 'left', spacing = 0) {
  c.fillStyle = color
  c.font = font
  c.textAlign = align
  c.letterSpacing = spacing + 'px'
  c.fillText(text, x, y)
  c.letterSpacing = '0px'
}
function img(name, x = 0, y = 0, w = width, h = height, mode = 'cover', r = 0, fx = 0.5, fy = 0.5) {
  const src = images[name]
  const scale = (mode === 'cover' ? Math.max : Math.min)(w / src.width, h / src.height)
  const tw = src.width * scale,
    th = src.height * scale
  c.save()
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.clip()
  c.drawImage(src, x + (w - tw) * fx, y + (h - th) * fy, tw, th)
  c.restore()
}
function fade(from, to, vertical = false) {
  const g = c.createLinearGradient(0, 0, vertical ? 0 : width, vertical ? height : 0)
  g.addColorStop(0, from)
  g.addColorStop(1, to)
  rect(g)
}
function line(x, y, u, v, color = '#fff', w = 1) {
  c.beginPath()
  c.strokeStyle = color
  c.lineWidth = w
  c.moveTo(x, y)
  c.lineTo(u, v)
  c.stroke()
}
function ring(x, y, r, color, weight = 2, start = 0, end = Math.PI * 2) {
  c.beginPath()
  c.arc(x, y, r, start, end)
  c.lineWidth = weight
  c.strokeStyle = color
  c.stroke()
}
function campus(dark = false) {
  const blue = dark ? '#132a60' : '#4989f5'
  const backdrop = dark ? '#090f20' : '#f4f7ff'
  rect(backdrop)
  // Continue the mascot banner's blue arc behind the website window.
  const mascot = images[dark ? 'hdu-mascot-dark' : 'hdu-mascot']
  c.drawImage(mascot, 500, -64, 1460, 986)
  const fill = c.createLinearGradient(500, 0, 810, 0)
  fill.addColorStop(0, blue)
  fill.addColorStop(1, blue + '00')
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(width, 0)
  c.lineTo(width, 410)
  c.quadraticCurveTo(285, 730, 0, 425)
  c.fillStyle = fill
  c.fill()
  type('杭电助手', 60, 167, '900 130px "PingFang SC"', '#fff', 'left', -4)
  type(
    dark ? '考试安排  ·  开考倒计时  ·  考场座位' : '今日课表  ·  空闲教室  ·  考试成绩',
    70,
    248,
    '600 40px "PingFang SC"'
  )
  const site = dark ? 'hdu-exam' : 'hdu-home'
  const x = 65,
    y = 320,
    w = 749,
    h = Math.round((w * images[site].height) / images[site].width)
  c.save()
  c.shadowColor = dark ? '#0009' : '#10367350'
  c.shadowOffsetY = 22
  c.shadowBlur = 50
  rect(dark ? '#24252b' : '#fff', x, y, w, h + 43, 22)
  c.restore()
  for (let i = 0; i < 3; i++) rect(dark ? '#838e9f' : '#adc6ed', x + 21 + 20 * i, y + 16, 11, 11, 6)
  type('HDUHelp', x + w / 2, y + 29, 'bold 21px Arial', dark ? '#abbfe1' : '#5385c6', 'center')
  img(site, x, y + 43, w, h, 'cover', [0, 0, 22, 22])
}
let pass = 'all'
function behind(draw) {
  if (pass !== 'front') draw()
}
function foreground(draw) {
  if (pass !== 'base') draw()
}
function ink(red) {
  const color = red ? '#7a241b' : '#121c21'
  behind(() => {
    img(red ? 'gpt2-bamboo-battlefield' : 'gpt2-changan-battlefield')
    fade(red ? '#f5eadcf9' : '#121d27ef', red ? '#f6e6d700' : '#10223500')
    const x = red ? 1130 : 1155
    c.fillStyle = '#b9301e'
    c.beginPath()
    c.arc(x, 411, 277, 0, 7)
    c.fill()
    type('云水江湖', 85, 468, 'bold 182px STKaiti,"Songti SC",serif', red ? color : '#fff3d0', 'left', -8)
    line(100, 550, 270, 550, red ? color : '#ead8b5', 2)
    type('INKBLADE', 305, 565, '40px Georgia', red ? color : '#ead8b5', 'left', 13)
  })
  foreground(() => img(red ? 'ink-diao' : 'ink-zhao', 480, -34, 1240, 1290, 'contain', 0, 0.5, 0))
}
const covers = {
  ding() {
    rect('#fff1db')
    type('Ding', 86, 536, '700 325px Arial', '#e85722', 'left', -19)
    type('招财', 112, 683, '600 75px PingFang SC', '#5a2f1b', 'left', 4)
    img('ding-ticket', 733, 20, 849, 849, 'contain')
  },
  ink() {
    ink(false)
  },
  packet() {
    rect('#eee8d5')
    const fi = '#223e38'
    for (let j = 0; j < 52; j++)
      for (let k = 0; k < 30; k++) {
        rect('#33443144', j * 32 + 12, k * 32 + 8, 2, 2)
      }
    type('Packet', 80, 366, 'bold 178px Georgia', fi, 'left', -10)
    type('Museum', 80, 543, 'italic 172px Georgia', fi, 'left', -9)
    type('协议博物馆', 93, 683, '550 51px PingFang SC', fi, 'left', 10)
    const s = images['packet-ui']
    c.drawImage(s, 345, 125, 781, 472, 824, 237, 760, 460)
  },
  mono() {
    rect('#101012')
    ring(338, 450, 91, '#ff753f', 35, 0.05, Math.PI * 1.53)
    type('MONO', 505, 542, 'bold 254px Arial', '#fff', 'left', 24)
  },
  bridge() {
    behind(() => {
      img('bridge-poster', 0, 0, width, height, 'cover', 0, 0.5, 0.535)
      fade('#11153f9a', '#13204c0a')
      type('BRIDGE', 55, 378, 'italic 900 203px Arial', '#fff', 'left', -7)
      type('RUSH', 55, 553, 'italic 900 218px Arial', '#ffdf44', 'left', -9)
      type('尸潮突围', 75, 685, '700 58px PingFang SC', '#fff', 'left', 8)
    })
    foreground(() => {
      c.save()
      c.shadowColor = '#000b'
      c.shadowBlur = 50
      rect('#222', 945, 22, 482, 857, 22)
      c.restore()
      img('bridge-poster', 945, 22, 482, 857, 'contain', 22)
    })
  },
  pelican() {
    img('pel7')
  },
  blog() {
    behind(() => {
      img('jade-pond-v1')
      fade('#0719109a', '#26331900')
    })
    foreground(() => {
      type('Field', 83, 388, 'italic 225px Georgia', '#fff9e6', 'left', -8)
      type('Notes', 103, 594, 'italic 225px Georgia', '#fff9e6', 'left', -8)
      type('loseheart の博客', 109, 717, '40px "Songti SC",serif', '#fffaed', 'left', 3)
    })
  },
  hdu() {
    campus()
  },
  sky() {
    rect('#ffbf27')
    const ink = '#26212a'
    c.save()
    c.translate(358, 450)
    c.fillStyle = ink
    for (let i = 0; i < 12; i++) {
      c.rotate(Math.PI / 6)
      c.beginPath()
      c.moveTo(-64, -106)
      c.lineTo(0, -149)
      c.lineTo(63, -102)
      c.fill()
    }
    c.beginPath()
    c.arc(0, 0, 124, 0, Math.PI * 2)
    c.fill()
    c.lineWidth = 19
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.strokeStyle = '#ffbf27'
    c.beginPath()
    c.moveTo(-50, -47)
    c.lineTo(22, -47)
    c.bezierCurveTo(65, -47, 65, 10, 25, 10)
    c.lineTo(0, 10)
    c.lineTo(48, 56)
    c.stroke()
    c.restore()
    type('苍穹外卖', 548, 495, '900 194px "PingFang SC",sans-serif', ink, 'left', 6)
    type('THE SKY TAKE-OUT', 562, 586, 'bold 55px Arial', ink, 'left', 13)
  },
  churn() {
    img('churn')
  },
  tide() {
    img('clock-title', 0, 0, width, height, 'contain')
  },
  vespers() {
    behind(() => {
      img('vespers-ui', 0, 0, width, height, 'cover', 0, 0.5, 0.5)
      fade('#070c1690', '#0d162811')
    })
    foreground(() => {
      type('Vespers', 71, 463, 'italic 209px Georgia', '#fff0cf', 'left', -9)
      type('暮钟遗庭', 97, 591, 'bold 60px "Songti SC"', '#fff0cf', 'left', 11)
    })
  },
}
if (new URLSearchParams(location.search).has('layers')) {
  for (const id of ['ink', 'bridge', 'blog', 'vespers']) {
    for (pass of ['base', 'front']) {
      init(id + '-' + pass)
      covers[id]()
    }
  }
} else {
  for (const w of works) {
    init(w.id + '-cover')
    rect('#020606')
    covers[w.id]()
  }
  init('ink-red')
  ink(true)
  init('campus')
  campus(true)
  init('bridge-run')
  img('bridge-poster', 0, 0, width, height, 'cover', 0, 0.5, 0.5)
  rect('#050f31aa')
  for (const [i, key] of ['bridge-ui', 'bridge-volley', 'bridge-boss'].entries()) {
    c.save()
    c.translate(800 + (i - 1) * 436, 450)
    c.rotate((i - 1) * 0.115)
    img(key, -205, -410, 410, 820, 'cover', 22)
    c.restore()
  }
}
