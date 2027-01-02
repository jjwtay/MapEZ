import { type Billboard, BillboardCollection, type CesiumWidget } from "cesium";

type BillboardOptions = Parameters<BillboardCollection["add"]>[0];

/** The billboards of our elements on each globe. Together, CesiumJS draws them at once. */
const collections = new WeakMap<CesiumWidget, BillboardCollection>();

/** Those on a globe, unless the app has removed them from the scene, which destroys them. */
function collectionOn(widget: CesiumWidget): BillboardCollection | undefined {
  const collection = collections.get(widget);
  return collection?.isDestroyed() ? undefined : collection;
}

/** Puts a billboard on a globe. */
export function addBillboard(widget: CesiumWidget, options: BillboardOptions): Billboard {
  const { scene } = widget;
  let collection = collectionOn(widget);
  if (!collection) {
    // With the scene, billboards can stand on the ground.
    collection = new BillboardCollection({ scene });
    scene.primitives.add(collection);
    collections.set(widget, collection);
  }
  return collection.add(options);
}

/** Takes a billboard off a globe that is still there. */
export function removeBillboard(widget: CesiumWidget, billboard: Billboard): void {
  const collection = collectionOn(widget);
  collection?.remove(billboard);
  if (collection?.length === 0) {
    // This destroys it.
    widget.scene.primitives.remove(collection);
  }
}
