import type { ReactDoctorConfig } from "react-doctor";

const config: ReactDoctorConfig = {
  // Strict: a warning fails the run as well as an error.
  blocking: "warning",
  // No score upload, share link or crash reports.
  noScore: true,
  share: false,
  // The dependency check asks Socket.dev over the network; the gate stays offline.
  supplyChain: { enabled: false },
  rules: {
    // Preact passes attributes to the DOM under their HTML names (autocomplete,
    // spellcheck, autocapitalize); React's camelCase names are what this rule expects.
    "react-doctor/no-unknown-property": "off",
  },
  ignore: {
    overrides: [
      {
        // Components that are already past the size and complexity limits. Anything
        // new is held to them; splitting these is its own change.
        files: [
          "src/App.tsx",
          "src/components/AddFontsPanel.tsx",
          "src/components/BrowseCard.tsx",
          "src/components/CompareView.tsx",
          "src/components/FontDetailDrawer.tsx",
          "src/components/FontTable.tsx",
          "src/components/ScalePreview.tsx",
          "src/components/Sidebar.tsx",
          "src/components/code/CodeCompare.tsx",
        ],
        rules: [
          "react-doctor/no-giant-component",
          "react-doctor/no-high-complexity-react-function",
        ],
      },
    ],
  },
};

export default config;
