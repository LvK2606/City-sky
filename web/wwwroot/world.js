import * as THREE from 'three'

const CHUNK_SIZE = 32
const WATER_Y = -0.11
const HEIGHT_SCALE = 1.6
const ANGLE = Math.PI / 4
const ROAD = 1
const RESIDENTIAL = 2
const COMMERCIAL = 3
const INDUSTRIAL = 4
const POWER = 5
const SCHOOL = 6

const DIRECTIONS = [[-1, 0, 1], [1, 0, 2], [0, -1, 4], [0, 1, 8]]
const PLOT_COLORS = [0xa6e1bd, 0xb8cdd3, 0x96d76a, 0x59baff, 0xe7b44a, 0xd7a5e7, 0x86bbe7, 0xd3ca9f]
const GRASS = new THREE.Color(0x68875c)
const MEADOW = new THREE.Color(0x99ad72)
const SAND = new THREE.Color(0xc6ba8d)
const OCEAN = new THREE.Color(0x23677a)
const SHOAL = new THREE.Color(0x489e9f)
const WATERWAY = new THREE.Color(0x418b95)
const BANK = new THREE.Color(0x948965)
const NOON_SKY = new THREE.Color(0xecf6ef)
const NIGHT_SKY = new THREE.Color(0x8da8de)
const CURB = 0xacac9e
const ASPHALT = 0x3d4e51
const MARKING = 0xece1bd
const TREE_BASES = [0x466846, 0x4c7852, 0x587f4c, 0x5b8659]
const TREE_TIPS = [0x63804a, 0x5d8959, 0x78934f, 0x75a065]

function hash(x, z, salt = 0) {
  let value = Math.imul(x + 19, 374761393) ^ Math.imul(z + 17, 668265263) ^ salt
  value = Math.imul(value ^ (value >>> 13), 1274126177)
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296
}

function disposeModels(group) {
  for (const child of group.children) child.dispose()
  group.clear()
}

function toGeometry(positions, colors, indices) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function makeShadowTexture() {
  const size = 32
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot(x / (size - 1) - 0.5, y / (size - 1) - 0.5) * 2
      const offset = (y * size + x) * 4
      data[offset] = data[offset + 1] = data[offset + 2] = 255
      data[offset + 3] = Math.round(Math.max(0, 1 - distance * distance) ** 2 * 255)
    }
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

export class CityWorld {
  constructor(canvas, { onPick, onHover, onDragMove, onDragEnd } = {}) {
    this.canvas = canvas
    this.onPick = onPick
    this.onHover = onHover
    this.onDragMove = onDragMove
    this.onDragEnd = onDragEnd
    this.dragBuild = true

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x2b7080)
    this.camera = new THREE.OrthographicCamera(-30, 30, 20, -20, 0.1, 390)
    this.target = new THREE.Vector3()
    this.cameraDirection = new THREE.Vector3()
    this.worldPoint = new THREE.Vector3()
    this.ndc = new THREE.Vector2()
    this.raycaster = new THREE.Raycaster()
    this.pointers = new Map()
    this.cells = new Map()
    this.chunks = new Map()

    this.worldGroup = new THREE.Group()
    this.previewGroup = new THREE.Group()
    this.overlayGroup = new THREE.Group()
    this.selectionGroup = new THREE.Group()
    this.scene.add(this.worldGroup, this.previewGroup, this.overlayGroup, this.selectionGroup)

    this.skyLight = new THREE.HemisphereLight(NOON_SKY, 0x556050, 2.0)
    this.keyLight = new THREE.DirectionalLight(0xffedcc, 1.7)
    this.keyLight.position.set(-50, 80, -30)
    this.scene.add(this.skyLight, this.keyLight)

