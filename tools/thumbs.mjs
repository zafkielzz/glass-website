// Renders public/thumb/*.webp from the real 3D mirrors. Needs the dev server on :5199 and:
//   npm i --no-save puppeteer-core sharp
import fs from 'node:fs'
import puppeteer from 'puppeteer-core'
import sharp from 'sharp'
const browser = await puppeteer.launch({ executablePath: process.env.BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage()
page.on('pageerror', e => console.log(e.message))
await page.goto('http://localhost:5199/')
await page.waitForFunction(() => window.lab && !document.body.classList.contains('loading'))
const W = 1000, out = new URL('../public/thumb/', import.meta.url)
fs.mkdirSync(out, { recursive: true })
for (const [i, id] of (await page.evaluate(() => lab.MIRRORS.map(m => m.id))).entries()) {
  const b64 = await page.evaluate((i, W) => {
    const { THREE, renderer, story, MIRRORS } = lab
    renderer.setAnimationLoop(null)
    story.update({ intro: null, i, p: 0.45, hour: 12 }, 3, { x: 0, y: 0 })
    const s = story.shared, cam = new THREE.PerspectiveCamera(12, 1, 10, 2000)
    cam.position.z = 46 / Math.tan(Math.PI / 30)
    s.uRes.value.set(W, W); s.uSunAmt.value = 0.15; s.uAmb.value = 1; s.uLed.value = MIRRORS[i].led ? 0.75 : 0
    story.wall.mesh.visible = false
    const rt = new THREE.WebGLRenderTarget(W, W, { samples: 8 })
    renderer.setClearColor(0, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(story.scene, cam)
    const px = new Uint8Array(W * W * 4)
    renderer.readRenderTargetPixels(rt, 0, 0, W, W, px); renderer.setRenderTarget(null)
    let str = ''
    for (let k = 0; k < px.length; k += 32768) str += String.fromCharCode(...px.subarray(k, k + 32768))
    return btoa(str)
  }, i, W)
  const px = Buffer.from(b64, 'base64') // linear light, premultiplied, upside down
  const srgb = v => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
  for (let k = 0; k < px.length; k += 4) { const a = px[k + 3] / 255; if (a) for (let c = 0; c < 3; c++) px[k + c] = srgb(Math.min(1, px[k + c] / 255 / a)) }
  const flat = await sharp(px, { raw: { width: W, height: W, channels: 4 } }).flip().png().toBuffer()
  const info = await sharp(flat).trim().resize({ height: 640 }).webp({ quality: 84 }).toFile(new URL(id + '.webp', out).pathname.replace(/^\/(\w:)/, '$1'))
  console.log(id, info.width, info.height, info.size)
}
await browser.close()
