import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import ForceGraph3D from 'react-force-graph-3d';
import * as THREE from 'three';
import SpriteText from 'three-spritetext';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { useTranslation } from 'react-i18next';
import { colorOf, GRAPH_THEME } from '../colors.js';
import { idOf, tooltipHtml, useActiveSet, useElementSize, useGraphClick, useGraphData } from './useGraphData.js';

const radius = (n) => 3.4 + Math.sqrt(n.degree || 0) * 2.1;
const NO_INSETS = { left: 0, right: 0, top: 0, bottom: 0 };
const NOOP = () => {};
const raycaster = new THREE.Raycaster();
const SPHERE = new THREE.SphereGeometry(1, 32, 24);
const LINK_3D = {
  dark: { link: '#3b4266', active: '#c4b5fd', dim: '#161a2e' },
  light: { link: '#b4bccd', active: '#6d4aff', dim: '#e6e9f1' },
};

function makeStarfield() {
  const count = 2200;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 900 + Math.random() * 1600;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({ color: '#9aa8e8', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.7, fog: false });
  return new THREE.Points(geo, mat);
}

const Graph3D = forwardRef(function Graph3D(
  { graph, hiddenTypes, visibleIds, selectedId, highlightIds, showLabels, autoRotate, theme, insets = NO_INSETS, onSelect }, ref,
) {
  const { t } = useTranslation();
  const fgRef = useRef();
  const fitted = useRef(false);
  const bloomRef = useRef();
  const starsRef = useRef();
  const [wrapRef, size] = useElementSize();
  const [hoverId, setHoverId] = useState(null);
  const { data, neighbors, cache } = useGraphData(graph, hiddenTypes, visibleIds);
  const active = useActiveSet({ highlightIds, hoverId, selectedId, neighbors });
  const colors = GRAPH_THEME[theme];
  const linkColors = LINK_3D[theme];
  const dark = theme === 'dark';
  // Il view offset della camera centra la scena fra i pannelli; il padding ne compensa la larghezza.
  const offsetX = (insets.left - insets.right) / 2;
  const fitPadding = 40 + (insets.left + insets.right) / 6;
  const fitPaddingRef = useRef(fitPadding);
  fitPaddingRef.current = fitPadding;

  // Stato corrente letto dagli oggetti three creati dalla libreria.
  const visualState = useRef({});
  visualState.current = { active, showLabels, selectedId };

  const applyVisual = useCallback((node) => {
    const obj = node.__threeObj;
    if (!obj?.userData.mesh) return;
    const { active: act, showLabels: labels, selectedId: sel } = visualState.current;
    const dim = act && !act.has(node.id);
    const on = act && act.has(node.id);
    obj.userData.mesh.material.opacity = dim ? 0.1 : 0.95;
    obj.userData.mesh.material.emissiveIntensity = obj.userData.baseEmissive * (on ? 1.25 : 1);
    obj.userData.mesh.scale.setScalar(radius(node) * (node.id === sel ? 1.35 : 1));
    obj.userData.label.visible = labels && !dim && (Boolean(on) || node.degree >= 4 || node.id === sel);
  }, []);

  const nodeThreeObject = useCallback((node) => {
    const color = new THREE.Color(colorOf(node.type));
    const baseEmissive = dark ? 0.5 : 0.12;
    const mesh = new THREE.Mesh(SPHERE, new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: baseEmissive, roughness: 0.3, metalness: 0.15, transparent: true, opacity: 0.95,
    }));
    mesh.scale.setScalar(radius(node));
    const label = new SpriteText(node.name, 5, colors.label3d);
    label.fontFace = "'Inter Variable', Inter, system-ui, sans-serif";
    label.fontWeight = '600';
    label.backgroundColor = colors.labelBg;
    label.padding = [3, 1.6];
    label.borderRadius = 3.5;
    label.position.y = -(radius(node) + 6.5);
    label.material.depthWrite = false;
    // three.js colpisce anche gli oggetti invisibili: un'etichetta nascosta coprirebbe i nodi dietro.
    const labelRaycast = label.raycast.bind(label);
    label.raycast = (rc, hits) => { if (label.visible) labelRaycast(rc, hits); };
    const group = new THREE.Group();
    group.add(mesh, label);
    group.userData = { mesh, label, baseEmissive, nodeId: node.id };
    node.__threeObj = group;
    applyVisual(node);
    return group;
  }, [dark, colors, applyVisual]);

  useEffect(() => {
    for (const node of data.nodes) applyVisual(node);
  }, [active, showLabels, selectedId, data, applyVisual]);

  // Scena: bloom, stelle, nebbia
  useEffect(() => {
    const fg = fgRef.current;
    if (!fg) return;
    if (!bloomRef.current) {
      bloomRef.current = new UnrealBloomPass(new THREE.Vector2(size.width, size.height), 1.0, 0.55, 0.5);
      fg.postProcessingComposer().addPass(bloomRef.current);
    }
    bloomRef.current.enabled = dark;
    if (!starsRef.current) {
      starsRef.current = makeStarfield();
      fg.scene().add(starsRef.current);
    }
    starsRef.current.visible = dark;
    fg.scene().fog = new THREE.FogExp2(GRAPH_THEME[theme].background, dark ? 0.0011 : 0.0009);
  }, [dark, theme, size.width, size.height]);

  // Centra il grafo nell'area visibile fra i pannelli laterali.
  useEffect(() => {
    const cam = fgRef.current?.camera();
    if (!cam) return;
    if (offsetX) cam.setViewOffset(size.width, size.height, -offsetX, 0, size.width, size.height);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
  }, [offsetX, size.width, size.height]);

  // Alla fine del trascinamento di un nodo (che scatta anche con un semplice click) la libreria
  // invia al documento un finto pointerup "touch". OrbitControls, che sta ancora gestendo il vero
  // click, va in errore e l'eccezione interrompe la pulizia di DragControls: il nodo resta
  // "agganciato" e segue il mouse, e i click successivi si comportano male. Il finto evento
  // non serve (il vero pointerup arriva subito dopo): lo fermiamo prima che arrivi ai controlli.
  useEffect(() => {
    const swallow = (ev) => {
      if (!ev.isTrusted && ev.pointerType === 'touch' && ev.target === document) ev.stopImmediatePropagation();
    };
    window.addEventListener('pointerup', swallow, true);
    return () => window.removeEventListener('pointerup', swallow, true);
  }, []);

  useEffect(() => {
    const controls = fgRef.current?.controls();
    if (!controls) return;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 0.55;
    controls.enableDamping = true;
  }, [autoRotate]);

  // Inquadra le entità evidenziate (risposta di "Chiedi" o percorso).
  useEffect(() => {
    if (!highlightIds.length) return undefined;
    const ids = new Set(highlightIds);
    const timer = setTimeout(() => {
      fitted.current = true;
      fgRef.current?.zoomToFit(900, fitPaddingRef.current + 40, (n) => ids.has(n.id));
    }, 120);
    return () => clearTimeout(timer);
  }, [highlightIds]);

  // Su PC lenti la simulazione può impiegare molto a fermarsi: inquadra comunque dopo qualche secondo.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (fitted.current) return;
      fitted.current = true;
      fgRef.current?.zoomToFit(900, fitPaddingRef.current);
    }, 3500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    fgRef.current?.d3Force('charge')?.strength(-110);
    fgRef.current?.d3Force('link')?.distance(42);
  }, []);

  const dolly = (factor) => {
    const fg = fgRef.current;
    if (!fg) return;
    const cam = fg.camera().position;
    const target = fg.controls().target;
    fg.cameraPosition({
      x: target.x + (cam.x - target.x) * factor,
      y: target.y + (cam.y - target.y) * factor,
      z: target.z + (cam.z - target.z) * factor,
    }, target, 450);
  };

  useImperativeHandle(ref, () => ({
    zoomIn: () => dolly(0.7),
    zoomOut: () => dolly(1.4),
    fit: () => {
      fitted.current = true;
      fgRef.current?.zoomToFit(800, fitPaddingRef.current);
    },
    focus: (id) => {
      const node = cache.current.get(id);
      if (node?.x === undefined) return;
      fitted.current = true; // l'adattamento automatico iniziale non deve più spostare la camera
      const distance = 300;
      const ratio = 1 + distance / Math.max(1, Math.hypot(node.x, node.y, node.z));
      fgRef.current?.cameraPosition(
        { x: node.x * ratio, y: node.y * ratio, z: node.z * ratio },
        { x: node.x, y: node.y, z: node.z },
        1600,
      );
    },
  }), [cache]);

  // Nodo sotto il puntatore al momento del click: raycast solo sui nodi (non su archi e particelle).
  const liveData = useRef(data);
  liveData.current = data;
  useGraphClick(wrapRef, (x, y) => {
    const fg = fgRef.current;
    if (!fg || !size.width || !size.height) return null;
    const objects = liveData.current.nodes.map((n) => n.__threeObj).filter(Boolean);
    raycaster.setFromCamera(new THREE.Vector2((x / size.width) * 2 - 1, -(y / size.height) * 2 + 1), fg.camera());
    for (const hit of raycaster.intersectObjects(objects, true)) {
      for (let o = hit.object; o; o = o.parent) {
        if (o.userData?.nodeId !== undefined) return o.userData.nodeId;
      }
    }
    return null;
  }, onSelect);

  const isActiveLink = (l) => active && active.has(idOf(l.source)) && active.has(idOf(l.target));

  return (
    <div ref={wrapRef} className="graph-canvas">
      <ForceGraph3D
        ref={fgRef}
        width={size.width}
        height={size.height}
        graphData={data}
        backgroundColor={colors.background}
        controlType="orbit"
        showNavInfo={false}
        cooldownTicks={180}
        onEngineStop={() => {
          if (!fitted.current) fgRef.current?.zoomToFit(900, fitPaddingRef.current);
          fitted.current = true;
        }}
        nodeThreeObject={nodeThreeObject}
        nodeLabel={(n) => tooltipHtml(n, t(`types.${n.type}`, n.type))}
        // I click li gestisce useGraphClick; il callback vuoto serve solo al cursore a manina.
        onNodeClick={NOOP}
        onNodeHover={(n) => setHoverId(n?.id || null)}
        linkColor={(l) => (isActiveLink(l) ? linkColors.active : active ? linkColors.dim : linkColors.link)}
        linkOpacity={dark ? 0.55 : 0.7}
        linkWidth={(l) => (isActiveLink(l) ? 0.9 : 0)}
        linkCurvature={0.12}
        linkDirectionalParticles={(l) => (active ? (isActiveLink(l) ? 4 : 0) : 1)}
        linkDirectionalParticleWidth={(l) => (isActiveLink(l) ? 2.2 : 1.2)}
        linkDirectionalParticleSpeed={0.005}
        linkDirectionalParticleColor={() => colors.particle}
        linkLabel={(l) => l.type.replace(/_/g, ' ')}
      />
    </div>
  );
});

export default Graph3D;
