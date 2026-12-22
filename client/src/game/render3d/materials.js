import {
  BackSide,
  CanvasTexture,
  DataTexture,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  RedFormat,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'
import { COLORS } from '../config/gameConfig.js'

const OUTLINE_WIDTH = 0.42

/** Cel shading: light falls in three flat steps instead of a gradient. */
export function createToonMaterial() {
  const steps = new DataTexture(new Uint8Array([95, 170, 255]), 3, 1, RedFormat)
  steps.minFilter = steps.magFilter = NearestFilter
  steps.needsUpdate = true
  return new MeshToonMaterial({ vertexColors: true, gradientMap: steps })
}

/**
 * Cartoon outline: the same shape again, slightly swollen, dark, and with
 * only its far side drawn, so it shows as a rim around the real one.
 */
export function createOutlineMaterial() {
  const material = new MeshBasicMaterial({ color: COLORS.outline, side: BackSide })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 outlineNormal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += outlineNormal * ${OUTLINE_WIDTH.toFixed(2)};`)
  }
  return material
}

/**
 * A copy of a material for roadside scenery, which grows out of the ground
 * as it leaves the haze. Tall trees would otherwise stand out as pale
 * shapes against the hills. `far` is a shared uniform: { value: depth }.
 */
export function growing(material, far) {
  const copy = material.clone()
  const base = material.onBeforeCompile
  copy.onBeforeCompile = (shader, renderer) => {
    base.call(copy, shader, renderer)
    shader.uniforms.growFar = far
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float growFar;')
      .replace(
        '#include <project_vertex>',
        `float originDepth = -(modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).z;
        transformed *= 1.0 - smoothstep(growFar - 45.0, growFar - 5.0, originDepth);
        #include <project_vertex>`,
      )
  }
  // Without its own key Three.js would reuse the original's shader.
  copy.customProgramCacheKey = () => `growing-${material.uuid}`
  return copy
}

/** Paints a texture with Canvas, in world units. */
export function paintTexture(width, height, pixelsPerUnit, paint, { repeat = false } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * pixelsPerUnit)
  canvas.height = Math.round(height * pixelsPerUnit)
  const ctx = canvas.getContext('2d')
  ctx.scale(canvas.width / width, canvas.height / height)
  paint(ctx)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  if (repeat) texture.wrapS = texture.wrapT = RepeatWrapping
  return texture
}

/** Soft round shadow, stretched to fit whatever casts it. */
export function createShadowMaterial() {
  const texture = paintTexture(1, 1, 64, (ctx) => {
    const glow = ctx.createRadialGradient(0.5, 0.5, 0.2, 0.5, 0.5, 0.5)
    glow.addColorStop(0, 'rgba(10, 14, 24, 0.42)')
    glow.addColorStop(1, 'rgba(10, 14, 24, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, 1, 1)
  })
  return new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
}
