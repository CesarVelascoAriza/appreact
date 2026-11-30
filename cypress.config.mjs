import { defineConfig } from "cypress";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd(), true);

export default defineConfig({
  e2e: {
    baseUrl: process.env.CYPRESS_BASE_URL || "http://localhost:3000",
    supportFile: false,
  },

  env: {
    adminPassword: process.env.ADMIN_PASSWORD,
    sellerPassword: process.env.SELLER_PASSWORD,
  },

  component: {
    devServer: {
      framework: "next",
      bundler: "webpack",
    },
  },
});
