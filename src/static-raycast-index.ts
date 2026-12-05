import * as THREE from 'three';

type Entry = { mesh: THREE.Mesh; bounds: THREE.Box3 };
type Node = { bounds: THREE.Box3; entries?: Entry[]; left?: Node; right?: Node };

/** Immutable spatial index over the original, small meshes. Rendering can merge
 * those meshes independently without turning each sight ray into a tile scan.
 * World matrices must be current when constructing; detached meshes stay frozen. */
export class StaticRaycastIndex {
  readonly root = new THREE.Object3D();
  private tree: Node | undefined;
  private entries: Entry[];

  constructor(meshes: THREE.Mesh[]) {
    this.entries = meshes.map(mesh => {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      return { mesh, bounds: mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld) };
    });
    if (this.entries.length) this.tree = this.build([...this.entries]);
    this.root.name = 'city-raycast-index';
    this.root.raycast = (raycaster, hits) => this.raycast(raycaster, hits);
  }

  private build(entries: Entry[]): Node {
    const bounds = new THREE.Box3(), centres = new THREE.Box3();
    const centre = new THREE.Vector3();
    for (const entry of entries) {
      bounds.union(entry.bounds);
      centres.expandByPoint(entry.bounds.getCenter(centre));
    }
    if (entries.length <= 8) return { bounds, entries };
    const size = centres.getSize(centre);
    const axis = size.x >= size.y && size.x >= size.z ? 'x' : size.y >= size.z ? 'y' : 'z';
    entries.sort((a,b) => (a.bounds.min[axis]+a.bounds.max[axis])-(b.bounds.min[axis]+b.bounds.max[axis]));
    const middle = entries.length >> 1;
    return { bounds, left: this.build(entries.slice(0,middle)), right: this.build(entries.slice(middle)) };
  }

  private raycast(raycaster: THREE.Raycaster, hits: THREE.Intersection[]) {
    if (!this.tree) return;
    const stack = [this.tree];
    while (stack.length) {
      const node = stack.pop()!;
      if (!intersectsRange(raycaster, node.bounds)) continue;
      if (node.entries) {
        for (const entry of node.entries) {
          if (entry.mesh.layers.test(raycaster.layers) && intersectsRange(raycaster, entry.bounds)) entry.mesh.raycast(raycaster, hits);
        }
      } else {
        stack.push(node.left!, node.right!);
      }
    }
  }

  dispose() {
    // Detached sources are retained only for CPU intersection tests. Sources
    // still attached (e.g. signal lenses) are disposed by the rendered scene.
    const geometries = new Set(this.entries.filter(entry => !entry.mesh.parent).map(entry => entry.mesh.geometry));
    for (const geometry of geometries) geometry.dispose();
    this.entries = [];
    this.tree = undefined;
  }
}

/** Slab test clipped to near/far. Unlike testing only the first box hit, this
 * also handles an eye inside a box whose exit is beyond the sight range. */
function intersectsRange(raycaster: THREE.Raycaster, box: THREE.Box3) {
  let near = raycaster.near, far = raycaster.far;
  const { origin, direction } = raycaster.ray;
  for (const axis of ['x','y','z'] as const) {
    if (direction[axis] === 0) {
      if (origin[axis] < box.min[axis] || origin[axis] > box.max[axis]) return false;
      continue;
    }
    const a = (box.min[axis]-origin[axis])/direction[axis], b = (box.max[axis]-origin[axis])/direction[axis];
    near = Math.max(near, Math.min(a,b)); far = Math.min(far, Math.max(a,b));
    if (far < near) return false;
  }
  return true;
}
