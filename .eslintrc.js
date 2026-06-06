module.exports = {
  env: {
    node: true,
    commonjs: true,
    es2022: true,
  },
  extends: ["eslint:recommended", "prettier"],
  parserOptions: {
    ecmaVersion: "latest",
    sourceType: "script",
  },
  rules: {
    "no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
    "no-console": "off",
    "prefer-const": "warn",
    "no-var": "error",
    eqeqeq: ["warn", "smart"],
    "no-undef": "error",
  },
  ignorePatterns: ["node_modules/", "dist/", "build/", "coverage/", "*.db", "*.sqlite"],
};
