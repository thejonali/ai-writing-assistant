import { defineConfig } from "wxt";

export default defineConfig({
  manifest: {
    name: "AI Writing Assistant",
    description:
      "Local-first grammar, spelling, and style suggestions for browser writing fields.",
    version: "0.1.0",
    permissions: ["storage"],
    host_permissions: ["<all_urls>"],
    browser_specific_settings: {
      gecko: {
        id: "ai-writing-assistant@localhost",
        strict_min_version: "140.0",
        data_collection_permissions: {
          required: ["none"],
          optional: ["authenticationInfo", "personalCommunications", "websiteContent"],
        },
      },
    },
  },
});
