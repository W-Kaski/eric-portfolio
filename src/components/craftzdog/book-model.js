import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const item = new THREE.Mesh(geometry, material)
  item.position.set(x, y, z)
  parent.add(item)
  return item
}

function paperTexture(left) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 352
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createLinearGradient(left ? 256 : 0, 0, left ? 0 : 256, 0)
  gradient.addColorStop(0, '#ae9671')
  gradient.addColorStop(0.18, '#f1e6d1')
  gradient.addColorStop(1, '#fff9ec')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 256, 352)
  ctx.fillStyle = '#719c98'
  ctx.fillRect(35, 49, left ? 77 : 105, 9)
  ctx.fillStyle = '#bcb7aa'
  for (let i = 0; i < 10; i++) {
    const y = 83 + i * 21 + (i >= 5 ? 16 : 0)
    ctx.fillRect(35, y, i % 5 === 4 ? 112 : 181, 4)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function makeBook(parent, gold) {
  const cover = new THREE.MeshStandardMaterial({ color: '#1c4249' })
  const edges = ['#dec7a3', '#fff0d5'].map(color => new THREE.MeshStandardMaterial({ color }))
  const spine = mesh(parent, new THREE.CylinderGeometry(0.095, 0.095, 2.08, 32), cover, 0, 0.245)
  spine.rotation.x = Math.PI / 2
  const sheets = []

  const halves = [-1, 1].map(side => {
    const pivot = new THREE.Group()
    pivot.position.y = 0.4
    parent.add(pivot)
    mesh(pivot, new RoundedBoxGeometry(1.42, 0.074, 2.1, 2, 0.03), cover, side * 0.71, -0.205)
    // The cover carries the same small diamond as the floating crystal.
    const mark = mesh(pivot, new THREE.OctahedronGeometry(0.14), gold, side * 0.71, -0.244)
    mark.scale.set(1.35, 0.13, 1)
    for (const z of [-0.97, 0.97]) {
      mesh(pivot, new RoundedBoxGeometry(0.15, 0.082, 0.16, 2, 0.02), gold, side * 1.35, -0.205, z)
    }

    const print = new THREE.MeshStandardMaterial({ map: paperTexture(side < 0) })
    for (let layer = 0; layer < 6; layer++) {
      const width = 1.31 + layer * 0.009
      const geo = new THREE.BoxGeometry(width, 0.028, 1.96 + layer * 0.007, 24)
      const flat = geo.attributes.position.clone()
      const pos = geo.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const u = THREE.MathUtils.clamp(0.5 + side * pos.getX(i) / width, 0, 1)
        const arch = Math.sin(Math.PI * u ** 0.72) * (0.016 + 0.023 * layer)
        pos.setY(i, pos.getY(i) + arch + 0.008 * layer * u ** 4)
      }
      // Blend the curved pages into a flat block at the hinge when closed.
      geo.morphAttributes.position = [flat]
      geo.morphAttributes.normal = [geo.attributes.normal.clone()]
      geo.computeVertexNormals()
      const edge = edges[layer % 2]
      const material = layer === 5 ? [edge, edge, print, edge, edge, edge] : edge
      sheets.push(mesh(pivot, geo, material, side * width / 2, -0.154 + layer * 0.028))
    }
    return pivot
  })

  return open => {
    halves[0].rotation.z = -(1 - open) * Math.PI / 2
    halves[1].rotation.z = -halves[0].rotation.z
    for (const page of sheets) page.morphTargetInfluences[0] = 1 - open
  }
}

function makeCrystal(parent) {
  // Two staggered hexagons form the bevel around the center of the stone.
  const vertices = []
  const colors = []
  const point = (i, y, r) => [r * Math.cos(i * Math.PI / 3), y, r * Math.sin(i * Math.PI / 3)]
  function facet(a, b, c, tint) {
    vertices.push(...a, ...b, ...c)
    const color = new THREE.Color(tint)
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b)
  }
  for (let i = 0; i < 6; i++) {
    const a = point(i, 0.046, 0.205)
    const b = point(i + 1, 0.046, 0.205)
    const c = point(i + 0.5, -0.048, 0.195)
    const d = point(i + 1.5, -0.048, 0.195)
    facet([0, 0.32, 0], b, a, i % 2 ? '#ffe29b' : '#ffca69')
    facet(a, b, c, '#fff0b4')
    facet(c, b, d, '#edac52')
    facet([0, -0.32, 0], c, d, i % 2 ? '#e49a42' : '#ffc56b')
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return mesh(parent, geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.28, metalness: 0.18, emissive: '#793e0d'
  }))
}

