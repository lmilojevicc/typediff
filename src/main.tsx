import { render } from "preact";
import { App } from "./App";
// The chrome's own faces, bundled rather than fetched: a product about typefaces
// should not be set in whatever the OS happens to default to, and a runtime CDN would
// add a third network host and a flash of fallback on every cold load. Both are variable
// fonts, so the whole 100-900 range costs one file per unicode subset. The specimen
// surfaces set their own font-family inline and never inherit these.
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./styles.css";

const root = document.getElementById("app");
if (root) {
  render(<App />, root);
}
