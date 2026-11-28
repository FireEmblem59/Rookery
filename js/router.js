export const navigate = p => { location.hash = "/" + p; };
export const current = () => location.hash.replace(/^#\/?/, "") || "dashboard";
export const onRoute = fn => addEventListener("hashchange", fn);
