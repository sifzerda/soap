import test from "node:test";
import assert from "node:assert/strict";
import { componentRenderer } from "./renderComponent.mjs";

test("Shield header keeps the page title and shows the shield, never the spray", async t => {
    const render = await componentRenderer(t, "/src/components/layout/Header.tsx");
    const html = render({});
    assert.match(html, /<img[^>]*shield\.webp[^>]*alt=""/);
    assert.match(html, /id="shield-title"/);
    assert.doesNotMatch(html, /spritz\.webp/);
});

test("standalone and embedded Spritz headers keep the spray and text label", async t => {
    const render = await componentRenderer(t, "/spritz/Spritz.tsx");
    for (const embedded of [true, false]) {
        const html = render({ embedded, initial: "Cleanup", busy: false, onBusy() {}, onSettings() {} });
        assert.match(html, /<img[^>]*spritz\.webp[^>]*alt=""/);
        assert.match(html, /<h1[^>]*>.*Spritz.*<\/h1>/);
        assert.doesNotMatch(html, /shield\.webp/);
    }
});

test("Soap colour filters preserve source alpha and apply only to module images", async t => {
    const render = await componentRenderer(t, "/src/components/ui/ModulePalette.tsx");
    const html = render({});
    assert.match(html, /id="soap-shield-tint"/);
    assert.match(html, /id="soap-spritz-tint"/);
    assert.match(html, /operator="atop"/);
    assert.match(html, /color-interpolation-filters="sRGB"/);
});
