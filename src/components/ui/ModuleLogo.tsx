// The adjacent label identifies the module. Keep the image decorative for screen readers.
export default function ModuleLogo({ src, tone, size = 32 }: { src: string; tone: "shield" | "spritz"; size?: number }) {
    return <img data-module-logo={tone} src={src} alt="" width={size} height={size}
        className="shrink-0 object-contain" draggable={false} />;
}
