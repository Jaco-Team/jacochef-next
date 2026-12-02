/** @type { import('@storybook/nextjs-vite').StorybookConfig } */
const config = {
  stories: ["../design-system/**/*.stories.@(js|jsx|mjs)"],
  addons: ["@storybook/addon-a11y"],
  framework: {
    name: "@storybook/nextjs-vite",
    options: {},
  },
  staticDirs: ["../public"],
  storySorts: [
    {
      order: [
        "Chef Design System",
        ["Foundations", "Shared UI", ["Controls", "Forms", "Surfaces And Feedback", "Modals"]],
      ],
    },
  ],
};

export default config;
