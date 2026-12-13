import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

const dialog = document.querySelector('dialog')
const stage = document.querySelector('#stage')
const hint = document.querySelector('#hint')
function showCV() {
  dialog.showModal()
  dialog.scrollTop = 0
}
document.querySelector('#open').onclick = showCV
document.querySelector('#back').onclick = () => dialog.close()
document.querySelector('#print').onclick = () => window.print()

function setup() {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(75, 1, 0.03, 100)
  camera.position.set(2, 2, 3)
  const renderer = new THREE.WebGLRenderer({ alpha:true, antialias:true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  const canvas = renderer.domElement
  stage.append(canvas)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.minDistance = 1
  controls.maxDistance = 9
  controls.maxPolarAngle = Math.PI * 0.49
  const sun = new THREE.DirectionalLight(0xffecd9, 2)
  sun.position.set(5,10,7)
  scene.add(sun, new THREE.HemisphereLight(0xfffaff,0xc4bcff,1.35))
  const render = () => renderer.render(scene,camera)
  controls.addEventListener('change', render)
  new ResizeObserver(() => {
    camera.aspect = stage.clientWidth / stage.clientHeight
    camera.fov = THREE.MathUtils.radToDeg(2*Math.atan(0.87 / Math.min(camera.aspect,1)))
    camera.updateProjectionMatrix()
    renderer.setSize(stage.clientWidth,stage.clientHeight)
    render()
  }).observe(stage)

  const ray = new THREE.Raycaster()
  const screens = new Set()
  function hit(event) {
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera({
      x: 2*(event.clientX-rect.left)/rect.width-1,
      y: 1-2*(event.clientY-rect.top)/rect.height
    }, camera)
    const first = ray.intersectObjects(scene.children,true)[0]
    return first && screens.has(first.object)
  }
  let start
  canvas.onpointerdown = event => {
    start = event.isPrimary && event.button === 0 ? new THREE.Vector2(event.clientX,event.clientY) : null
  }
  canvas.onpointermove = event => {
    if (start && start.distanceTo(new THREE.Vector2(event.clientX,event.clientY)) > 6) start = null
    if (!event.buttons) canvas.style.cursor = hit(event) ? 'pointer' : 'grab'
  }
  canvas.onpointerup = event => {
    if (start && hit(event)) showCV()
    start = null
  }
  const draco = new DRACOLoader().setDecoderPath('./draco/')
  const loader = new GLTFLoader().setDRACOLoader(draco)
  return loader.loadAsync('./mini_oficina_export_ready.glb').then(({scene:model}) => {
    // El plano de fondo de Blender cubre el degradado fuera de la oficina.
    model.traverse(part => {
      if (!part.isMesh) return
      const size = new THREE.Box3().setFromObject(part).getSize(new THREE.Vector3())
      if (size.x > 15 && size.z > 15 && size.y < 0.1) part.visible = false
    })
    scene.add(model)
    for (const name of ['Screen','screen']) {
      model.getObjectByName(name)?.traverse(part => {
        if (part.isMesh) screens.add(part)
      })
    }
    hint.textContent = 'Arrastra para girar · Toca la laptop o la TV para ver el CV'
    render()
  }).finally(() => draco.dispose())
}
Promise.resolve().then(setup).catch(error => {
  console.error(error)
  hint.textContent = 'Oficina 3D no disponible · Usa Ver mi CV'
})
