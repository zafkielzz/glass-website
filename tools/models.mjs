// Fetches Poly Haven models (CC0) and packs each into public/model/<id>.glb: meshopt geometry, WebP textures.
//   node tools/models.mjs <work folder> <id>[:texture size, default 1024] ...
// Small things on a wall or a table look the same at 512 and take a quarter of the graphics memory.
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'

const [, , work, ...specs] = process.argv
for (const spec of specs) {
  const [id, size = '1024'] = spec.split(':'), dir = path.resolve(work, id)
  const { gltf } = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json()
  const main = gltf['1k'].gltf
  for (const [name, url] of [[`${id}.gltf`, main.url], ...Object.entries(main.include).map(([n, f]) => [n, f.url])]) {
    const to = path.resolve(dir, name)
    if (!to.startsWith(dir + path.sep)) throw new Error(`refusing to write outside ${dir}: ${name}`)
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.writeFileSync(to, Buffer.from(await (await fetch(url)).arrayBuffer()))
  }
  execSync(`npx --yes @gltf-transform/cli optimize "${path.join(dir, id + '.gltf')}" "public/model/${id}.glb" --compress meshopt --texture-compress webp --texture-size ${+size}`, { stdio: 'inherit' })
}
