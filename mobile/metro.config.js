// Lets Metro bundle the allowlisted pure modules from ../lib (AND-APP-02).
const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const root = path.resolve(__dirname, "..");
const config = getDefaultConfig(__dirname);

config.watchFolders = [path.join(root, "lib"), path.join(root, "content"), path.join(root, "app", "login")];
// Resolve packages from mobile/node_modules only, so shared files can't pull a second copy of zod/react.
config.resolver.nodeModulesPaths = [path.join(__dirname, "node_modules")];
config.resolver.disableHierarchicalLookup = true;

const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith("@/lib/") || moduleName.startsWith("@/content/") || moduleName === "@/app/login/schema") {
    moduleName = path.join(root, moduleName.slice(2));
  } else if (moduleName.startsWith("~/")) {
    moduleName = path.join(__dirname, "src", moduleName.slice(2));
  }
  return (defaultResolve ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
