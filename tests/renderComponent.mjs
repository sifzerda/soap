import { createServer } from "vite";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

export async function componentRenderer(t, modulePath) {
    const server = await createServer({
        configFile: false, server: { middlewareMode: true, watch: null, hmr: false },
        optimizeDeps: { noDiscovery: true }, oxc: { jsx: { runtime: "automatic" } },
    });
    t.after(() => server.close());
    const { default: Component } = await server.ssrLoadModule(modulePath);
    return props => renderToStaticMarkup(createElement(Component, props));
}
