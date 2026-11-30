// The modular build ships no types of its own; it exposes the same exports as the
// package root. Plugins are NOT mounted in this build and have to be mounted by hand.
declare module "sortablejs/modular/sortable.core.esm.js" {
  export { default, AutoScroll } from "sortablejs";
}
