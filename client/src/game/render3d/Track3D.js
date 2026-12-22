import { BoxGeometry, CylinderGeometry, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three'
import { COLORS, RENDER3D, ROAD, WORLD } from '../config/gameConfig.js'
import { sceneryAt } from '../entities/Road.js'
import { hash01, paintAsphalt, paintGrass } from '../render/roadArt.js'
import { sceneZ } from './camera.js'
import { growing, paintTexture } from './materials.js'
import { PartBuilder, painted } from './PartBuilder.js'

// The ground reaches a little past both ends of the simulated road; the
// far end is lost in the haze.
const FAR_Y = -30
const NEAR_Y = WORLD.height + 60
const LENGTH = NEAR_Y - FAR_Y
const CENTER_Z = (sceneZ(FAR_Y) + sceneZ(NEAR_Y)) / 2

// Texture tiles. The road tile holds whole lane dashes and asphalt tiles.
const DASH_PERIOD = ROAD.dashLength + ROAD.dashGap
const ROAD_TILE = DASH_PERIOD * 4
const GRASS_TILE = 96
const GRASS_WIDTH = 288
const KERB_TILE = ROAD.kerbSegment * 2
const KERB_HEIGHT = 1.5

/** Road, kerbs, grass and roadside scenery, scrolled by distance. */
export class Track3D {
  /** `hazeEnd` is a shared uniform: the view depth where the haze is solid. */
  constructor({ toon, outline, shadow }, anisotropy, hazeEnd) {
    this.group = new Group()
    this.disposables = []
    this.scrolling = []
    this.addGround(anisotropy)
    this.addScenery([toon, outline, shadow].map((material) => growing(material, hazeEnd)))
  }

  addGround(anisotropy) {
    const strip = (width, x, y, tile, pixelsPerUnit, tileWidth, paint) => {
      const texture = paintTexture(tileWidth, tile, pixelsPerUnit, paint, { repeat: true })
      texture.anisotropy = anisotropy
      texture.repeat.set(width / tileWidth, LENGTH / tile)
      const material = new MeshBasicMaterial({ map: texture })
      const geometry = new PlaneGeometry(width, LENGTH).rotateX(-Math.PI / 2)
      const mesh = new Mesh(geometry, material)
      mesh.position.set(x, y, CENTER_Z)
      this.group.add(mesh)
      this.scrolling.push({ texture, tile })
      this.disposables.push(texture, material, geometry)
      return material
    }
    strip(ROAD.width, 0, 0, ROAD_TILE, 5, ROAD.width, paintRoad)
    const outer = ROAD.width / 2 + ROAD.kerbWidth
    for (const side of [-1, 1]) {
      strip(GRASS_WIDTH, side * (outer + GRASS_WIDTH / 2), -0.05, GRASS_TILE, 5, GRASS_TILE, (ctx) => paintGrass(ctx, GRASS_TILE, 110))
      this.addKerb(side, anisotropy)
    }
  }

  addKerb(side, anisotropy) {
    const texture = paintTexture(1, KERB_TILE, 8, (ctx) => {
      ctx.fillStyle = COLORS.kerbA
      ctx.fillRect(0, 0, 1, KERB_TILE / 2)
      ctx.fillStyle = COLORS.kerbB
      ctx.fillRect(0, KERB_TILE / 2, 1, KERB_TILE / 2)
    }, { repeat: true })
    texture.anisotropy = anisotropy
    texture.repeat.set(1, LENGTH / KERB_TILE)
    const top = new MeshBasicMaterial({ map: texture })
    // The side face is the same stripes, darker.
    const flank = new MeshBasicMaterial({ map: texture, color: '#a9a9b8' })
    const x = side * (ROAD.width / 2 + ROAD.kerbWidth / 2)
    const plane = new PlaneGeometry(ROAD.kerbWidth, LENGTH).rotateX(-Math.PI / 2)
    const topMesh = new Mesh(plane, top)
    topMesh.position.set(x, KERB_HEIGHT, CENTER_Z)
    const wall = new PlaneGeometry(KERB_HEIGHT, LENGTH).rotateX(-Math.PI / 2).rotateZ((side * Math.PI) / 2)
    const wallMesh = new Mesh(wall, flank)
    wallMesh.position.set(side * (ROAD.width / 2), KERB_HEIGHT / 2, CENTER_Z)
    const edge = new BoxGeometry(0.6, KERB_HEIGHT + 0.1, LENGTH)
    const edgeMaterial = new MeshBasicMaterial({ color: COLORS.outline })
    const edgeMesh = new Mesh(edge, edgeMaterial)
    edgeMesh.position.set(x + (side * ROAD.kerbWidth) / 2, KERB_HEIGHT / 2, CENTER_Z)
    this.group.add(topMesh, wallMesh, edgeMesh)
    this.scrolling.push({ texture, tile: KERB_TILE })
    this.disposables.push(texture, top, flank, plane, wall, edge, edgeMaterial)
  }

  /** Trees, bushes and rocks: one instanced mesh per kind. */
  addScenery([toon, outline, shadow]) {
    this.scenery = new Group()
    this.group.add(this.scenery)
    this.slots = Math.ceil((NEAR_Y - FAR_Y) / ROAD.scenerySpacing) + 1
    this.firstSlot = null
    const capacity = this.slots * 2 * RENDER3D.sceneryColumns.length
    this.kinds = {}
    const ground = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    this.disposables.push(ground, toon, outline, shadow)
    for (const [kind, build] of Object.entries(SCENERY)) {
      const geometry = painted(build())
      const meshes = [
        new InstancedMesh(geometry, toon, capacity),
        new InstancedMesh(geometry, outline, capacity),
        new InstancedMesh(ground, shadow, capacity),
      ]
      for (const mesh of meshes) {
        // The instances are always around the camera; skip the bounds check.
        mesh.frustumCulled = false
        this.scenery.add(mesh)
      }
      this.kinds[kind] = meshes
      this.disposables.push(geometry, ...meshes)
    }
  }

  /**
   * Fills the instances for the visible slots. Slot k sits at road position
   * k x scenerySpacing, as in the 2D view, so the group only has to slide
   * until a new slot comes into range.
   */
  fillScenery(firstSlot) {
    const counts = {}
    for (const kind of Object.keys(this.kinds)) counts[kind] = 0
    for (let k = firstSlot; k < firstSlot + this.slots; k++) {
      RENDER3D.sceneryColumns.forEach((column, c) => {
        for (let side = 0; side < 2; side++) {
          // Column 0 matches the 2D view; the others fill the wider verge.
          const seed = k + c * 1009
          const kind = sceneryAt(seed, side)
          if (!kind) continue
          const spread = hash01(seed * 7 + side * 3 + 1)
          const x = (side === 0 ? -1 : 1) * (ROAD.width / 2 + ROAD.kerbWidth + column + spread * 8)
          const z = -k * ROAD.scenerySpacing + hash01(seed * 5 + side) * 16
          const size = 0.85 + hash01(seed * 11 + side) * 0.4
          const [body, rim, shade] = this.kinds[kind]
          const i = counts[kind]++
          position.set(x, 0, z)
          turn.setFromAxisAngle(UP, spread * Math.PI * 2)
          matrix.compose(position, turn, scale.setScalar(size))
          body.setMatrixAt(i, matrix)
          rim.setMatrixAt(i, matrix)
          const reach = SHADOW_SIZE[kind] * size
          position.set(x + reach * 0.1, 0.05, z + reach * 0.08)
          matrix.compose(position, turn.identity(), scale.set(reach, 1, reach))
          shade.setMatrixAt(i, matrix)
        }
      })
    }
    for (const [kind, meshes] of Object.entries(this.kinds)) {
      for (const mesh of meshes) {
        mesh.count = counts[kind]
        mesh.instanceMatrix.needsUpdate = true
      }
    }
  }

  update(distance) {
    for (const { texture, tile } of this.scrolling) texture.offset.y = (distance / tile) % 1
    // World y of slot k is distance - k x spacing; keep those before NEAR_Y.
    const first = Math.ceil((distance - NEAR_Y) / ROAD.scenerySpacing)
    if (first !== this.firstSlot) {
      this.firstSlot = first
      this.fillScenery(first)
    }
    this.scenery.position.z = sceneZ(distance)
  }

  dispose() {
    for (const item of this.disposables) item.dispose()
  }
}

const UP = new Vector3(0, 1, 0)
const position = new Vector3()
const scale = new Vector3()
const turn = new Quaternion()
const matrix = new Matrix4()

function paintRoad(ctx) {
  // The asphalt pattern repeats every 64 units; stretch it slightly so a
  // whole number of repeats fits the tile.
  ctx.save()
  ctx.scale(1, ROAD_TILE / 128)
  for (const y of [0, 64]) {
    ctx.save()
    ctx.translate(0, y)
    paintAsphalt(ctx, ROAD.width)
    ctx.restore()
  }
  ctx.restore()
  ctx.fillStyle = COLORS.roadEdgeShadow
  ctx.fillRect(0, 0, 3, ROAD_TILE)
  ctx.fillRect(ROAD.width - 3, 0, 3, ROAD_TILE)
  ctx.fillStyle = COLORS.edgeLine
  ctx.fillRect(3, 0, ROAD.edgeLineWidth, ROAD_TILE)
  ctx.fillRect(ROAD.width - 3 - ROAD.edgeLineWidth, 0, ROAD.edgeLineWidth, ROAD_TILE)
  ctx.fillStyle = COLORS.laneDash
  for (let lane = 1; lane < ROAD.laneCount; lane++) {
    const x = lane * ROAD.laneWidth - ROAD.dashWidth / 2
    for (let y = ROAD.dashGap / 2; y < ROAD_TILE; y += DASH_PERIOD) {
      ctx.beginPath()
      ctx.roundRect(x, y, ROAD.dashWidth, ROAD.dashLength, 1)
      ctx.fill()
    }
  }
}

const SHADOW_SIZE = { tree: 21, bush: 15, rock: 10 }

function blob(x, y, z, r, squash = 1) {
  return new IcosahedronGeometry(r, 1).scale(1, squash, 1).translate(x, y, z)
}

const SCENERY = {
  tree() {
    const parts = new PartBuilder()
    parts.add(new CylinderGeometry(1.3, 1.8, 8, 7).translate(0, 4, 0), '#8a5a35')
    parts.add(blob(0, 12, 0, 6.4), '#3f9e48')
    parts.add(blob(-3.6, 10, 2.4, 4.2), '#3f9e48')
    parts.add(blob(3.8, 10.4, -1.6, 4.4), '#3f9e48')
    parts.add(blob(-0.6, 16.6, -0.4, 4.2), '#56b557')
    return parts.build()
  },
  bush() {
    const parts = new PartBuilder()
    parts.add(blob(-3, 2.4, 0, 3.6), '#4aa84f')
    parts.add(blob(3, 2.2, 0.6, 3.4), '#4aa84f')
    parts.add(blob(0, 3.6, -0.6, 4), '#5abb58')
    for (const [x, y, z] of [[-3.4, 5.7, 1], [1, 7.2, 0.8], [4.2, 4.9, 1.8], [-0.8, 5.4, 3.2]]) parts.add(blob(x, y, z, 0.8), '#ffd84a')
    return parts.build()
  },
  rock() {
    return new PartBuilder()
      .add(new IcosahedronGeometry(3.4, 0).scale(1.2, 0.75, 1).translate(0, 1.6, 0), '#9aa0ab')
      .add(new IcosahedronGeometry(1.8, 0).translate(3.4, 0.9, 1.6), '#b4bac4')
      .build()
  },
}
