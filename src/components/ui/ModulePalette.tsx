// Display filters only. The original WebPs retain their colour profiles and alpha.
export default function ModulePalette() {
    return <svg width="0" height="0" aria-hidden="true" focusable="false" className="absolute">
        <defs>
            <filter id="soap-shield-tint" colorInterpolationFilters="sRGB">
                {/* Shift blue toward Soap cyan while preserving neutral whites and shading. */}
                <feColorMatrix type="matrix" values="
                    .86 0 .14 0 0
                    0 .62 .38 0 0
                    0 0 1 0 0
                    0 0 0 1 0" />
            </filter>
            <filter id="soap-spritz-tint" colorInterpolationFilters="sRGB">
                <feColorMatrix in="SourceGraphic" result="bottle" type="matrix" values="
                    .845 0 .155 0 0
                    0 .55 .45 0 0
                    -.16 0 1.16 0 0
                    0 0 0 1 0" />
                {/* Select the red trigger by red-green contrast, retaining its light and shade. */}
                <feColorMatrix in="SourceGraphic" result="trigger" type="matrix" values="
                    .196 0 0 0 0
                    1.02 0 0 0 0
                    .432 0 0 0 0
                    2 -2 0 0 -.12" />
                <feComposite in="trigger" in2="bottle" operator="atop" />
            </filter>
        </defs>
    </svg>;
}
