<template>
  <div id="gl">
    <TresCanvas
      clear-color="#ffffff"
      :antialias="msaa"
      power-preference="high-performance"
      :tone-mapping="NeutralToneMapping"
      :tone-mapping-exposure="1"
      :output-color-space="SRGBColorSpace"
      :shadows="true"
      :shadow-map-type="PCFShadowMap"
      :dpr="dpr"
    >
      <TresPerspectiveCamera :fov="FOV" :aspect="W / H" :near="1" :far="100" :position="[0, 0, DIST]" />
      <TresDirectionalLight ref="key" :intensity="1.9" :position="[-5, 8, 12]" cast-shadow />
      <TresDirectionalLight :intensity="0.55" :position="[9, 1, 6]" />
      <TresHemisphereLight :args="['#ffffff', '#dadce0', 0.55]" />
      <SceneModels :scene="scene" @ready="(api) => emit('ready', api)" />
    </TresCanvas>
  </div>
</template>

<script setup lang="ts">
// Camada 3D: modelos clay (GLB do Blender) posicionados em PIXELS do palco 1920×1080.
import { NeutralToneMapping, PCFShadowMap, SRGBColorSpace } from 'three'
import type { DirectionalLight } from 'three'
import SceneModels from './SceneModels.vue'
import { W, H, FOV, DIST } from '../../lib/stage3d'
import type { DeckSceneApi, ResolvedDeckScene } from '../../../types/deck'

const props = withDefaults(defineProps<{ scene: ResolvedDeckScene; scale?: number }>(), { scale: 1 })
const emit = defineEmits<{ ready: [api: DeckSceneApi] }>()
const dpr = computed(() => Math.min(2, Math.max(0.5, (window.devicePixelRatio || 1) * props.scale)))
// MSAA só em telas de densidade baixa: com dpr ≥ 1,5 a própria densidade suaviza as bordas, e o MSAA 4× num
// canvas 4K é o maior custo de GPU em placas integradas. Fixado na montagem (o contexto WebGL não troca depois).
const msaa = dpr.value < 1.5

// luz principal: sombra suave (clay). three ≥ 0.18x removeu PCFSoftShadowMap → PCFShadowMap + radius.
const SHADOW_RADIUS = 2
// (o ref do template pode vir como o próprio objeto three ou como o wrapper { instance } do Tres)
const key = shallowRef<DirectionalLight | { instance?: DirectionalLight } | null>(null)
watch(
  key,
  (k) => {
    const light = k && 'isObject3D' in k && k.isObject3D ? k : k && 'instance' in k ? k.instance : undefined
    if (!light) return
    light.shadow.mapSize.set(2048, 2048)
    Object.assign(light.shadow.camera, { left: -10, right: 10, top: 7, bottom: -7, near: 1, far: 50 })
    light.shadow.camera.updateProjectionMatrix()
    light.shadow.bias = -0.0004
    light.shadow.normalBias = 0.025
    light.shadow.radius = SHADOW_RADIUS
    if ('intensity' in light.shadow) light.shadow.intensity = 0.5
  },
  { immediate: true },
)
</script>
