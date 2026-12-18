// Lets Metro bundle the allowlisted pure modules from ../lib (AND-APP-02).
const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const root = path.resolve(__dirname, "..");
const config = getDefaultConfig(__dirname);

config.watchFolders = [path.join(root, "lib"), path.join(root, "content"), path.join(root, "app", "login")];
config.resolver.nodeModulesPaths = [path.join(__dirname, "node_modules")];

const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith("@/lib/") || moduleName.startsWith("@/content/") || moduleName === "@/app/login/schema") {
    moduleName = path.join(root, moduleName.slice(2));
  } else if (moduleName.startsWith("~/")) {
    moduleName = path.join(__dirname, "src", moduleName.slice(2));
  }
  // Packages imported by shared files resolve as if from mobile/, so they can't pull a second
  // copy of zod/react from the root node_modules.
  const isPackage = !moduleName.startsWith(".") && !path.isAbsolute(moduleName);
  if (isPackage && !context.originModulePath.startsWith(__dirname + path.sep)) {
    context = { ...context, originModulePath: path.join(__dirname, "package.json") };
  }
  return (defaultResolve ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