// Keep the entire constellation rigid, with its own axis opposite the book.
function makeConstellation(parent, gold) {
  const sky = new THREE.Group()
  parent.add(sky)
  makeCrystal(sky)
  const teal = new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.16 })
  const poly = new THREE.IcosahedronGeometry(0.96)
  const lines = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.6 })
  sky.add(new THREE.LineSegments(new THREE.EdgesGeometry(poly), lines))

  // Adjacent triangles share a node at each of the twelve corners.
  const bead = new THREE.SphereGeometry(0.06 * 0.82, 16, 12)
  const corners = new Set()
  const point = new THREE.Vector3()
  const positions = poly.attributes.position
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i)
    const key = point.toArray().join(',')
    if (corners.has(key)) continue
    corners.add(key)
    const material = Math.abs(point.y) > 0.75 ? gold : teal
    mesh(sky, bead, material, point.x, point.y, point.z)
  }
  poly.dispose()

  return (open, yaw, dark) => {
    teal.color.set(dark ? '#95e8db' : '#228c84')
    teal.emissive.set(dark ? '#26685f' : '#062d29')
    lines.color.set(dark ? '#86d7cf' : '#197c78')
    const scale = THREE.MathUtils.smoothstep(open, 0.4, 1)
    sky.visible = scale > 0
    sky.scale.setScalar(scale * 0.76)
    sky.position.y = THREE.MathUtils.lerp(1.24, 2, scale)
    sky.rotation.y = yaw
  }
}

function contactShadow(parent) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  ctx.filter = 'blur(8px)'
  ctx.fillRect(16, 16, 96, 96)
  const material = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(canvas), transparent: true, opacity: 0.43, depthWrite: false
  })
  const plane = mesh(parent, new THREE.CircleGeometry(1.79, 64), material, 0, 0.152)
  plane.rotation.x = -Math.PI / 2
  plane.scale.y = 0.8
  return plane
}

export function makeBookScene(scene) {
  const root = new THREE.Group()
  scene.add(root)
  const gold = new THREE.MeshStandardMaterial({
    color: '#efbf70', metalness: 0.32, roughness: 0.34, emissive: '#5a360e'
  })
  const base = new THREE.MeshStandardMaterial()
  mesh(root, new THREE.CylinderGeometry(1.8, 1.84, 0.15, 96), base, 0, 0.075)
  const trim = mesh(root, new THREE.TorusGeometry(1.8, 0.011, 8, 128), gold, 0, 0.144)
  trim.rotation.x = Math.PI / 2
  // A small inlay makes the rotation of the circular base visible.
  for (const x of [-0.13, 0, 0.13]) {
    const mark = mesh(root, new THREE.OctahedronGeometry(x === 0 ? 0.052 : 0.02), gold, x, 0.075, 1.821)
    mark.scale.z = 0.45
  }
  const book = makeBook(root, gold)
  const constellation = makeConstellation(scene, gold)
  const shadow = contactShadow(root)

  const key = new THREE.DirectionalLight('#fff5e5', 2.1)
  key.position.set(-3, 6, 4)
  const fill = new THREE.DirectionalLight('#cbf7ff', 1.55)
  fill.position.set(3, 2, -4)
  scene.add(new THREE.HemisphereLight('#fff9ee', '#acbfce', 1.4), key, fill)

  return (open, yaw, dark) => {
    base.color.set(dark ? '#30353b' : '#d6c8b5')
    shadow.scale.x = 0.32 + open * 0.68
    root.rotation.y = yaw
    book(open)
    constellation(open, -yaw, dark)
  }
}
