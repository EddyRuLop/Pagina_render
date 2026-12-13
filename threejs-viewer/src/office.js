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
  const displays = new Map()
  const switchButton = document.querySelector('#switch')
  const scrollPositions = new Map()
  let office
  let nextScreen
  let flight
  function frame() {
    if (!flight) return
    const { center, normal, width, height, position, target, progress } = flight
    const size = Math.min(stage.clientWidth * 0.9, stage.clientHeight * 0.84 * width / height)
    const distance = width * camera.getFocalLength() * stage.clientWidth / (camera.getFilmWidth() * size)
    const destination = center.clone().addScaledVector(normal, distance)
    camera.position.lerpVectors(position, destination, progress)
    // Al cambiar de pantalla, salimos por encima de la laptop antes de girar.
    if (flight.switching) {
      const arc = 4 * progress * (1 - progress)
      camera.position.y += 0.28 * arc
      camera.position.z += 0.44 * arc
    }
    camera.lookAt(target.clone().lerp(center, progress))
    dialog.style.setProperty('--screen-width', size + 'px')
    dialog.style.setProperty('--screen-height', size * height / width + 'px')
  }
  new ResizeObserver(() => {
    camera.aspect = stage.clientWidth / stage.clientHeight
    camera.fov = THREE.MathUtils.radToDeg(2*Math.atan(0.49 / Math.min(camera.aspect,1)))
    camera.updateProjectionMatrix()
    renderer.setSize(stage.clientWidth,stage.clientHeight)
    frame()
    render()
  }).observe(stage)

  function travel(opening) {
    document.body.classList.toggle('zoom', opening)
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1150
    const startTime = performance.now()
    function animate(now) {
      const t = duration ? THREE.MathUtils.clamp((now - startTime) / duration, 0, 1) : 1
      const eased = THREE.MathUtils.smootherstep(t, 0, 1)
      flight.progress = opening ? eased : 1 - eased
      frame()
      render()
      if (t < 1) return requestAnimationFrame(animate)
      if (opening) {
        const tv = flight.name === 'screen'
        dialog.classList.add('embedded')
        dialog.classList.toggle('tv', tv)
        dialog.setAttribute('aria-labelledby', tv ? 'projects-heading' : 'nombre')
        switchButton.textContent = tv ? '← CV en laptop' : 'Proyectos en TV →'
        switchButton.hidden = displays.size < 2
        showCV()
        dialog.scrollTop = scrollPositions.get(flight.name) ?? 0
      } else {
        flight = null
        controls.enabled = true
        controls.update()
        document.body.inert = false
      }
    }
    requestAnimationFrame(animate)
  }

  function enterScreen(name) {
    const display = displays.get(name)
    const tv = name === 'screen'
    if (!flight) {
      office = { position: camera.position.clone(), target: controls.target.clone() }
      scrollPositions.clear()
    }
    controls.enabled = false
    document.body.inert = true
    // La TV usa el plano XY y mira hacia el interior de la oficina (+X mundial).
    // La laptop usa XZ y mira hacia -Y en sus coordenadas locales.
    display.geometry.computeBoundingBox()
    const box = display.geometry.boundingBox
    const size = box.getSize(new THREE.Vector3()).multiply(display.getWorldScale(new THREE.Vector3()))
    flight = {
      center: display.localToWorld(box.getCenter(new THREE.Vector3())),
      name, switching: Boolean(flight),
      normal: tv ? new THREE.Vector3(1,0,0) : new THREE.Vector3(0,-1,0).transformDirection(display.matrixWorld),
      width: size.x, height: tv ? size.y : size.z, progress: 0,
      position: camera.position.clone(), target: flight?.center ?? office.target
    }
    travel(true)
  }
  switchButton.onclick = () => {
    scrollPositions.set(flight.name, dialog.scrollTop)
    nextScreen = flight.name === 'screen' ? 'Screen' : 'screen'
    dialog.close()
  }
  dialog.addEventListener('close', () => {
    if (!flight) return
    dialog.classList.remove('embedded', 'tv')
    dialog.setAttribute('aria-labelledby', 'nombre')
    switchButton.hidden = true
    if (nextScreen) {
      enterScreen(nextScreen)
      nextScreen = null
      return
    }
    Object.assign(flight, office, { switching: false })
    travel(false)
  })

  const ray = new THREE.Raycaster()
  const screens = new Map()
  function hit(event) {
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera({
      x: 2*(event.clientX-rect.left)/rect.width-1,
      y: 1-2*(event.clientY-rect.top)/rect.height
    }, camera)
    const first = ray.intersectObjects(scene.children,true)[0]
    return first && screens.get(first.object)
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
    const screen = start && !flight && hit(event)
    if (displays.has(screen)) enterScreen(screen)
    else if (screen) showCV()
    start = null
  }
  const draco = new DRACOLoader().setDecoderPath('./draco/')
  const loader = new GLTFLoader().setDRACOLoader(draco)
  return loader.loadAsync('./mini_oficina_export_ready.glb').then(({scene:model}) => {
    model.getObjectByName('Fondo')?.removeFromParent()
    model.scale.setScalar(0.25)
    model.position.y = -1.56
    scene.add(model)
    for (const name of ['Screen','screen']) {
      model.getObjectByName(name)?.traverse(part => {
        if (!part.isMesh) return
        screens.set(part, name)
        if (name === 'screen' || part.material.name === 'ecran') displays.set(name, part)
      })
    }
    hint.textContent = 'Arrastra para girar · Laptop para el CV · TV para los proyectos'
    render()
  }).finally(() => draco.dispose())
}
Promise.resolve().then(setup).catch(error => {
  console.error(error)
  hint.textContent = 'Oficina 3D no disponible · Usa Ver mi CV'
})