    this.box = new THREE.BoxGeometry(1, 1, 1)
    this.cone = new THREE.ConeGeometry(0.5, 1, 5)
    this.round = new THREE.CylinderGeometry(0.5, 0.5, 1, 7)
    this.roof = new THREE.CylinderGeometry(0, 0.71, 1, 4)
    this.roof.rotateY(Math.PI / 4)
    this.flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    this.shadow = this.flat.clone()
    this.shadowTexture = makeShadowTexture()
    this.shadowMaterial = new THREE.MeshBasicMaterial({ map: this.shadowTexture, transparent: true, opacity: 0.45, depthWrite: false })
    this.modelMaterial = new THREE.MeshLambertMaterial({ flatShading: true })
    this.terrainMaterial = new THREE.MeshLambertMaterial({ vertexColors: true })
    this.waterMaterial = new THREE.MeshBasicMaterial({ vertexColors: true })
    this.surfaceMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.46, depthWrite: false })
    this.outlineMaterial = new THREE.LineBasicMaterial({ color: 0xe3fff4, transparent: true, opacity: 0.97 })
    this.addGroundTexture(this.terrainMaterial)
    this.addWaterTexture(this.waterMaterial)

    this.oceanGeometry = new THREE.PlaneGeometry(3600, 3600).rotateX(-Math.PI / 2)
    this.oceanMaterial = new THREE.MeshBasicMaterial({ color: OCEAN })
    const ocean = new THREE.Mesh(this.oceanGeometry, this.oceanMaterial)
    ocean.position.y = WATER_Y - 0.045
    this.scene.add(ocean)

    this.angle = ANGLE
    this.span = 40
    this.events = [
      ['pointerdown', event => this.pointerDown(event)],
      ['pointermove', event => this.pointerMove(event)],
      ['pointerup', event => this.pointerUp(event)],
      ['pointercancel', event => this.pointerCancel(event)],
      ['lostpointercapture', event => this.pointerCancel(event)],
      ['pointerleave', event => { if (!this.pointers.size) this.onHover?.(null, null, event) }],
      ['contextmenu', event => event.preventDefault()],
      ['wheel', event => this.wheel(event), { passive: false }]
    ]
    for (const [type, handler, options] of this.events) canvas.addEventListener(type, handler, options)
    canvas.style.touchAction = 'none'
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(canvas)
    this.resize()
  }

  addGroundTexture(material) {
    this.grid = { value: 1 }
    material.onBeforeCompile = shader => {
      shader.uniforms.cityGrid = this.grid
      shader.vertexShader = 'varying vec2 tilePosition;\n' + shader.vertexShader
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        tilePosition = (modelMatrix * vec4(transformed, 1.0)).xz;
      `)
      shader.fragmentShader = 'uniform float cityGrid;\nvarying vec2 tilePosition;\n' + shader.fragmentShader
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 deriv = fwidth(tilePosition);
        vec2 fraction = fract(tilePosition);
        vec2 line = min(fraction, 1.0 - fraction) / max(deriv, vec2(0.001));
        float fade = 1.0 - smoothstep(0.075, 0.23, max(deriv.x, deriv.y));
        diffuseColor.rgb *= 1.0 - cityGrid * fade * 0.13 * (1.0 - smoothstep(0.0, 1.08, min(line.x, line.y)));
      `)
    }
  }

  addWaterTexture(material) {
    this.waterLight = { value: 1 }
    material.onBeforeCompile = shader => {
      shader.uniforms.waterLight = this.waterLight
      shader.vertexShader = 'varying vec2 waterPosition;\n' + shader.vertexShader
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        waterPosition = (modelMatrix * vec4(transformed, 1.0)).xz;
      `)
      shader.fragmentShader = 'uniform float waterLight;\nvarying vec2 waterPosition;\n' + shader.fragmentShader
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float layers = sin(waterPosition.x * 0.92 + waterPosition.y * 0.37)
                     + sin(waterPosition.x * 0.38 - waterPosition.y * 1.13);
        float ripple = sin(waterPosition.y * 8.3 + waterPosition.x * 2.4 + 0.9 * layers);
        float detail = 1.0 - smoothstep(0.27, 0.85, fwidth(ripple));
        diffuseColor.rgb *= waterLight * (1.0 + 0.052 * layers + smoothstep(0.87, 1.0, ripple) * detail * 0.10);
      `)
    }
  }

  setMap(size, terrain, startX, startZ, { frameShore = true } = {}) {
    this.clearChunks()
    this.cells.clear()
    this.size = size
    this.chunkCount = Math.ceil(size / CHUNK_SIZE)
    this.terrain = new DataView(terrain.buffer, terrain.byteOffset, terrain.byteLength)
    this.start = { x: startX, z: startZ }
    this.setOverlay(null)
    this.setPreview([])
    this.setSelection(null, null)
    this.resetCamera()
    if (frameShore) this.frameShore()
  }

  inMap(x, z) {
    return x >= 0 && z >= 0 && x < this.size && z < this.size
  }

  kindAt(x, z) {
    return this.inMap(x, z) ? this.terrain.getUint8((z * this.size + x) * 4 + 2) : 1
  }

  heightAt(x, z) {
    return this.inMap(x, z) ? this.terrain.getInt16((z * this.size + x) * 4, true) / 256 : -1
  }

  vegetationAt(x, z) {
    return this.terrain.getUint8((z * this.size + x) * 4 + 3) / 255
  }

  cornerY(x, z) {
    let height = 0
    let water = 0
    for (let dz = -1; dz <= 0; dz++) {
      for (let dx = -1; dx <= 0; dx++) {
        if (this.kindAt(x + dx, z + dz) === 0) height += Math.max(0, this.heightAt(x + dx, z + dz))
        else water++
      }
    }
    return height * (HEIGHT_SCALE / 4) + water * (WATER_Y / 4)
  }

  groundAt(x, z) {
    const tileX = Math.floor(x)
    const tileZ = Math.floor(z)
    if (this.kindAt(tileX, tileZ) !== 0) return WATER_Y
    const s = x - tileX
    const t = z - tileZ
    const a = this.cornerY(tileX, tileZ)
    const b = this.cornerY(tileX + 1, tileZ)
    const c = this.cornerY(tileX, tileZ + 1)
    const d = this.cornerY(tileX + 1, tileZ + 1)
    // Same diagonal as the terrain triangles.
    return s + t <= 1 ? a + s * (b - a) + t * (c - a) : d + (1 - s) * (c - d) + (1 - t) * (b - d)
  }

  nearShore(x, z, kind) {
    return DIRECTIONS.some(([dx, dz]) => (this.kindAt(x + dx, z + dz) === 0) !== (kind === 0))
  }

  terrainTileColor(x, z, kind, color) {
    const random = hash(x, z)
    if (kind === 0) {
      const vegetation = this.vegetationAt(x, z)
      color.copy(MEADOW).lerp(GRASS, vegetation * 0.91)
      const shore = this.nearShore(x, z, kind)
      if (shore) color.lerp(SAND, 0.76)
      else if (this.heightAt(x, z) < 0.065) color.lerp(SAND, 0.18)
      color.multiplyScalar(0.95 + random * 0.10)
      return
    }
    const shore = this.nearShore(x, z, kind)
    color.copy(kind === 1 ? OCEAN : WATERWAY)
    if (shore) color.lerp(SHOAL, kind === 1 ? 0.59 : 0.36)
    else color.lerp(SHOAL, Math.max(0, 0.18 + this.heightAt(x, z) * 0.15))
    color.multiplyScalar(0.99 + random * 0.025)
  }

  makeChunk(chunkX, chunkZ) {
    const x0 = chunkX * CHUNK_SIZE
    const z0 = chunkZ * CHUNK_SIZE
    const x1 = Math.min(x0 + CHUNK_SIZE, this.size)
    const z1 = Math.min(z0 + CHUNK_SIZE, this.size)
    const ground = { positions: [], colors: [], indices: [] }
    const water = { positions: [], colors: [], indices: [] }
    const color = new THREE.Color()
    for (let z = z0; z < z1; z++) {
      for (let x = x0; x < x1; x++) {
        const kind = this.kindAt(x, z)
        const land = kind === 0
        const target = land ? ground : water
        const index = target.positions.length / 3
        this.terrainTileColor(x, z, kind, color)
        target.positions.push(
          x, land ? this.cornerY(x, z) : WATER_Y, z,
          x + 1, land ? this.cornerY(x + 1, z) : WATER_Y, z,
          x, land ? this.cornerY(x, z + 1) : WATER_Y, z + 1,
          x + 1, land ? this.cornerY(x + 1, z + 1) : WATER_Y, z + 1
        )
        for (let vertex = 0; vertex < 4; vertex++) target.colors.push(color.r, color.g, color.b)
        target.indices.push(index, index + 2, index + 1, index + 1, index + 2, index + 3)
        if (land) {
          if (this.kindAt(x - 1, z) !== 0) this.addBank(ground, x, z, x, z + 1)
          if (this.kindAt(x + 1, z) !== 0) this.addBank(ground, x + 1, z + 1, x + 1, z)
          if (this.kindAt(x, z - 1) !== 0) this.addBank(ground, x + 1, z, x, z)
          if (this.kindAt(x, z + 1) !== 0) this.addBank(ground, x, z + 1, x + 1, z + 1)
        }
      }
    }

    const group = new THREE.Group()
    const terrainMeshes = []
    for (const [target, material] of [[ground, this.terrainMaterial], [water, this.waterMaterial]]) {
      if (!target.indices.length) continue
      const geometry = toGeometry(target.positions, target.colors, target.indices)
      const mesh = new THREE.Mesh(geometry, material)
      terrainMeshes.push(mesh)
      group.add(mesh)
    }
    const models = new THREE.Group()
    group.add(models)
    this.worldGroup.add(group)
    return { x0, z0, x1, z1, group, terrainMeshes, models, dirty: true }
  }

  addBank({ positions, colors, indices }, x0, z0, x1, z1) {
    const index = positions.length / 3
    positions.push(x0, this.cornerY(x0, z0), z0, x1, this.cornerY(x1, z1), z1,
      x0, WATER_Y - 0.03, z0, x1, WATER_Y - 0.03, z1)
    for (let vertex = 0; vertex < 4; vertex++) colors.push(BANK.r, BANK.g, BANK.b)
    indices.push(index, index + 2, index + 1, index + 1, index + 2, index + 3)
  }

  releaseChunk(chunk) {
    this.worldGroup.remove(chunk.group)
    for (const mesh of chunk.terrainMeshes) mesh.geometry.dispose()
    disposeModels(chunk.models)
  }

  clearChunks() {
    for (const chunk of this.chunks.values()) this.releaseChunk(chunk)
    this.chunks.clear()
  }

  updateChunks() {
    const points = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => this.projectToGround(x, z))
    const cx0 = Math.max(0, Math.floor((Math.min(...points.map(point => point.x)) - 5) / CHUNK_SIZE))
    const cx1 = Math.min(this.chunkCount - 1, Math.floor((Math.max(...points.map(point => point.x)) + 5) / CHUNK_SIZE))
    const cz0 = Math.max(0, Math.floor((Math.min(...points.map(point => point.z)) - 5) / CHUNK_SIZE))
    const cz1 = Math.min(this.chunkCount - 1, Math.floor((Math.max(...points.map(point => point.z)) + 5) / CHUNK_SIZE))
    for (const [key, chunk] of this.chunks) {
      const x = key % this.chunkCount
      const z = Math.floor(key / this.chunkCount)
      const awake = x >= cx0 && x <= cx1 && z >= cz0 && z <= cz1
      if (x < cx0 - 1 || x > cx1 + 1 || z < cz0 - 1 || z > cz1 + 1) {
        this.releaseChunk(chunk)
        this.chunks.delete(key)
      } else {
        chunk.group.visible = awake
      }
    }
    const detail = this.span < 59
    for (let z = cz0; z <= cz1; z++) {
      for (let x = cx0; x <= cx1; x++) {
        const key = z * this.chunkCount + x
        let chunk = this.chunks.get(key)
        if (!chunk) {
          chunk = this.makeChunk(x, z)
          this.chunks.set(key, chunk)
        }
        if (chunk.dirty || chunk.detail !== detail) this.rebuildModels(chunk, detail)
      }
    }
  }

  rebuildModels(chunk, detail) {
    disposeModels(chunk.models)
    const batches = new Map([[this.box, []], [this.cone, []], [this.round, []], [this.roof, []], [this.shadow, []]])
    for (let z = chunk.z0; z < chunk.z1; z++) {
      for (let x = chunk.x0; x < chunk.x1; x++) {
        const cell = this.cells.get(z * this.size + x)
        const y = this.groundAt(x + 0.5, z + 0.5)
        const random = hash(x, z, 4099)
        const add = (shape, ox, oy, oz, sx, sy, sz, color, ry = 0, rx = 0, rz = 0) => {
          batches.get(shape).push([x + 0.5 + ox, y + oy, z + 0.5 + oz, sx, sy, sz, color, ry, rx, rz])
        }
        if (cell?.type === ROAD) {
          this.addRoad(cell, y, add, detail)
        } else if (cell) {
          this.addBuilding(cell, random, add, detail)
        } else if (this.kindAt(x, z) === 0) {
          const vegetation = this.vegetationAt(x, z)
          if (!this.nearShore(x, z, 0) && vegetation > 0.38 && random < (vegetation - 0.25) * 0.87) {
            const offsetX = (hash(x, z, 69) - 0.5) * 0.68
            const offsetZ = (hash(x, z, 93) - 0.5) * 0.68
            const height = 0.68 + hash(x, z, 13) * 0.75
            this.addTree(add, offsetX, offsetZ, height, hash(x, z, 97), detail)
          } else if (random > 0.988) {
            add(this.round, 0.18, 0.045, -0.23, 0.36, 0.12, 0.28, 0x99a393, random)
          }
        }
      }
    }
    for (const [shape, pieces] of batches) {
      if (pieces.length) {
        const material = shape === this.shadow ? this.shadowMaterial : this.modelMaterial
        chunk.models.add(this.createInstances(shape, material, pieces))
      }
    }
    chunk.dirty = false
    chunk.detail = detail
  }

  addTree(add, x, z, height, random, detail) {
    const variation = Math.min(TREE_BASES.length - 1, Math.floor(random * TREE_BASES.length))
    const turn = random * Math.PI * 2
    if (!detail) {
      add(this.cone, x, height * 0.50, z, height * 0.49, height, height * 0.47, TREE_TIPS[variation], turn)
      return
    }
    add(this.shadow, x + 0.14 * height, 0.016, z + 0.09 * height, height * 0.82, 1, height * 0.58, 0x273a2d, -0.52)
    add(this.round, x, height * 0.16, z, 0.08, height * 0.34, 0.08, 0x715c3c)
    add(this.cone, x, height * 0.52, z, height * 0.48, height * 0.63, height * 0.46, TREE_BASES[variation], turn)
    add(this.cone, x, height * 0.77, z, height * 0.38, height * 0.54, height * 0.38, TREE_TIPS[variation], turn + 0.37)
  }

  addRoad(cell, ground, add, detail) {
    const { x, z, bridgeAxis } = cell
    const bridge = Boolean(bridgeAxis)
    const mask = cell.connections || bridgeAxis
    const deck = bridge ? WATER_Y + (cell.bridgeElevation || 0) * 0.45 - ground + 0.15 : 0.055
    add(this.box, 0, deck, 0, 0.85, 0.082, 0.85, CURB)
    add(this.box, 0, deck + 0.042, 0, 0.66, 0.03, 0.66, ASPHALT)
    for (const [dx, dz, bit] of DIRECTIONS) {
      if ((mask & bit) === 0) continue
      const neighbor = this.cells.get((z + dz) * this.size + x + dx)
      let rise = 0
      if (bridge && neighbor?.type === ROAD) {
        const edgeY = neighbor.bridgeAxis ? WATER_Y + (neighbor.bridgeElevation || 0) * 0.45 + 0.15
          : this.groundAt(x + dx + 0.5, z + dz + 0.5) + 0.055
        rise = (edgeY - ground - deck) * 0.5
      }
      const xDirection = dx !== 0
      const tilt = Math.atan2(rise, 0.17)
      const pieceX = xDirection ? 0.18 / Math.cos(tilt) : 0.85
      const pieceZ = xDirection ? 0.85 : 0.18 / Math.cos(tilt)
      const rx = dz * -tilt
      const rz = dx * tilt
      add(this.box, dx * 0.417, deck + rise * 0.50, dz * 0.417, pieceX, 0.08, pieceZ, CURB, 0, rx, rz)
      add(this.box, dx * 0.415, deck + 0.042 + rise * 0.50, dz * 0.415, xDirection ? pieceX : 0.66,
        0.03, xDirection ? 0.66 : pieceZ, ASPHALT, 0, rx, rz)
    }
    if (detail && (mask === 3 || mask === 12)) {
      const horizontal = mask === 3
      add(this.box, 0, deck + 0.061, 0, horizontal ? 0.30 : 0.027, 0.009, horizontal ? 0.027 : 0.30, MARKING)
      if (bridge) {
        for (const side of [-1, 1]) {
          const railX = horizontal ? 0 : side * 0.39
          const railZ = horizontal ? side * 0.39 : 0
          add(this.box, railX, deck + 0.14, railZ, horizontal ? 1 : 0.045, 0.035, horizontal ? 0.045 : 1, 0xbfc6ba)
          add(this.box, railX, deck + 0.085, railZ, 0.055, 0.145, 0.055, 0x869693)
        }
        if (deck > 0.4 && hash(x, z) > 0.65) {
          add(this.box, 0, deck / 2, 0, 0.17, deck, 0.22, 0x748483)
        }
      }
    }
  }

  addBuilding({ type, model, level, height }, random, add, detail) {
    const plot = PLOT_COLORS[type] ?? PLOT_COLORS[0]
    if (level < 1 && !height) {
      add(this.box, 0, 0.039, 0, 0.91, 0.044, 0.91, plot)
      add(this.box, 0, 0.066, 0, 0.72, 0.013, 0.72, 0x596f59)
      return
    }
    add(this.box, 0, 0.04, 0, 0.94, 0.04, 0.94, type === RESIDENTIAL ? 0x93a879 : 0xaaa99a)
    if (model >= 25 && model <= 27) {
      add(this.box, 0, 0.066, 0, 0.87, 0.044, 0.87, 0x8dbb6e)
      add(this.box, 0, 0.098, 0, 0.78, 0.02, 0.13, 0xd1c5a0)
      add(this.box, 0, 0.099, 0, 0.13, 0.02, 0.78, 0xd1c5a0)
      this.addTree(add, -0.25, -0.24, 0.73, random, detail)
      this.addTree(add, 0.24, 0.26, 0.62, 1 - random, detail)
      add(this.round, 0.17, 0.13, -0.20, 0.23, 0.13, 0.23, 0x59adb5)
      return
    }

    const bodyHeight = Math.max(0.45, Math.min(3.2, height * 0.36 || level * 0.42))
    if (detail) add(this.shadow, 0.29 * bodyHeight, 0.020, 0.19 * bodyHeight,
      bodyHeight * 0.75 + 0.75, 1, 0.9, 0x273a2d, -0.52)
    if (type === POWER || type === INDUSTRIAL || model === 28 || model === 29) {
      const large = type === POWER || model === 10 || model === 29
      add(this.box, -0.06, bodyHeight * 0.36 + 0.06, 0, 0.76, bodyHeight * 0.72, 0.57, 0xa9aaa0)
      add(this.box, -0.06, bodyHeight * 0.72 + 0.09, 0, 0.78, 0.085, 0.59, type === INDUSTRIAL ? 0xbc8057 : 0x7c8e91)
      add(this.box, -0.09, 0.255, 0.29, 0.25, 0.33, 0.025, 0x617071)
      add(this.round, 0.24, bodyHeight * 0.62 + 0.08, -0.18, 0.16, bodyHeight * 1.24, 0.16, 0xa48572)
      add(this.round, 0.24, bodyHeight * 1.24 + 0.08, -0.18, 0.19, 0.07, 0.19, 0x65716e)
      if (large) add(this.round, 0.27, bodyHeight * 0.48 + 0.07, 0.19, 0.2, bodyHeight * 0.96, 0.2, 0xa09883)
      return
    }

    const house = type === RESIDENTIAL && model !== 3 && level < 3
    const colorIndex = Math.min(2, Math.floor(random * 3))
    const walls = house ? [0xe2c7a6, 0xe6d6b4, 0xc9d2b9][colorIndex]
      : type === COMMERCIAL ? [0x9ccac9, 0xb1c9cf, 0xa0cedb][colorIndex]
      : type === RESIDENTIAL ? 0xd5d6bf : type === SCHOOL ? 0xe1cb94 : 0xc6d6d2
    const width = house ? 0.62 : 0.69
    const depth = house ? 0.55 : 0.66
    const body = house ? bodyHeight * 0.78 : bodyHeight
    add(this.box, 0, body / 2 + 0.065, 0, width, body, depth, walls)
    if (house) {
      const tile = [0x9e5748, 0x597a75, 0x986c55][colorIndex]
      add(this.roof, 0, body + 0.24, 0, width * 1.08, 0.36, depth * 1.10, tile)
      add(this.box, -0.13, body + 0.30, -0.06, 0.095, 0.22, 0.10, 0xa39281)
      if (detail) this.addTree(add, 0.32, -0.33, 0.48, random, detail)
    } else {
      add(this.box, 0, body + 0.095, 0, width + 0.035, 0.08, depth + 0.035,
        type === COMMERCIAL ? 0x526a78 : type === SCHOOL ? 0x906944 : 0x889d91)
      add(this.box, 0.12, body + 0.16, -0.12, 0.25, 0.11, 0.19, 0x8a9d9b)
    }

    if (detail) {
      const floors = Math.min(7, Math.max(1, Math.floor(body / 0.30)))
      rowWindows(body, floors, width, depth, type === COMMERCIAL ? 0x447386 : 0x577779, add, this.box)
    }
    if (type === 7) {
      const badge = model === 18 || model === 24 ? 0xc86554 : model === 17 || model === 23 ? 0x69aab5 : 0x6696a7
      add(this.box, 0, Math.min(0.4, body * 0.55), 0.345, 0.43, 0.21, 0.03, badge)
    }
  }

  createInstances(shape, material, pieces) {
    const mesh = new THREE.InstancedMesh(shape, material, pieces.length)
    const object = new THREE.Object3D()
    const color = new THREE.Color()
    for (let index = 0; index < pieces.length; index++) {
      const [x, y, z, sx, sy, sz, tint, ry = 0, rx = 0, rz = 0] = pieces[index]
      object.position.set(x, y, z)
      object.scale.set(sx, sy, sz)
      object.rotation.set(rx, ry, rz)
      object.updateMatrix()
      mesh.setMatrixAt(index, object.matrix)
      mesh.setColorAt(index, color.set(tint))
    }
    mesh.computeBoundingSphere()
    return mesh
  }

  applyChanges(cells) {
    for (const cell of cells) {
      const { x, z, type } = cell
      const key = z * this.size + x
      if (type) this.cells.set(key, cell)
      else this.cells.delete(key)
      this.markChunkDirty(x, z)
      for (const [dx, dz] of DIRECTIONS) this.markChunkDirty(x + dx, z + dz)
    }
    if (this.overlayName === 'zones') this.setOverlay('zones')
    this.schedule()
  }

  markChunkDirty(x, z) {
    if (!this.inMap(x, z)) return
    const key = Math.floor(z / CHUNK_SIZE) * this.chunkCount + Math.floor(x / CHUNK_SIZE)
    const chunk = this.chunks.get(key)
    if (chunk) chunk.dirty = true
  }

  setPreview(points, { valid = true, type = 0, validPoints } = {}) {
    const allowed = type === ROAD ? 0xd9f5e8 : PLOT_COLORS[type] ?? 0xffebba
    const denied = 0xff786c
    this.updateHighlight(this.previewGroup, points, valid ? allowed : denied, 0.15,
      validPoints && (index => validPoints[index] ? allowed : denied))
  }

  setSelection(x, z) {
    this.updateHighlight(this.selectionGroup, x == null || z == null ? [] : [{ x, z }], 0x9be7c7, 0.17)
    const previous = this.selectionGroup.userData.outline
    if (previous) {
      this.selectionGroup.remove(previous)
      previous.geometry.dispose()
      this.selectionGroup.userData.outline = null
    }
    if (x != null && z != null && this.inMap(x, z)) {
      const y = this.highlightY(x, z) + 0.185
      const n = 0.04
      const e = 0.96
      const path = [
        new THREE.Vector3(x + n, y, z + n),
        new THREE.Vector3(x + e, y, z + n),
        new THREE.Vector3(x + e, y, z + e),
        new THREE.Vector3(x + n, y, z + e),
        new THREE.Vector3(x + n, y, z + n)
      ]
      const outline = new THREE.Line(new THREE.BufferGeometry().setFromPoints(path), this.outlineMaterial)
      this.selectionGroup.userData.outline = outline
      this.selectionGroup.add(outline)
    }
  }

  setOverlay(name, cells) {
    this.overlayName = name
    const tiles = cells ?? (name === 'zones'
      ? Array.from(this.cells.values(), cell => ({ x: cell.x, z: cell.z, color: PLOT_COLORS[cell.type] }))
      : [])
    this.updateHighlight(this.overlayGroup, tiles, 0x97e0de, 0.14)
  }

  highlightY(x, z) {
    const cell = this.cells.get(z * this.size + x)
    if (cell?.bridgeAxis) return WATER_Y + (cell.bridgeElevation || 0) * 0.45 + 0.15
    return this.groundAt(x + 0.5, z + 0.5)
  }

  updateHighlight(group, points, color, offset, chooseColor) {
    const previous = group.userData.tiles
    if (previous) {
      group.remove(previous)
      previous.dispose()
      group.userData.tiles = null
    }
    const pieces = []
    for (const [index, point] of points.entries()) {
      const [x, z] = Array.isArray(point) ? point : [point.x, point.z]
      if (!this.inMap(x, z)) continue
      pieces.push([x + 0.5, this.highlightY(x, z) + offset, z + 0.5, 0.93, 1, 0.93,
        point.color ?? chooseColor?.(index) ?? color])
    }
    if (pieces.length) {
      const mesh = this.createInstances(this.flat, this.surfaceMaterial, pieces)
      group.add(mesh)
      group.userData.tiles = mesh
    }
    this.schedule()
  }

  setDragBuild(enabled) {
    this.dragBuild = enabled
  }

  setGridVisible(enabled) {
    this.grid.value = enabled ? 1 : 0
    this.schedule()
  }

  setHour(hour) {
    const sun = Math.sin((hour - 6) / 24 * 2 * Math.PI)
    const daylight = THREE.MathUtils.smoothstep(sun, -0.28, 0.30)
    this.skyLight.color.copy(NIGHT_SKY).lerp(NOON_SKY, daylight)
    this.skyLight.intensity = 1.14 + daylight * 0.86
    this.keyLight.intensity = 0.25 + daylight * 1.45
    this.waterLight.value = 0.43 + daylight * 0.57
    this.shadowMaterial.opacity = 0.14 + daylight * 0.31
    this.oceanMaterial.color.copy(OCEAN).multiplyScalar(this.waterLight.value)
    this.schedule()
  }

  centerOn(x, z) {
    if (!this.size) return
    this.target.x = THREE.MathUtils.clamp(x + 0.5, 0.5, this.size - 0.5)
    this.target.z = THREE.MathUtils.clamp(z + 0.5, 0.5, this.size - 0.5)
    this.schedule()
  }

  resetCamera() {
    if (!this.start) return
    this.angle = ANGLE
    this.span = this.initialSpan()
    this.centerOn(this.start.x, this.start.z)
  }

  frameShore() {
    const { x, z } = this.start
    let shore = null
    let nearest = 33 ** 2
    for (let oz = -32; oz <= 32; oz++) {
      for (let ox = -32; ox <= 32; ox++) {
        const distance = ox * ox + oz * oz
        if (distance >= nearest || !this.inMap(x + ox, z + oz) || this.kindAt(x + ox, z + oz) === 0) continue
        nearest = distance
        shore = [ox, oz]
      }
    }
    if (!shore || nearest < 16) return

    const [ox, oz] = shore
    const offset = Math.min(0.45, 11 / Math.sqrt(nearest))
    this.angle = Math.atan2(-ox, -oz) + ANGLE * 0.35
    this.centerOn(x + ox * offset, z + oz * offset)
  }

  initialSpan() {
    return this.aspect < 1
      ? Math.max(28, 46 * this.aspect)
      : 61 / Math.max(1.35, this.aspect)
  }

  zoomBy(factor) {
    this.span = THREE.MathUtils.clamp(this.span / factor, 10, 125 / Math.max(1, this.aspect / 1.4))
    this.schedule()
  }

  rotateBy(steps) {
    this.angle += steps * Math.PI / 4
    this.schedule()
  }

  resize() {
    const width = Math.max(1, this.canvas.clientWidth)
    const height = Math.max(1, this.canvas.clientHeight)
    this.width = width
    this.height = height
    this.aspect = width / height
    this.renderer.setSize(width, height, false)
    this.schedule()
  }

  updateCamera() {
    const half = this.span * 0.5
    this.camera.left = -half * this.aspect
    this.camera.right = half * this.aspect
    this.camera.top = half
    this.camera.bottom = -half
    this.camera.updateProjectionMatrix()
    this.target.y = this.groundAt(this.target.x, this.target.z)
    this.cameraDirection.set(Math.sin(this.angle) * 120, 132, Math.cos(this.angle) * 120)
    this.camera.position.copy(this.target).add(this.cameraDirection)
    this.camera.lookAt(this.target)
    this.camera.updateMatrixWorld()
  }

  schedule() {
    if (this.frame) return
    this.frame = window.requestAnimationFrame(() => {
      this.frame = null
      if (!this.terrain) return
      this.updateCamera()
      this.updateChunks()
      this.renderer.render(this.scene, this.camera)
    })
  }

  projectToGround(nx, ny) {
    this.raycaster.setFromCamera(this.ndc.set(nx, ny), this.camera)
    const ray = this.raycaster.ray
    let distance = (0 - ray.origin.y) / ray.direction.y
    for (let iteration = 0; iteration < 7; iteration++) {
      ray.at(distance, this.worldPoint)
      distance = (this.groundAt(this.worldPoint.x, this.worldPoint.z) - ray.origin.y) / ray.direction.y
    }
    ray.at(distance, this.worldPoint)
    return { x: this.worldPoint.x, z: this.worldPoint.z }
  }

  pick(clientX, clientY) {
    if (!this.size) return null
    const rect = this.canvas.getBoundingClientRect()
    const xNdc = (clientX - rect.left) / Math.max(1, rect.width) * 2 - 1
    const yNdc = -((clientY - rect.top) / Math.max(1, rect.height) * 2 - 1)
    this.updateCamera()
    const position = this.projectToGround(xNdc, yNdc)
    const x = Math.floor(position.x)
    const z = Math.floor(position.z)
    return this.inMap(x, z) ? { x, z } : null
  }

  pan(dx, dy) {
    const unit = this.span / this.height
    const cos = Math.cos(this.angle)
    const sin = Math.sin(this.angle)
    const vertical = dy * unit * Math.hypot(120, 132) / 132
    this.centerOn(this.target.x - 0.5 - dx * unit * cos - vertical * sin,
      this.target.z - 0.5 + dx * unit * sin - vertical * cos)
  }

  wheel(event) {
    event.preventDefault()
    const before = this.pick(event.clientX, event.clientY)
    this.zoomBy(Math.exp(-THREE.MathUtils.clamp(event.deltaY, -120, 120) * 0.0025))
    const after = this.pick(event.clientX, event.clientY)
    if (before && after) this.centerOn(this.target.x - 0.5 + before.x - after.x,
      this.target.z - 0.5 + before.z - after.z)
  }

  pointerDown(event) {
    if (event.button > 2) return
    this.canvas.setPointerCapture(event.pointerId)
    this.pointers.set(event.pointerId, {
      startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, moved: false,
      start: this.pick(event.clientX, event.clientY),
      build: event.pointerType !== 'touch' && event.button === 0 && !event.shiftKey && this.dragBuild,
      click: event.button === 0 && !event.shiftKey
    })
    if (this.pointers.size > 1) {
      for (const pointer of this.pointers.values()) pointer.moved = true
    }
  }

  pointerMove(event) {
    const point = this.pointers.get(event.pointerId)
    if (!point) {
      const current = this.pick(event.clientX, event.clientY)
      this.onHover?.(current?.x ?? null, current?.z ?? null, event)
      return
    }

    const x = event.clientX
    const y = event.clientY
    const dx = x - point.x
    const dy = y - point.y
    const wasMoving = point.moved
    if (!point.moved) point.moved = Math.hypot(x - point.startX, y - point.startY) > 6
    if (this.pointers.size > 1) {
      const other = Array.from(this.pointers.values()).find(candidate => candidate !== point)
      const before = Math.hypot(point.x - other.x, point.y - other.y)
      const after = Math.hypot(x - other.x, y - other.y)
      if (before > 3 && after > 3) this.zoomBy(after / before)
      this.pan(dx * 0.5, dy * 0.5)
    } else if (point.moved && point.build) {
      const current = this.pick(x, y)
      this.onDragMove?.(point.start, current, event)
    } else if (point.moved) {
      this.pan(wasMoving ? dx : x - point.startX, wasMoving ? dy : y - point.startY)
    }
    point.x = x
    point.y = y
  }

  pointerUp(event) {
    const point = this.pointers.get(event.pointerId)
    if (!point) return
    this.pointers.delete(event.pointerId)
    const current = this.pick(event.clientX, event.clientY)
    if (point.moved && point.build) this.onDragEnd?.(point.start, current, event)
    else if (!point.moved && point.click && current) this.onPick?.(current.x, current.z, event)
  }

  pointerCancel(event) {
    const point = this.pointers.get(event.pointerId)
    if (!point) return
    this.pointers.delete(event.pointerId)
    if (point.moved && point.build) this.onDragEnd?.(point.start, null, event)
    this.onHover?.(null, null, event)
  }

  dispose() {
    this.resizeObserver.disconnect()
    for (const [type, handler, options] of this.events) this.canvas.removeEventListener(type, handler, options)
    if (this.frame) window.cancelAnimationFrame(this.frame)
    this.clearChunks()
    this.setPreview([])
    this.setOverlay(null)
    this.setSelection(null, null)
    if (this.frame) window.cancelAnimationFrame(this.frame)
    for (const resource of [
      this.box, this.cone, this.round, this.roof, this.flat, this.shadow, this.shadowMaterial, this.shadowTexture,
      this.modelMaterial, this.terrainMaterial, this.waterMaterial, this.surfaceMaterial, this.outlineMaterial,
      this.oceanGeometry, this.oceanMaterial
    ]) resource.dispose()
    this.renderer.dispose()
  }
}

function rowWindows(body, floors, width, depth, color, add, box) {
  for (let floor = 0; floor < floors; floor++) {
    const y = (floor + 0.67) * body / (floors + 0.25) + 0.05
    const size = Math.min(0.13, body * 0.30)
    for (const offset of [-0.17, 0.17]) {
      add(box, offset, y, depth * 0.504, 0.14, size, 0.02, color)
      add(box, width * 0.504, y, offset, 0.02, size, 0.14, color)
    }
  }
}
