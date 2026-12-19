import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useColorModeValue, usePrefersReducedMotion } from '@chakra-ui/react'
import { DogContainer } from './voxel-dog-loader'
import { useApp } from '../../context/AppContext'
import { makeBookScene } from './book-model'

const turn = 2 * Math.PI
const turnSeconds = 24

function disposeScene(scene) {
  const resources = new Set()
  scene.traverse(obj => {
    if (obj.geometry) resources.add(obj.geometry)
    if (!obj.material) return
    for (const mat of [obj.material].flat()) {
      resources.add(mat)
      if (mat.map) resources.add(mat.map)
    }
  })
  resources.forEach(resource => resource.dispose())
}

export default function BookStage() {
  const { lang } = useApp()
  const zh = lang === 'zh'
  const dark = useColorModeValue(false, true)
  const canvas = useRef(null)
  const [unavailable, setUnavailable] = useState(false)
  const [open, setOpen] = useState(true)
  const reducedMotion = usePrefersReducedMotion()
  const controls = useRef({ yaw: -0.41, elevation: 0.46, resumeAt: 0, invalidate: () => {} })
  const drag = useRef(null)
  const dragged = useRef(false)

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const context = el.getContext('webgl2', { alpha: true, antialias: true })
    if (!context) {
      setUnavailable(true)
      return
    }
    const renderer = new THREE.WebGLRenderer({ canvas: el, context, alpha: true, antialias: true })
    const scene = new THREE.Scene()
    const camera = new THREE.OrthographicCamera(-3, 3, 3, -3, 0.1, 50)
    const updateBook = makeBookScene(scene)
    const state = controls.current
    let amount = 0.68
    let previous = 0
    let frame = 0
    let visible = false

    function invalidate() {
      if (!frame && visible && !document.hidden) frame = requestAnimationFrame(render)
    }

    function render(now) {
      frame = 0
      const delta = Math.min((now - previous) / 1000, 0.06)
      previous = now
      if (!state.reducedMotion && !drag.current && now > state.resumeAt) {
        const speed = THREE.MathUtils.smoothstep(now - state.resumeAt, 0, 600)
        state.yaw = (state.yaw + delta * speed * turn / turnSeconds) % turn
      }
      const goal = state.open ? 1 : 0
      amount = state.reducedMotion ? goal : THREE.MathUtils.damp(amount, goal, 6, delta)
      if (Math.abs(goal - amount) < 0.001) amount = goal
      const target = 1.04
      camera.position.set(0, target + 12 * Math.sin(state.elevation), 12 * Math.cos(state.elevation))
      camera.lookAt(0, target, 0)
      updateBook(amount, state.yaw, state.dark)
      renderer.render(scene, camera)
      if (!state.reducedMotion) invalidate()
    }
    state.invalidate = invalidate

    const resize = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = el
      if (!height || !width) return
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
      renderer.setSize(width, height, false)
      const aspect = width / height
      camera.top = Math.max(2.03, 2.12 / aspect)
      camera.bottom = -camera.top
      camera.right = camera.top * aspect
      camera.left = -camera.right
      camera.updateProjectionMatrix()
      invalidate()
    })
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      invalidate()
    })
    resize.observe(el)
    intersection.observe(el)
    document.addEventListener('visibilitychange', invalidate)
    el.addEventListener('webglcontextrestored', invalidate)
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      intersection.disconnect()
      document.removeEventListener('visibilitychange', invalidate)
      el.removeEventListener('webglcontextrestored', invalidate)
      disposeScene(scene)
      renderer.dispose()
    }
  }, [])

  useEffect(() => {
    Object.assign(controls.current, { open, reducedMotion, dark })
    controls.current.invalidate()
  }, [open, reducedMotion, dark])

  function startDrag(event) {
    if (!event.isPrimary || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragged.current = false
    const { yaw, elevation } = controls.current
    drag.current = { x: event.clientX, y: event.clientY, yaw, elevation }
  }

  function move(event) {
    const start = drag.current
    if (!start || !event.isPrimary) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!dragged.current && Math.hypot(dx, dy) < 6) return
    dragged.current = true
    const state = controls.current
    state.yaw = start.yaw + dx * turn / event.currentTarget.clientWidth
    if (event.pointerType !== 'touch') {
      state.elevation = THREE.MathUtils.clamp(start.elevation + dy * 0.004, 0.22, 0.54)
    }
    state.invalidate()
  }

  function endDrag(event) {
    if (!event.isPrimary || !drag.current) return
    drag.current = null
    controls.current.resumeAt = performance.now() + 2000
  }

  function rotate(event) {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
    event.preventDefault()
    controls.current.resumeAt = performance.now() + 2000
    controls.current.yaw += event.key === 'ArrowRight' ? 0.2 : -0.2
    controls.current.invalidate()
  }

  const action = open ? (zh ? '合上书本' : 'Close book') : (zh ? '打开书本' : 'Open book')
  return (
    <DogContainer>
      {unavailable ? (
        <img style={{ maxHeight: "100%", borderRadius: 12 }} src="/projects/personal-knowledge-agent.png" alt={zh ? '书与星轨' : 'Book and orbits'} />
      ) : (
        <button style={{ display: 'block', width: '100%', height: '100%', touchAction: 'pan-y pinch-zoom', cursor: 'grab' }}
          type="button" aria-label={action} onKeyDown={rotate}
          onPointerDown={startDrag} onPointerMove={move}
          onPointerCancel={endDrag} onPointerUp={endDrag} onLostPointerCapture={endDrag}
          onClick={event => {
            if (!event.detail || !dragged.current) setOpen(value => !value)
          }}>
          <canvas ref={canvas} style={{ width: '100%', height: '100%' }} aria-hidden="true" />
        </button>
      )}
    </DogContainer>
  )
}
