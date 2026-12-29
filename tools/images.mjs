// Makes public/sky/*.webp and public/room/*.webp from Poly Haven tonemapped JPGs (CC0).
//   npm i --no-save sharp && node tools/images.mjs <folder with the JPGs> [output folder, default public]
// JPG: https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/<name>.jpg
// Furniture: Poly Haven 1k glTF -> npx @gltf-transform/cli optimize in.gltf out.glb --compress meshopt --texture-compress webp --texture-size 1024
import fs from 'node:fs'
import sharp from 'sharp'
const [, , src, out = 'public'] = process.argv
for (const d of ['sky', 'room']) fs.mkdirSync(`${out}/${d}`, { recursive: true })

// id, file, centre x (0..1), top, bottom, width (fractions of the panorama), grade
const skies = [
  ['suong', 'qwantani_dusk_2_puresky', 0.56, 0.2, 0.5, 0.27],
  ['la', 'kloppenheim_06_puresky', 0.53, 0.16, 0.5, 0.3],
  ['song', 'kloofendal_48d_partly_cloudy_puresky', 0.78, 0.05, 0.42, 0.33],
  ['mua', 'overcast_soil_puresky', 0.45, 0.14, 0.48, 0.3],
  ['nang', 'belfast_sunset_puresky', 0.655, 0.31, 0.51, 0.1766, { saturation: 1.5, mul: [1.08, 0.92, 0.72], add: [-6, -10, -8] }],
  ['hoadang', 'qwantani_night_puresky', 0.33, 0.03, 0.36, 0.3, { saturation: 0.15, mul: [0.42, 0.72, 1.15], add: [-34, -40, -30], quality: 60 }],
]
for (const [id, file, cx, top, bottom, width, grade] of skies) {
  const img = sharp(`${src}/${file}.jpg`, { limitInputPixels: false }), { width: W, height: H } = await img.metadata()
  let s = img.extract({ left: Math.round(W * (cx - width / 2)), top: Math.round(H * top), width: Math.round(W * width), height: Math.round(H * (bottom - top)) }).resize(2048, 1160, { fit: 'fill' })
  if (grade) s = sharp(await s.modulate({ saturation: grade.saturation }).png().toBuffer()).linear(grade.mul, grade.add)
  await s.webp({ quality: grade?.quality ?? 80 }).toFile(`${out}/sky/${id}.webp`)
}
for (const [id, file] of [['khach', 'photo_studio_loft_hall'], ['ngu', 'hotel_room'], ['tam', 'modern_bathroom'], ['cafe', 'comfy_cafe']])
  await sharp(`${src}/${file}.jpg`, { limitInputPixels: false }).resize(4096, 2048, { fit: 'fill' }).webp({ quality: 76 }).toFile(`${out}/room/${id}.webp`)
