import {create} from "zustand";
import {preferences,type Preferences} from "../utils/preferences";

const key="soap-interface-v1";
function read() {
    try { return preferences(JSON.parse(localStorage.getItem(key) ?? "{}")); }
    catch { return preferences(null); }
}
interface State {
    values: Preferences;
    unsaved: boolean;
    change: (patch: Partial<Preferences>)=>void;
}
const usePreferences=create<State>((set,get)=>({
    values:read(),unsaved:false,
    change(patch) {
        const values=preferences({...get().values,...patch});
        try { localStorage.setItem(key,JSON.stringify(values));set({values,unsaved:false}); }
        catch { set({values,unsaved:true}); }
    },
}));

export function installPreferences() {
    const apply=({values}:State)=>{
        const root=document.documentElement;
        root.dataset.soapScale=String(values.scale);
        root.toggleAttribute("data-soap-reduced", values.reduced);
    };
    apply(usePreferences.getState());
    return usePreferences.subscribe(apply);
}
export default usePreferences;
