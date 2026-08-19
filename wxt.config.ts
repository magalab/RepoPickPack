import { defineConfig } from "wxt";

import packageJson from "./package.json";

export default defineConfig({
  srcDir: "src",
  zip: {
    dotSources: true,
    excludeSources: [
      ".git/**",
      ".wxt/**",
      ".env",
      ".env.*",
      ".DS_Store",
      "tmp",
      "tmp/**",
      ".output/**",
      "test-results/**",
      "playwright-report/**",
      "coverage",
      "coverage/**",
    ],
  },
  manifest: ({ browser }) => ({
    name: "RepoPickPack",
    description: "Pick selected repository files and pack them locally.",
    version: packageJson.version,
    permissions: ["storage", "downloads"],
    host_permissions: [
      "https://github.com/*",
      "https://api.github.com/*",
      "https://raw.githubusercontent.com/*",
    ],
    browser_specific_settings:
      browser === "firefox"
        ? {
            gecko: {
              id: "{9b8c6a52-4e6d-4c4c-a0d7-63e42e5d98cb}",
              strict_min_version: "140.0",
              data_collection_permissions: {
                required: ["websiteActivity"],
                optional: ["authenticationInfo"],
              },
            },
          }
        : undefined,
  }),
});
