export default function SkipContent() {
    function skip() {
        const main=document.getElementById("soap-content");
        if (!main) return;
        main.focus({preventScroll:true});
        main.scrollTop=0;
    }
    return <button type="button" className="soap-skip" aria-controls="soap-content" onClick={skip}>
        Skip to main content
    </button>;
}
